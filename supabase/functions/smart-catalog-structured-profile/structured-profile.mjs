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
  if(ranked.some(s=>s.mainsnak?.snaktype!=='value'||!s.mainsnak?.datavalue||typeof s.id!=='string'||!s.id.trim()||Object.keys(s.qualifiers||{}).some(q=>!allowedQualifiers.includes(q))))return [];
  return ranked;
}
const val = s=>s.mainsnak.datavalue.value;
const fact = (entity,p,s,value) => ({property:p,value,statement:s.id,reference_count:(s.references||[]).length,source:'https://www.wikidata.org/wiki/'+entity.id+'?oldid='+entity.lastrevid,license:'CC0-1.0'});
function single(entity,p,convert,options) {
  const ss=statements(entity,p,options),values=ss.map(s=>convert(val(s)));
  if(ss.length!==1 || values[0]===null)return null;
  return fact(entity,p,ss[0],values[0]);
}
// Exact QIDs only. Do not infer a class/style from a label or subclass chain.
// Reviewed Wikidata entities: Q16970 church; Q2977 cathedral; Q23413 castle; Q16560 palace.
// Q176483 Gothic, Q840829 Baroque, Q46261 Romanesque, Q236122 Renaissance, Q54111 Neoclassical.
const TYPE_TERMS = Object.freeze({
  Q16970:{es:'Iglesia',en:'Church',de:'Kirchengebäude',fr:'Église',pt:'Igreja',it:'Chiesa'},
  Q2977:{es:'Catedral',en:'Cathedral',de:'Kathedrale',fr:'Cathédrale',pt:'Catedral',it:'Cattedrale'},
  Q23413:{es:'Castillo',en:'Castle',de:'Burg',fr:'Château fort',pt:'Castelo',it:'Castello'},
  Q16560:{es:'Palacio',en:'Palace',de:'Palast',fr:'Palais',pt:'Palácio',it:'Palazzo'}
});
const STYLE_TERMS = Object.freeze({
  Q176483:{es:'arquitectura gótica',en:'Gothic architecture',de:'Gotik',fr:'architecture gothique',pt:'arquitetura gótica',it:'architettura gotica'},
  Q840829:{es:'arquitectura barroca',en:'Baroque architecture',de:'Barockarchitektur',fr:'architecture baroque',pt:'arquitetura barroca',it:'architettura barocca'},
  Q46261:{es:'arquitectura románica',en:'Romanesque architecture',de:'Romanik',fr:'architecture romane',pt:'arquitetura românica',it:'architettura romanica'},
  Q236122:{es:'arquitectura renacentista',en:'Renaissance architecture',de:'Renaissancearchitektur',fr:'architecture de la Renaissance',pt:'arquitetura renascentista',it:'architettura rinascimentale'},
  Q54111:{es:'arquitectura neoclásica',en:'Neoclassical architecture',de:'klassizistische Architektur',fr:'architecture néoclassique',pt:'arquitetura neoclássica',it:'architettura neoclassica'}
});
// Exact reviewed non-architectural classes. No claim about public access, visiting
// conditions, commercial offers, safety, swimming, or how close a site is to a city center.
const GENERAL_TERMS=Object.freeze({
 Q33506:{es:'Museo',en:'Museum',de:'Museum',fr:'Musée',pt:'Museu',it:'Museo'},
 Q207694:{es:'Museo de arte',en:'Art museum',de:'Kunstmuseum',fr:'Musée d’art',pt:'Museu de arte',it:'Museo d’arte'},
 Q22698:{es:'Parque',en:'Park',de:'Park',fr:'Parc',pt:'Parque',it:'Parco'},
 Q167346:{es:'Jardín botánico',en:'Botanical garden',de:'Botanischer Garten',fr:'Jardin botanique',pt:'Jardim botânico',it:'Orto botanico'},
 Q43501:{es:'Zoológico',en:'Zoo',de:'Zoo',fr:'Parc zoologique',pt:'Jardim zoológico',it:'Giardino zoologico'},
 Q839954:{es:'Sitio arqueológico',en:'Archaeological site',de:'Archäologische Stätte',fr:'Site archéologique',pt:'Sítio arqueológico',it:'Sito archeologico'},
 Q40080:{es:'Playa',en:'Beach',de:'Strand',fr:'Plage',pt:'Praia',it:'Spiaggia'},
 Q34038:{es:'Cascada',en:'Waterfall',de:'Wasserfall',fr:'Cascade',pt:'Cachoeira',it:'Cascata'}
});
const GENERAL_TYPES=new Set(Object.keys(GENERAL_TERMS));
const INCEPTION_TYPES=new Set(['Q33506','Q207694','Q167346','Q43501']);
const ARCH_TYPES=new Set(Object.keys(TYPE_TERMS));
const TYPES = new Set([...ARCH_TYPES,...GENERAL_TYPES]);
const STYLES = new Set(Object.keys(STYLE_TERMS));
function currentType(e,asOfYear) {
  const all=(e.claims?.P31||[]).filter(s=>s.rank!=='deprecated');
  const ranked=all.some(s=>s.rank==='preferred')?all.filter(s=>s.rank==='preferred'):all;
  if(ranked.some(s=>s.mainsnak?.snaktype!=='value'||!s.mainsnak?.datavalue||typeof s.id!=='string'||!s.id.trim()))return null;
  const ss=ranked.filter(s=>TYPES.has(val(s)?.id));
  // Existing architectural profile may coexist with a museum/archaeological use.
  // Prefer one explicit architectural statement for building prose (not a primary category).
  // Otherwise only a known generic/specific museum pair can be narrowed without guessing.
  const arch=ss.filter(s=>ARCH_TYPES.has(val(s).id)),general=ss.filter(s=>GENERAL_TYPES.has(val(s).id));
  let selected=ss;
  if(arch.length===1&&general.every(s=>['Q33506','Q207694','Q839954'].includes(val(s).id)))selected=arch;
  else if(!arch.length&&general.length===2&&new Set(general.map(s=>val(s).id)).size===2&&general.every(s=>['Q33506','Q207694'].includes(val(s).id)))selected=general.filter(s=>val(s).id==='Q207694');
  if (selected.length!==1) return null;
  const s=selected[0],qs=s.qualifiers||{};
  if(Object.keys(qs).some(k=>k!=='P580')) return null;
  if(qs.P580){const ys=qs.P580.map(q=>year(q.datavalue?.value));if(ys.length!==1||ys[0]===null||ys[0]>asOfYear)return null;}
  return fact(e,'P31',s,val(s).id);
}
function labels(entity,languages){
  return Object.fromEntries(languages.map(l=>[l, safeText(entity.labels?.[l]?.value)]).filter(([,v])=>v));
}
const LEGACY_RENDER={
  es:(c,y)=>`Iglesia de arquitectura gótica en ${c}, con fecha de origen registrada en ${y}.`,
  en:(c,y)=>`A Gothic church in ${c}, with a recorded date of origin of ${y}.`,
  de:(c,y)=>`Gotisches Kirchengebäude in ${c}. Als Entstehungsjahr ist ${y} verzeichnet.`,
  fr:(c,y)=>`Église d’architecture gothique à ${c}. Son année d’origine enregistrée est ${y}.`,
  pt:(c,y)=>`Igreja de arquitetura gótica em ${c}. A data de origem registrada é ${y}.`,
  it:(c,y)=>`Chiesa di architettura gotica a ${c}. La data di origine registrata è il ${y}.`
};
// The structured-v1 storage contract remains unchanged; architecture-v2 denotes the renderer only.
// Keep the original phrasing for the existing pilot so its provenance remains reproducible.
const ARCH_RENDER=Object.freeze({
  es:(t,c,s,y)=>`${t} en ${c}. El estilo arquitectónico registrado es la ${s}. La fecha de origen registrada es ${y}.`,
  en:(t,c,s,y)=>`${t} in ${c}. The recorded architectural style is ${s}. The recorded year of origin is ${y}.`,
  de:(t,c,s,y)=>`${t} in ${c}. Als Baustil ist ${s} verzeichnet. Als Entstehungsjahr ist ${y} verzeichnet.`,
  fr:(t,c,s,y)=>`${t} à ${c}. Le style architectural enregistré est l’${s}. L’année d’origine enregistrée est ${y}.`,
  pt:(t,c,s,y)=>`${t} em ${c}. O estilo arquitetônico registrado é a ${s}. O ano de origem registrado é ${y}.`,
  it:(t,c,s,y)=>`${t} a ${c}. Lo stile architettonico registrato è l’${s}. L’anno di origine registrato è il ${y}.`
});
function renderArchitecture(lang,type,style,city,year){
  if(!Object.hasOwn(ARCH_RENDER,lang)||!TYPE_TERMS[type]?.[lang]||!STYLE_TERMS[style]?.[lang])return null;
  if(type==='Q16970'&&style==='Q176483')return LEGACY_RENDER[lang](city,year);
  return ARCH_RENDER[lang](TYPE_TERMS[type][lang],city,STYLE_TERMS[style][lang],year);
}
const GENERAL_RENDER=Object.freeze({
 es:(t,c,y)=>`${t} en el ámbito administrativo de ${c}.${y?' El año de origen registrado es '+y+'.':''}`,
 en:(t,c,y)=>`${t} located within the administrative area of ${c}.${y?' The recorded year of origin is '+y+'.':''}`,
 de:(t,c,y)=>`${t} im Verwaltungsgebiet von ${c}.${y?' Als Entstehungsjahr ist '+y+' verzeichnet.':''}`,
 fr:(t,c,y)=>`${t} dans le territoire administratif de ${c}.${y?' L’année d’origine enregistrée est '+y+'.':''}`,
 pt:(t,c,y)=>`${t} na área administrativa de ${c}.${y?' O ano de origem registrado é '+y+'.':''}`,
 it:(t,c,y)=>`${t} nel territorio amministrativo di ${c}.${y?' L’anno di origine registrato è il '+y+'.':''}`
});
export function structuredProfile({entities,identity,languages,now}){
  if(!identity||![identity.qid,identity.cityQid,identity.countryQid].every(qid)||!Array.isArray(languages)||!languages.length||languages.length>20||languages.some(l=>!LANG.test(l))||new Set(languages).size!==languages.length||!Number.isFinite(Date.parse(now)))return {state:'needs_review',reason:'invalid_identity_or_registry',publication_authorized:false};
  const [e,city,country]=[identity.qid,identity.cityQid,identity.countryQid].map(q=>entities?.[q]);
  if(!e||!city||!country||e.id!==identity.qid||city.id!==identity.cityQid||country.id!==identity.countryQid||[e,city,country].some(x=>!Number.isSafeInteger(x.lastrevid)||x.lastrevid<=0))return {state:'needs_review',reason:'identity_revision_missing',publication_authorized:false};
  const c=single(e,'P17',x=>qid(x?.id)),a=single(e,'P131',x=>qid(x?.id));
  if(c?.value!==country.id || a?.value!==city.id)return {state:'needs_review',reason:'country_or_city_mismatch',publication_authorized:false};
  const type=currentType(e,new Date(now).getUTCFullYear());
  const architecture=ARCH_TYPES.has(type?.value);
  const general=GENERAL_TYPES.has(type?.value);
  const style=architecture?single(e,'P149',x=>STYLES.has(x?.id)?x.id:null):null;
  const inception=architecture||INCEPTION_TYPES.has(type?.value)?single(e,'P571',x=>{const y=year(x);return y!==null&&y<=new Date(now).getUTCFullYear()?y:null;}):null;
  const facts=Object.fromEntries([['country',c],['city',a],['type',type],['style',style],['inception',inception]].filter(([,f])=>f));
  const ns=labels(e,languages),cs=labels(city,languages);
  // Use the exact requested locale's labels only; no cross-language fallback.
  const candidates={};
  for(const l of languages){
    const pendingReason=!Object.hasOwn(ARCH_RENDER,l)?'lexicon_missing':!type?'type_unsupported_or_ambiguous':architecture&&!style?'style_unsupported_or_ambiguous':architecture&&!inception?'origin_year_missing_or_ambiguous':!ns[l]?'exact_name_label_missing':!cs[l]?'exact_city_label_missing':null;
    if(pendingReason){candidates[l]={state:'pending',reason:pendingReason,validated:false};continue;}
    // Title is separate from the description; do not repeat the type in the title.
    const name=ns[l],cityName=cs[l];
    const description=architecture?renderArchitecture(l,type.value,style.value,cityName,inception.value):general?GENERAL_RENDER[l](GENERAL_TERMS[type.value][l],cityName,inception?.value):null;
    if(!description){candidates[l]={state:'pending',reason:'lexicon_missing',validated:false};continue;}
    candidates[l]={state:'structured_template_candidate',name,description,validated:false,method:VERSION,renderer_version:architecture?'architecture-v2':'type-location-v1',
      fact_keys:architecture?['type','style','inception','city']:inception?['type','city','inception']:['type','city'],name_source:'https://www.wikidata.org/wiki/'+e.id+'?oldid='+e.lastrevid,
      city_label_source:'https://www.wikidata.org/wiki/'+city.id+'?oldid='+city.lastrevid,license:'CC0-1.0'};
  }
  const complete=Object.values(candidates).some(x=>x.state==='structured_template_candidate');
  const reason=!type?'type_unsupported_or_ambiguous':architecture&&!style?'style_unsupported_or_ambiguous':architecture&&!inception?'origin_year_missing_or_ambiguous':'exact_locale_or_lexicon_missing';
  return {state:complete?'candidate':'needs_review',...(complete?{}:{reason}),source_qid:e.id,source_revision:e.lastrevid,facts,candidates,publication_authorized:false};
}
