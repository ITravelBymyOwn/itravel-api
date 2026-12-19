import {messageLocales} from './astra-message-rules.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export function planningInput(b,action){
 if(action==='astra_contact_queue') {
  if(!['open','all'].includes(b.state)||!Number.isInteger(b.offset)||b.offset<0||b.offset>100000)throw Error('invalid');
  return {state:b.state,offset:b.offset};
 }
 if(typeof b.plan_id!=='string'||!uuid.test(b.plan_id)||!Number.isInteger(b.index)||b.index<0||b.index>19||!messageLocales.includes(b.locale)||!Number.isInteger(b.version)||b.version<1||b.version>1000)throw Error('invalid');
 const key={plan_id:b.plan_id,index:b.index,locale:b.locale,version:b.version,sequence:null};
 if(action==='astra_contact_status')return {...key,event:'read',due:null,note:null};
 if(!Number.isInteger(b.sequence)||b.sequence<0||b.sequence>999)throw Error('invalid');key.sequence=b.sequence;
 if(action==='astra_contact_schedule'){
  if(b.confirmed!==true||typeof b.due!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(b.due)||!Number.isFinite(Date.parse(b.due))||new Date(b.due).toISOString().slice(0,10)!==b.due)throw Error('invalid');
  return {...key,event:'schedule',due:b.due,note:null};
 }
 if(action==='astra_contact_cancel'){
  const note=typeof b.note==='string'?b.note.trim():'';
  if(note.length<5||note.length>300||note.includes('\u0000'))throw Error('invalid');
  return {...key,event:'cancel',due:null,note};
 }
 throw Error('invalid');
}
export function planningRpc(actor,action,d,db){
 const read=action==='astra_contact_queue';
 const params=read?{p_actor:actor,p_state:d.state,p_offset:d.offset}:{p_actor:actor,p_plan:d.plan_id,p_index:d.index,p_locale:d.locale,p_version:d.version,p_sequence:d.sequence,p_event:d.event,p_due:d.due,p_note:d.note};
 return db('/rpc/itbmo_astra_contact_'+(read?'queue':'plan'),{method:'POST',body:JSON.stringify(params)});
}
export function mailReadiness(config,env){
 return {mode:'preview_no_send',sender_configured:!!config.sender,reply_configured:!!config.reply,transport:config.transport==='smtp'?'smtp':config.transport==='api'?'api':'invalid',qa_transport_configured:!!config.enabled,inbound_configured:typeof env.OUTREACH_BREVO_INBOUND_TOKEN==='string'&&env.OUTREACH_BREVO_INBOUND_TOKEN.trim().length>=24,delivery_enabled:false,inbound_enabled:false};
}
