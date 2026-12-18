import test from 'node:test';
import assert from 'node:assert/strict';
import { astraEvaluation } from '../api/_lib/astra-evaluation-store.mjs';
import { ASSESSMENT_KEYS } from '../api/_lib/astra-assessment.mjs';
const id='11111111-1111-1111-1111-111111111111';
const actor='22222222-2222-2222-2222-222222222222';
const evaluation='33333333-3333-3333-3333-333333333333';
const input={id,version:4,market:'ES',locale:'es',evidence:'Evidencia revisada sobre viajes independientes.',sources:['https://example.com/guia']};
const suggestion={...Object.fromEntries(ASSESSMENT_KEYS.map(key=>[key,{rating:2,reason:'Evidencia revisada.'}])),next_step:'Validar fuentes'};
function mocks({admin=true,version=4,merged=false,aiStatus='ok',reviewRows=[{id:evaluation}]}={}){
 const calls=[];let aiCalls=0;
 const db=async(path,opts={})=>{
   calls.push({path,opts});
   if(path.startsWith('/rpc/'))return admin;
   if(path.startsWith('/outreach_prospects?'))return [{id,version,merged_into:merged?id:null}];
   if(opts.method==='POST')return [{id:evaluation,...JSON.parse(opts.body)}];
   if(opts.method==='PATCH')return reviewRows;
   return [{id:evaluation}];
 };
 const ai=async()=>{aiCalls++;return {status:aiStatus,suggestion};};
 return {db,ai,calls,getAiCalls:()=>aiCalls};
}
test('unauthorized calls never access prospect or AI',async()=>{
 const m=mocks({admin:false});assert.equal((await astraEvaluation(actor,'astra_evaluate',input,m)).status,'forbidden');assert.equal(m.calls.length,1);assert.equal(m.getAiCalls(),0);
});
test('stale or merged prospects never access AI',async()=>{
 for(const options of [{version:5},{merged:true}]){const m=mocks(options);assert.ok(['conflict','missing'].includes((await astraEvaluation(actor,'astra_evaluate',input,m)).status));assert.equal(m.getAiCalls(),0);}
});
test('evaluation stores evidence and deterministic server score',async()=>{
 const m=mocks();const result=await astraEvaluation(actor,'astra_evaluate',input,m);assert.equal(result.status,'ok');assert.equal(result.evaluation.observed_score,67);assert.equal(result.evaluation.coverage,100);assert.equal(result.evaluation.prospect_version,4);assert.equal(result.evaluation.actor,actor);
});
test('budget rejection cannot create evaluation',async()=>{
 const m=mocks({aiStatus:'limit'});assert.equal((await astraEvaluation(actor,'astra_evaluate',input,m)).status,'limit');assert.equal(m.calls.length,2);
});
test('reviews are restricted to prospect and version and do not dispatch',async()=>{
 const m=mocks();assert.equal((await astraEvaluation(actor,'astra_evaluation_review',{id,version:4,evaluation_id:evaluation},m)).status,'ok');
 const patch=m.calls[2];assert.ok(patch.path.includes('prospect_id=eq.'+id));assert.ok(patch.path.includes('prospect_version=eq.4'));assert.ok(patch.path.includes('reviewed_at=is.null'));assert.deepEqual(Object.keys(JSON.parse(patch.opts.body)).sort(),['reviewed_at','reviewed_by']);assert.equal(m.getAiCalls(),0);
});
test('latest summaries enrich only authorized page ids and preserve unassessed rows',async()=>{
 const {withAstraSummaries}=await import('../api/_lib/astra-evaluation-store.mjs');
 const other='44444444-4444-4444-4444-444444444444';
 const rows=await withAstraSummaries([{id,version:4},{id:other,version:1}],{db:async p=>{
   assert.ok(p.includes(id)&&p.includes(other));return [{prospect_id:id,observed_score:88,coverage:90,prospect_version:4}];
 }});
 assert.equal(rows[0].astra_evaluation.observed_score,88);assert.equal(rows[1].astra_evaluation,null);
});
