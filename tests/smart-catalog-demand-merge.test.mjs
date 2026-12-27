import test from 'node:test';
import assert from 'node:assert/strict';
import {candidate,enrichCandidate,BASE_LANGUAGES,enrichResearchPayload} from '../supabase/functions/smart-catalog-worker/research.mjs';
import {prepareDemandMerge,runDemandMerge} from '../supabase/functions/smart-catalog-worker/demand-merge.mjs';
const date='2026-12-27T18:00:00Z',cityQid='Q90',countryQid='Q142';
const claim=value=>({mainsnak:{datavalue:{value}}});
function item(id='Q123'){
 return enrichCandidate(candidate({id,labels:{en:{value:'Fixture museum'}},descriptions:{en:{value:'Fixture description'}},claims:{P31:[claim({id:'Q33506'})],P131:[claim({id:cityQid})],P17:[claim({id:countryQid})],P625:[claim({latitude:48.8,longitude:2.3})]}}),{cityQid,countryQid,observedAt:date});
}
function fixtures(){
 const existing=item('Q124');existing.cardDraft.hours='reviewed example';existing.cardDraft.photo={id:'private-fixture'};
 const payload=enrichResearchPayload({status:'review',cityQid,countryQid,method:'wikidata',candidates:[existing]},{countryQid,languages:BASE_LANGUAGES});
 return {city:{id:'FR-fixture',status:'review',seed_qid:cityQid,updated_at:date,payload},row:{city_id:'FR-fixture',qid:'Q123',city_qid:cityQid,country_qid:countryQid,status:'review',updated_at:date,candidate:item()}};
}
test('adds exact provisional identity, preserves old cards and recomputes counts; no publication',()=>{
 const {city,row}=fixtures(),before=JSON.stringify(city),r=prepareDemandMerge(city,row,BASE_LANGUAGES);
 assert.equal(r.state,'added');assert.equal(r.payload.candidates.length,2);
 assert.deepEqual(r.payload.candidates[0],city.payload.candidates[0]);assert.equal(JSON.stringify(city),before);
 assert.equal(r.payload.qualitySummary.assessed,2);assert.equal(r.payload.qualitySummary.readyForPublication,0);
 assert.equal(r.payload.candidates[1].cardDraft.planningDraft.usableForLiveItinerary,false);
 assert.equal(r.payload.candidates[1].cardDraft.sourceEvidence.ingestOrigin,'explicit_public_demand');
});
test('existing exact QID is idempotent; inconsistent identity is never treated as integrated',()=>{
 const {city,row}=fixtures();city.payload.candidates=[row.candidate];
 assert.equal(prepareDemandMerge(city,row,BASE_LANGUAGES).state,'integrated');
 city.payload.candidates[0]={...row.candidate,source:'https://example.com'};
 assert.equal(prepareDemandMerge(city,row,BASE_LANGUAGES).state,'needs_review');
});
test('blocks reviewed/published/leased cities, country conflict, forged publication and full batch',()=>{
 const {city,row}=fixtures();
 assert.equal(prepareDemandMerge({...city,status:'published'},row,BASE_LANGUAGES).state,'skip');
 assert.equal(prepareDemandMerge({...city,payload:{...city.payload,approvedAt:date}},row,BASE_LANGUAGES).state,'skip');
 assert.equal(prepareDemandMerge({...city,payload:{...city.payload,languageBackfill:{state:'running',nextAttemptAt:'2099-01-01'}}},row,BASE_LANGUAGES).state,'skip');
 assert.equal(prepareDemandMerge(city,{...row,country_qid:'Q30'},BASE_LANGUAGES).state,'needs_review');
 assert.equal(prepareDemandMerge(city,{...row,candidate:{...row.candidate,publicationAuthorized:true}},BASE_LANGUAGES).state,'needs_review');
 assert.equal(prepareDemandMerge({...city,payload:{...city.payload,candidates:Array.from({length:25},(_,i)=>item('Q'+(200+i)))}},row,BASE_LANGUAGES).state,'needs_review');
});
test('new locale omitted from source triggers refresh without claiming completed translation',()=>{
 const {city,row}=fixtures(),registry=[...BASE_LANGUAGES,'ja'];city.payload.requestedLanguages=registry;city.payload.languageBackfill={state:'complete'};
 const r=prepareDemandMerge(city,row,registry);assert.equal(r.state,'added');
 assert.ok(!r.payload.requestedLanguages.includes('ja'));assert.equal(r.payload.languageBackfill,undefined);
 assert.ok(r.payload.candidates[1].cardDraft.quality.missingLanguages.includes('ja'));
});
test('compare-and-swap failure never marks integrated; retry after committed write is idempotent',async()=>{
 const {city,row}=fixtures();let marks=0,saves=0;
 const options={registry:BASE_LANGUAGES,list:async()=>[row],read:async()=>city,save:async()=>{saves++;return false;},mark:async()=>{marks++;return true;}};
 let r=await runDemandMerge(options);assert.equal(r.skipped,1);assert.equal(marks,0);
 const updated=prepareDemandMerge(city,row,BASE_LANGUAGES).payload;
 r=await runDemandMerge({...options,read:async()=>({...city,payload:updated})});assert.equal(r.integrated,1);assert.equal(saves,1);assert.equal(marks,1);
});
test('bound two sequential rows, second sees first; empty list and invalid bounds abstain',async()=>{
 let {city,row}=fixtures(),other={...row,qid:'Q125',candidate:item('Q125')},marks=[];
 const opt={registry:BASE_LANGUAGES,list:async()=>[row,other],read:async()=>city,save:async(_,p)=>{city={...city,payload:p};return true;},mark:async(r,s)=>{marks.push([r.qid,s]);return true;}};
 const res=await runDemandMerge(opt);assert.equal(res.added,2);assert.equal(res.integrated,2);assert.equal(city.payload.candidates.length,3);assert.equal(marks.length,2);
 assert.equal((await runDemandMerge({...opt,limit:3})).status,'invalid_configuration');
 assert.equal((await runDemandMerge({...opt,list:async()=>[]})).status,'idle');
});
