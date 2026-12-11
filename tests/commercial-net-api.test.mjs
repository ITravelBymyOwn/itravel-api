import test from 'node:test';
import assert from 'node:assert/strict';
// Fixture only. Never reads real credentials or contacts Supabase.
process.env.VERCEL_ENV='preview';
process.env.VERCEL_GIT_COMMIT_REF='preview/creator-affiliates';
process.env.SUPABASE_URL='https://gpfoqnnznncqisunmrlc.supabase.co';
process.env.SUPABASE_SECRET_KEY='fixture-not-a-secret';
let role='admin', calls=[];
globalThis.fetch=async (url,options={})=>{
  calls.push([String(url),options.method||'GET']);
  const payload=String(url).includes('/user_sessions?')
    ? role==='none'?[]:[{id:'fixture',user_id:'fixture',auth_level:role==='guest'?'guest':'supabase_auth'}]
    : String(url).endsWith('/rpc/itbmo_accounting_admin') ? role==='admin' : (()=>{throw Error('Unexpected network call')})();
  return new Response(JSON.stringify(payload),{status:200});
};
const {creatorPortal}=await import('../api/_lib/creator-portal.js');
const scenario={currency:'USD',regularPriceCents:1199,discountBps:2000,commissionMode:'percentage',commissionBps:3000,indirectTaxCents:166,processingFeeCents:0,morFeeCents:98,generationCostCents:30,otherVariableCostCents:0,payoutCostCents:0,monthlyVolume:100,refundBps:0,monthlyFixedCostCents:0};
async function request(input=scenario){
  const response={status(n){this.code=n;return this},setHeader(){},json(body){this.body=body;return this}};
  await creatorPortal({},response,{action:'creator_quote_net',scenario:input,session_token:'fixture'});
  return response;
}
test('server owns quotation and only queries authorization, no persisted mutation',async()=>{
  role='admin';calls=[];const res=await request();
  assert.equal(res.code,200);assert.equal(res.body.quote.netCommercialBaseCents,695);assert.equal(res.body.quote.commissionCents,209);
  assert.equal(res.body.quote.settlementEligible,false);assert.equal(calls.length,2);
  assert.ok(calls[1][0].endsWith('/rpc/itbmo_accounting_admin'));
});
test('server rejects guests, unauthenticated and nonadministrator users',async()=>{
  for (const [r,status] of [['none',401],['guest',401],['creator',403]]){role=r;assert.equal((await request()).code,status)}
  role='admin';assert.equal((await request({...scenario,commissionBps:4001})).code,400);
});
test('new endpoint fails closed in production and unrelated previews',async()=>{
  role='admin';
  process.env.VERCEL_ENV='production';assert.equal((await request()).code,404);
  process.env.VERCEL_ENV='preview';process.env.VERCEL_GIT_COMMIT_REF='preview/campaigns';assert.equal((await request()).code,404);
  process.env.VERCEL_GIT_COMMIT_REF='preview/creator-affiliates';
});
