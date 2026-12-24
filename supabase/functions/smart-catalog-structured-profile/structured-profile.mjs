// Structured factual candidates only. No source prose, inference of operating hours,
// safety, accessibility, or editorial approval. Source: Wikidata CC0.
export const VERSION = 'structured-v1';
const QID = /^Q[1-9][0-9]*$/;
const LANG = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/;
const safeText = x => typeof x === 'string' && x.trim() && x.length <= 120 && !/[<>\x00-\x1f\x7f]/.test(x) ? x.trim() : null;
const qid = x => QID.test(x || '') ? x : null;
const year = x => {
  if (!x || x.precision < 9 || x.before !== 0 || x.after !== 0 || !/\/Q1985786$/.test(x.calendarmodel || '')) return null;
  const m=/^\+(\d{1,4})-\d{2}-\d{2}T/.exec(x.time || '');
  return m && +m[1] > 0 && +m[1] <= 2100 ? +m[1] : null;
};
function statements(entity,p,{allowedQualifiers=[]}={}) {
  const all=(entity.claims?.[p] || []).filter(s=>s.rank!=='deprecated');
  const ranked=all.some(s=>s.rank==='preferred')?all.filter(s=>s.rank==='preferred'):all;
  // Do not silently select one value if a non-deprecated statement is unknown,
  // contradictory, historical or qualified in a way this parser cannot interpret.
  if(ranked.some(s=>s.mainsnak?.snaktype!=='value'||Object.keys(s.qualifiers||{}).some(q=>!allowedQualifiers.includes(q))))return [];
  return ranked.filter(s=>s.mainsnak?.datavalue && typeof s.id==='string');
}
const val = s=>s.mainsnak.datavalue.value;
const fact = (entity,p,s,value) => ({property:p,value,statement:s.id,reference_count:(s.references||[]).length,source:'https://www.wikidata.org/wiki/'+entity.id+'?oldid='+entity.lastrevid,license:'CC0-1.0'});
function single(entity,p,convert,options) {
  const ss=statements(entity,p,options),values=ss.map(s=>convert(val(s)));
  if(ss.length!==1 || values[0]===null)return null;
  return fact(entity,p,ss[0],values[0]);
}
const TYPES = new Set(['Q16970']);
const STYLES = new Set(['Q176483']);
function currentType(e,asOfYear) {
  const all=(e.claims?.P31||[]).filter(s=>s.rank!=='deprecated');
  const ranked=all.some(s=>s.rank==='preferred')?all.filter(s=>s.rank==='preferred'):all;
  const ss=ranked.filter(s=>s.mainsnak?.snaktype==='value' && TYPES.has(val(s)?.id));
  if (ss.length!==1) return null;
  const s=ss[0],qs=s.qualifiers||{};
  if(Object.keys(qs).some(k=>k!=='P580')) return null;
  if(qs.P580){const ys=qs.P580.map(q=>year(q.datavalue?.value));if(ys.length!==1||ys[0]===null||ys[0]>asOfYear)return null;}
  return fact(e,'P31',s,val(s).id);
}
function labels(entity,languages){
  return Object.fromEntries(languages.map(l=>[l, safeText(entity.labels?.[l]?.value)]).filter(([,v])=>v));
}
const RENDER={
  es:(c,y)=>`Iglesia de arquitectura gótica en ${c}, con fecha de origen registrada en ${y}.`,
  en:(c,y)=>`A Gothic church in ${c}, with a recorded date of origin of ${y}.`,
  de:(c,y)=>`Gotisches Kirchengebäude in ${c}. Als Entstehungsjahr ist ${y} verzeichnet.`,
  fr:(c,y)=>`Église d’architecture gothique à ${c}. Son année d’origine enregistrée est ${y}.`,
  pt:(c,y)=>`Igreja de arquitetura gótica em ${c}. A data de origem registrada é ${y}.`,
  it:(c,y)=>`Chiesa di architettura gotica a ${c}. La data di origine registrata è il ${y}.`
};
export function structuredProfile({entities,identity,languages,now}){
  if(!identity||![identity.qid,identity.cityQid,identity.countryQid].every(qid)||!Array.isArray(languages)||!languages.length||languages.length>20||languages.some(l=>!LANG.test(l))||new Set(languages).size!==languages.length||!Number.isFinite(Date.parse(now)))return {state:'needs_review',reason:'invalid_identity_or_registry',publication_authorized:false};
  const [e,city,country]=[identity.qid,identity.cityQid,identity.countryQid].map(q=>entities?.[q]);
  if(!e||!city||!country||e.id!==identity.qid||city.id!==identity.cityQid||country.id!==identity.countryQid||[e,city,country].some(x=>!Number.isSafeInteger(x.lastrevid)||x.lastrevid<=0))return {state:'needs_review',reason:'identity_revision_missing',publication_authorized:false};
  const c=single(e,'P17',x=>qid(x?.id)),a=single(e,'P131',x=>qid(x?.id));
  if(c?.value!==country.id || a?.value!==city.id)return {state:'needs_review',reason:'country_or_city_mismatch',publication_authorized:false};
  const type=currentType(e,new Date(now).getUTCFullYear());
  const style=single(e,'P149',x=>STYLES.has(x?.id)?x.id:null);
  const inception=single(e,'P571',x=>{const y=year(x);return y!==null&&y<=new Date(now).getUTCFullYear()?y:null;});
  const facts=Object.fromEntries([['country',c],['city',a],['type',type],['style',style],['inception',inception]].filter(([,f])=>f));
  const ns=labels(e,languages),cs=labels(city,languages);
  // Use the exact requested locale's labels only; no cross-language fallback.
  const candidates={};
  for(const l of languages){
    if(!RENDER[l]||!ns[l]||!cs[l]||!type||!style||!inception){candidates[l]={state:'pending',reason:!RENDER[l]?'lexicon_missing':'fact_or_label_missing',validated:false};continue;}
    // Title is separate from the description; do not repeat the type in the title.
    const name=ns[l],cityName=cs[l];
    const description=RENDER[l](cityName,inception.value);
    candidates[l]={state:'structured_template_candidate',name,description,validated:false,method:VERSION,
      fact_keys:['type','style','inception','city'],name_source:'https://www.wikidata.org/wiki/'+e.id+'?oldid='+e.lastrevid,
      city_label_source:'https://www.wikidata.org/wiki/'+city.id+'?oldid='+city.lastrevid,license:'CC0-1.0'};
  }
  return {state:Object.values(candidates).some(x=>x.state==='structured_template_candidate')?'candidate':'needs_review',source_qid:e.id,source_revision:e.lastrevid,facts,candidates,publication_authorized:false};
}
