import {verifyPayoutReply} from './creator-payout-provider.mjs';
import { createHash, timingSafeEqual } from 'node:crypto';
import { PAYOUT_POLICY } from './creator-payout-review.mjs';

// Only the isolated VELYRA preview changes its QA payout threshold.
const velyraSandbox = (env,environment) => environment==='sandbox' && env.VERCEL_ENV==='preview' && env.VERCEL_GIT_COMMIT_REF==='preview/astra';
const sandboxMinimum = (env,environment) => velyraSandbox(env,environment) ? PAYOUT_POLICY.minimum_default_cents : Number(env.ITBMO_CREATOR_MIN_PAYOUT_CENTS || 2500);

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const batchId = /^[A-Z0-9]{1,50}$/i;
const balanceView = '/creator_payout_balances';
const table = '/creator_payouts';
const payoutEndpoint = '/v1/payments/payouts';
const hash = input => createHash('sha256').update(input).digest();

export function canOperateCreatorPayouts(authorization, env, paypalEnvironment) {
  const secret = env.ITBMO_CREATOR_PAYOUT_SECRET;
  if (typeof secret !== 'string' || secret.length < 32 ||
      !timingSafeEqual(hash(String(authorization || '')), hash('Bearer ' + secret)) ||
      env.ITBMO_CREATOR_PAYOUTS_ENABLED !== 'true') return false;

  if (paypalEnvironment === 'sandbox') {
    const qaUrl = env.ITBMO_CREATOR_PAYOUT_QA_SUPABASE_URL;
    return env.VERCEL_ENV === 'preview' && Boolean(qaUrl) && qaUrl === env.SUPABASE_URL;
  }
  return paypalEnvironment === 'live' && env.VERCEL_ENV === 'production' &&
    env.ITBMO_CREATOR_LIVE_PAYOUTS_ENABLED === 'true';
}

export function paypalPayoutPayload(payout) {
  return {
    sender_batch_header: { sender_batch_id: payout.id, email_subject: 'ITBMO creator commission' },
    items: [{
      recipient_type: 'EMAIL',
      receiver: payout.recipient,
      amount: { value: (payout.amount_cents / 100).toFixed(2), currency: payout.currency },
      sender_item_id: payout.id
    }]
  };
}

function itemState(item) {
  switch (item.transaction_status) {
    case 'SUCCESS': return 'paid';
    case 'RETURNED':
    case 'REFUNDED': return 'returned';
    case 'FAILED':
    case 'DENIED':
    case 'BLOCKED': return 'failed';
    default: return 'processing';
  }
}

export async function creatorPayoutAction(body, { database, paypal, environment, env=process.env }) {
  const action = body.action;
  if (action === 'creator_payout_balances') {
    const rows = await database(`${balanceView}?select=creator_id,creator_code,display_name,currency,pending_cents,payable_cents&paypal_environment=eq.${environment}&order=creator_code&limit=500`);
    return { ok: true, balances: rows };
  }

  if (action === 'creator_payout_prepare') {
    if (!uuid.test(body.creator_id || '') || !Number.isSafeInteger(body.amount_cents) ||
        body.amount_cents <= 0 || body.amount_cents > 2147483647) return { ok: false, code: 'INVALID_AMOUNT_OR_CREATOR' };
    if (velyraSandbox(env,environment) && body.amount_cents < sandboxMinimum(env,environment)) return { ok:false, code:'PAYOUT_BELOW_MINIMUM' };
    // Until a persistent, versioned approval flow exists, do not reserve a balance through the legacy route.
    if (velyraSandbox(env,environment)) return {ok:false,code:'VELYRA_PAYOUT_REVIEW_ONLY'};
    const row = await database('/rpc/itbmo_prepare_creator_payout', {
      method: 'POST',
      body: JSON.stringify({ p_creator: body.creator_id, p_environment: environment, p_amount_cents: body.amount_cents })
    });
    if (!row) return { ok: false, code: 'PAYOUT_BALANCE_CHANGED_OR_UNAVAILABLE' };
    return { ok: true, payout_id: row.id, state: row.state, amount_cents: row.amount_cents };
  }

  if (!uuid.test(body.payout_id || '')) return { ok: false, code: 'INVALID_PAYOUT' };
  const path = `${table}?id=eq.${body.payout_id}&paypal_environment=eq.${environment}`;
  const rows = await database(path + '&limit=1');
  const payout = rows?.[0];
  if (!payout) return { ok: false, code: 'PAYOUT_NOT_FOUND' };

  async function patch(stateFilter, fields) {
    return database(path + stateFilter, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(fields)
    });
  }

  if (action === 'creator_payout_submit') {
    if (payout.provider_batch_id) return { ok: true, state: payout.state };
    if (payout.state === 'submitting') return { ok: false, code: 'PAYOUT_OUTCOME_NEEDS_RECONCILIATION' };
    if (payout.state !== 'prepared' || body.amount_cents !== payout.amount_cents) {
      return { ok: false, code: 'PAYOUT_NOT_APPROVED_FOR_AMOUNT' };
    }
    // Before sending a live batch, reconcile refunds/disputes and recipient details.
    // This version deliberately does not transmit live funds from the payout endpoint.
    if (environment !== 'sandbox') return { ok: false, code: 'LIVE_RECONCILIATION_REQUIRED' };

    if (velyraSandbox(env,environment) && payout.amount_cents < sandboxMinimum(env,environment)) return { ok:false, code:'PAYOUT_BELOW_MINIMUM' };
    if (velyraSandbox(env,environment)) return {ok:false,code:'VELYRA_ADMIN_APPROVAL_REQUIRED'};
    const reserved = await database('/rpc/itbmo_start_creator_payout', {
      method: 'POST',
      body: JSON.stringify({ p_payout: payout.id, p_environment: environment, p_amount_cents: payout.amount_cents })
    });
    if (!reserved) return { ok: false, code: 'PAYOUT_BALANCE_CHANGED_OR_UNAVAILABLE' };
    const result = await paypal(payoutEndpoint, {
      method: 'POST',
      headers: { 'PayPal-Request-Id': payout.id },
      body: JSON.stringify(paypalPayoutPayload(reserved))
    });
    const providerId = result?.batch_header?.payout_batch_id;
    if (!batchId.test(providerId || '')) return { ok: false, code: 'PAYOUT_PROVIDER_ID_MISSING' };
    await patch('&state=eq.submitting', { provider_batch_id: providerId, state: 'processing' });
    return { ok: true, state: 'processing' };
  }

  if (action === 'creator_payout_reconcile' && batchId.test(payout.provider_batch_id || '')) {
    const details = await paypal(`${payoutEndpoint}/${payout.provider_batch_id}`);
    if(velyraSandbox(env,environment)){
      const checked=verifyPayoutReply(payout,details);
      if(!checked.verified)return {ok:false,code:'PAYOUT_PROVIDER_REVIEW_REQUIRED',state:payout.state};
      const state=checked.status;
      if((payout.state==='paid'&&state!=='returned')||['failed','returned'].includes(payout.state))return {ok:true,state:payout.state};
      const updated=await patch('&state=eq.'+payout.state,{state});
      if(!Array.isArray(updated)||updated.length!==1)return {ok:false,code:'PAYOUT_STATE_CHANGED'};
      return {ok:true,state,fee_cents:checked.fee_cents};
    }
    const item = details?.items?.find(value => value.payout_item?.sender_item_id === payout.id);
    if (!item) return { ok: true, state: payout.state };
    const state = itemState(item);
    if ((payout.state === 'paid' && state !== 'returned') ||
        ['failed','returned'].includes(payout.state)) return { ok: true, state: payout.state };
    await patch(`&state=eq.${payout.state}`, { state });
    return { ok: true, state };
  }
  return { ok: false, code: 'PAYOUT_ACTION_UNAVAILABLE' };
}

// A bounded QA settlement pass. Repeated calls reuse the monthly database record.
export async function runSandboxCreatorSettlement({ database, paypal, environment, env=process.env }) {
  if (environment !== 'sandbox') return { ok: false, code: 'SANDBOX_REQUIRED' };
  const minimum = sandboxMinimum(env,environment);
  if (!Number.isSafeInteger(minimum) || minimum < 1 || minimum > 2147483647) {
    return { ok: false, code: 'INVALID_PAYOUT_MINIMUM' };
  }
  const jobs = await database(
    '/creator_payouts?select=id&paypal_environment=eq.sandbox&state=eq.processing&order=created_at&limit=5'
  );
  const results = [];
  const tools = { database, paypal, environment, env };
  for (const job of jobs) {
    try {
      const result = await creatorPayoutAction({ action: 'creator_payout_reconcile', payout_id: job.id }, tools);
      results.push({ payout_id: job.id, ...result });
    } catch {
      results.push({ payout_id: job.id, ok: false, code: 'RECONCILIATION_FAILED' });
    }
  }
  const month = new Date().toISOString().slice(0, 7) + '-01';
  const existing = await database(
    '/creator_payouts?select=creator_id&paypal_environment=eq.sandbox&or=(period.eq.' + month +
    ',state.in.(prepared,submitting,processing,review))'
  );
  const excluded = existing.map(row => row.creator_id).filter(value => uuid.test(value));
  const withoutExisting = excluded.length ? '&creator_id=not.in.(' + excluded.join(',') + ')' : '';
  const balances = await database(
    balanceView + '?select=creator_id,payable_cents&paypal_environment=eq.sandbox&payable_cents=gte.' +
    minimum + withoutExisting + '&order=creator_id&limit=5'
  );
  for (const balance of balances) {
    const amount = Number(balance.payable_cents);
    if (velyraSandbox(env,environment)) {
      results.push({creator_id:balance.creator_id,ok:true,state:'review_candidate',amount_cents:amount,payment_enabled:false});
      continue;
    }
    try {
      const prepared = await creatorPayoutAction({
        action: 'creator_payout_prepare', creator_id: balance.creator_id, amount_cents: amount
      }, tools);
      const result = prepared.ok ? await creatorPayoutAction({
        action: 'creator_payout_submit', payout_id: prepared.payout_id, amount_cents: amount
      }, tools) : prepared;
      results.push({ creator_id: balance.creator_id, ...result });
    } catch {
      results.push({ creator_id: balance.creator_id, ok: false, code: 'PAYOUT_NEEDS_REVIEW' });
    }
  }
  return { ok: true, results };
}
