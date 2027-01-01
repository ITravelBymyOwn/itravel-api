import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveSeedCityIdentity,researchWithFallback,research,nearbyResearch} from '../supabase/functions/smart-catalog-worker/research.mjs';
const job={seed_qid:'Q42',country_code:'CR',city_name:'Nombre ambiguo'};
const claim=value=>({mainsnak:{datavalue:{value}}});
const identity={cityQid:'Q42',countryQid:'Q800',countryCode:'CR',coordinates:{lat:9.9,lon:-84.1},publicationAuthorized:false};
const entities={Q42:{id:'Q42',claims:{P17:[claim({id:'Q800'})],P31:[claim({id:'Q515'})],P625:[claim({latitude:9.9,longitude:-84.1,globe:'http://www.wikidata.org/entity/Q2'})]}},Q800:{id:'Q800',claims:{P297:[claim('CR')]}}};
test('seed resolution verifies exact QID and ISO, not the label',async()=>{
 const calls=[];const out=await resolveSeedCityIdentity(job,{api:async(_url,p)=>{calls.push(p.ids);return {entities:{[p.ids]:entities[p.ids]}}}});
 assert.deepEqual(calls,['Q42','Q800']);assert.equal(out.cityQid,'Q42');assert.equal(out.countryQid,'Q800');assert.deepEqual(out.coordinates,identity.coordinates);assert.equal(out.publicationAuthorized,false);
});
test('wrong country, QID redirect and ambiguous coordinates never resolve',async()=>{
 for(const bad of [{...entities,Q800:{id:'Q800',claims:{P297:[claim('US')]}}},{...entities,Q42:{...entities.Q42,id:'Q43'}},{...entities,Q42:{...entities.Q42,claims:{...entities.Q42.claims,P625:[...entities.Q42.claims.P625,claim({latitude:10,longitude:10})]}}}]){
  assert.equal(await resolveSeedCityIdentity(job,{api:async(_u,p)=>({entities:{[p.ids]:bad[p.ids]}})}),null);
 }
});
test('seeded primary bypasses name resolution and discovers around exact QID',async()=>{
 let n=0;const r=await research(job,{seedIdentity:identity,query:async q=>{n++;assert.match(q,/wd:Q42/);assert.doesNotMatch(q,/Nombre ambiguo/);return {results:{bindings:[]}}}});
 assert.equal(n,1);assert.equal(r.cityQid,'Q42');assert.equal(r.countryQid,'Q800');
});
test('seeded fallback uses verified coordinate, no Wikipedia title or country lookup',async()=>{
 let n=0;const r=await nearbyResearch(job,{seedIdentity:identity,resolveCountry:async()=>assert.fail('no name country lookup'),api:async(_u,p)=>{n++;assert.equal(p.generator,'geosearch');assert.equal(p.ggscoord,'9.9|-84.1');return {query:{pages:{}}}}});
 assert.equal(n,1);assert.equal(r.cityQid,'Q42');assert.equal(r.countryQid,'Q800');
});
test('invalid seed fails closed; transient verification errors do not fall back by name',async()=>{
 for(const resolver of [async()=>null,async()=>{throw Error('Source HTTP 429')},async()=>{throw Error('timeout')}]) {
 const r=await researchWithFallback(job,{seedResolver:resolver,primary:async()=>assert.fail('no discovery'),fallback:async()=>assert.fail('no name fallback')});
 assert.equal(r.candidates.length,0);assert.ok(['unverified_seed_identity','rate_limited','seed_source_unavailable'].includes(r.reason));
 }
});
test('primary wrong QID and fallback wrong country cannot attach candidate cards',async()=>{
 let r=await researchWithFallback(job,{seedResolver:async()=>identity,primary:async()=>({cityQid:'Q43',countryQid:'Q800',candidates:[{qid:'Q1'}]}),fallback:async()=>assert.fail('no wrong city')});
 assert.equal(r.reason,'conflicting_city_identity');assert.deepEqual(r.candidates,[]);
 r=await researchWithFallback(job,{seedResolver:async()=>identity,primary:async()=>{throw Error('timeout')},fallback:async(_j,o)=>{assert.equal(o.expectedCityQid,'Q42');assert.equal(o.seedIdentity,identity);return {cityQid:'Q42',countryQid:'Q30',candidates:[{qid:'Q1'}]}}});
 assert.equal(r.reason,'conflicting_city_identity');assert.deepEqual(r.candidates,[]);
});
test('seeded fallback preserves verified identity even when no candidates are found',async()=>{
 const r=await researchWithFallback(job,{seedResolver:async()=>identity,primary:async()=>{throw Error('timeout')},fallback:async()=>({status:'review',reason:'no_candidates',cityQid:'Q42',countryQid:'Q800',candidates:[]})});
 assert.equal(r.cityQid,'Q42');assert.equal(r.cityIdentityEvidence,identity);assert.equal(r.reason,'no_candidates');
});
