import test from 'node:test';
import assert from 'node:assert/strict';
import { planningInput, planningRpc, mailReadiness } from '../api/_lib/astra-contact-planning.mjs';
const key={plan_id:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',index:0,locale:'es',version:3,sequence:0};
test('queue restricts states and pagination',()=>{
 assert.deepEqual(planningInput({state:'open',offset:0},'astra_contact_queue'),{state:'open',offset:0});
 for(const b of [{state:'sent',offset:0},{state:'all',offset:-1},{state:'all',offset:1.5}])assert.throws(()=>planningInput(b,'astra_contact_queue'));
});
test('schedule only confirmed date and exact approved-version key; no recipient or transport',()=>{
 const x=planningInput({...key,due:'2026-12-20',confirmed:true,recipient:'injected@example.com',subject:'ignore'},'astra_contact_schedule');
 assert.equal(x.event,'schedule');assert.equal(x.due,'2026-12-20');assert.equal(x.recipient,undefined);
 for(const b of [{confirmed:false},{due:'2026-02-30'},{locale:'other'},{version:0},{index:20},{sequence:-1}])assert.throws(()=>planningInput({...key,due:'2026-12-20',confirmed:true,...b},'astra_contact_schedule'));
});
test('cancel requires reason and status query has no mutation fields',()=>{
 assert.throws(()=>planningInput({...key,note:'bad'},'astra_contact_cancel'));
 assert.equal(planningInput({...key,note:'  Cancelación de prueba  '},'astra_contact_cancel').note,'Cancelación de prueba');
 assert.equal(planningInput({...key},'astra_contact_status').event,'read');
});
test('RPC uses authenticated actor and server-controlled endpoint',async()=>{
 const data=planningInput({...key,due:'2026-12-20',confirmed:true},'astra_contact_schedule');
 const r=await planningRpc('authenticated-actor','astra_contact_schedule',data,(path,opts)=>({path,params:JSON.parse(opts.body)}));
 assert.equal(r.path,'/rpc/itbmo_astra_contact_plan');assert.equal(r.params.p_actor,'authenticated-actor');assert.equal(r.params.p_event,'schedule');
});
test('configuration never includes addresses or keys and never indicates delivery enabled',()=>{
 const r=mailReadiness({sender:'s@example.com',reply:'r@example.com',allowed:['a@example.com'],transport:'api',enabled:true},{OUTREACH_BREVO_INBOUND_TOKEN:'a'.repeat(24)});
 assert.deepEqual(r,{mode:'preview_no_send',sender_configured:true,reply_configured:true,transport:'api',qa_transport_configured:true,inbound_configured:true,delivery_enabled:false,inbound_enabled:false});
});
