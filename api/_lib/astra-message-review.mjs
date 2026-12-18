import {messageLocales} from './astra-message-rules.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const states=['pending','approved','rejected','historical','all'];
const events=['edit','approve','reject','reopen'];
const validId=x=>typeof x==='string'&&uuid.test(x);
const text=(x,min,max)=>typeof x==='string'&&x.trim().length>=min&&x.trim().length<=max&&!/\u0000/.test(x)?x.trim():null;
export function reviewInput(b,action){
 if(action==='astra_inbox_read'){
  if(!states.includes(b.state)||!Number.isInteger(b.offset)||b.offset<0||b.offset>100000||(b.locale&&!messageLocales.includes(b.locale))||(b.plan_id&&!validId(b.plan_id)))throw Error('invalid');
  return {state:b.state,offset:b.offset,locale:b.locale||null,plan_id:b.plan_id||null};
 }
 if(!validId(b.plan_id)||!Number.isInteger(b.index)||b.index<0||b.index>19||!messageLocales.includes(b.locale))throw Error('invalid');
 const key={plan_id:b.plan_id,index:b.index,locale:b.locale};
 if(action==='astra_message_history')return key;
 if(action!=='astra_message_review'||!Number.isInteger(b.version)||b.version<0||b.version>999||!events.includes(b.event))throw Error('invalid');
 const data={...key,version:b.version,event:b.event,subject:null,body:null,note:null,confirmed:false};
 if(b.event==='edit'){
  data.subject=text(b.subject,3,160);data.body=text(b.body,20,2000);
  if(!data.subject||!data.body||/[\r\n]/.test(data.subject))throw Error('invalid');
 }else if(b.event==='approve'){
  if(b.confirmed!==true)throw Error('invalid');data.confirmed=true;
 }else{
  data.note=text(b.note,5,300);if(!data.note)throw Error('invalid');
 }
 return data;
}
export async function reviewRpc(actor,action,data,db){
 const params={p_actor:actor,p_plan:data.plan_id};
 let rpc;
 if(action==='astra_inbox_read'){rpc='inbox';Object.assign(params,{p_state:data.state,p_locale:data.locale,p_offset:data.offset});}
 else{
  Object.assign(params,{p_index:data.index,p_locale:data.locale});
  if(action==='astra_message_history')rpc='history';
  else if(action==='astra_message_review'){rpc='review';Object.assign(params,{p_version:data.version,p_event:data.event,p_subject:data.subject,p_body:data.body,p_note:data.note,p_confirmed:data.confirmed});}
  else throw Error('invalid');
 }
 return db('/rpc/itbmo_astra_message_'+rpc,{method:'POST',body:JSON.stringify(params)});
}
