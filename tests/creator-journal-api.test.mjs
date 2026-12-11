import test from 'node:test';
import assert from 'node:assert/strict';
const payment='00000000-0000-4000-8000-000000000001';
const recorded='00000000-0000-4000-8000-000000000002';
Object.assign(process.env,{ITBMO_ACCOUNTING_ENABLED:'1',VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'preview/creator-affiliates',SUPABASE_URL:'https://gpfoqnnznncqisunmrlc.supabase.co',SUPABASE_SECRET_KEY:'test-only-fixture'});
let member=true, canEdit=true, calls=[];
globalThis.fetch=async(url,opts={})=>{
 const u=String(url);calls.push([u,opts.method||'GET',opts.body]);
 const data=u.includes('/user_sessions?')?[{id:payment,user_id:payment,auth_level:'supabase_auth'}]:
 u.includes('/accounting_members?')?(member?[{profile_id:payment}]:[]):
 u.includes('/accounting_entity_memberships?')?[{entity_key:'itbmo-cr',can_edit:canEdit}]:
 u.includes('/accounting_creator_accrual_queue?')?[{payment_id:payment,creator_code:'TEST',commission_cents:209}]:
 u.includes('/accounting_journal_entries?')?Array.from({length:51},(_,i)=>({id:String(i),lines:[]})):
 u.includes('/rpc/itbmo_creator_')?{status:'preview',amount:1045}:(()=>{throw Error('Unexpected fetch '+u)})();
 return new Response(JSON.stringify(data),{status:200});
};
const {default:accounting}=await import('../api/_lib/accounting.js');
async function call(body) {
 const res={setHeader(){},status(n){this.code=n;return this},json(b){this.body=b;return this}};
 await accounting({method:'POST',headers:{authorization:'Bearer '+ 'a'.repeat(64)},body},res);
 return res;
}
test('private commission journal queue requires membership and reports edit scope',async()=>{
 member=false;assert.equal((await call({action:'creator_journal_queue'})).code,403);
 member=true;canEdit=false;const r=await call({action:'creator_journal_queue'});
 assert.equal(r.code,200);assert.equal(r.body.can_post,false);assert.equal(r.body.rows[0].commission_cents,209);
});
test('posting requires edit scope, valid UUID and explicit confirmation',async()=>{
 const body={action:'creator_journal_action',kind:'accrual',payment_id:payment,post:true};
 canEdit=false;assert.equal((await call(body)).code,403);
 canEdit=true;assert.equal((await call({...body,payment_id:'fake'})).code,400);
 assert.equal((await call({...body,post:undefined})).code,400);
 calls=[];const r=await call({...body,post:false});assert.equal(r.code,200);
 assert.ok(calls.at(-1)[0].endsWith('/rpc/itbmo_creator_accrual_journal'));
 assert.equal(JSON.parse(calls.at(-1)[2]).p_post,false);
});
test('bank payment uses recorded payment and verified evidence, not client amount',async()=>{
 canEdit=true;const body={action:'creator_journal_action',kind:'bank_payment',payment_id:payment,recorded_id:recorded,bank_account:'QA-BANK',post:true};
 assert.equal((await call(body)).code,400);
 calls=[];const r=await call({...body,evidence:'QA evidence',amount:9999});
 assert.equal(r.code,200);
 const rpc=JSON.parse(calls.at(-1)[2]);assert.equal(rpc.p_recorded,recorded);assert.equal(rpc.p_evidence,'QA evidence');
 assert.equal(Object.hasOwn(rpc,'amount'),false);
});

test('formal journal is read-only, entity scoped, date filtered and paginated',async()=>{
 member=true;canEdit=false;
 const body={action:'formal_journal',entity_key:'itbmo-cr',from:'2026-12-01',to:'2026-12-11',currency:'CRC',offset:0};
 assert.equal((await call({...body,entity_key:'other'})).code,403);
 assert.equal((await call({...body,from:'2026-12-12'})).code,400);
 calls=[];const r=await call(body);assert.equal(r.code,200);assert.equal(r.body.entries.length,50);assert.equal(r.body.more,true);
 const [path,method]=calls.at(-1);const query=new URL(path).searchParams;
 assert.equal(method,'GET');assert.equal(query.get('entity_key'),'eq.itbmo-cr');assert.deepEqual(query.getAll('entry_date'),['gte.2026-12-01','lte.2026-12-11']);
 assert.equal(query.get('currency'),'eq.CRC');assert.equal(query.get('limit'),'51');
});
