// Staged QA-only public-source discovery. Do not wire into the live API until
// the database reservation mechanism and fixture/source tests pass.
import {candidate,enrichCandidate,catalogLanguages,BASE_LANGUAGES} from '../supabase/functions/smart-catalog-worker/research.mjs';
import {workingCatalogCards} from '../api/_lib/catalog-working-cards.mjs';
const types=['Q33506','Q22698','Q330284','Q167346','Q194195','Q4989906','Q1081138','Q179700','Q23413','Q839954','Q43501','Q207694','Q16970','Q174782','Q24354','Q153562','Q56242215','Q24699794','Q21000333','Q11315','Q212198','Q123705'];
const qid=x=>typeof x==='string'&&/^Q[1-9][0-9]*$/.test(x);
const normal=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
const validName=x=>typeof x==='string'&&x.trim().length>0&&x.length<=120&&!/[\x00-\x1f\x7f]/.test(x);
const literal=x=>JSON.stringify(x);
const labels=(name,languages)=>languages.map(l=>literal(name)+'@'+l).join(' ');
const extract=value=>String(value||'').match(/^https?:\/\/www\.wikidata\.org\/entity\/(Q[1-9][0-9]*)$/)?.[1]||null;
const agent='ITBMO-Catalog/1.0 (https://itravelbymyown.com; affiliates@itravelbymyown.com)';
export function demandQuery(city,country,place='',languages=BASE_LANGUAGES){
  languages=catalogLanguages(languages);
  if(!validName(city)||!(/^[A-Z]{2}$/).test(country)||place&&!validName(place))throw Error('invalid_query');
  const filter=place?'?item rdfs:label ?itemName. VALUES ?itemName { '+labels(place,languages)+' }':'';
  return `SELECT DISTINCT ?city ?country ?item WHERE {
    {SELECT DISTINCT ?city ?country WHERE { ?country wdt:P297 ${literal(country)}. ?city wdt:P17 ?country; wdt:P31/wdt:P279* wd:Q515; rdfs:label ?cityName. VALUES ?cityName { ${labels(city,languages)} } } LIMIT 2}
    OPTIONAL { { SELECT DISTINCT ?city ?item WHERE { ?city rdfs:label ?cityName. VALUES ?cityName { ${labels(city,languages)} } ?item wdt:P131 ?city; wdt:P31 ?type; wdt:P625 ?coordinate. VALUES ?type { ${types.map(t=>'wd:'+t).join(' ')} } ${filter} } LIMIT 16 } }
  } LIMIT 20`;
}
async function requestJson(url,timeout,fetcher,accept){
  const res=await fetcher(url,{headers:{'User-Agent':agent,Accept:accept},signal:AbortSignal.timeout(timeout)});
  if(!res.ok)throw Error('source_'+res.status);
  return res.json();
}
export async function researchDemand({city,country,place='',languages=BASE_LANGUAGES},{fetcher=fetch}={}){
  languages=catalogLanguages(languages);
  const query=demandQuery(city,country,place,languages);
  const data=await requestJson('https://query.wikidata.org/sparql?format=json&query='+encodeURIComponent(query),2700,fetcher,'application/sparql-results+json');
  const rows=data?.results?.bindings||[];
  const cities=[...new Set(rows.map(r=>extract(r.city?.value)).filter(qid))],countries=[...new Set(rows.map(r=>extract(r.country?.value)).filter(qid))];
  if(cities.length!==1||countries.length!==1)return {status:'unresolved',cards:[],candidates:[]};
  const cityQid=cities[0],countryQid=countries[0],ids=[...new Set(rows.filter(r=>extract(r.city?.value)===cityQid&&extract(r.country?.value)===countryQid).map(r=>extract(r.item?.value)).filter(qid))].slice(0,8);
  if(!ids.length)return {status:'no_candidates',cityQid,countryQid,cards:[],candidates:[]};
  const params=new URLSearchParams({action:'wbgetentities',format:'json',ids:ids.join('|'),props:'labels|descriptions|claims',languages:languages.join('|')});
  const entities=await requestJson('https://www.wikidata.org/w/api.php?'+params,1800,fetcher,'application/json');
  const candidates=ids.map(id=>entities?.entities?.[id]?.id===id?candidate(entities.entities[id],languages):null).filter(x=>x&&x.cardDraft?.sourceEvidence?.administrativeQids?.includes(cityQid)&&(!x.cardDraft.sourceEvidence.countryQids.length||x.cardDraft.sourceEvidence.countryQids.every(c=>c===countryQid))&&(!place||Object.values(x.labels).some(v=>normal(v)===normal(place))))
    .map(x=>enrichCandidate(x,{cityQid,countryQid,observedAt:new Date().toISOString(),languages}))
    .filter(x=>x.cardDraft?.planningDraft?.identity?.locationStatus==='source_supported'&&x.cardDraft?.categories?.length);
  const cards=workingCatalogCards({cityQid,countryQid,candidates});
  return {status:cards.length?'research_ready':'no_candidates',cityQid,countryQid,cards,candidates:candidates.filter(x=>cards.some(c=>c.id===x.qid))};
}
// Only unapproved review payloads may absorb supplemental candidates. Never evict
// existing cards, revise a published city, or treat a provisional item as approved.
export function mergeDemandCandidate(payload,row,limit=25){
  const item=row?.candidate,identity=item?.cardDraft?.planningDraft?.identity;
  if(payload?.status!=='review'||payload.approvedAt||payload.reviewedAt||!Array.isArray(payload.candidates))return {status:'needs_review',payload};
  if(!qid(row?.qid)||row.qid!==item?.qid||item.source!=='https://www.wikidata.org/wiki/'+row.qid||identity?.cityQid!==payload.cityQid||identity?.countryQid!==payload.countryQid||identity.locationStatus!=='source_supported'||row.city_qid!==payload.cityQid||row.country_qid!==payload.countryQid)return {status:'needs_review',payload};
  if(payload.candidates.some(x=>x.qid===row.qid))return {status:'integrated',payload};
  if(payload.candidates.length>=limit)return {status:'needs_review',payload};
  const next={...payload,candidates:[...payload.candidates,item]};delete next.operationalBackfill;delete next.languageBackfill;
  return {status:'added',payload:next};
}
