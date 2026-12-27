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
