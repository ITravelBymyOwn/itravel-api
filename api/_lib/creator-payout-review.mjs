// Read-only settlement preview. Estimates are not provider quotes or payment authorizations.
export const PAYOUT_POLICY = Object.freeze({
  minimum_default_cents:5000,
  retention_days:15,
  sender_pays_fee:true,
  rate_bps:200,
  cap_cents:100,
  currency:'USD',
  proposed_payment_day:15,
  timezone:'America/Costa_Rica',
  approval:'one_admin_explicit',
  source:'https://www.paypal.com/cr/business/paypal-business-fees',
  checked_on:'2026-12-19'
});
const money = v => (typeof v==='number'||typeof v==='string'&&/^-?\d+$/.test(v))&&Number.isSafeInteger(Number(v))?Number(v):null;
const email = v => typeof v==='string'&&v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
const openStates = new Set(['prepared','submitting','processing','review']);
// Calendar guidance only: does not freeze balances or prepare a batch.
export function nextPayoutDate(now=new Date(),day=PAYOUT_POLICY.proposed_payment_day){
  if(!(now instanceof Date)||!Number.isFinite(now.getTime())||!Number.isInteger(day)||day<1||day>28)return null;
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:PAYOUT_POLICY.timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const part=name=>Number(parts.find(p=>p.type===name)?.value);
  const month=part('month')-1+(part('day')>day?1:0);
  return new Date(Date.UTC(part('year'),month,day)).toISOString().slice(0,10);
}
export function payoutReview({partner,balance,jobs,minimum=PAYOUT_POLICY.minimum_default_cents,now=new Date()}){
  const min=money(minimum), payable=money(balance?.payable_cents),pending=money(balance?.pending_cents);
  const period=nextPayoutDate(now)?.slice(0,7)+'-01';
  const method=partner?.payout_method==='paypal'?'paypal':partner?.payout_method?'other':'missing';
  const recipientOnFile=method==='paypal'&&email(partner?.payout_reference);
  const safe=Number.isSafeInteger(min)&&min>0&&balance?.currency==='USD'&&payable!==null&&pending!==null&&Array.isArray(jobs);
  const base={status:'data_unavailable',method,recipient_on_file:recipientOnFile,payable_cents:safe?payable:null,
    pending_cents:safe?pending:null,minimum_cents:Number.isSafeInteger(min)&&min>0?min:null,
    fee_estimate_cents:null,total_estimate_cents:null,payment_enabled:false,period,
    proposed_date:nextPayoutDate(now),approval:PAYOUT_POLICY.approval,
    retention_days:PAYOUT_POLICY.retention_days,sender_pays_fee:PAYOUT_POLICY.sender_pays_fee,
    funding_verified:false,recipient_verified:false,cutoff_frozen:false};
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
