import {astraTriage} from './astra-triage.mjs';
import {astraContacts} from './astra-contact-store.mjs';
import {messageLocales,bestContact,composeMessage} from './astra-message-rules.mjs';
const table='/outreach_astra_message_drafts';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export function messageInput(body,action){
 if(typeof body.plan_id!=='string'||!uuid.test(body.plan_id))throw Error('invalid');
 if(action==='astra_messages_read')return {plan_id:body.plan_id};
 if(action!=='astra_message_create'||!Number.isInteger(body.index)||body.index<0||body.index>=20||!messageLocales.includes(body.locale))throw Error('invalid');
 return {plan_id:body.plan_id,index:body.index,locale:body.locale};
}
export async function astraMessages(actor,action,data,{db,ai,triage=astraTriage,contacts=astraContacts}){
 const info=await triage(actor,'astra_triage_read',{plan_id:data.plan_id},{db,ai});
 if(info.status!=='ok')return info;
 const routes=await contacts(actor,'astra_channels_read',{plan_id:data.plan_id},{db,ai});
 if(routes.status!=='ok')return routes;
 const saved=await db(table+'?select=candidate_index,source_url,locale,state,content,contact_url,contact_kind,finished_at&plan_id=eq.'+data.plan_id);
 const candidates=routes.candidates.map(c=>{
  const opportunity=info.candidates.find(x=>x.source_url===c.source_url);
  const contact=c.state==='complete'?bestContact(c.results):null;
  return {index:c.index,source_url:c.source_url,contact,eligible:!!contact&&!!opportunity?.triage,opportunity,
    drafts:saved.filter(x=>x.candidate_index===c.index&&x.source_url===c.source_url)};
 });
 if(action==='astra_messages_read')return {status:'ok',ready:info.ready&&routes.ready,current:info.current&&routes.current,candidates:candidates.map(({opportunity,...row})=>row)};
 const c=candidates.find(x=>x.index===data.index);
 if(!info.ready||!routes.ready||!info.current||!routes.current||!c?.eligible)return {status:'campaign_conflict'};
 const claimed=await db('/rpc/itbmo_astra_message_claim',{method:'POST',body:JSON.stringify({p_actor:actor,p_plan:data.plan_id,p_index:c.index,p_source:c.source_url,p_locale:data.locale,p_contact_url:c.contact.url,p_contact_kind:c.contact.kind})});
 if(claimed?.status!=='claimed')return claimed;
 let result;
 try{result=await ai(actor,'astra_message_create',{purpose:'campaign_message',locale:data.locale,evidence:[...new Set(c.opportunity.evidence_items.map(x=>x.evidence))].slice(0,3),idea:c.opportunity.triage.suggestion});}catch{result={status:'provider_error'};}
 const content=result?.status==='ok'?composeMessage(data.locale,result.suggestion):null;
 const state=content?'complete':['limit','not_configured','forbidden'].includes(result?.status)?'blocked':'uncertain';
 const updated=await db(table+'?plan_id=eq.'+data.plan_id+'&candidate_index=eq.'+data.index+'&locale=eq.'+data.locale+'&state=eq.running&select=state',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({state,content:content??{},finished_at:new Date().toISOString()})});
 return updated?.length===1?{status:'ok',state,reason:result?.status??'provider_error'}:{status:'research_in_progress'};
}
