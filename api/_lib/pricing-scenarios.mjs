// Scenario engine. The live checkout does not import this module.
export const commercialPolicy = Object.freeze({
  globalPriceCents: 1199,
  standardDiscountBps: 2000,
  initialCommissionBps: 3000,
  maximumCommissionBps: 4000,
  regionalPricingEnabled: false,
  experimentEnabled: false,
  experimentPriceCents: Object.freeze([999, 1199, 1299])
});

function integer(value, maximum, label) {
  if (!Number.isSafeInteger(value) || value < 0 || value > maximum) throw new RangeError(label);
  return value;
}

function multiplyDivide(value, numerator, denominator) {
  return Number((BigInt(value) * BigInt(numerator) + BigInt(Math.floor(denominator / 2))) / BigInt(denominator));
}

export function quoteScenario({
  taxBps,
  taxIncluded,
  experimentPriceCents,
  market,
  regionalPolicy,
  commissionBps = commercialPolicy.initialCommissionBps,
  costCents,
  fx
}) {
  if (typeof taxIncluded !== 'boolean') throw new TypeError('Se requiere el tratamiento del impuesto.');
  integer(taxBps, 10000, 'Tarifa fiscal inválida');
  integer(commissionBps, commercialPolicy.maximumCommissionBps, 'Comisión fuera de política');
  if (experimentPriceCents !== undefined && !commercialPolicy.experimentPriceCents.includes(experimentPriceCents)) {
    throw new RangeError('Precio de escenario inválido');
  }
  const regionalEnabled = regionalPolicy?.enabled ?? commercialPolicy.regionalPricingEnabled;
  if (regionalEnabled && !/^[A-Z]{2}$/.test(market || '')) throw new RangeError('Mercado inválido');
  const localRule = regionalEnabled && Object.hasOwn(regionalPolicy?.priceCentsByMarket ?? {}, market)
    ? regionalPolicy.priceCentsByMarket[market] : undefined;
  const regularCents = experimentPriceCents ?? localRule ?? commercialPolicy.globalPriceCents;
  if (!integer(regularCents, 100000000, 'Precio inválido')) throw new RangeError('Precio inválido');
  const discountCents = multiplyDivide(regularCents, commercialPolicy.standardDiscountBps, 10000);
  const discountedCents = regularCents - discountCents;
  const netCents = taxIncluded ? multiplyDivide(discountedCents, 10000, 10000 + taxBps) : discountedCents;
  const taxCents = taxIncluded ? discountedCents - netCents : multiplyDivide(netCents, taxBps, 10000);
  const customerCents = netCents + taxCents;
  const commissionCents = multiplyDivide(netCents, commissionBps, 10000);
  const expectedCosts = ['merchantOfRecord', 'processing', 'ai', 'infrastructure', 'other'];
  const totalCostCents = expectedCosts.reduce((sum, key) => sum + integer(costCents?.[key], 100000000, key), 0);
  const marginCents = netCents - commissionCents - totalCostCents;
  let localEstimate = null;
  if (fx) {
    const { currency, localMinorUnitsPerUsdNumerator, denominator, source, timestamp } = fx;
    if (!/^[A-Z]{3}$/.test(currency) || !source || !Number.isFinite(Date.parse(timestamp)) ||
        integer(localMinorUnitsPerUsdNumerator, 1000000000, 'Tipo de cambio inválido') === 0 ||
        integer(denominator, 1000000000, 'Denominador inválido') === 0) throw new RangeError('Cotización local inválida');
    localEstimate = {
      currency, source, timestamp,
      minorUnits: multiplyDivide(customerCents, localMinorUnitsPerUsdNumerator, 100 * denominator)
    };
  }
  return { regularCents, discountCents, customerCents, netCents, taxCents, commissionCents, totalCostCents, marginCents, localEstimate };
}
