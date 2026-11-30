import test from 'node:test';
import assert from 'node:assert/strict';
import { commercialPolicy, quoteScenario } from '../api/_lib/pricing-scenarios.mjs';

const costCents = { merchantOfRecord: 90, processing: 0, ai: 20, infrastructure: 10, other: 5 };

test('global price, 20% discount and tax-inclusive net commission', () => {
  const q = quoteScenario({ taxBps:1300, taxIncluded:true, costCents });
  assert.deepEqual([q.regularCents,q.customerCents,q.netCents,q.taxCents,q.commissionCents,q.marginCents],
    [1199,959,849,110,255,469]);
});

test('controlled prices and policy flags', () => {
  assert.equal(commercialPolicy.experimentEnabled,false);
  assert.equal(commercialPolicy.regionalPricingEnabled,false);
  assert.deepEqual(commercialPolicy.experimentPriceCents.map(experimentPriceCents =>
    quoteScenario({ taxBps:0,taxIncluded:true,costCents,experimentPriceCents }).customerCents), [799,959,1039]);
});

test('tax added where required and displayed local estimate uses the final total', () => {
  const fx = { currency:'CRC',localMinorUnitsPerUsdNumerator:50000,denominator:1,source:'fixture',timestamp:'2026-11-30T00:00:00Z' };
  const q = quoteScenario({ taxBps:1300,taxIncluded:false,costCents,fx,commissionBps:4000 });
  assert.deepEqual([q.customerCents,q.commissionCents,q.localEstimate.minorUnits],[1084,384,542000]);
});

test('missing costs or rate and commission above standard are rejected', () => {
  assert.throws(() => quoteScenario({taxIncluded:true,costCents}),RangeError);
  assert.throws(() => quoteScenario({taxBps:0,taxIncluded:true,costCents:{},commissionBps:3000}),RangeError);
  assert.throws(() => quoteScenario({taxBps:0,taxIncluded:true,costCents,commissionBps:4001}),RangeError);
});

test('regionalization requires explicit activation and unconfigured markets use global price', () => {
  const common = { taxBps:0,taxIncluded:true,costCents };
  const policy = { enabled:false,priceCentsByMarket:{CR:1099} };
  assert.equal(quoteScenario({...common,market:'CR',regionalPolicy:policy}).regularCents,1199);
  policy.enabled = true;
  assert.equal(quoteScenario({...common,market:'CR',regionalPolicy:policy}).regularCents,1099);
  assert.equal(quoteScenario({...common,market:'GB',regionalPolicy:policy}).regularCents,1199);
  assert.equal(quoteScenario({...common,market:'CR',regionalPolicy:policy,experimentPriceCents:1299}).regularCents,1299);
});
