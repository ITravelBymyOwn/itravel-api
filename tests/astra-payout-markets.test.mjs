import test from 'node:test';
import assert from 'node:assert/strict';
import {ASTRA_MARKETS} from '../api/_lib/astra-policy.mjs';
import {payoutMarket,payoutMarketSnapshot} from '../api/_lib/astra-payout-markets.mjs';
test('payout screening is a complete disjoint partition of sales markets, not an authorization',()=>{
 const s=payoutMarketSnapshot(),all=Object.values(s.groups).flat();
 assert.equal(all.length,ASTRA_MARKETS.length);assert.equal(new Set(all).size,all.length);
 assert.deepEqual([...all].sort(),[...ASTRA_MARKETS].sort());assert.equal(s.account_verified,false);
});
test('country-specific restrictions and non-sale countries do not become documented',()=>{
 for(const code of ['TR'])assert.equal(payoutMarket(code),'alternative_required');
 for(const code of ['CN','BR','MY','MX','IN','CO','BO'])assert.equal(payoutMarket(code),'conditional');
 for(const code of ['CR','US','ES','DE','FR','IT','PT','GB'])assert.equal(payoutMarket(code),'documented');
 for(const code of ['PK','BD','NG','EG'])assert.equal(payoutMarket(code),'unverified');
 for(const code of ['NI','VE','RU','XX',undefined])assert.equal(payoutMarket(code),'outside_sales');
});
test('starter campaigns use supported markets and each of six communication languages',()=>{
 const s=payoutMarketSnapshot();assert.deepEqual(new Set(s.starters.map(x=>x.locale)),new Set(['es','en','de','fr','it','pt-BR']));
 for(const {code} of s.starters)assert.ok(['documented','conditional'].includes(payoutMarket(code)));
});
