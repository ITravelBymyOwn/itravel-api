import test from 'node:test';
import assert from 'node:assert/strict';
import {ASTRA_MARKETS,eligibleMarket,requireMarket,astraPreview,targetCampaign} from '../api/_lib/astra-policy.mjs';
const safe={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'preview/astra',ITBMO_ASTRA_ENABLED:'1',SUPABASE_URL:'https://gpfoqnnznncqisunmrlc.supabase.co',PAYPAL_ENV:'sandbox',ITBMO_PREVIEW_PAYMENT_BYPASS:'false'};
test('market eligibility follows buyer coverage and retains CR',()=>{
for(const code of ['CR','US','DE','FR','PT','IT','BR','ES','JP','MX'])assert.equal(eligibleMarket(code),true);
for(const code of ['AF','AQ','BY','MM','BI','CF','TD','CU','CD','CG','ER','HT','IR','IQ','LY','ML','AN','NI','KP','RU','SO','SS','SD','SY','VE','YE','ZW','XX','',undefined])assert.equal(eligibleMarket(code),false);
assert.equal(ASTRA_MARKETS.length,new Set(ASTRA_MARKETS).size);assert.equal(requireMarket(' cr '),'CR');assert.throws(()=>requireMarket('NI'));
});
test('ASTRA gate fails closed on production, incorrect branch, live payments and prod DB',()=>{
assert.equal(astraPreview(safe),true);
for(const override of [{VERCEL_ENV:'production'},{VERCEL_GIT_COMMIT_REF:'main'},{ITBMO_ASTRA_ENABLED:'0'},{SUPABASE_URL:'https://llmkqdgkogscdhczshpo.supabase.co'},{PAYPAL_ENV:'live'},{ITBMO_PREVIEW_PAYMENT_BYPASS:'true'},{ITBMO_ADMIN_TEST_BYPASS:'true'},{ITBMO_CAMPAIGN_SHARED_DATABASE:'true'},{ITBMO_CREEM_LIVE_ENABLED:'true'}])assert.equal(astraPreview({...safe,...override}),false);
});
test('campaign needs allowed market and one of six languages',()=>{
assert.equal(targetCampaign({market:'CR',language:'es',goal:'Blogs de viajes'}),'[Mercado: CR · Idioma: es] Blogs de viajes');
for(const input of [{market:'NI',language:'es',goal:'Test'},{market:'CR',language:'other',goal:'Test'},{market:'CR',language:'es',goal:''},{market:'CR',language:'es',goal:'a'.repeat(241)}])assert.throws(()=>targetCampaign(input));
});
