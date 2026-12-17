import { createHmac, timingSafeEqual } from 'node:crypto';

export const CREEM_BRANCH = 'preview/creem-checkout';
export const creemId = (value, prefix) => typeof value === 'string' &&
  new RegExp('^' + prefix + '_[A-Za-z0-9]{1,100}$').test(value);
const objectId = value => typeof value === 'string' ? value : value?.id;

export function creemConfig(env) {
  if (env.VERCEL_ENV !== 'preview' || env.VERCEL_GIT_COMMIT_REF !== CREEM_BRANCH ||
      env.SUPABASE_URL?.replace(/\/$/, '') !== 'https://gpfoqnnznncqisunmrlc.supabase.co' ||
      env.ITBMO_CAMPAIGN_SHARED_DATABASE === 'true' || env.ITBMO_PREVIEW_PAYMENT_BYPASS !== 'false' ||
      env.ITBMO_ADMIN_TEST_BYPASS === 'true' || env.ITBMO_CREEM_TEST_ENABLED !== 'true' ||
      !env.CREEM_TEST_API_KEY?.startsWith('creem_test_') || !env.CREEM_TEST_WEBHOOK_SECRET?.trim()) return null;

  const product = env.CREEM_TEST_PRODUCT_ID;
  const partnerProduct = env.CREEM_TEST_PARTNER_PRODUCT_ID;
  if (!creemId(product, 'prod') || (partnerProduct &&
      (!creemId(partnerProduct, 'prod') || product === partnerProduct))) return null;
  const alias = env.VERCEL_BRANCH_URL;
  if (!alias || !/^[a-z0-9-]+\.vercel\.app$/i.test(alias)) return null;
  const markets = [...new Set((env.ITBMO_CREEM_MARKETS || '').split(',')
    .map(value => value.trim().toUpperCase()).filter(value => /^[A-Z]{2}$/.test(value) && value !== 'CR'))];
  if (!markets.length) return null;
  return {
    markets, product, partnerProduct, returnUrl: 'https://' + alias + '/creem-return.html',
    apiKey: env.CREEM_TEST_API_KEY, webhookSecret: env.CREEM_TEST_WEBHOOK_SECRET
  };
}

export async function creemRequest(config, resource, { id, body, fetcher = fetch } = {}) {
  const url = new URL('/v1/' + resource, 'https://test-api.creem.io');
  if (id) url.searchParams.set({ checkouts:'checkout_id', products:'product_id', transactions:'transaction_id' }[resource], id);
  const response = await fetcher(url, {
    method: body ? 'POST' : 'GET',
    headers: { 'x-api-key': config.apiKey, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(9000)
  });
  if (!response.ok) {
    const error = new Error('CREEM_REQUEST_FAILED');
    error.providerStatus = response.status;
    throw error;
  }
  return response.json();
}

export function matchesProduct(product, id, cents) {
  return product?.id === id && product.mode === 'test' && product.price === cents &&
    product.currency === 'USD' && product.billing_type === 'onetime' && product.tax_mode === 'inclusive';
}

export function checkoutMatches(payment, checkout) {
  return creemId(checkout?.id, 'ch') && checkout.mode === 'test' &&
    (!payment.provider_order_id || checkout.id === payment.provider_order_id) &&
    checkout.request_id === payment.id && checkout.metadata?.itbmo_payment_id === payment.id &&
    checkout.units === 1 && objectId(checkout.product) === payment.metadata.creem_product_id;
}

export function hostedCheckout(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && ['creem.io', 'checkout.creem.io', 'test-checkout.creem.io'].includes(url.hostname) &&
        !url.port && !url.username && !url.password) return url.href;
  } catch {}
  return null;
}

export function creemTransactionId(checkout) {
  return objectId(checkout?.order?.transaction);
}

export function confirmCreemTransaction(payment, checkout, transaction) {
  const gross = Math.round(Number(payment.amount) * 100);
  const tax = transaction?.tax_amount ?? 0;
  const refunded = transaction?.refunded_amount ?? 0;
  if (!checkoutMatches(payment, checkout) || checkout.status !== 'completed' ||
      !creemId(checkout.order?.id, 'ord') ||
      !creemId(transaction?.id, 'tran') || transaction.id !== creemTransactionId(checkout) ||
      objectId(transaction.order) !== checkout.order.id || transaction.mode !== 'test' ||
      transaction.type !== 'payment' || transaction.currency !== 'USD' ||
      transaction.amount_paid !== gross || transaction.tax_country !== payment.metadata.billing_country ||
      !Number.isInteger(tax) || tax < 0 || tax >= gross ||
      !Number.isInteger(refunded) || refunded < 0 || refunded > gross ||
      !['paid', 'partially_refunded', 'refunded', 'chargeback'].includes(transaction.status) ||
      (transaction.status === 'refunded' && refunded !== gross) ||
      (transaction.status === 'partially_refunded' && (refunded <= 0 || refunded >= gross)) ||
      (transaction.status === 'paid' && refunded !== 0)) return null;
  return { checkout: checkout.id, transaction: transaction.id, order: checkout.order.id,
    gross, tax, refunded, status: transaction.status };
}

export function verifyCreemSignature(raw, signature, secret) {
  if (typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac('sha256', secret).update(raw).digest();
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}
