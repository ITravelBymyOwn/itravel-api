// PayPal notification helpers: inputs are only trusted AFTER provider verification.
export const paypalId = value => typeof value === 'string' && /^[A-Za-z0-9-]{1,100}$/.test(value);
export function usdCents(amount) {
  if (amount?.currency_code !== 'USD' || typeof amount.value !== 'string' ||
      !/^\d+(?:\.\d{1,2})?$/.test(amount.value)) return null;
  const n = Math.round(Number(amount.value) * 100);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}
export function verificationPayload(headers, event, webhookId) {
  if (!paypalId(webhookId) || !event || typeof event !== 'object' || !paypalId(event.id)) return null;
  const fields = {auth_algo:'paypal-auth-algo',cert_url:'paypal-cert-url',transmission_id:'paypal-transmission-id',
    transmission_sig:'paypal-transmission-sig',transmission_time:'paypal-transmission-time'};
  const payload = { webhook_id:webhookId, webhook_event:event };
  for(const [key, header] of Object.entries(fields)) {
    const v = headers?.[header];
    if(typeof v !== 'string' || !v || v.length > 4096) return null;
    payload[key] = v;
  }
  // No outbound fetch to event URLs; PayPal verifies the signed event.
  try {
    const cert = new URL(payload.cert_url);
    if(cert.protocol !== 'https:' || cert.username || cert.password || cert.port ||
      !['api.paypal.com','api-m.paypal.com','api.sandbox.paypal.com','api-m.sandbox.paypal.com'].includes(cert.hostname) ||
      !/^\/v1\/notifications\/certs\/[A-Za-z0-9-]+$/.test(cert.pathname)) return null;
  }catch{ return null; }
  if(payload.auth_algo !== 'SHA256withRSA') return null;
  return payload;
}
export function refundCaptureId(refund) {
  for (const link of refund?.links || []) {
    if(link.rel !== 'up' || link.method !== 'GET') continue;
    try {
      const u = new URL(link.href);
      if(u.protocol !== 'https:' || u.username || u.password || u.port ||
        !['api.paypal.com','api-m.paypal.com','api.sandbox.paypal.com','api-m.sandbox.paypal.com'].includes(u.hostname)) continue;
      const m = u.pathname.match(/^\/v2\/payments\/captures\/([A-Za-z0-9-]{1,100})$/);
      if(m) return m[1];
    } catch {}
  }
  return null;
}
export function verifiedOrderCapture(payment, order, captureId) {
  const unit = order?.purchase_units?.[0];
  const captures = unit?.payments?.captures;
  const c = captures?.find(x=>x.id===captureId);
  if(!paypalId(captureId) || order?.id !== payment.provider_order_id ||
    order.status !== 'COMPLETED' || order.purchase_units?.length !== 1 || captures?.length !== 1 ||
    unit?.reference_id !== payment.trip_id || unit.custom_id !== payment.id ||
    c?.status !== 'COMPLETED' || usdCents(c.amount) !== Math.round(Number(payment.amount)*100) ||
    payment.currency !== 'USD' || (payment.provider_transaction_id && payment.provider_transaction_id!==captureId)) return null;
  return c;
}
export function adjustmentPatch(payment, {kind, refund, capture, disputeId}) {
  const gross = Math.round(Number(payment.amount)*100);
  if(payment.currency !== 'USD' || !Number.isSafeInteger(gross) || gross<=0 || payment.provider !== 'paypal') return null;
  if(payment.status === 'refunded') return {};
  if(kind === 'dispute') {
    if(!paypalId(disputeId)) return null;
    return {status:'pending',provider_status:'DISPUTED',metadata:{...payment.metadata,paypal_dispute_id:disputeId}};
  }
  if(kind === 'reversed') {
    return {status:'pending',provider_status:'REVERSED',metadata:{...payment.metadata,paypal_reversal_review:true}};
  }
  if(kind !== 'refund' || !paypalId(refund?.id) || refund.status !== 'COMPLETED' ||
    refundCaptureId(refund) !== payment.provider_transaction_id || capture?.id !== payment.provider_transaction_id ||
    usdCents(capture.amount) !== gross || !['REFUNDED','PARTIALLY_REFUNDED'].includes(capture.status)) return null;
  const amount=usdCents(refund.amount);
  const cumulative=usdCents(refund.seller_payable_breakdown?.total_refunded_amount);
  if(!amount || amount>gross || (cumulative!==null && (cumulative<amount || cumulative>gross))) return null;
  const refunds={...(payment.metadata?.paypal_refunds||{})};
  if(Object.hasOwn(refunds,refund.id) && refunds[refund.id]!==amount) return null;
  refunds[refund.id]=amount;
  const summed=Object.values(refunds).reduce((a,b)=>a+b,0);
  if(!Number.isSafeInteger(summed) || summed>gross) return null;
  const previous=Math.round(Number(payment.refund_amount||0)*100);
  const total=capture.status==='REFUNDED'?gross:Math.max(previous,summed,cumulative||0);
  if(total>gross || (capture.status==='PARTIALLY_REFUNDED' && total>=gross)) return null;
  const full=total===gross;
  const suspended=['DISPUTED','REVERSED'].includes(payment.provider_status);
  return {status:full?'refunded':payment.status,provider_status:full?'REFUNDED':suspended?payment.provider_status:'PARTIALLY_REFUNDED',
    refund_amount:total/100,provider_refund_id:refund.id,metadata:{...payment.metadata,paypal_refunds:refunds}};
}
export function canCapturePayPal(payment) {
  return payment.status === 'pending' && !['DISPUTED','REVERSED','REFUNDED','PARTIALLY_REFUNDED'].includes(payment.provider_status) && !payment.refund_amount;
}
