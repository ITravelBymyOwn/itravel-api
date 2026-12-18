import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewInput,reviewRpc} from '../api/_lib/astra-message-review.mjs';
const id='12345678-1234-1234-1234-123456789012';
const base={plan_id:id,index:0,locale:'es',version:0};
test('inbox filters and bounded pagination',()=>{
 assert.deepEqual(reviewInput({state:'pending',offset:0},'astra_inbox_read'),{state:'pending',offset:0,locale:null,plan_id:null});
 assert.throws(()=>reviewInput({state:'sent',offset:0},'astra_inbox_read'));
 assert.throws(()=>reviewInput({state:'pending',offset:-1},'astra_inbox_read'));
 assert.throws(()=>reviewInput({state:'all',offset:0,locale:'xx'},'astra_inbox_read'));
});
test('edit validates subject and body, ignores unexpected recipient',()=>{
 const row=reviewInput({...base,event:'edit',subject:'  Propuesta  ',body:'Hola, esta es una propuesta comercial.',recipient:'a@example.net'},'astra_message_review');
 assert.equal(row.subject,'Propuesta');assert.equal(row.confirmed,false);assert.equal(row.recipient,undefined);
 assert.throws(()=>reviewInput({...base,event:'edit',subject:'Asunto\r\nBcc: x',body:'Hola, esta es una propuesta comercial.'},'astra_message_review'));
});
test('approval requires explicit checkbox and saves no client supplied body',()=>{
 assert.throws(()=>reviewInput({...base,event:'approve',confirmed:false},'astra_message_review'));
 const row=reviewInput({...base,event:'approve',confirmed:true,subject:'changed',body:'changed'},'astra_message_review');
 assert.equal(row.subject,null);assert.equal(row.body,null);assert.equal(row.confirmed,true);
});
test('reject and reopen require reason',()=>{
 for(const event of ['reject','reopen']){
  assert.throws(()=>reviewInput({...base,event,note:'no'},'astra_message_review'));
  assert.equal(reviewInput({...base,event,note:'Necesita revisión.'},'astra_message_review').note,'Necesita revisión.');
 }
});
test('only supported versioned events, no dispatch',()=>{
 assert.throws(()=>reviewInput({...base,event:'send',confirmed:true},'astra_message_review'));
 assert.throws(()=>reviewInput({...base,event:'approve',version:-1,confirmed:true},'astra_message_review'));
 assert.throws(()=>reviewInput({...base,event:'approve',index:20,confirmed:true},'astra_message_review'));
});
test('RPC uses authenticated actor, not body actor',async()=>{
 const data=reviewInput({...base,event:'approve',confirmed:true,actor:'fake'},'astra_message_review');
 const result=await reviewRpc('admin','astra_message_review',data,async(path,init)=>{
  assert.equal(path,'/rpc/itbmo_astra_message_review');assert.deepEqual(JSON.parse(init.body),{p_actor:'admin',p_plan:id,p_index:0,p_locale:'es',p_version:0,p_event:'approve',p_subject:null,p_body:null,p_note:null,p_confirmed:true});return {status:'ok'};
 });assert.equal(result.status,'ok');
});
test('read history does not invoke IA or send',async()=>{
 const data=reviewInput(base,'astra_message_history');
 await reviewRpc('admin','astra_message_history',data,async(path,init)=>{assert.equal(path,'/rpc/itbmo_astra_message_history');assert.equal(JSON.parse(init.body).p_plan,id);return {status:'ok'};});
});
