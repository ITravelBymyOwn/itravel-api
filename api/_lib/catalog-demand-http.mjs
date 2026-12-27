// Preview-only HTTP/REST boundary. Call only after canonical GeoNames resolution.
import {resolveCatalogDemand} from './catalog-demand-service.mjs';
const QA_URL='https://gpfoqnnznncqisunmrlc.supabase.co';
const qid=x=>typeof x==='string'&&/^Q[1-9][0-9]*$/.test(x);
export function demandEnabled(env){
 return env?.SMART_CATALOG_DEMAND_QA_ENABLED==='1'&&env?.VERCEL_ENV==='preview'&&env?.VERCEL_GIT_COMMIT_REF==='preview/astra'&&String(env?.SUPABASE_URL||'').replace(/\/$/,'')===QA_URL&&typeof env?.SUPABASE_SECRET_KEY==='string'&&!!env.SUPABASE_SECRET_KEY;
}
export function parsePublicSearch(body){
 if(typeof body==='string'){if(body.length>1000)return null;try{body=JSON.parse(body);}catch(_){return null;}}
 if(!body||typeof body!=='object'||Array.isArray(body)||body.publicSearch!==true||Object.keys(body).some(k=>!['publicSearch','place'].includes(k)))return null;
 const place=body.place??'';
 if(typeof place!=='string'||place.length>120||/[\x00-\x1f\x7f]/.test(place))return null;
 return {place:place.trim(),publicSearch:true};
}
export function createDemandPersistence({env,fetcher=fetch}){
 if(!demandEnabled(env))throw Error('disabled');
 const secret=env.SUPABASE_SECRET_KEY,headers={apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json'};
 async function rest(path,{method='GET',body,params}={}){
  const u=new URL(QA_URL+'/rest/v1/'+path);
  for(const [k,v] of Object.entries(params||{}))u.searchParams.set(k,v);
  const r=await fetcher(u.toString(),{method,headers,signal:AbortSignal.timeout(1800),...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(!r.ok)throw Error('qa_rest_'+r.status);
  return r.json();
 }
 return Object.freeze({
  async languages(){const rows=await rest('smart_catalog_worker_control',{params:{id:'eq.true',select:'catalog_languages',limit:'1'}});if(!Array.isArray(rows)||rows.length!==1||!Array.isArray(rows[0]?.catalog_languages))throw Error('registry_missing');return rows[0].catalog_languages;},
  reserve:(city,key,kind)=>rest('rpc/smart_catalog_demand_reserve',{method:'POST',body:{p_city:city,p_key:key,p_kind:kind}}),
  finish:(city,key,lease,result)=>rest('rpc/smart_catalog_demand_finish',{method:'POST',body:{p_city:city,p_key:key,p_lease:lease,p_result:result}}),
  async readItems(city,ids){if(!Array.isArray(ids)||ids.length===0||ids.length>8||!ids.every(qid))throw Error('invalid_scope');return rest('smart_catalog_demand_items',{params:{city_id:'eq.'+city,qid:'in.('+ids.join(',')+')',select:'city_id,qid,city_qid,country_qid,candidate,status',limit:'8'}});}
 });
}
export async function handlePublicDemand({canonical,body,env,fetcher=fetch,research}){
 const result=status=>({ok:false,status,workingCards:[]});
 if(!demandEnabled(env))return result('disabled');
 const input=parsePublicSearch(body);if(!input)return result('invalid');
 try{
  const persistence=createDemandPersistence({env,fetcher}),languages=await persistence.languages();
  return await resolveCatalogDemand({canonical,...input,env,secret:env.SUPABASE_SECRET_KEY,languages,persistence,...(research?{research}:{})});
 }catch(_){return result('unavailable');}
}
