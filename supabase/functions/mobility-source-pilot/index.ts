import {BINDINGS,robotsUrl,allowedUrl,reviewedRobots,eligibleHistory,extractOfficial,routeMentionPlan} from './pilot.mjs';
const QA='https://gpfoqnnznncqisunmrlc.supabase.co';
const output=(status:number,value:unknown)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
function fixedEqual(a:string,b:string){if(a.length!==64||b.length!==64)return false;let d=0;for(let i=0;i<64;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
async function getBounded(url:string,max:number,kind:'html'|'text',binding:any){
 if(!allowedUrl(url,binding))throw Error('unapproved_source');
 const res=await fetch(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(10000),headers:{'User-Agent':'ITBMO-catalog-pilot/1.0 (admin@itravelbymyown.com)','Accept':kind==='html'?'text/html':'text/plain'}});
 if(!res.ok)throw Error('source_http_'+res.status);
 const type=res.headers.get('content-type')||'';
 if(kind==='html'?!/text\/html|application\/xhtml\+xml/i.test(type):!/text\/plain/i.test(type))throw Error('invalid_content_type');
 if(Number(res.headers.get('content-length'))>max||!res.body)throw Error('oversize_or_empty');
 const reader=res.body.getReader(),decoder=new TextDecoder();let bytes=0,text='';
 try{while(true){const next=await reader.read();if(next.done)break;bytes+=next.value.byteLength;if(bytes>max){await reader.cancel();throw Error('oversize');}text+=decoder.decode(next.value,{stream:true});}text+=decoder.decode();}finally{reader.releaseLock();}
 return text;
}
Deno.serve(async(req:Request)=>{
 if(req.method!=='POST')return output(405,{ok:false});
 if((Deno.env.get('SUPABASE_URL')||'').replace(/\/$/,'')!==QA)return output(403,{ok:false});
 const token=(req.headers.get('authorization')||'').replace(/^Bearer /,'');
 if(!/^[a-f0-9-]{72}$/.test(token))return output(401,{ok:false});
 const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');if(!key)return output(503,{ok:false});
 const rest=async(path:string,params:Record<string,string>,init:RequestInit={})=>{
  const r=await fetch(QA+'/rest/v1/'+path+'?'+new URLSearchParams(params),{...init,headers:{apikey:key,Authorization:'Bearer '+key,...init.headers},signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('rest_'+r.status);return r.status===204?null:r.json();
 };
 try{
  const cfg=await rest('smart_catalog_worker_control',{select:'token_hash',id:'eq.true'});
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),x=>x.toString(16).padStart(2,'0')).join('');
  if(cfg?.length!==1||!fixedEqual(cfg[0].token_hash||'',digest))return output(401,{ok:false});
  const table='mobility_source_observation',day=new Date().toISOString().slice(0,10);
  // One upstream source per invocation, shared between both stop tasks. The
  // unique observation key is an atomic per-day reservation; no duplicate fetch.
  // Derive candidates from the latest unexpired observation of an active
  // corridor. Do not write to the reviewed catalog or pretend source links are canonical stops.
  const scopes={city_id:'eq.IS-reykjavik',excursion_id:'eq.reykjanes',stop_id:'eq.@circuit'};
  const scope=await rest('mobility_research_queue',{...scopes,task_kind:'eq.corridor_definition',active:'eq.true',status:'in.(pending,in_review)',select:'status',limit:'1'});
  const recent=scope?.length===1?await rest(table,{...scopes,adapter:'eq.official_structured_v1',select:'city_id,excursion_id,stop_id,source_url,state,valid_until,observed_day,evidence',order:'observed_day.desc',limit:'1'}):[];
  const plan=routeMentionPlan(recent?.[0]);
  const discovered=plan.filter(x=>x.state==='pending_place_research').slice(0,12).map(x=>x.binding);
  for(const binding of [...BINDINGS,...discovered]){
   const filters={city_id:'eq.'+binding.cityId,excursion_id:'eq.'+binding.excursionId,stop_id:'eq.'+binding.stopId};
   if(binding.kind!=='discovered_stop'){
    const taskFilters=binding.kind==='route_service'?{...filters,stop_id:'eq.@circuit'}:filters;
    const tasks=await rest('mobility_research_queue',{...taskFilters,select:'task_kind,status,source_hint',active:'eq.true',task_kind:binding.kind==='corridor_definition'?'eq.corridor_definition':binding.kind==='route_service'?'eq.route_services':'in.(public_anchor,access_source)',status:'in.(pending,in_review)'});
    if(!Array.isArray(tasks)||!tasks.some(t=>t.source_hint===binding.hint||t.source_hint===binding.url))continue;
   }
   const obs={...filters,adapter:'eq.official_structured_v1'};
   const old=await rest(table,{...obs,select:'state,observed_day,valid_until',order:'observed_day.desc',limit:'3'});
   if(!eligibleHistory(old,day,Date.now()))continue;
   const reserved=await rest(table,{}, {method:'POST',headers:{'Content-Type':'application/json',Prefer:'resolution=ignore-duplicates,return=representation'},body:JSON.stringify({city_id:binding.cityId,excursion_id:binding.excursionId,stop_id:binding.stopId,adapter:'official_structured_v1',observed_day:day,source_url:binding.url,state:'running'})});
   if(reserved?.length!==1)return output(200,{ok:true,state:'already_reserved'});
   let evidence:any,state='needs_review';
   try{
    const robots=await getBounded(robotsUrl(binding),50000,'text',binding),rule=reviewedRobots(robots,new URL(binding.url).pathname);
    if(!rule.allowed)evidence={reason:'robots_not_confirmed',publicationAuthorized:false};
    else{if(rule.delayMs)await new Promise(r=>setTimeout(r,rule.delayMs));const html=await getBounded(binding.url,1000000,'html',binding);evidence=extractOfficial(html,binding,new Date().toISOString());state=evidence.state==='candidate'?'candidate':'needs_review';}
   }catch(e){state='retry';evidence={reason:e instanceof Error&&/^source_http_[0-9]{3}$/.test(e.message)?e.message:'source_unavailable',publicationAuthorized:false};}
   if(binding.kind==='discovered_stop')evidence={...evidence,discovery:{parentSource:binding.parentSource,parentObservedDay:binding.parentObservedDay,articleLabel:binding.articleLabel,canonicalStopAuthorized:false}};
   const at=new Date(),expiry=state==='candidate'?new Date(at.getTime()+7*86400000).toISOString():null;
   const saved=await rest(table,{...obs,observed_day:'eq.'+day,state:'eq.running'},{method:'PATCH',headers:{'Content-Type':'application/json',Prefer:'return=representation'},body:JSON.stringify({state,evidence,checked_at:at.toISOString(),valid_until:expiry})});
   if(saved?.length!==1)return output(409,{ok:false,reason:'reservation_changed'});
   // Individual tasks are moved to review only if relevant candidate fields exist.
   if(state==='candidate'&&binding.kind!=='discovered_stop'){
    const kinds=[];if(evidence.fields.routeDefinitionCandidate)kinds.push('corridor_definition');if(evidence.fields.placeCoordinatesCandidate)kinds.push('public_anchor');
    if(evidence.fields.weeklyHoursCandidate||evidence.fields.seasonalHoursCandidate)kinds.push('access_source');
    if(binding.kind==='route_service'&&evidence.fields.routeServiceEvidenceCandidate)await rest('mobility_research_queue',{...filters,stop_id:'eq.@circuit',active:'eq.true',status:'eq.pending',task_kind:'eq.route_services'},{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:'in_review',updated_at:at.toISOString()})});
    if(kinds.length)await rest('mobility_research_queue',{...filters,active:'eq.true',status:'eq.pending',task_kind:'in.('+kinds.join(',')+')'},{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:'in_review',updated_at:at.toISOString()})});
   }
   return output(200,{ok:true,state,stopId:binding.stopId,reason:evidence.reason,publication:'not_published'});
  }
  return output(200,{ok:true,state:'no_bound_work',discovered:discovered.length,existingMentions:plan.filter(x=>x.state==='existing_stop_hint').length,areaMentions:plan.filter(x=>x.state==='area_or_unclassified_review').length});
 }catch{return output(422,{ok:false,reason:'pilot_failed'});}
});
