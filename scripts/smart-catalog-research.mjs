// Bounded research runner. No LLM, no browser credentials, no publication.
// Run only against QA with a server-side secret, never via public web request.
import { pathToFileURL } from 'node:url';
const QA='https://gpfoqnnznncqisunmrlc.supabase.co';
const LANGS=['es','en','de','fr','pt','it'];
const qid=x=>/^Q[1-9][0-9]*$/.test(x||'');
const literal=x=>JSON.stringify(String(x));
const USER_AGENT='ITBMO-Catalog/0.1 (https://itravelbymyown.com; affiliates@itravelbymyown.com)';
const wikidata='https://query.wikidata.org/sparql';
export function cityQuery(city,country){
 if(!/^[A-Z]{2}$/.test(country)||typeof city!=='string'||!city.trim()||city.length>120)throw Error('invalid city');
 return `SELECT DISTINCT ?city WHERE { ?country wdt:P297 ${literal(country)}. ?city wdt:P17 ?country; wdt:P31/wdt:P279* wd:Q515; rdfs:label ?name. VALUES ?name { ${literal(city)}@en ${literal(city)}@es } } LIMIT 2`;
}
export function attractionsQuery(city){
 if(!qid(city))throw Error('invalid QID');
 return `SELECT DISTINCT ?item WHERE { VALUES ?type { wd:Q33506 wd:Q570116 wd:Q4989906 wd:Q1081138 wd:Q22698 wd:Q179700 } ?item wdt:P131+ wd:${city}; wdt:P31/wdt:P279* ?type; wdt:P625 ?coord. } LIMIT 25`;
}
export function candidate(entity){
 if(!qid(entity?.id))return null;
 const labels={},descriptions={};for(const lang of LANGS){const l=entity.labels?.[lang]?.value,d=entity.descriptions?.[lang]?.value;if(typeof l==='string'&&l.trim())labels[lang]=l;if(typeof d==='string'&&d.trim())descriptions[lang]=d;}
 const photo=entity.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
 return {qid:entity.id,source:`https://www.wikidata.org/wiki/${entity.id}`,license:'CC0',labels,descriptions,missingLanguages:LANGS.filter(l=>!labels[l]||!descriptions[l]),photoCandidate:typeof photo==='string'?photo:null,photoStatus:typeof photo==='string'?'license_review':'pending',status:'review'};
}
async function json(url,opts={}){const r=await fetch(url,{...opts,signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error(`Source HTTP ${r.status}`);return r.json();}
export function photoEvidence(file,data){
 const page=Object.values(data?.query?.pages||{})[0],info=page?.imageinfo?.[0],m=info?.extmetadata||{};
 const license=m.LicenseShortName?.value,licenseUrl=m.LicenseUrl?.value,author=m.Artist?.value;
 if(!file||!info||!author||!['CC0','CC0 1.0','CC BY 4.0','CC BY-SA 4.0','CC BY-SA 3.0'].includes(license))return null;
 try{if(new URL(licenseUrl).hostname!=='creativecommons.org'||!['upload.wikimedia.org','thumb.wikimedia.org'].includes(new URL(info.thumburl).hostname)||new URL(info.descriptionurl).hostname!=='commons.wikimedia.org')return null;}catch(_){return null;}
 return {file,license,licenseUrl,authorMetadata:author,thumbUrl:info.thumburl,source:info.descriptionurl,thumbWidth:info.thumbwidth,status:'review'};
}
async function commons(file){return json('https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url%7Cextmetadata&iiurlwidth=480&titles='+encodeURIComponent('File:'+file),{headers:{'User-Agent':USER_AGENT}});}
async function sparql(query){return json(wikidata+'?format=json&query='+encodeURIComponent(query),{headers:{'User-Agent':USER_AGENT,Accept:'application/sparql-results+json'}});}
const ids=(r,k)=>[...new Set((r?.results?.bindings||[]).map(x=>x[k]?.value?.split('/').at(-1)).filter(qid))];
export async function research(job,{query=sparql,fetchPhoto=commons,fetchEntities=async ids=>json('https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=labels%7Cdescriptions%7Cclaims&languages=es%7Cen%7Cde%7Cfr%7Cpt%7Cit&ids='+ids.join('%7C'),{headers:{'User-Agent':USER_AGENT}})}={}){
 const resolved=ids(await query(cityQuery(job.city_name,job.country_code)),'city');
 if(resolved.length!==1)return {status:'review',reason:'ambiguous_or_missing_city',candidates:[]};
 const places=ids(await query(attractionsQuery(resolved[0])),'item');
 if(!places.length)return {status:'review',reason:'no_candidates',cityQid:resolved[0],candidates:[]};
 const data=await fetchEntities(places);const candidates=places.map(id=>candidate(data.entities?.[id])).filter(Boolean);
 // At most five image metadata lookups per run, sequential, no bulk scraping.
 for(const item of candidates.filter(x=>x.photoCandidate).slice(0,5)){
  try{item.photoEvidence=photoEvidence(item.photoCandidate,await fetchPhoto(item.photoCandidate));}catch(_){item.photoEvidence=null;}
 }
 return {status:'review',cityQid:resolved[0],candidates};
}
async function main(){
 if(String(process.env.SUPABASE_URL||'').replace(/\/$/,'')!==QA||!process.env.SUPABASE_SECRET_KEY)throw Error('QA configuration required; no production access');
 const headers={apikey:process.env.SUPABASE_SECRET_KEY,Authorization:'Bearer '+process.env.SUPABASE_SECRET_KEY,'Content-Type':'application/json'};
 const base=QA+'/rest/v1/smart_catalog_cities';const jobs=await json(base+'?status=eq.queued&select=id,city_name,country_code&order=created_at.asc&limit=1',{headers});
 if(!jobs.length){console.log('No queued city');return;}
 const job=jobs[0];const url=base+'?id=eq.'+encodeURIComponent(job.id)+'&status=eq.queued';
 const claim=await json(url,{method:'PATCH',headers:{...headers,Prefer:'return=representation'},body:JSON.stringify({status:'researching',updated_at:new Date().toISOString()})});if(!claim.length)return;
 let payload;try{payload=await research(job);}catch(e){payload={status:'failed',reason:String(e.message).slice(0,120)};}
 await json(base+'?id=eq.'+encodeURIComponent(job.id)+'&status=eq.researching',{method:'PATCH',headers:{...headers,Prefer:'return=representation'},body:JSON.stringify({status:payload.status,payload,updated_at:new Date().toISOString()})});console.log(JSON.stringify({city:job.id,status:payload.status,candidates:payload.candidates?.length||0}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1;});
