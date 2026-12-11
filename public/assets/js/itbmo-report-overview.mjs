// Read-only helpers for the accounting reports. No fictitious example activity.
export function defaultReportCurrency(currencies) {
  const codes = currencies.map(row => row.currency);
  return codes.includes('CRC') ? 'CRC' : (codes[0] || '');
}
export function completeAccountRows(accounts, postedRows) {
  // Any returned historical account must remain visible. Catalog accounts not returned
  // by the successful balance query have no reported movement/balance in that period.
  const rows = new Map(postedRows.map(row => [row.code, {...row, hasReportedBalance: true}]));
  for (const account of accounts) {
    if (account.postable && !rows.has(account.code)) {
      rows.set(account.code, {code:account.code,name:account.name,initial:'0.00',debit:'0.00',
        credit:'0.00',closing:'0.00',hasReportedBalance:false});
    }
  }
  return [...rows.values()].sort((a,b)=>a.code.localeCompare(b.code));
}
export function journalPageRows(entries) {
  return entries.flatMap(entry => {
    const reference=entry.billing_capture_reference||entry.paypal_movement_reference||entry.refund_paypal_reference||entry.fee_paypal_reference||entry.id;
    return (entry.lines||[]).map(line=>[entry.id,entry.entry_date,reference,entry.currency,line.code,line.account?.name||'',line.debit,line.credit]);
  });
}
// Call on initial panel activation, never fetch private data for an unmounted panel.
export function loadOnce(load) {
  let started=false;
  return () => { if (!started) {started=true;return load();} };
}
