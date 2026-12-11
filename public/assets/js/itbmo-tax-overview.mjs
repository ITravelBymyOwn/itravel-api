// Internal worksheet labels only. These are not official Hacienda casilla mappings.
export function taxInputDefinitions(tax) {
  return tax==='isu' ? [
    ['base','Renta neta fiscal (CRC)'],['used_exemption','Exención usada en salario o pensión (CRC)'],
    ['credits','Créditos fiscales del impuesto confirmados (CRC)'],['payments','Anticipos y retenciones aplicables confirmados (CRC)']
  ] : [['debit','Débito fiscal neto (CRC)'],['credit','Crédito fiscal aplicable del mes (CRC)'],
    ['carry','Saldo anterior aplicable confirmado (CRC)']];
}
export function taxResultRows(tax,result) {
  const definitions=tax==='isu' ? [
    ['exemption','Tramo exento disponible'],['gross','Impuesto antes de créditos'],
    ['after_credits','Impuesto después de créditos'],['payable','Saldo estimado por pagar'],
    ['excess_payments','Exceso de anticipos o retenciones por conciliar']
  ] : [['payable','Saldo estimado por pagar'],['credit_balance','Saldo estimado a favor']];
  return definitions.map(([key,label])=>[label,result?.[key]??null]);
}
export function taxValuePresent(value) {
  return value!==null&&value!==undefined&&String(value).trim()!=='';
}
