import test from 'node:test';
import assert from 'node:assert/strict';
import {rehearsalInput,rehearsalRpc} from '../api/_lib/astra-dispatch-rehearsal.mjs';
const key={plan_id:'01234567-1234-1234-1234-0123456789ab',index:0,locale:'es',version:1};
test('explicit rehearsal confirmation and exact version',()=>{
 assert.throws(()=>rehearsalInput(key,'astra_dispatch_rehearse'));
 assert.throws(()=>rehearsalInput({...key,version:0},'astra_dispatch_status'));
 assert.throws(()=>rehearsalInput({...key,locale:'xx'},'astra_dispatch_status'));
 assert.equal(rehearsalInput({...key,confirmed:true},'astra_dispatch_rehearse').op,'rehearse');
});
test('server market, rejects restricted and ambiguous territory',async()=>{
 const d=rehearsalInput({...key,confirmed:true,market:'US',recipient:'other@example.com'},'astra_dispatch_rehearse');
 for(const market of ['UA','KP','XX']){
  let calls=0;
  assert.equal((await rehearsalRpc('actor',d,async()=>{calls++;return [{market}];})).status,'market_blocked');
  assert.equal(calls,1);
 }
 const calls=[];
 const result=await rehearsalRpc('actor',d,async(path,options)=>{calls.push([path,options]);return options?{status:'ok',state:'simulated',external_send_enabled:false}:[{market:'CR'}];});
 assert.equal(result.state,'simulated');
 assert.deepEqual(JSON.parse(calls[1][1].body),{p_actor:'actor',p_action:'rehearse',p_plan:key.plan_id,p_index:0,p_locale:'es',p_version:1,p_market:'CR'});
 assert.equal(calls.length,2);
});
