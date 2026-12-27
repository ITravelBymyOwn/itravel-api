import test from 'node:test';
import assert from 'node:assert/strict';
import {demandQuery,researchDemand,mergeDemandCandidate} from '../scripts/smart-catalog-demand-research.mjs';
const u=x=>({value:'http://www.wikidata.org/entity/'+x});
const response=value=>({ok:true,json:async()=>value});
const row=(city,country,item)=>({city:u(city),country:u(country),item:u(item)});
test('query is bounded, validates country and escapes names',()=>{
 assert.match(demandQuery('Oxford','GB','The "Story" Museum'),/LIMIT 20/);
 assert.throws(()=>demandQuery('Oxford','GB;'));
 assert.throws(()=>demandQuery('','GB'));
});
test('ambiguous city never requests entities or emits cards',async()=>{
 let calls=0;
 const r=await researchDemand({city:'Springfield',country:'US'},{fetcher:async()=>{calls++;return response({results:{bindings:[row('Q1','Q2','Q3'),row('Q4','Q2','Q5')]}})}});
 assert.equal(r.status,'unresolved');assert.equal(calls,1);assert.deepEqual(r.cards,[]);
});
test('merge preserves approved payload and rejects conflicting identity',()=>{
 const candidate={qid:'Q3',source:'https://www.wikidata.org/wiki/Q3',cardDraft:{planningDraft:{identity:{cityQid:'Q1',countryQid:'Q2',locationStatus:'source_supported'}}}};
 const row={qid:'Q3',city_qid:'Q1',country_qid:'Q2',candidate};
 const payload={status:'review',cityQid:'Q1',countryQid:'Q2',candidates:[]};
 assert.equal(mergeDemandCandidate(payload,row).status,'added');
 assert.equal(mergeDemandCandidate({...payload,status:'published'},row).status,'needs_review');
 assert.equal(mergeDemandCandidate({...payload,countryQid:'Q4'},row).status,'needs_review');
 assert.equal(mergeDemandCandidate({...payload,candidates:[candidate]},row).status,'integrated');
 assert.equal(mergeDemandCandidate(payload,row,0).status,'needs_review');
});

const claim=value=>({mainsnak:{datavalue:{value}}});
const fixture=(id,country='Q2',city='Q1')=>({id,labels:{en:{value:'Fixture museum'}},descriptions:{en:{value:'Museum test fixture'}},claims:{P31:[claim({id:'Q33506'})],P131:[claim({id:city})],P17:[claim({id:country})],P625:[claim({latitude:1,longitude:2,globe:'http://www.wikidata.org/entity/Q2'})]}});
test('exact public source result stays provisional and rejects mismatched QID, country and city',async()=>{
 let calls=0;
 const r=await researchDemand({city:'Fixture',country:'GB',place:'Fixture museum'},{fetcher:async()=>++calls===1?response({results:{bindings:['Q3','Q4','Q5','Q6'].map(id=>row('Q1','Q2',id))}}):response({entities:{Q3:fixture('Q3'),Q4:fixture('Q9'),Q5:fixture('Q5','Q8'),Q6:fixture('Q6','Q2','Q7')}})});
 assert.equal(calls,2);assert.equal(r.status,'research_ready');assert.deepEqual(r.cards.map(c=>c.id),['Q3']);
 assert.equal(r.cards[0].status,'provisional');assert.equal(r.cards[0].photo,undefined);assert.equal(r.cards[0].hours,undefined);
 assert.equal(r.candidates[0].cardDraft.quality.readyForPublication,false);
});
test('no candidates uses only one request and 429 does not retry',async()=>{
 let calls=0;const r=await researchDemand({city:'Fixture',country:'GB'},{fetcher:async()=>{calls++;return response({results:{bindings:[{city:u('Q1'),country:u('Q2')}]}})}});
 assert.equal(r.status,'no_candidates');assert.equal(calls,1);
 calls=0;await assert.rejects(researchDemand({city:'Fixture',country:'GB'},{fetcher:async()=>{calls++;return {ok:false,status:429}}}),/source_429/);assert.equal(calls,1);
});
