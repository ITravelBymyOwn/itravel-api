import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateNetCommission, simulateNetAgreement, NET_COMMISSION_RULE } from '../api/_lib/commercial-net.mjs';
const x = {currency:'USD',paidCents:959,indirectTaxCents:166,directFees:[{kind:'mor',ref:'provider:sale-1',amountCents:98}],evidence:'reconciled',commissionMode:'percentage',commissionBps:3000};
test('approved net base, rounding and no double discount',()=> {
  const r=calculateNetCommission(x);
  assert.deepEqual([r.netCommercialBaseCents,r.commissionCents,r.remainingCommercialCents],[695,209,486]);
  assert.equal(r.settlementEligible,false); assert.equal(r.ruleVersion,'NET_COMMERCIAL_V2');
});
test('processing and MoR are itemized, duplicate charge identity rejected',()=>{
  const r=calculateNetCommission({...x,directFees:[{kind:'processing',ref:'p:1',amountCents:45},{kind:'mor',ref:'p:2',amountCents:53}]});
  assert.equal(r.commissionCents,209);
  assert.throws(()=>calculateNetCommission({...x,directFees:[{kind:'processing',ref:'p:1',amountCents:45},{kind:'mor',ref:'p:1',amountCents:53}]}),/duplicado/);
  assert.throws(()=>calculateNetCommission({...x,directFees:[{kind:'ai',ref:'cost:1',amountCents:30}]}));
});
test('estimated, missing and invalid inputs cannot produce payable commission',()=>{
  assert.equal(calculateNetCommission({...x,evidence:'estimated'}).settlementEligible,false);
  for (const y of [{evidence:undefined},{indirectTaxCents:960},{directFees:undefined},{currency:'CRC'},{commissionBps:4001},{paidCents:9.59}]) assert.throws(()=>calculateNetCommission({...x,...y}));
});
test('net adjustments never create negative commission; fixed terms needing review remain explicit',()=>{
  const r=calculateNetCommission({...x,contractAdjustmentCents:695});
  assert.equal(r.commissionCents,0);
  const negative=calculateNetCommission({...x,directFees:[{kind:'mor',ref:'p:99',amountCents:1000}]});
  assert.equal(negative.commissionCents,0);assert.equal(negative.requiresReview,true);
  const fixed=calculateNetCommission({...x,commissionMode:'fixed',fixedCommissionCents:700});
  assert.equal(fixed.requiresReview,true);assert.equal(fixed.settlementEligible,false);
});
const sim={currency:'USD',regularPriceCents:1199,discountBps:2000,commissionMode:'percentage',commissionBps:3000,indirectTaxCents:166,processingFeeCents:0,morFeeCents:98,generationCostCents:30,otherVariableCostCents:0,payoutCostCents:0,monthlyVolume:100,refundBps:0,monthlyFixedCostCents:4560};
test('scenario reproduces owner example and separates business contribution',()=>{
  const r=simulateNetAgreement(sim);
  assert.deepEqual([r.discountCents,r.paidCents,r.netCommercialBaseCents,r.commissionCents,r.unitContributionCents],[240,959,695,209,456]);
  assert.equal(r.monthlyAfterFixedCents,41040);assert.equal(r.breakEvenVolume,10);
  assert.equal(r.agreementViable,true);assert.equal(r.isSimulation,true);
  assert.equal(NET_COMMISSION_RULE.regionalPricingEnabled,false);
});
test('unprofitable scenario, zero sale, refunds and invalid costs',()=>{
  const r=simulateNetAgreement({...sim,refundBps:10000});
  assert.equal(r.agreementViable,false);assert.equal(r.breakEvenVolume,null);assert.equal(r.monthlyContributionCents,-12800);
  const free=simulateNetAgreement({...sim,discountBps:10000,indirectTaxCents:0});
  assert.equal(free.agreementViable,false);assert.equal(free.commissionCents,0);
  assert.throws(()=>simulateNetAgreement({...sim,generationCostCents:null}));
  assert.equal(simulateNetAgreement({...sim,discountMode:'fixed',discountCents:240}).paidCents,959);
});
import { businessSections, sectionForHash } from '../public/assets/js/itbmo-business-navigation.mjs';
test('business navigation retains legacy deep links and section membership',()=>{
  assert.equal(sectionForHash(''),'inicio');
  assert.equal(sectionForHash('#pago-colaborador'),'tesoreria');
  assert.equal(sectionForHash('#iva-renta'),'declaraciones');
  assert.equal(sectionForHash('#configuracion-contable'),'contabilidad');
  assert.equal(sectionForHash('#bank-subsection','inicio','configuracion-contable'),'contabilidad');
  assert.equal(sectionForHash('#consultas','gastos'),'gastos');
  assert.equal(sectionForHash('#bc-ingresos'),'ingresos');
  assert.equal(sectionForHash('#bc-estados'),'estados');
  assert.equal(sectionForHash('#report-resultados'),'estados');
  assert.equal(sectionForHash('#bc-declaraciones'),'declaraciones');
  assert.equal(sectionForHash('#informes-diario','inicio','estados-financieros'),'estados');
  assert.deepEqual(new Set(Object.values(businessSections).flat()),new Set(['iva-renta','configuracion-contable','fiscal-profile','comprobantes','afiliados','pago-colaborador','consultas','archivo','movimientos','ventas','estados-financieros','tipo-cambio']));
});
