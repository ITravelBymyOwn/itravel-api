import test from 'node:test';
import assert from 'node:assert/strict';
import { discoveryRunInput, astraDiscovery } from '../api/_lib/astra-discovery-store.mjs';
const actor='12345678-1111-2222-3333-123456789abc';
const body={query:'viajes por libre',market:'ES',language:'es',channel:'blog'};
const campaign='12345678-1111-2222-3333-123456789def';
const valid=discoveryRunInput(body,'astra_discover_web');
test('rejects malformed campaign, preserves public brief only',()=>{
 assert.throws(()=>discoveryRunInput({...body,campaign_id:'arbitrary'},'astra_discover_web'));
 assert.equal(discoveryRunInput({...body,token:'secret'},'astra_discover_web').token,undefined);
});
test('non-admin cannot read history or use AI',async()=>{
 const db=async()=>false,ai=()=>assert.fail('AI invoked without access');
 assert.equal((await astraDiscovery(actor,'astra_discovery_history',{}, {db,ai})).status,'forbidden');
 assert.equal((await astraDiscovery(actor,'astra_discover_web',valid,{db,ai})).status,'forbidden');
});
test('history read never invokes AI and excludes restricted markets',async()=>{
 const db=async path=>path.includes('/rpc/')?true:[{market:'ES'},{market:'KP'}];
 const result=await astraDiscovery(actor,'astra_discovery_history',{}, {db,ai:()=>assert.fail('extra spend')});
 assert.deepEqual(result.runs,[{market:'ES'}]);
});
test('campaign context mismatch blocks spend',async()=>{
 const db=async path=>path.includes('/rpc/')?true:[{state:'active',astra_market:'DE',astra_locale:'de'}];
 const result=await astraDiscovery(actor,'astra_discover_web',{...valid,campaign_id:campaign},{db,ai:()=>assert.fail('wrong context')});
 assert.equal(result.status,'campaign_conflict');
});
test('persist cited result without internal campaign ID sent to AI',async()=>{
 let saved;
 const db=async(path,options)=>{if(path.includes('/rpc/'))return true;if(path.startsWith('/outreach_campaigns'))return [{state:'active',astra_market:'ES',astra_locale:'es'}];saved=JSON.parse(options.body);return [{id:'run'}];};
 const rows=[{name:'Blog',source_url:'https://example.com/'}];
 const result=await astraDiscovery(actor,'astra_discover_web',{...valid,campaign_id:campaign},{db,ai:async(a,b,d)=>{assert.equal(d.campaign_id,undefined);return {status:'ok',rows};}});
 assert.equal(saved.campaign_id,campaign);assert.deepEqual(saved.rows,rows);assert.equal(result.history_saved,true);
});
test('failed history write preserves result and reports failure; provider failure not stored',async()=>{
 let writes=0;
 const db=async path=>{if(path.includes('/rpc/'))return true;writes++;throw Error('fail');};
 const result=await astraDiscovery(actor,'astra_discover_web',valid,{db,ai:async()=>({status:'no_sources',rows:[]})});
 assert.equal(result.history_saved,false);assert.equal(writes,1);
 await astraDiscovery(actor,'astra_discover_web',valid,{db,ai:async()=>({status:'limit'})});
 assert.equal(writes,1);
});
