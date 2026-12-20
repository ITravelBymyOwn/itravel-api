import test from 'node:test';
import assert from 'node:assert/strict';
import {payoutReview,nextPayoutDate} from '../api/_lib/creator-payout-review.mjs';
const base={partner:{payout_method:'paypal',payout_reference:'qa@example.com'},balance:{currency:'USD',payable_cents:5000,pending_cents:500},jobs:[],now:new Date('2026-12-19T18:00:00Z')};
test('read-only monthly review with estimated sender fee',()=>{
 const r=payoutReview(base);assert.equal(r.status,'review_candidate');assert.equal(r.fee_estimate_cents,100);assert.equal(r.total_estimate_cents,5100);assert.equal(r.payment_enabled,false);assert.equal(JSON.stringify(r).includes('@'),false);
});
test('fee capped at USD one, no transfer enabled',()=>{
 const r=payoutReview({...base,balance:{...base.balance,payable_cents:50000}});assert.equal(r.fee_estimate_cents,100);assert.equal(r.total_estimate_cents,50100);
});
test('zero, low, negative, alternate and missing recipient block review',()=>{
 for(const [delta,status] of [
  [{balance:{...base.balance,payable_cents:0}},'no_available_balance'],
  [{balance:{...base.balance,payable_cents:4999}},'below_minimum'],
  [{balance:{...base.balance,payable_cents:-1}},'balance_review'],
  [{partner:{payout_method:'bank'}},'alternative_review'],
  [{partner:{payout_method:'paypal',payout_reference:'invalid'}},'recipient_missing']
 ]){const r=payoutReview({...base,...delta});assert.equal(r.status,status);assert.equal(r.fee_estimate_cents,null);assert.equal(r.payment_enabled,false);}
});
test('open or current-period payouts cannot be duplicated',()=>{
 for(const [jobs,status] of [[[{state:'submitting',period:'2026-11-01'}],'batch_in_progress'],[[{state:'paid',period:'2026-12-01'}],'period_already_recorded']]){
  assert.equal(payoutReview({...base,jobs}).status,status);
 }
});
test('unavailable or malformed ledger is never treated as zero',()=>{
 for(const delta of [{balance:null},{jobs:null},{minimum:'oops'},{balance:{...base.balance,payable_cents:null}},{balance:{...base.balance,currency:'EUR'}}])assert.equal(payoutReview({...base,...delta}).status,'data_unavailable');
});

test('proposed monthly date uses Costa Rica calendar and advances after the 15th',()=>{
 for(const [now,expected] of [
  ['2026-12-16T05:59:59Z','2026-12-15'],['2026-12-16T06:00:00Z','2027-01-15'],
  ['2027-01-15T05:59:59Z','2027-01-15'],['2027-02-28T23:00:00Z','2027-03-15']
 ])assert.equal(nextPayoutDate(new Date(now)),expected);
 assert.equal(nextPayoutDate(new Date('invalid')),null);
});
test('calendar advice never implies frozen cutoff, confirmed funding or verified recipient',()=>{
 const r=payoutReview(base);assert.equal(r.proposed_date,'2027-01-15');
 assert.equal(r.approval,'one_admin_explicit');assert.equal(r.funding_verified,false);
 assert.equal(r.recipient_verified,false);assert.equal(r.cutoff_frozen,false);assert.equal(r.payment_enabled,false);
});

test('approved policy is USD 50, 15-day hold and ordinary sender fee',()=>{
 const r=payoutReview(base);assert.equal(r.minimum_cents,5000);assert.equal(r.retention_days,15);assert.equal(r.sender_pays_fee,true);
});
