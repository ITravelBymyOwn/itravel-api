const emailRx=/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/i;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const locales=['es','en','de','fr','pt-BR','it'];
export function permissionInput(b,action){
 const op=action.replace('astra_permission_','');
 if(!['read','record','lookup','block'].includes(op))throw Error('invalid');
 const data={op,email:null,reason:null,plan:null,index:null,locale:null,version:null,evidence:null};
 if(op!=='read'){
  const e=typeof b.email==='string'?b.email.trim().toLowerCase():'';
  if(e.length>254||!emailRx.test(e)||e.includes('..')||['itravelbymyown@gmail.com','affiliates@itravelbymyown.com'].includes(e))throw Error('invalid');
  data.email=e;
 }
 if(op==='block'){
  if(!['opt_out','invalid_address','admin_block'].includes(b.reason)||b.confirmed!==true)throw Error('invalid');
  data.reason=b.reason;
 }
 if(op==='read'||op==='record'){
  if(typeof b.plan_id!=='string'||!uuid.test(b.plan_id)||!Number.isInteger(b.index)||b.index<0||b.index>19||!locales.includes(b.locale)||!Number.isInteger(b.version)||b.version<1||b.version>1000)throw Error('invalid');
  Object.assign(data,{plan:b.plan_id,index:b.index,locale:b.locale,version:b.version});
 }
 if(op==='record'){
  if(!['explicit_request','documented_permission'].includes(b.reason)||b.confirmed!==true||typeof b.evidence!=='string'||b.evidence.trim().length<10||b.evidence.trim().length>300||/[\u0000-\u001f\u007f]/.test(b.evidence))throw Error('invalid');
  Object.assign(data,{reason:b.reason,evidence:b.evidence.trim()});
 }
 return data;
}
export function permissionRpc(actor,d,db){
 return db('/rpc/itbmo_astra_contact_permission',{method:'POST',body:JSON.stringify({p_actor:actor,p_action:d.op,p_email:d.email,p_reason:d.reason,p_plan:d.plan,p_index:d.index,p_locale:d.locale,p_version:d.version,p_evidence:d.evidence})});
}
