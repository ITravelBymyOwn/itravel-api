import { createHmac, timingSafeEqual } from 'node:crypto';

export function paddleConfig(env) {
  if (env.ITBMO_PADDLE_SANDBOX !== 'true' || env.PADDLE_ENV !== 'sandbox' ||
      !env.PADDLE_API_KEY || !/^test_/.test(env.PADDLE_CLIENT_TOKEN || '') ||
      !/^pro_[a-z0-9]+$/.test(env.PADDLE_PRODUCT_ID || '') || !env.PADDLE_WEBHOOK_SECRET) return null;
  const markets = [...new Set((env.ITBMO_PADDLE_MARKETS || '').split(',').map(code => code.trim().toUpperCase()))]
    .filter(code => /^[A-Z]{2}$/.test(code) && code !== 'CR');
  return markets.length ? { markets, token: env.PADDLE_CLIENT_TOKEN, product: env.PADDLE_PRODUCT_ID } : null;
}

export function checkoutProvider(country, config) {
  if (!config || country === 'CR') return 'paypal';
  return config.markets.includes(country) ? 'paddle' : null;
}

export function paddleTransaction(payment, productId) {
  return {
    collection_mode: 'automatic',
    currency_code: 'USD',
    custom_data: { itbmo_payment_id: payment.id },
    items: [{
      quantity: 1,
      price: {
        product_id: productId,
        description: 'ITBMO Premium Journey',
        billing_cycle: null,
        quantity: { minimum: 1, maximum: 1 },
        tax_mode: 'internal',
        unit_price: { amount: String(Math.round(Number(payment.amount) * 100)), currency_code: 'USD' }
      }
    }]
  };
}

export function confirmPaddleTransaction(payment, transaction, country) {
  const totals = transaction.details?.totals;
  const total = Number(totals?.total);
  const tax = Number(totals?.tax);
  if (transaction.status !== 'completed' || transaction.id !== payment.provider_order_id ||
      transaction.custom_data?.itbmo_payment_id !== payment.id ||
      transaction.currency_code !== payment.currency || country !== payment.metadata.billing_country ||
      !Number.isSafeInteger(total) || total !== Math.round(Number(payment.amount) * 100) ||
      totals?.tax == null || !Number.isSafeInteger(tax) || tax < 0 || tax >= total) return null;
  return { taxCents: tax, netCents: total - tax };
}

export function verifyPaddleSignature(raw, signature, secret, now = Date.now()) {
  if (!Buffer.isBuffer(raw) || !secret || typeof signature !== 'string') return false;
  const timestamp = signature.match(/(?:^|;)\s*ts=(\d+)(?:;|$)/)?.[1];
  if (!timestamp || Math.abs(now / 1000 - Number(timestamp)) > 30) return false;
  const expected = createHmac('sha256', secret).update(timestamp + ':').update(raw).digest();
  return [...signature.matchAll(/(?:^|;)\s*h1=([a-f0-9]{64})(?=;|$)/gi)]
    .some(([, hash]) => timingSafeEqual(expected, Buffer.from(hash, 'hex')));
}

export async function paddleRequest(path, options = {}) {
  const response = await fetch('https://sandbox-api.paddle.com' + path, {
    method: options.method || 'GET',
    headers: {
      Authorization: 'Bearer ' + process.env.PADDLE_API_KEY,
      'Content-Type': 'application/json',
      'Paddle-Version': '1'
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw Object.assign(new Error('PADDLE_REQUEST_FAILED'), { status: 502 });
  return (await response.json()).data;
}
