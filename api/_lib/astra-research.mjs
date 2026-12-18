import { discoveryInput, candidateIdentity } from './astra-discovery.mjs';
import { astraDiscovery } from './astra-discovery-store.mjs';
import { requireMarket } from './astra-policy.mjs';

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const table='/outreach_astra_research_steps';
export function researchInput(body,action){
 if(typeof body.plan_id!=='string'||!uuid.test(body.plan_id))throw Error('invalid');
 if(action==='astra_research_read')return {plan_id:body.plan_id};
 if(action!=='astra_research_step'||!Number.isInteger(body.step)||body.step<0||body.step>3)throw Error('invalid');
 return {plan_id:body.plan_id,step:body.step};
}
export function consolidateResearch(steps){
 const found=new Map();
 for(const step of steps){
   if(!['complete','no_sources'].includes(step.state))continue;
   for(const candidate of step.run?.rows??[]){
     const key=candidateIdentity(candidate.source_url);
     if(!key)continue;
     const evidence={query:step.run.query,source_url:candidate.source_url,source_title:candidate.source_title,evidence:candidate.evidence};
     if(found.has(key)){found.get(key).evidence_items.push(evidence);continue;}
     found.set(key,{...candidate,evidence_items:[evidence],next_step:'verify_source_and_audience'});
   }
 }
 return [...found.values()].sort((a,b)=>b.evidence_items.length-a.evidence_items.length||a.name.localeCompare(b.name,'es'));
}
export async function astraResearch(actor,action,data,{db,ai,discover=astraDiscovery}){
 if(await db('/rpc/itbmo_accounting_admin',{method:'POST',body:JSON.stringify({p_profile:actor})})!==true)return {status:'forbidden'};
 const plan=(await db('/outreach_astra_campaign_plans?select=id,campaign_id,market,locale,brief_revision,strategy,campaign:outreach_campaigns(id,name,state,astra_market,astra_locale,astra_brief_revision)&id=eq.'+data.plan_id+'&limit=1'))?.[0];
 if(!plan||!Array.isArray(plan.strategy?.queries)||plan.strategy.queries.length>4)return {status:'missing'};
 const campaign=plan.campaign;
 requireMarket(plan.market);
 const queries=plan.strategy.queries.map(q=>{try{return discoveryInput({query:q,market:plan.market,language:plan.locale,channel:'all'}).query;}catch{return null;}});
 const fresh=(await db('/outreach_astra_campaign_plans?select=id&campaign_id=eq.'+plan.campaign_id+'&brief_revision=eq.'+plan.brief_revision+'&order=created_at.desc,id.desc&limit=1'))?.[0]?.id===plan.id;
 const current=!!campaign&&!['closed','paused'].includes(campaign.state)&&campaign.astra_brief_revision===plan.brief_revision&&campaign.astra_market===plan.market&&campaign.astra_locale===plan.locale&&fresh;
 if(action==='astra_research_read'){
   const steps=await db(table+'?select=step,state,started_at,finished_at,run:outreach_astra_discovery_runs(query,rows)&plan_id=eq.'+plan.id+'&order=step.asc');
   const byStep=new Map(steps.map(s=>[s.step,s]));
   return {status:'ok',current,market:plan.market,locale:plan.locale,queries:queries.map((query,step)=>({step,query,state:query?byStep.get(step)?.state??'pending':'invalid'})),candidates:consolidateResearch(steps)};
 }
 if(!current)return {status:'campaign_conflict'};
 const query=queries[data.step];
 if(!query)return {status:'invalid'};
 const claim=await db('/rpc/itbmo_astra_research_claim',{method:'POST',body:JSON.stringify({p_actor:actor,p_plan:plan.id,p_step:data.step})});
 if(claim?.status!=='claimed')return claim;
 // Only public query and target are passed to the existing single-web-call pipeline.
 let result;
 try {result=await discover(actor,'astra_discover_web',{...discoveryInput({query,market:plan.market,language:plan.locale,channel:'all'}),campaign_id:plan.campaign_id},{db,ai});}
 catch {result={status:'provider_error'};}
 const saved=['ok','no_sources'].includes(result?.status)&&result.history_id;
 const state=saved?(result.status==='ok'?'complete':'no_sources'):['limit','not_configured','campaign_conflict','forbidden'].includes(result?.status)?'blocked':'uncertain';
 const updated=await db(table+'?plan_id=eq.'+plan.id+'&step=eq.'+data.step+'&state=eq.running&select=state',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({state,run_id:saved?result.history_id:null,finished_at:new Date().toISOString()})});
 return updated?.length===1?{status:'ok',state,reason:result?.status??'provider_error'}:{status:'research_in_progress'};
}
