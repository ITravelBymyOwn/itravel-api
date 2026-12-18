import assert from 'node:assert/strict';
import {creemConfig,creemRequest,matchesProduct,checkoutMatches,confirmCreemTransaction,hostedCheckout} from '../api/_lib/creem-checkout.mjs';
const preview={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'preview/creem-checkout',SUPABASE_URL:'https://gpfoqnnznncqisunmrlc.supabase.co',ITBMO_PREVIEW_PAYMENT_BYPASS:'false',ITBMO_CREEM_TEST_ENABLED:'true',CREEM_TEST_API_KEY:'creem_test_fake',CREEM_TEST_PRODUCT_ID:'prod_test',CREEM_TEST_PARTNER_PRODUCT_ID:'prod_partner',CREEM_TEST_WEBHOOK_SECRET:'fake',VERCEL_BRANCH_URL:'test.vercel.app',ITBMO_CREEM_MARKETS:'ALL_SUPPORTED'};
const production={VERCEL_ENV:'production',VERCEL_GIT_COMMIT_REF:'main',SUPABASE_URL:'https://llmkqdgkogscdhczshpo.supabase.co',ITBMO_PREVIEW_PAYMENT_BYPASS:'false',ITBMO_CREEM_LIVE_ENABLED:'true',PAYPAL_ENV:'live',PAYPAL_CLIENT_ID:'fake',PAYPAL_CLIENT_SECRET:'fake',CREEM_API_KEY:'creem_fake',CREEM_PRODUCT_ID:'prod_live',CREEM_PARTNER_PRODUCT_ID:'prod_partner',CREEM_WEBHOOK_SECRET:'fake',ITBMO_CREEM_LIVE_MARKETS:'ALL_SUPPORTED'};
let count=0;
for(const [env,expected] of [[preview,'test'],[production,'prod']]){
 const c=creemConfig(env);assert.equal(c.mode,expected);count++;
 assert(!c.markets.includes('CR')&&!c.markets.includes('RU')&&c.markets.includes('US')&&c.markets.includes('DE'));count++;
 const endpoint=await creemRequest(c,'products',{id:c.product,fetcher:async(url)=>({ok:true,json:async()=>url.origin})});
 assert.equal(endpoint,expected==='prod'?'https://api.creem.io':'https://test-api.creem.io');count++;
 const payment={id:'123',amount:11.99,metadata:{provider_environment:c.environment,creem_product_id:c.product,billing_country:'ES'}};
 const checkout={id:'ch_1',mode:expected,status:'completed',request_id:'123',metadata:{itbmo_payment_id:'123'},units:1,product:c.product,order:{id:'ord_1',transaction:'tran_1'}};
 const transaction={id:'tran_1',order:'ord_1',mode:expected,type:'payment',currency:'USD',amount_paid:1199,tax_country:'ES',tax_amount:208,status:'paid',refunded_amount:0};
 const product={id:c.product,mode:expected,price:1199,currency:'USD',billing_type:'onetime',tax_mode:'inclusive'};
 assert(matchesProduct(product,c.product,1199,expected));count++;
 assert(checkoutMatches(payment,checkout,expected));count++;
 assert(confirmCreemTransaction(payment,checkout,transaction,expected));count++;
 for(const t of [{...transaction,mode:expected==='prod'?'test':'prod'},{...transaction,tax_country:'CR'},{...transaction,amount_paid:1198},{...transaction,currency:'EUR'}]){assert.equal(confirmCreemTransaction(payment,checkout,t,expected),null);count++;}
 assert(!checkoutMatches({...payment,metadata:{...payment.metadata,provider_environment:expected==='prod'?'sandbox':'live'}},checkout,expected));count++;
}
for(const e of [{...production,ITBMO_CREEM_LIVE_ENABLED:'false'},{...production,CREEM_API_KEY:'creem_test_fake'},{...production,SUPABASE_URL:preview.SUPABASE_URL},{...production,PAYPAL_ENV:'sandbox'},{...production,VERCEL_GIT_COMMIT_REF:'preview/creem-checkout'},{...production,CREEM_PARTNER_PRODUCT_ID:''},{...preview,SUPABASE_URL:production.SUPABASE_URL},{...preview,VERCEL_GIT_COMMIT_REF:'main'}]){assert.equal(creemConfig(e),null);count++;}
assert.equal(hostedCheckout('https://test-checkout.creem.io/ch_1','prod'),null);count++;
assert.equal(hostedCheckout('https://evil.example/ch_1','prod'),null);count++;
assert.equal(hostedCheckout('https://www.creem.io/checkout/prod_1/ch_1','prod'),'https://www.creem.io/checkout/prod_1/ch_1');count++;
assert.equal(hostedCheckout('https://www.creem.io.evil.example/checkout/prod_1/ch_1','prod'),null);count++;
assert.equal(hostedCheckout('http://www.creem.io/checkout/prod_1/ch_1','prod'),null);count++;
assert.equal(hostedCheckout('https://evil.example@www.creem.io/checkout/prod_1/ch_1','prod'),null);count++;
assert.equal(hostedCheckout('https://www.creem.io:8443/checkout/prod_1/ch_1','prod'),null);count++;
console.log(count+' assertions passed (mock only, no live provider calls).');
