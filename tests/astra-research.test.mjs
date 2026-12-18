import test from 'node:test';
import assert from 'node:assert/strict';
import { astraResearch, consolidateResearch, researchInput } from '../api/_lib/astra-research.mjs';
const plan_id='12345678-1111-2222-3333-123456789abc';
const campaign_id='12345678-1111-2222-3333-123456789def';
const run_id='12345678-1111-2222-3333-123456789aaa';
const actor='12345678-1111-2222-3333-123456789ace';
const plan={id:plan_id,campaign_id,market:'ES',locale:'es',brief_revision:1,strategy:{queries:['blogs viajes por libre','rutas por libre']},campaign:{state:'active',astra_market:'ES',astra_locale:'es',astra_brief_revision:1}};
function mock({claim='claimed',fresh=true,record=plan,admin=true,steps=[]}={}){
 const calls=[];
 const db=async(path,o)=>{calls.push([path,o]);if(path.includes('accounting_admin'))return admin;if(path.includes('research_claim'))return {status:claim};if(path.includes('campaign_plans?select=id&'))return fresh?[{id:plan_id}]:[];if(path.includes('campaign_plans?select'))return [record];if(o?.method==='PATCH')return [{state:JSON.parse(o.body).state}];if(path.includes('research_steps'))return steps;throw Error(path);};
 return {db,calls};
}
test('client cannot inject a query or out-of-range step',()=>{assert.deepEqual(researchInput({plan_id,step:2,query:'untrusted'},'astra_research_step'),{plan_id,step:2});assert.throws(()=>researchInput({plan_id,step:4},'astra_research_step'));});
test('nonadmin and stale plans cannot spend',async()=>{for(const setup of [{admin:false},{fresh:false},{record:{...plan,campaign:{...plan.campaign,state:'paused'}}}]){const {db}=mock(setup);const result=await astraResearch(actor,'astra_research_step',{plan_id,step:0},{db,discover:()=>assert.fail('must not call IA')});assert.ok(['forbidden','campaign_conflict'].includes(result.status));}});
test('duplicate claim does not call discovery',async()=>{const {db}=mock({claim:'already_processed'});const result=await astraResearch(actor,'astra_research_step',{plan_id,step:0},{db,discover:()=>assert.fail('duplicate')});assert.equal(result.status,'already_processed');});
test('uses stored campaign query and finishes only with durable result',async()=>{const {db,calls}=mock();const result=await astraResearch(actor,'astra_research_step',{plan_id,step:1,query:'evil'},{db,discover:async(a,b,data)=>{assert.equal(data.query,'rutas por libre');assert.equal(data.campaign_id,campaign_id);return {status:'ok',history_id:run_id};}});assert.equal(result.state,'complete');assert.equal(JSON.parse(calls.at(-1)[1].body).run_id,run_id);});
test('provider failure or missing saved id becomes uncertain; safe budget refusal blocked',async()=>{for(const [result,state] of [[{status:'ok'},'uncertain'],[{status:'provider_error'},'uncertain'],[{status:'limit'},'blocked'],[{status:'no_sources',history_id:run_id},'no_sources']]){const {db}=mock();assert.equal((await astraResearch(actor,'astra_research_step',{plan_id,step:0},{db,discover:async()=>result})).state,state);}});
test('consolidates domains and keeps separate source evidence; no inferred audience',()=>{const steps=[{state:'complete',run:{query:'one',rows:[{name:'Blog',source_url:'https://example.com/',evidence:'source one'}]}},{state:'complete',run:{query:'two',rows:[{name:'Blog',source_url:'https://www.example.com/about',evidence:'source two'}]}}];const rows=consolidateResearch(steps);assert.equal(rows.length,1);assert.equal(rows[0].evidence_items.length,2);assert.equal(rows[0].next_step,'verify_source_and_audience');assert.equal(rows[0].audience,undefined);});
test('read restores pending state and never spends',async()=>{const {db}=mock({steps:[{step:0,state:'complete',run:{query:'one',rows:[]}}]});const result=await astraResearch(actor,'astra_research_read',{plan_id},{db,discover:()=>assert.fail('history must be free')});assert.deepEqual(result.queries.map(q=>q.state),['complete','pending']);});
