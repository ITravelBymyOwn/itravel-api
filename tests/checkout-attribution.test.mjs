import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {checkoutMarketingSnapshot} from '../api/_lib/checkout-attribution.mjs';
const session={id:'session-a',user_id:'user-a'};
const body={attribution_id:'attr-a',anonymous_id:'browser-a',first_touch:{source:'forged'},creator_commission_cents:900};
const row={...body,user_id:'user-a',session_id:'session-a',first_touch:{source:'partner-a',medium:'referral',campaign:'partner_referral',content:'website',referrer:'https://example.invalid/private',landing_page:'/private'},last_meaningful_touch:{source:'partner-b',medium:'referral',campaign:'partner_referral'}};
const db=async path=>{assert.match(path,/user_id=eq.user-a/);assert.match(path,/session_id=eq.session-a/);assert.match(path,/anonymous_id=eq.browser-a/);return [row]};
test('checkout snapshot uses verified database touch and excludes URL and untrusted commission fields',async()=>{
 const result=await checkoutMarketingSnapshot(db,session,body);
 assert.equal(result.state,'verified_session');assert.equal(result.attribution_id,'attr-a');
 assert.equal(result.first_touch.source,'partner-a');assert.equal(result.last_touch.source,'partner-b');
 assert.equal(result.first_touch.referrer,undefined);assert.equal(result.first_touch.landing_page,undefined);assert.equal(result.creator_commission_cents,undefined);
});
test('foreign ownership, session, browser or missing touch does not create attribution',async()=>{
 for(const r of [{...row,user_id:'other'},{...row,session_id:'other'},{...row,anonymous_id:'other'},{...row,first_touch:{},last_meaningful_touch:{}}]){
  assert.deepEqual(await checkoutMarketingSnapshot(async()=>[r],session,body),{version:1,state:'unverified'});
 }
 assert.equal((await checkoutMarketingSnapshot(async()=>[],session,body)).state,'unverified');
});
test('analytics missing or unavailable does not block payment',async()=>{
 assert.equal((await checkoutMarketingSnapshot(()=>{throw Error('must not fetch')},session,{})).state,'not_supplied');
 assert.equal((await checkoutMarketingSnapshot(()=>{throw Error('unavailable')},session,body)).state,'unavailable');
 assert.equal((await checkoutMarketingSnapshot(()=>{throw Error('must not fetch')},session,{...body,attribution_id:'x,y'})).state,'unverified');
});
test('actual payment row builder persists snapshot for all providers without changing commercial amounts or commission entitlement',async()=>{
 const src=fs.readFileSync(new URL('../api/payment.js',import.meta.url),'utf8');
 const block=src.slice(src.indexOf('async function createPaymentRow('),src.indexOf('async function patchPayment('));
 const saved=[];
 const sandbox=vm.createContext({checkoutMarketingSnapshot,uuid:()=> 'payment-fixture',CURRENCY:'USD',PAYPAL_ENV:'sandbox',supabaseFetch:async(path,options)=>{if(path==='/payments'){const row=JSON.parse(options.body);saved.push(row);return [row]}return db(path)}});
 vm.runInContext(block,sandbox);
 for(const provider of ['paypal','creem','paddle']){
  const result=await sandbox.createPaymentRow({session,trip:{id:'trip-a'},provider,attributionInput:body,offer:{amount:11.99,baseAmount:11.99,regularAmount:11.99,promotionCode:null}});
  assert.equal(result.metadata.marketing_attribution.state,'verified_session');
  assert.equal(result.amount,11.99);assert.equal(result.promotion_code,null);assert.equal(result.metadata.promo_redemption_id,null);
  assert.equal(result.metadata.discount_amount,0);assert.equal(result.metadata.creator_commission_cents,undefined);
 }
 assert.equal(saved.length,3);
 assert.equal((src.match(/attributionInput:body/g)||[]).length,3);
});

test('actual Planner wrapper syncs the current attribution before creating a payment, never sends touch payload to payment API',async()=>{
 const src=fs.readFileSync(new URL('../public/planner.js',import.meta.url),'utf8');
 const block=src.slice(src.indexOf('async function paymentApi('),src.indexOf('async function hasValidPaymentForCurrentTrip('));
 const calls=[];let token='session-token';let touch={attribution_id:'attr-a',anonymous_id:'browser-a',first_touch:{source:'partner'}};
 const foundation={getAttribution:()=>touch,syncAttribution:async()=>{calls.push('sync')}};
 const sandbox=vm.createContext({window:{ITBMOFoundation:foundation},getStoredSessionToken:()=>token,currentTripId:'trip-a',PAYMENT_API_URL:'/api/payment',setTimeout,clearTimeout,fetch:async(url,opt)=>{calls.push(JSON.parse(opt.body));return {ok:true,json:async()=>({ok:true})}}});
 vm.runInContext(block,sandbox);
 await sandbox.paymentApi({action:'paypal_create_order',session_token:token,trip_id:'trip-a'});
 assert.equal(calls[0],'sync');assert.equal(calls[1].attribution_id,'attr-a');assert.equal(calls[1].anonymous_id,'browser-a');assert.equal(calls[1].first_touch,undefined);
 calls.length=0;foundation.syncAttribution=async()=>{token='new-session'};
 await assert.rejects(sandbox.paymentApi({action:'creem_create',session_token:'session-token',trip_id:'trip-a'}),/CHECKOUT_TRIP_CHANGED/);
 assert.equal(calls.length,0);
});
