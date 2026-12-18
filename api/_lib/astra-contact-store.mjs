import {astraResearch} from './astra-research.mjs';
import {contactHost} from './astra-contact-rules.mjs';
const table='/outreach_astra_contact_checks';
export function contactInput(body,action){
 if(typeof body.plan_id!=='string'||!(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i).test(body.plan_id))throw Error('invalid');
 if(action==='astra_channels_read')return {plan_id:body.plan_id};
 if(action!=='astra_channels_check'||!Number.isInteger(body.index)||body.index<0||body.index>=20)throw Error('invalid');
 return {plan_id:body.plan_id,index:body.index};
}
export async function astraContacts(actor,action,data,{db,ai,research=astraResearch}){
 const info=await research(actor,'astra_research_read',{plan_id:data.plan_id},{db,ai});
 if(info.status!=='ok')return info;
 const ready=info.queries.length>0&&info.queries.every(q=>['complete','no_sources'].includes(q.state));
 const checks=await db(table+'?select=candidate_index,source_url,state,results,finished_at&plan_id=eq.'+data.plan_id);
 if(action==='astra_channels_read'){
  const map=new Map(checks.map(x=>[x.candidate_index,x]));
  return {status:'ok',ready,current:info.current,candidates:info.candidates.map((c,index)=>{
   const stored=map.get(index);return {index,source_url:c.source_url,channel:c.channel,state:stored?.source_url===c.source_url?stored.state:c.channel==='blog'?'pending':'profile_only',results:stored?.source_url===c.source_url?stored.results:[],finished_at:stored?.source_url===c.source_url?stored.finished_at:null};
  })};
 }
 const candidate=info.candidates[data.index];
 if(!ready||!info.current||!candidate)return {status:'campaign_conflict'};
 const host=contactHost(candidate.source_url);
 if(candidate.channel!=='blog'||!host)return {status:'invalid'};
 const claim=await db('/rpc/itbmo_astra_contact_claim',{method:'POST',body:JSON.stringify({p_actor:actor,p_plan:data.plan_id,p_index:data.index,p_source:candidate.source_url})});
 if(claim?.status!=='claimed')return claim;
 let result;
 try{result=await ai(actor,'astra_channels_check',{purpose:'contact_exact',host});}catch{result={status:'provider_error'};}
 const state=result?.status==='ok'?'complete':result?.status==='no_sources'?'no_sources':['limit','not_configured','forbidden'].includes(result?.status)?'blocked':'uncertain';
 const updated=await db(table+'?plan_id=eq.'+data.plan_id+'&candidate_index=eq.'+data.index+'&state=eq.running&select=state',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({state,results:state==='complete'?result.rows:[],finished_at:new Date().toISOString()})});
 return updated?.length===1?{status:'ok',state,reason:result?.status??'provider_error'}:{status:'research_in_progress'};
}
