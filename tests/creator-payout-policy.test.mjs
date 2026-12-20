import test from 'node:test';
import assert from 'node:assert/strict';
import {creatorPayoutAction,runSandboxCreatorSettlement} from '../api/_lib/creator-payouts.js';
const id='12345678-1234-1234-1234-123456789012';
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'preview/astra',ITBMO_CREATOR_MIN_PAYOUT_CENTS:'2500'};
const never=()=>{throw Error('unexpected network')};
test('VELYRA minimum blocks a direct prepare below $50, despite old environment amount',async()=>{
 const result=await creatorPayoutAction({action:'creator_payout_prepare',creator_id:id,amount_cents:4999},{database:never,paypal:never,environment:'sandbox',env});
 assert.equal(result.code,'PAYOUT_BELOW_MINIMUM');
});
test('VELYRA does not reserve even an eligible sandbox amount through the legacy preparation route',async()=>{
 const result=await creatorPayoutAction({action:'creator_payout_prepare',creator_id:id,amount_cents:5000},{database:never,paypal:never,environment:'sandbox',env});
 assert.deepEqual(result,{ok:false,code:'VELYRA_PAYOUT_REVIEW_ONLY'});
});
test('VELYRA guard does not change legacy sandbox preparation on other branches',async()=>{
 let calls=0;
 const result=await creatorPayoutAction({action:'creator_payout_prepare',creator_id:id,amount_cents:5000},{database:async()=>{calls++;return {id,state:'prepared',amount_cents:5000}},paypal:never,environment:'sandbox',env:{...env,VERCEL_GIT_COMMIT_REF:'preview/other'}});
 assert.equal(calls,1);assert.equal(result.state,'prepared');
});
test('old under-minimum reserved sandbox payout is blocked before payment',async()=>{
 let calls=0;
 const result=await creatorPayoutAction({action:'creator_payout_submit',payout_id:id,amount_cents:2500},{database:async()=>{calls++;return [{id,state:'prepared',amount_cents:2500}]},paypal:never,environment:'sandbox',env});
 assert.equal(result.code,'PAYOUT_BELOW_MINIMUM');assert.equal(calls,1);
});
test('sandbox settlement query uses $50 but live is still blocked',async()=>{
 const paths=[];
 await runSandboxCreatorSettlement({database:async path=>{paths.push(path);return []},paypal:never,environment:'sandbox',env});
 assert.ok(paths.some(path=>path.includes('payable_cents=gte.5000')));
 const result=await creatorPayoutAction({action:'creator_payout_submit',payout_id:id,amount_cents:5000},{database:async()=>[{id,state:'prepared',amount_cents:5000}],paypal:never,environment:'live',env});
 assert.equal(result.code,'LIVE_RECONCILIATION_REQUIRED');
});
test('VELYRA automatic sandbox settlement returns review candidates without reserving or sending',async()=>{
 const result=await runSandboxCreatorSettlement({database:async(path,options)=>{assert.equal(options,undefined);return path.includes('payable_cents=gte.5000')?[{creator_id:id,payable_cents:5000}]:[];},paypal:never,environment:'sandbox',env});
 assert.deepEqual(result.results,[{creator_id:id,ok:true,state:'review_candidate',amount_cents:5000,payment_enabled:false}]);
});
test('VELYRA prepared sandbox payout may not submit before admin approval workflow exists',async()=>{
 const r=await creatorPayoutAction({action:'creator_payout_submit',payout_id:id,amount_cents:5000},{database:async(path,options)=>{assert.equal(options,undefined);return [{id,state:'prepared',amount_cents:5000}]},paypal:never,environment:'sandbox',env});
 assert.equal(r.code,'VELYRA_ADMIN_APPROVAL_REQUIRED');
});
