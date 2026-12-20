import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyPayoutReply} from '../api/_lib/creator-payout-provider.mjs';
const payout={id:'QA-123',provider_batch_id:'BATCH123',recipient:'test@example.com',currency:'USD',amount_cents:5000};
const fixture=()=>({batch_header:{payout_batch_id:'BATCH123',sender_batch_header:{sender_batch_id:'QA-123'}},items:[{payout_item:{sender_item_id:'QA-123',recipient_type:'EMAIL',receiver:'test@example.com',amount:{currency:'USD',value:'50.00'}},transaction_status:'SUCCESS',transaction_id:'TX123',payout_item_fee:{value:'1.00',currency:'USD'}}]});
test('only exact confirmed payout item can become paid',()=>{
 assert.deepEqual(verifyPayoutReply(payout,fixture()),{verified:true,status:'paid',fee_cents:100,transaction_id:'TX123'});
 for(const modify of [x=>x.batch_header.payout_batch_id='OTHER',x=>x.batch_header.sender_batch_header.sender_batch_id='OTHER',x=>x.items[0].payout_item.receiver='bad@example.com',x=>x.items[0].payout_item.amount.value='49.99',x=>x.items[0].payout_item.amount.currency='EUR',x=>x.items[0].payout_item_fee.currency='EUR',x=>delete x.items[0].transaction_id,x=>x.items.push(x.items[0])]){
  const x=fixture();modify(x);assert.equal(verifyPayoutReply(payout,x).verified,false);
 }
});
test('unclaimed, returned and unknown provider states remain distinct',()=>{
 for(const [s,expected] of [['UNCLAIMED','processing'],['RETURNED','returned'],['ONHOLD','review'],['UNEXPECTED','review']]){
  const x=fixture();x.items[0].transaction_status=s;assert.equal(verifyPayoutReply(payout,x).status,expected);
 }
});
