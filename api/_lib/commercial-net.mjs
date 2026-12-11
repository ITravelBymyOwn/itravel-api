// Política de comisiones v2: cálculo determinístico, sin IO ni permisos de liquidación.
// Todos los importes contractuales son enteros en centavos USD. Las fuentes reales
// deberán pasar por conciliación y una instantánea del convenio antes de pagar.
export const NET_COMMISSION_RULE = Object.freeze({
  version: 'NET_COMMERCIAL_V2', currency: 'USD',
  regularPriceCents: 1199, standardDiscountBps: 2000,
  standardCommissionBps: 3000, maxCommissionBps: 4000,
  regionalPricingEnabled: false
});
const MAX = 100_000_000;
function integer(value, label, max = MAX) {
  if (!Number.isSafeInteger(value) || value < 0 || value > max) throw new RangeError(label);
  return value;
}
const ratio = (amount, numerator, denominator = 10000) =>
  Number((BigInt(amount) * BigInt(numerator) + BigInt(Math.floor(denominator / 2))) / BigInt(denominator));

export function calculateNetCommission(input) {
  if (!input || input.currency !== NET_COMMISSION_RULE.currency) throw new RangeError('Moneda contractual no soportada');
  const paid = integer(input.paidCents, 'Importe pagado inválido');
  const tax = integer(input.indirectTaxCents, 'Impuesto indirecto inválido', paid);
  const adjustment = integer(input.contractAdjustmentCents ?? 0, 'Ajuste contractual inválido', paid);
  // A refund adjustment is the reduction of the net eligible base, not a second
  // gross refund. The reconciler must derive this from original transaction evidence.
  if (!Array.isArray(input.directFees) || input.directFees.length > 20) throw new RangeError('Detalle de cargos obligatorio');
  const seen = new Set();
  let directFeeCents = 0;
  for (const fee of input.directFees) {
    if (!fee || !['processing','mor'].includes(fee.kind) || typeof fee.ref !== 'string' ||
        !/^[A-Za-z0-9:_.\/-]{1,100}$/.test(fee.ref) || seen.has(fee.ref)) throw new RangeError('Cargo inválido o duplicado');
    seen.add(fee.ref);
    directFeeCents += integer(fee.amountCents, 'Cargo inválido');
  }
  if (!['estimated','confirmed','reconciled'].includes(input.evidence)) throw new RangeError('Estado de evidencia obligatorio');
  if (adjustment > paid - tax) throw new RangeError('Ajuste excede la base antes de cargos');
  const base = Math.max(0, paid-tax-directFeeCents-adjustment);
  const mode = input.commissionMode;
  let commissionCents;
  if (mode === 'percentage') {
    const rate = integer(input.commissionBps,'Comisión porcentual fuera de política',NET_COMMISSION_RULE.maxCommissionBps);
    commissionCents = ratio(base,rate);
  } else if (mode === 'fixed') {
    // Fixed terms are not silently rewritten if the economics cease to be viable.
    const fixed = integer(input.fixedCommissionCents,'Comisión fija inválida');
    commissionCents = base === 0 ? 0 : fixed;
  } else throw new RangeError('Modo de comisión inválido');
  const requiresReview = commissionCents > base || paid-tax-directFeeCents-adjustment < 0 ||
    (mode === 'fixed' && adjustment > 0);
  return {
    ruleVersion: NET_COMMISSION_RULE.version, currency: input.currency,
    paidCents: paid, indirectTaxCents: tax, directFeeCents, contractAdjustmentCents: adjustment,
    netCommercialBaseCents: base, commissionCents,
    remainingCommercialCents: paid-tax-directFeeCents-adjustment-commissionCents,
    evidence: input.evidence,
    requiresReview, // eligibility still depends on hold, contract, refunds and approval
    settlementEligible: false
  };
}

export function simulateNetAgreement(input) {
  const regular = integer(input.regularPriceCents, 'Precio inválido');
  if (!regular) throw new RangeError('Precio inválido');
  const discountMode = input.discountMode ?? 'percentage';
  const discount = discountMode === 'percentage' ? ratio(regular, integer(input.discountBps,'Descuento inválido',10000)) :
    discountMode === 'fixed' ? integer(input.discountCents,'Descuento inválido',regular) : (()=>{throw new RangeError('Modo de descuento inválido')})();
  const paid = regular - discount;
  const indirectTaxCents = integer(input.indirectTaxCents, 'Impuesto indirecto obligatorio', paid);
  const directFees = [
    {kind:'processing',ref:'sim:processing',amountCents:integer(input.processingFeeCents,'Cargo de procesamiento obligatorio')},
    {kind:'mor',ref:'sim:mor',amountCents:integer(input.morFeeCents,'Cargo MoR obligatorio')}
  ];
  const commission = calculateNetCommission({...input, paidCents:paid, indirectTaxCents, directFees, contractAdjustmentCents:0, evidence:'estimated'});
  const generation = integer(input.generationCostCents,'Costo de generación obligatorio');
  const other = integer(input.otherVariableCostCents,'Otros costos variables obligatorios');
  const payout = integer(input.payoutCostCents,'Costo de liquidación obligatorio');
  const volume = integer(input.monthlyVolume,'Volumen mensual inválido',100000);
  const refundBps = integer(input.refundBps,'Tasa de devoluciones inválida',10000);
  const fixedCosts = integer(input.monthlyFixedCostCents,'Costos fijos mensuales obligatorios');
  // Conservative model: full refunded orders retain assumed direct fees and
  // generation/other costs, no commission retained, no tax retained. Actual
  // refunds require transaction-level evidence and contract review.
  const unitContribution = commission.remainingCommercialCents-generation-other-payout;
  const refundedUnitContribution = -commission.directFeeCents-generation-other;
  const nonRefunded = volume - ratio(volume,refundBps);
  const refunded = volume - nonRefunded;
  const monthlyContribution = nonRefunded*unitContribution + refunded*refundedUnitContribution;
  const monthlyAfterFixed = monthlyContribution-fixedCosts;
  const weightedNumerator = BigInt(unitContribution)*BigInt(10000-refundBps)+BigInt(refundedUnitContribution)*BigInt(refundBps);
  const breakEvenVolume = weightedNumerator > 0n
    ? Number((BigInt(fixedCosts)*10000n+weightedNumerator-1n)/weightedNumerator) : null;
  return {...commission, isSimulation:true, regularPriceCents:regular, discountCents:discount,
    generationCostCents:generation, otherVariableCostCents:other,payoutCostCents:payout,
    unitContributionCents:unitContribution,
    marginBps:paid ? Math.round(unitContribution*10000/paid) : null,
    nonRefundedVolume:nonRefunded,refundedVolume:refunded, monthlyContributionCents:monthlyContribution,
    monthlyAfterFixedCents:monthlyAfterFixed,annualAfterFixedCents:monthlyAfterFixed*12,
    breakEvenVolume, agreementViable:!commission.requiresReview && paid>0 && unitContribution>=0 && weightedNumerator>0n,
    assumption:'Devolución total: conserva cargos directos y costos de generación/otros; sin comisión ni impuesto retenidos. Liquidación solo de venta no devuelta.'
  };
}
