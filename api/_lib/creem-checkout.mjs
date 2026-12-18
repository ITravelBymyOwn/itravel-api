import { createHmac, timingSafeEqual } from 'node:crypto';

export const CREEM_BRANCH = 'preview/creem-checkout';
export const creemId = (value, prefix) => typeof value === 'string' &&
  new RegExp('^' + prefix + '_[A-Za-z0-9]{1,100}$').test(value);
const objectId = value => typeof value === 'string' ? value : value?.id;

// Buyer coverage, not merchant/payout coverage. Source: https://docs.creem.io/merchant-of-record/supported-countries (2026-12-17).
// CR uses PayPal; former Netherlands Antilles territories are conservatively excluded pending clarification.
// CREEM remains responsible for region-level screening, e.g. restricted regions of Ukraine.
export const CREEM_SUPPORTED_MARKETS = Object.freeze('AD AE AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BJ BL BM BN BO BR BS BT BV BW BZ CA CC CH CI CK CL CM CN CO CV CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HU ID IE IL IM IN IO IS IT JE JM JO JP KE KG KH KI KM KN KR KW KY KZ LA LB LC LI LK LR LS LT LU LV MA MC MD ME MF MG MH MK MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RW SA SB SC SE SG SH SI SJ SK SL SM SN SR ST SV SZ TC TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VG VI VN VU WF WS YT ZA ZM'.split(' '));

function parseMarkets(value) {
  const requested = String(value || '').trim();
  return requested === 'ALL_SUPPORTED' ? [...CREEM_SUPPORTED_MARKETS] : [...new Set(requested.split(',')
    .map(code => code.trim().toUpperCase()).filter(code => CREEM_SUPPORTED_MARKETS.includes(code)))];
}

export function creemConfig(env) {
  const live = env.VERCEL_ENV === 'production';
  if (live) {
    // Explicit launch gate; never inherit the test credentials or QA database.
    if (env.VERCEL_GIT_COMMIT_REF !== 'main' || env.ITBMO_CREEM_LIVE_ENABLED !== 'true' ||
        env.SUPABASE_URL?.replace(/\/$/, '') !== 'https://llmkqdgkogscdhczshpo.supabase.co' ||
        env.ITBMO_CAMPAIGN_SHARED_DATABASE === 'true' || env.ITBMO_ADMIN_TEST_BYPASS === 'true' ||
        env.ITBMO_PREVIEW_PAYMENT_BYPASS !== 'false' || env.PAYPAL_ENV !== 'live' ||
        !env.PAYPAL_CLIENT_ID?.trim() || !env.PAYPAL_CLIENT_SECRET?.trim() ||
        !env.CREEM_API_KEY?.startsWith('creem_') || env.CREEM_API_KEY.startsWith('creem_test_') ||
        !env.CREEM_WEBHOOK_SECRET?.trim() || !creemId(env.CREEM_PRODUCT_ID,'prod') ||
        !creemId(env.CREEM_PARTNER_PRODUCT_ID,'prod') || env.CREEM_PRODUCT_ID === env.CREEM_PARTNER_PRODUCT_ID) return null;
    const markets = parseMarkets(env.ITBMO_CREEM_LIVE_MARKETS);
    if (!markets.length) return null;
    return {mode:'prod',environment:'live',markets,product:env.CREEM_PRODUCT_ID,partnerProduct:env.CREEM_PARTNER_PRODUCT_ID,
      returnUrl:'https://www.itravelbymyown.com/creem-return.html',apiKey:env.CREEM_API_KEY,webhookSecret:env.CREEM_WEBHOOK_SECRET};
  }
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
  const markets = parseMarkets(env.ITBMO_CREEM_MARKETS);
  if (!markets.length) return null;
  return {
    mode:'test', environment:'sandbox', markets, product, partnerProduct, returnUrl: 'https://' + alias + '/creem-return.html',
    apiKey: env.CREEM_TEST_API_KEY, webhookSecret: env.CREEM_TEST_WEBHOOK_SECRET
  };
}

export async function creemRequest(config, resource, { id, body, fetcher = fetch } = {}) {
  if (!['test','prod'].includes(config?.mode) || !['checkouts','products','transactions'].includes(resource)) throw new Error('CREEM_CONFIG_INVALID');
  const url = new URL('/v1/' + resource, config.mode === 'prod' ? 'https://api.creem.io' : 'https://test-api.creem.io');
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

export function matchesProduct(product, id, cents, mode='test') {
  return product?.id === id && product.mode === mode && product.price === cents &&
    product.currency === 'USD' && product.billing_type === 'onetime' && product.tax_mode === 'inclusive';
}

export function checkoutMatches(payment, checkout, mode='test') {
  const environment = mode === 'prod' ? 'live' : 'sandbox';
  return payment?.metadata?.provider_environment === environment && creemId(checkout?.id, 'ch') && checkout.mode === mode &&
    (!payment.provider_order_id || checkout.id === payment.provider_order_id) &&
    checkout.request_id === payment.id && checkout.metadata?.itbmo_payment_id === payment.id &&
    checkout.units === 1 && objectId(checkout.product) === payment.metadata.creem_product_id;
}

export function hostedCheckout(value, mode='test') {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && (mode === 'prod' ? ['creem.io','www.creem.io','checkout.creem.io'] : ['creem.io','checkout.creem.io','test-checkout.creem.io']).includes(url.hostname) &&
        !url.port && !url.username && !url.password) return url.href;
  } catch {}
  return null;
}

export function creemTransactionId(checkout) {
  return objectId(checkout?.order?.transaction);
}

export function confirmCreemTransaction(payment, checkout, transaction, mode='test') {
  const gross = Math.round(Number(payment.amount) * 100);
  const tax = transaction?.tax_amount ?? 0;
  const refunded = transaction?.refunded_amount ?? 0;
  if (!checkoutMatches(payment, checkout, mode) || checkout.status !== 'completed' ||
      !creemId(checkout.order?.id, 'ord') ||
      !creemId(transaction?.id, 'tran') || transaction.id !== creemTransactionId(checkout) ||
      objectId(transaction.order) !== checkout.order.id || transaction.mode !== mode ||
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
