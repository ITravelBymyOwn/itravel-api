// Read-only settlement preview. Estimates are not provider quotes or payment authorizations.
export const PAYOUT_POLICY = Object.freeze({
  minimum_default_cents:2500,
  rate_bps:200,
  cap_cents:100,
  currency:'USD',
  source:'https://www.paypal.com/cr/business/paypal-business-fees',
  checked_on:'2026-12-19'
});
const money = v => (typeof v==='number'||typeof v==='string'&&/^-?\d+$/.test(v))&&Number.isSafeInteger(Number(v))?Number(v):null;
const email = v => typeof v==='string'&&v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
const openStates = new Set(['prepared','submitting','processing','review']);
export function payoutReview({partner,balance,jobs,minimum=PAYOUT_POLICY.minimum_default_cents,now=new Date()}){
  const min=money(minimum), payable=money(balance?.payable_cents),pending=money(balance?.pending_cents);
  const period=now.toISOString().slice(0,7)+'-01';
  const method=partner?.payout_method==='paypal'?'paypal':partner?.payout_method?'other':'missing';
  const recipientOnFile=method==='paypal'&&email(partner?.payout_reference);
  const safe=Number.isSafeInteger(min)&&min>0&&balance?.currency==='USD'&&payable!==null&&pending!==null&&Array.isArray(jobs);
  const base={status:'data_unavailable',method,recipient_on_file:recipientOnFile,payable_cents:safe?payable:null,
    pending_cents:safe?pending:null,minimum_cents:Number.isSafeInteger(min)&&min>0?min:null,
    fee_estimate_cents:null,total_estimate_cents:null,payment_enabled:false,period};
  if(!safe)return base;
  if(jobs.some(x=>openStates.has(x?.state)))return {...base,status:'batch_in_progress'};
  if(payable<0||pending<0)return {...base,status:'balance_review'};
  if(jobs.some(x=>x?.period===period))return {...base,status:'period_already_recorded'};
  if(payable===0)return {...base,status:'no_available_balance'};
  if(!recipientOnFile)return {...base,status:method==='other'?'alternative_review':'recipient_missing'};
  if(payable<min)return {...base,status:'below_minimum'};
  if(payable>2147483647)return {...base,status:'balance_review'};
  const fee=Math.min(PAYOUT_POLICY.cap_cents,Math.round(payable*PAYOUT_POLICY.rate_bps/10000));
  return {...base,status:'review_candidate',fee_estimate_cents:fee,total_estimate_cents:payable+fee};
}
