import test from 'node:test';
import assert from 'node:assert/strict';
import {campaignBrief,campaignInput,astraCampaign} from '../api/_lib/astra-campaign-store.mjs';
const id='11111111-1111-1111-1111-111111111111',actor='22222222-2222-2222-2222-222222222222';
const body={id,version:4,market:'ES',language:'es',goal:'Blogs de viajes independientes',name:'QA campaña'};
const plan={summary:'Hipótesis',partner_types:['Blogs'],queries:['viajar por libre'],opportunity:'Guía',next_step:'Verificar'};
function mocks({admin=true,campaign={id,version:4,state:'draft',market:'ES',locale:'es',goal:body.goal,brief_revision:1},aiStatus='ok',rpcStatus='ok'}={}){
  const calls=[];let aiCalls=0;
  const db=async(path,options={})=>{calls.push({path,options});
    if(path==='/rpc/itbmo_accounting_admin')return admin;
    if(path==='/rpc/itbmo_astra_campaign')return {status:rpcStatus,id,version:5};
    if(path.startsWith('/outreach_campaigns?'))return campaign?[campaign]:[];
    return [{id,brief_revision:1,strategy:plan}];
  };
  const ai=async(a,action,data)=>{aiCalls++;assert.equal(a,actor);assert.equal(action,'astra_plan');assert.equal(data.evidence,body.goal);return {status:aiStatus,suggestion:plan};};
  return {calls,db,ai,aiCalls:()=>aiCalls};
}
test('brief is structured, limited to six languages and eligible markets',()=>{
  assert.deepEqual(campaignBrief(body),{market:'ES',locale:'es',goal:body.goal});
  for(const bad of [{market:'NI'},{language:'other'},{goal:''},{goal:'x'.repeat(241)}])assert.throws(()=>campaignBrief({...body,...bad}));
  assert.throws(()=>campaignInput({...body,id:'bad'},'astra_campaign_read'));
});
test('creation uses atomic server RPC and cannot smuggle plan, state or actor',async()=>{
  const m=mocks({rpcStatus:'saved'});const data=campaignInput({...body,state:'active',strategy:plan,actor:'fake'},'campaign_add');
  assert.equal((await astraCampaign(actor,'campaign_add',data,m)).status,'saved');
  const payload=JSON.parse(m.calls[1].options.body);assert.equal(payload.p_actor,actor);assert.equal(payload.p_action,'add');assert.deepEqual(Object.keys(payload.p_data).sort(),['goal','locale','market','name']);assert.equal(m.aiCalls(),0);
});
test('non-admin never reads, writes or spends',async()=>{
  for(const action of ['campaign_add','astra_campaign_configure','astra_campaign_read','astra_campaign_plan']){
    const m=mocks({admin:false});assert.equal((await astraCampaign(actor,action,body,m)).status,'forbidden');assert.equal(m.calls.length,1);assert.equal(m.aiCalls(),0);
  }
});
test('read returns existing snapshot history without calling AI',async()=>{
  const m=mocks();const result=await astraCampaign(actor,'astra_campaign_read',{id},m);
  assert.equal(result.status,'ok');assert.equal(result.rows.length,1);assert.equal(m.aiCalls(),0);assert.ok(m.calls[2].path.includes('campaign_id=eq.'+id));
});
test('legacy, closed or stale campaign cannot spend AI',async()=>{
  for(const override of [{brief_revision:null},{state:'closed'},{version:5}]){
    const m=mocks({campaign:{id,version:4,state:'draft',market:'ES',locale:'es',goal:body.goal,brief_revision:1,...override}});
    const res=await astraCampaign(actor,'astra_campaign_plan',{id,version:4},m);assert.ok(['brief_required','conflict'].includes(res.status));assert.equal(m.aiCalls(),0);
  }
});
test('successful AI is saved by RPC with version check, never with client-supplied strategy',async()=>{
  const m=mocks();const res=await astraCampaign(actor,'astra_campaign_plan',{id,version:4,strategy:{bogus:true}},m);assert.equal(res.status,'ok');
  const payload=JSON.parse(m.calls[2].options.body);assert.equal(payload.p_action,'plan_save');assert.deepEqual(payload.p_data,{id,version:4,strategy:plan});
});
test('budget or provider error cannot save a plan; sql race returns conflict',async()=>{
  const m=mocks({aiStatus:'limit'});assert.equal((await astraCampaign(actor,'astra_campaign_plan',{id,version:4},m)).status,'limit');assert.equal(m.calls.length,2);
  const r=mocks({rpcStatus:'conflict'});assert.equal((await astraCampaign(actor,'astra_campaign_plan',{id,version:4},r)).status,'conflict');
});
