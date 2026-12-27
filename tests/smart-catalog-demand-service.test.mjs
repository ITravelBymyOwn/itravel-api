import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveCatalogDemand} from '../api/_lib/catalog-demand-service.mjs';
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'preview/astra',SUPABASE_URL:'https://gpfoqnnznncqisunmrlc.supabase.co'};
const canonical={id:'GB-fixture',name:'Fixture',country:'GB'};
const candidate={qid:'Q3',source:'https://www.wikidata.org/wiki/Q3',labels:{en:'Fixture museum'},descriptions:{en:'Fixture description'},cardDraft:{categories:['museum'],planningDraft:{identity:{namespace:'wikidata',qid:'Q3',source:'https://www.wikidata.org/wiki/Q3',cityQid:'Q1',countryQid:'Q2',locationStatus:'source_supported'}}}};
const cached={status:'cached',result:{status:'research_ready',cityQid:'Q1',countryQid:'Q2',qids:['Q3']}};
const options={canonical,env,secret:'fixture-secret-not-a-real-key',languages:['es','en','de','fr','pt','it'],place:'Fixture museum',publicSearch:true};
test('QA and explicit public action gates abstain before reservation',async()=>{
 const persistence={reserve:async()=>{throw Error('must not reserve');}};
 assert.equal((await resolveCatalogDemand({...options,env:{...env,VERCEL_ENV:'production'},persistence})).status,'disabled');
 assert.equal((await resolveCatalogDemand({...options,publicSearch:false,persistence})).status,'manual_only');
});
test('cache projects only scoped canonical candidate, never raw metadata or photo',async()=>{
 let reads=0;
 const persistence={reserve:async(_,key)=>{assert.match(key,/^[a-f0-9]{64}$/);return cached;},readItems:async()=>{reads++;return [{city_id:canonical.id,city_qid:'Q1',country_qid:'Q2',qid:'Q3',candidate,status:'review'},{city_id:'GB-other',city_qid:'Q1',country_qid:'Q2',qid:'Q3',candidate,status:'review'}];}};
 const r=await resolveCatalogDemand({...options,persistence,research:async()=>{throw Error('cached result must not research');}});
 assert.equal(r.ok,true);assert.equal(reads,1);assert.deepEqual(r.workingCards.map(x=>x.id),['Q3']);assert.equal(r.workingCards[0].status,'provisional');assert.equal(r.workingCards[0].photo,undefined);
});
test('fresh reservation stores only bounded source result; returns committed cache',async()=>{
 let calls=0,stored,keys=[];
 const persistence={reserve:async(_,key)=>{keys.push(key);return ++calls===1?{status:'reserved',lease:'fixture-lease'}:cached;},finish:async(_,key,lease,r)=>{stored=r;assert.equal(key,keys[0]);assert.equal(lease,'fixture-lease');return 'complete';},readItems:async()=>[{city_id:canonical.id,city_qid:'Q1',country_qid:'Q2',qid:'Q3',candidate,status:'review'}]};
 const r=await resolveCatalogDemand({...options,persistence,research:async args=>{assert.deepEqual(Object.keys(args).sort(),['city','country','languages','place']);return {status:'research_ready',cityQid:'Q1',countryQid:'Q2',candidates:[candidate],cards:[{private:'never store'}],rawQuery:'never store'};}});
 assert.equal(r.ok,true);assert.equal(keys[0],keys[1]);assert.equal(stored.cards,undefined);assert.equal(stored.rawQuery,undefined);
});
test('budget wait and source error never retry research',async()=>{
 let calls=0;
 assert.equal((await resolveCatalogDemand({...options,persistence:{reserve:async()=>({status:'budget_wait'})},research:async()=>{calls++;}})).status,'budget_wait');assert.equal(calls,0);
 let reserves=0;
 const r=await resolveCatalogDemand({...options,persistence:{reserve:async()=>++reserves===1?{status:'reserved',lease:'fixture'}:{status:'unavailable'},finish:async(_,k,l,v)=>{assert.equal(v.status,'unavailable');return 'complete';}},research:async()=>{calls++;throw Error('source_429');}});
 assert.equal(r.status,'unavailable');assert.equal(calls,1);
});
