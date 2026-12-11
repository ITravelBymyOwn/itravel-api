// Read-only sources: entity membership is checked by the caller and each financial RPC.
// Never treat accounting balances or document treatment flags as conclusive fiscal amounts.
export async function collectTaxSources(rest,{entity,profile,from,to}) {
  const currencies=await rest('/accounting_entity_currencies?'+new URLSearchParams({entity_key:'eq.'+entity,select:'currency',order:'currency.asc'}));
  const reports=await Promise.all(currencies.map(async ({currency})=>{
    const report=await rest('/rpc/itbmo_financial_summary',{method:'POST',body:JSON.stringify({p_entity:entity,p_profile:profile,p_from:from,p_to:to,p_currency:currency})});
    if(report?.status!=='ok')throw Error('No se pudo consultar el respaldo contable');
    return {currency,opening_posted:report.opening_posted,position:report.position,results:report.results};
  }));
  const query=new URLSearchParams({entity_key:'eq.'+entity,ready:'eq.true',direction:'eq.expense',select:'id,currency,jurisdiction,document_kind,subtotal::text,tax::text,total::text,vat_treatment,income_tax_treatment',order:'issue_date.asc,id.asc',limit:'501'});
  query.append('issue_date','gte.'+from);query.append('issue_date','lte.'+to);
  const salesQuery=new URLSearchParams({entity_key:'eq.'+entity,select:'currency,source_rule,billing_payment_id,refund_sale_entry_id,billing:accounting_billing_sales!accounting_journal_entries_billing_payment_id_fkey(territorial_treatment,fiscal_status,document_type,net_amount::text,vat_amount::text),lines:accounting_journal_lines(code,debit::text,credit::text)',or:'(billing_payment_id.not.is.null,refund_sale_entry_id.not.is.null)',order:'entry_date.asc,id.asc',limit:'501'});
  salesQuery.append('entry_date','gte.'+from);salesQuery.append('entry_date','lte.'+to);
  const [documents,sales]=await Promise.all([rest('/accounting_documents?'+query),rest('/accounting_journal_entries?'+salesQuery)]);
  const truncated=documents.length>500;
  // No document ID or personal details transmitted to browser.
  const counts={total:documents.length,eligible_crc:0,pending:0,foreign:0,notes:0};
  let tax=0n,base=0n; const amount=value=>/^\d+(?:\.\d{1,5})?$/.test(String(value??''))?BigInt(String(value).split('.')[0])*100000n+BigInt((String(value).split('.')[1]||'').padEnd(5,'0')):null;
  for(const d of documents){
    if(d.currency!=='CRC'||d.jurisdiction!=='CR'){counts.foreign++;continue;}
    if(!['invoice','receipt'].includes(d.document_kind)){counts.notes++;continue;}
    if(d.vat_treatment!=='eligible'){if(['pending','partial'].includes(d.vat_treatment))counts.pending++;continue;}
    const t=amount(d.tax),b=amount(d.subtotal);
    if(t===null||b===null){counts.pending++;continue;}
    counts.eligible_crc++;tax+=t;base+=b;
  }
  const format=n=>{const rounded=(n+500n)/1000n;return (rounded/100n)+'.'+String(rounded%100n).padStart(2,'0');};
  // Only the accepted, posted checkout subset, no assumption regarding other receipts.
  // With refunds, a distinct fiscal classification is required before allocating by rate.
  let salesBase=0n,salesTax=0n,salesCount=0,salesReview=0;
  for(const entry of sales){
    const bill=entry.billing;
    if(entry.refund_sale_entry_id||entry.currency!=='CRC'||entry.source_rule!=='paypal_itinerary_sale_v1'||bill?.fiscal_status!=='accepted'){salesReview++;continue;}
    if(bill.territorial_treatment!=='domestic'||!['01','04'].includes(bill.document_type)){salesReview++;continue;}
    const originalBase=amount(bill.net_amount),originalTax=amount(bill.vat_amount);
    if(originalBase===null||originalBase===0n||originalTax===null||originalTax===0n){salesReview++;continue;}
    // Checkout standard-tax candidate requires original amounts to reconcile to a single 13% line.
    const expected=(originalBase*13n+50000n)/100000n*1000n;
    if(expected!==originalTax){salesReview++;continue;}
    let net=0n,vat=0n,valid=true;
    for(const line of entry.lines||[]){if(!['4100','2200'].includes(line.code))continue;const d=amount(line.debit),c=amount(line.credit);if(d===null||c===null){valid=false;break;}if(line.code==='4100')net+=c-d;else vat+=c-d;}
    if(!valid||net<=0n||vat<=0n){salesReview++;continue;}
    salesCount++;salesBase+=net;salesTax+=vat;
  }
  return {status:'reference',reports,sales:{count:salesCount,review:salesReview,truncated:sales.length>500,
    domestic_13_base:salesCount&&salesReview===0&&sales.length<=500?format(salesBase):null,
    domestic_13_tax:salesCount&&salesReview===0&&sales.length<=500?format(salesTax):null},documents:{...counts,truncated,
    eligible_crc_tax:truncated||!counts.eligible_crc?null:format(tax),
    eligible_crc_base:truncated||!counts.eligible_crc?null:format(base)}};
}
