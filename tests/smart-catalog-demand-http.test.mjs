import test from 'node:test';
import assert from 'node:assert/strict';
import {demandEnabled,parsePublicSearch,createDemandPersistence,handlePublicDemand} from '../api/_lib/catalog-demand-http.mjs';
const env={SMART_CATALOG_DEMAND_QA_ENABLED:'1',VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'preview/astra',SUPABASE_URL:'https://gpfoqnnznncqisunmrlc.supabase.co',SUPABASE_SECRET_KEY:'fixture-only-not-secret'};
const canonical={id:'GB-fixture',name:'Fixture',country:'GB'};
const reply=v=>({ok:true,json:async()=>v});
test('exact opt-in gate and strict public input reject notes, dates and private payloads',async()=>{
 assert.equal(demandEnabled(env),true);assert.equal(demandEnabled({...env,SMART_CATALOG_DEMAND_QA_ENABLED:undefined}),false);assert.equal(demandEnabled({...env,VERCEL_ENV:'production'}),false);assert.equal(demandEnabled({...env,SUPABASE_URL:'https://other.supabase.co'}),false);
 assert.deepEqual(parsePublicSearch({publicSearch:true,place:' Museum '}),{publicSearch:true,place:'Museum'});
 for(const body of [{publicSearch:false,place:'Museum'},{publicSearch:true,place:'Museum',note:'private'},{publicSearch:true,place:'Museum',dates:['2027-01-01']},'x',{publicSearch:true,place:'a'.repeat(121)}])assert.equal(parsePublicSearch(body),null);
 let n=0;assert.equal((await handlePublicDemand({canonical,body:{publicSearch:true},env:{...env,SMART_CATALOG_DEMAND_QA_ENABLED:'0'},fetcher:async()=>{n++;}})).status,'disabled');assert.equal(n,0);
});
test('REST adapter scopes QA URL, source key only server-side, central registry and exact reads',async()=>{
 const seen=[];const p=createDemandPersistence({env,fetcher:async(url,init)=>{seen.push({url,init});return reply([{catalog_languages:['en','es']}]);}});
 assert.deepEqual(await p.languages(),['en','es']);
 await p.readItems('GB-fixture',['Q3','Q4']);assert.equal(new URL(seen[1].url).searchParams.get('city_id'),'eq.GB-fixture');assert.equal(new URL(seen[1].url).searchParams.get('qid'),'in.(Q3,Q4)');assert.equal(new URL(seen[1].url).origin,env.SUPABASE_URL);
 await assert.rejects(p.readItems('GB-fixture',['Q3,evil']),/invalid_scope/);assert.equal(seen.length,2);
});
test('fresh guarded lookup reads central registry and reservations, never sends arbitrary fields',async()=>{
 const calls=[];let reserves=0;
 const r=await handlePublicDemand({canonical,body:{publicSearch:true,place:'Museum'},env,fetcher:async(url,init)=>{
  const path=new URL(url).pathname;calls.push(path);
  if(path.endsWith('smart_catalog_worker_control'))return reply([{catalog_languages:['en','es','ja']}]);
  if(path.endsWith('smart_catalog_demand_reserve'))return reply(++reserves===1?{status:'reserved',lease:'fixture'}:{status:'cached',result:{status:'no_candidates',qids:[]}});
  if(path.endsWith('smart_catalog_demand_finish')){const body=JSON.parse(init.body);assert.equal(body.p_result.status,'no_candidates');assert.equal(body.p_result.rawQuery,undefined);return reply('complete');}
  throw Error('unexpected');
 },research:async args=>{assert.deepEqual(args,{city:'Fixture',country:'GB',place:'Museum',languages:['en','es','ja']});return {status:'no_candidates',candidates:[],rawQuery:'not persisted'};}});
 assert.equal(r.status,'no_candidates');assert.equal(calls.length,4);
});
