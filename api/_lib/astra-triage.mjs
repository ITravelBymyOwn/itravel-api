import { astraResearch } from './astra-research.mjs';
import { TRIAGE_VERSION,TRIAGE_BATCH_SIZE,validateTriage,priority,mergeTriage } from './astra-triage-rules.mjs';
const table='/outreach_astra_triage_batches';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export function triageInput(body,action){
 if(typeof body.plan_id!=='string'||!uuid.test(body.plan_id))throw Error('invalid');
 if(action==='astra_triage_read')return {plan_id:body.plan_id};
 if(action!=='astra_triage_step'||!Number.isInteger(body.batch)||body.batch<0||body.batch>3)throw Error('invalid');
 return {plan_id:body.plan_id,batch:body.batch};
}
export async function astraTriage(actor,action,data,{db,ai,research=astraResearch}){
 const info=await research(actor,'astra_research_read',{plan_id:data.plan_id},{db,ai});
 if(info.status!=='ok')return info;
 const ready=info.queries.length>0&&info.queries.every(q=>['complete','no_sources'].includes(q.state));
 const candidates=info.candidates;
 const count=Math.ceil(candidates.length/TRIAGE_BATCH_SIZE);
 const batches=await db(table+'?select=batch,state,results&plan_id=eq.'+data.plan_id+'&order=batch.asc');
 if(action==='astra_triage_read'){
  const byBatch=new Map(batches.map(b=>[b.batch,b.state]));
  return {status:'ok',ready,current:info.current,batches:Array.from({length:count},(_,batch)=>({batch,state:byBatch.get(batch)??'pending'})),candidates:mergeTriage(candidates,batches)};
 }
 if(!ready||!info.current||data.batch>=count)return {status:'campaign_conflict'};
 const group=candidates.slice(data.batch*TRIAGE_BATCH_SIZE,(data.batch+1)*TRIAGE_BATCH_SIZE);
 if(!group.length)return {status:'invalid'};
 const claim=await db('/rpc/itbmo_astra_triage_claim',{method:'POST',body:JSON.stringify({p_actor:actor,p_plan:data.plan_id,p_batch:data.batch})});
 if(claim?.status!=='claimed')return claim;
 // No names, personal data, audience metrics, or private notes sent to provider. Only public evidence already cited.
 const material=group.map((c,index)=>({index,channel:c.channel,evidence:[...new Set(c.evidence_items.map(e=>e.evidence))].slice(0,3)}));
 let result;
 try{result=await ai(actor,'astra_triage_step',{purpose:'triage',market:info.market,locale:info.locale,candidates:material});}
 catch{result={status:'provider_error'};}
 const evaluated=result?.status==='ok'?validateTriage(result.suggestion,group.length):null;
 const saved=evaluated?.results.map(r=>({...r,source_url:group[r.index].source_url,priority:priority(r),version:TRIAGE_VERSION}))??[];
 const state=evaluated?'complete':['limit','not_configured','forbidden'].includes(result?.status)?'blocked':'uncertain';
 const updated=await db(table+'?plan_id=eq.'+data.plan_id+'&batch=eq.'+data.batch+'&state=eq.running&select=state',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({state,results:saved,finished_at:new Date().toISOString()})});
 return updated?.length===1?{status:'ok',state,reason:result?.status??'provider_error'}:{status:'research_in_progress'};
}
