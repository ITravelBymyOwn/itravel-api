import { checkoutProvider, confirmPaddleTransaction, paddleConfig, paddleRequest,
  paddleTransaction, verifyPaddleSignature } from './_lib/paddle-checkout.js';
import { creatorPortal, isCreatorPreview, isCreatorSandbox } from './_lib/creator-portal.js';
import { canOperateCreatorPayouts, creatorPayoutAction, runSandboxCreatorSettlement } from './_lib/creator-payouts.js';
import { getPromotionReservation, consumePromotion, findConsumedPromoEntitlement, promoCodeForRedemption, commercePricing } from './_lib/promo-engine.js';
import crypto from "crypto";
import { checkoutMarketingSnapshot } from './_lib/checkout-attribution.mjs';
import { paypalId, verificationPayload, refundCaptureId, verifiedOrderCapture, adjustmentPatch, canCapturePayPal } from "./_lib/paypal-webhook.mjs";
import { CREEM_BRANCH, checkoutMatches, confirmCreemTransaction, creemConfig, creemId,
  creemRequest, creemTransactionId, hostedCheckout, matchesProduct, verifyCreemSignature } from './_lib/creem-checkout.mjs';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;

const REST_URL = `${SUPABASE_URL}/rest/v1`;

/* =========================================================
   ITBMO PAYMENTS API · v1.2
   ---------------------------------------------------------
   Supported now:
   - Payment status by trip
   - Public-safe checkout config
   - PayPal create order
   - PayPal capture order
   - Server-side price enforcement
   - Supabase payment ledger
   - User event logging
   - Billing account update

   Tilopay:
   - Explicitly gated until account credentials + exact merchant
     integration contract are available.
   - No card data is ever accepted by this endpoint.
========================================================= */

const CURRENCY = "USD";
const sharedCampaignPreview = process.env.VERCEL_ENV === "preview" &&
  process.env.ITBMO_CAMPAIGN_SHARED_DATABASE === "true";

const creemPreview = process.env.VERCEL_ENV === 'preview' && [CREEM_BRANCH,'preview/astra'].includes(process.env.VERCEL_GIT_COMMIT_REF);
const configuredCreem = creemConfig(process.env);
const creemLiveRequested = process.env.VERCEL_ENV === 'production' && process.env.ITBMO_CREEM_LIVE_ENABLED === 'true';
const creemManagedRouting = creemPreview || creemLiveRequested;
const sandboxPaddle = !creemPreview && !sharedCampaignPreview && isCreatorSandbox(process.env) &&
  process.env.ITBMO_PREVIEW_PAYMENT_BYPASS === 'false' ? paddleConfig(process.env) : null;
const managedCheckout = configuredCreem || sandboxPaddle;
const PAYPAL_ENV = String(process.env.PAYPAL_ENV || "sandbox").trim().toLowerCase();
const PAYPAL_CLIENT_ID = String(process.env.PAYPAL_CLIENT_ID || "").trim();
const PAYPAL_CLIENT_SECRET = String(process.env.PAYPAL_CLIENT_SECRET || "").trim();
const PAYPAL_WEBHOOK_ID = String(process.env.PAYPAL_WEBHOOK_ID || "").trim();
// The Creem QA branch must never submit live PayPal orders, even if an
// inherited environment variable is accidentally changed.
const creemPreviewPayPalSafe = !creemPreview || (
  isCreatorSandbox(process.env) && PAYPAL_ENV === 'sandbox' &&
  SUPABASE_URL?.replace(/\/$/, '') === 'https://gpfoqnnznncqisunmrlc.supabase.co' &&
  process.env.ITBMO_PREVIEW_PAYMENT_BYPASS === 'false' &&
  process.env.ITBMO_ADMIN_TEST_BYPASS !== 'true'
);

/*
  ADMIN TEST BYPASS
  - Safe default: disabled.
  - Works only in Vercel Preview unless ITBMO_ADMIN_BYPASS_ALLOW_PRODUCTION=true.
  - Identify the admin by the Supabase user UUID, never by a browser-visible secret.
*/
const ITBMO_ADMIN_TEST_BYPASS =
  String(process.env.ITBMO_ADMIN_TEST_BYPASS || "false").toLowerCase() === "true";
const ITBMO_ADMIN_USER_ID = String(process.env.ITBMO_ADMIN_USER_ID || "").trim();
const ITBMO_ADMIN_BYPASS_ALLOW_PRODUCTION =
  String(process.env.ITBMO_ADMIN_BYPASS_ALLOW_PRODUCTION || "false").toLowerCase() === "true";
const ITBMO_PREVIEW_PAYMENT_BYPASS =
  String(process.env.ITBMO_PREVIEW_PAYMENT_BYPASS || "true").toLowerCase() === "true";
const INFO_CHAT_MAX_QUERIES = 10;

function isAdminTestBypass(userId) {
  const isProduction = String(process.env.VERCEL_ENV || "").toLowerCase() === "production";

  // Every Vercel Preview deployment is a test environment. A valid ITBMO
  // session may exercise the complete Planner flow there without opening
  // PayPal or creating a real payment. Production remains payment-gated.
  if (!isProduction) return ITBMO_PREVIEW_PAYMENT_BYPASS && Boolean(userId);

  // Optional explicit production bypass remains restricted to the configured
  // admin UUID and requires the separate allow-production switch.
  if (!ITBMO_ADMIN_TEST_BYPASS || !ITBMO_ADMIN_USER_ID) return false;
  if (String(userId || "") !== ITBMO_ADMIN_USER_ID) return false;
  return ITBMO_ADMIN_BYPASS_ALLOW_PRODUCTION;
}

const PAYPAL_API_BASE =
  PAYPAL_ENV === "live"
    ? "https://api-m.paypal.com"
    : "https://api-m.sandbox.paypal.com";

const TILOPAY_ENABLED =
  String(process.env.TILOPAY_ENABLED || "false").toLowerCase() === "true";

function jsonHeaders(extra = {}) {
  return {
    apikey: SUPABASE_SECRET_KEY,
    // Legacy Supabase service keys are JWTs and PostgREST uses the bearer role.
    ...(SUPABASE_SECRET_KEY?.startsWith('eyJ') ? { Authorization: `Bearer ${SUPABASE_SECRET_KEY}` } : {}),
    "Content-Type": "application/json",
    Accept: "application/json",
    ...extra
  };
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function uuid() {
  return crypto.randomUUID();
}

function nowIso() {
  return new Date().toISOString();
}

function money(value) {
  return Number(value).toFixed(2);
}

function normalizeString(value, maxLength = 500) {
  if (value === null || value === undefined) return null;
  const s = String(value).trim().replace(/\s+/g, " ");
  return s ? s.slice(0, maxLength) : null;
}

async function supabaseFetch(path, options = {}) {
  const response = await fetch(`${REST_URL}${path}`, {
    ...options,
    headers: jsonHeaders(options.headers || {})
  });

  const text = await response.text();
  let data = null;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    const error = new Error("Supabase request failed");
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

async function getActiveSession(rawToken) {
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);

  const sessions = await supabaseFetch(
    `/user_sessions?select=id,user_id,expires_at,revoked_at&token_hash=eq.${encodeURIComponent(
      tokenHash
    )}&limit=1`,
    { method: "GET" }
  );

  const session = Array.isArray(sessions) ? sessions[0] || null : null;

  if (!session || session.revoked_at) return null;
  if (new Date(session.expires_at).getTime() <= Date.now()) return null;

  return session;
}

async function getOwnedTrip(tripId, userId) {
  if (!tripId || !userId) return null;

  const trips = await supabaseFetch(
    `/trips?select=id,user_id,status,trip_name,destinations,language&` +
      `id=eq.${encodeURIComponent(tripId)}&` +
      `user_id=eq.${encodeURIComponent(userId)}&limit=1`,
    { method: "GET" }
  );

  return Array.isArray(trips) ? trips[0] || null : null;
}

function defaultOffer(pricing) {
  const price = Number(pricing.base_price);
  const regular = Number(pricing.regular_price);
  return {
    promotionCode: price < regular ? "site_promotion" : null,
    promoRedemptionId: null,
    amount: price,
    regularAmount: regular,
    baseAmount: price,
    discountAmount: 0,
    campaignId: pricing.campaign_id || null
  };
}

async function resolveCheckoutOffer(body, session, trip) {
  const redemptionId = normalizeString(body?.promo_redemption_id, 100);
  if (!redemptionId) return defaultOffer(await commercePricing());

  const redemption = await getPromotionReservation({
    redemption_id: redemptionId,
    session,
    trip_id: trip.id
  });

  if (!redemption || redemption.status !== "reserved") {
    const error = new Error("PROMO_REDEMPTION_INVALID");
    error.status = 409;
    throw error;
  }
  if (
    redemption.reservation_expires_at &&
    new Date(redemption.reservation_expires_at).getTime() <= Date.now()
  ) {
    const error = new Error("PROMO_RESERVATION_EXPIRED");
    error.status = 409;
    throw error;
  }

  const promo = await promoCodeForRedemption(redemption);
  if (!promo?.code) {
    const error = new Error("PROMO_CODE_NOT_FOUND");
    error.status = 409;
    throw error;
  }

  const amount = Number(redemption.final_amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    const error = new Error("FREE_PROMO_REQUIRES_ENTITLEMENT_FLOW");
    error.status = 409;
    throw error;
  }

  return {
    promotionCode: String(promo.code).toUpperCase(),
    promoRedemptionId: redemption.id,
    promoCodeId: redemption.promo_code_id,
    amount,
    regularAmount: Number(redemption.metadata?.checkout_pricing?.regular_amount ??
      (await commercePricing()).regular_price),
    baseAmount: Number(redemption.base_amount),
    discountAmount: Number(redemption.discount_amount),
    campaignId: redemption.metadata?.checkout_pricing?.campaign_id || null
  };
}

async function createEvent({ session, tripId, eventName, properties = {} }) {
  try {
    await supabaseFetch("/user_events", {
      method: "POST",
      body: JSON.stringify({
        user_id: session?.user_id || null,
        trip_id: tripId || null,
        session_id: session?.id || null,
        event_name: eventName,
        event_category: "payment",
        properties
      })
    });
  } catch (error) {
    // Payment must not fail only because analytics logging failed.
    console.error("ITBMO payment event logging error:", error);
  }
}

async function findPaidPayment(tripId, userId) {
  const rows = await supabaseFetch(
    `/payments?select=id,provider,provider_order_id,provider_transaction_id,` +
      `amount,currency,status,promotion_code,paid_at,created_at&` +
      `trip_id=eq.${encodeURIComponent(tripId)}&` +
      `user_id=eq.${encodeURIComponent(userId)}&` +
      `status=eq.paid&order=paid_at.desc&limit=1`,
    { method: "GET" }
  );

  return Array.isArray(rows) ? rows[0] || null : null;
}

async function countInfoChatQueries(tripId, userId) {
  const rows = await supabaseFetch(
    `/user_events?select=id&` +
      `trip_id=eq.${encodeURIComponent(tripId)}&` +
      `user_id=eq.${encodeURIComponent(userId)}&` +
      `event_name=eq.info_chat_query&limit=${INFO_CHAT_MAX_QUERIES + 20}`,
    { method: "GET" }
  );
  return Array.isArray(rows) ? rows.length : 0;
}

async function findPaymentByPayPalOrder(orderId, tripId, userId) {
  const rows = await supabaseFetch(
    `/payments?select=*&provider=eq.paypal&` +
      `provider_order_id=eq.${encodeURIComponent(orderId)}&` +
      `trip_id=eq.${encodeURIComponent(tripId)}&` +
      `user_id=eq.${encodeURIComponent(userId)}&limit=1`,
    { method: "GET" }
  );

  return Array.isArray(rows) ? rows[0] || null : null;
}

async function createPaymentRow({
  session,
  trip,
  provider,
  offer,
  providerOrderId = null,
  status = "pending",
  checkoutMetadata = {},
  attributionInput = {}
}) {
  const id = uuid();
  const marketingAttribution = await checkoutMarketingSnapshot(supabaseFetch,session,attributionInput);

  const rows = await supabaseFetch("/payments", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      id,
      user_id: session.user_id,
      trip_id: trip.id,
      session_id: session.id,
      provider,
      provider_order_id: providerOrderId,
      amount: offer.amount,
      regular_amount: offer.regularAmount,
      currency: CURRENCY,
      status,
      promotion_code: offer.promotionCode,
      metadata: {
        ...checkoutMetadata,
        marketing_attribution: marketingAttribution,
        source: "planner",
        product: "itbmo_premium_journey",
        paypal_env: provider === "paypal" ? PAYPAL_ENV : null,
        promo_redemption_id: offer.promoRedemptionId || null,
        promo_code_id: offer.promoCodeId || null,
        base_amount: offer.baseAmount ?? offer.amount,
        discount_amount: offer.discountAmount || 0,
        website_discount_amount: Number(Math.max(0, offer.regularAmount - offer.baseAmount).toFixed(2)),
        offer_campaign_id: offer.campaignId || null
      }
    })
  });

  return Array.isArray(rows) ? rows[0] || null : null;
}

async function patchPayment(paymentId, patch) {
  const rows = await supabaseFetch(
    `/payments?id=eq.${encodeURIComponent(paymentId)}`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        ...patch,
        updated_at: nowIso()
      })
    }
  );

  return Array.isArray(rows) ? rows[0] || null : null;
}

async function markBillingActive(userId, provider) {
  try {
    await supabaseFetch(
      `/billing_accounts?user_id=eq.${encodeURIComponent(userId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          monetization_model: "pay_per_trip",
          plan_code: "premium_journey",
          billing_status: "active",
          billing_provider: provider
        })
      }
    );
  } catch (error) {
    // Entitlement is controlled by paid payments, not this convenience row.
    console.error("ITBMO billing account update error:", error);
  }
}

/* =========================================================
   PAYPAL
========================================================= */

async function paypalAccessToken() {
  if (!PAYPAL_CLIENT_ID || !PAYPAL_CLIENT_SECRET) {
    const error = new Error("PayPal is not configured");
    error.code = "PAYPAL_NOT_CONFIGURED";
    throw error;
  }

  const credentials = Buffer.from(
    `${PAYPAL_CLIENT_ID}:${PAYPAL_CLIENT_SECRET}`
  ).toString("base64");

  const response = await fetch(`${PAYPAL_API_BASE}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json"
    },
    body: "grant_type=client_credentials"
  });

  const data = await response.json();

  if (!response.ok || !data?.access_token) {
    const error = new Error("Unable to authenticate with PayPal");
    error.data = data;
    throw error;
  }

  return data.access_token;
}

async function paypalRequest(path, options = {}) {
  const token = await paypalAccessToken();

  const response = await fetch(`${PAYPAL_API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...options.headers
    }
  });

  const text = await response.text();
  let data = null;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    const error = new Error("PayPal request failed");
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

async function handleConfig(res) {
  res.setHeader("Cache-Control", "no-store");
  const pricing = await commercePricing();
  const discounted = Number(pricing.base_price) < Number(pricing.regular_price);
  return res.status(200).json({
    ok: true,
    currency: pricing.currency,
    regular_price: pricing.regular_price,
    base_price: pricing.base_price,
    promotion: {
      code: discounted ? "site_promotion" : null,
      active: discounted,
      price: pricing.base_price
    },
    configurable_promotions: true,
    billing_markets: managedCheckout ? ["CR", ...managedCheckout.markets] : creemManagedRouting ? ["CR"] : null,
    mor_provider: configuredCreem ? 'creem' : sandboxPaddle ? 'paddle' : null,
    domestic_tax_rate: creemManagedRouting ? 13 : null,
    domestic_tax_inclusive: creemManagedRouting,
    paypal_enabled: !sharedCampaignPreview && creemPreviewPayPalSafe && Boolean(PAYPAL_CLIENT_ID && PAYPAL_CLIENT_SECRET),
    paypal_client_id: sharedCampaignPreview || !creemPreviewPayPalSafe ? null : PAYPAL_CLIENT_ID || null,
    paypal_environment: PAYPAL_ENV,
    tilopay_enabled: !creemManagedRouting && !sharedCampaignPreview && TILOPAY_ENABLED
  });
}

async function handleStatus(res, body, session) {
  const tripId = normalizeString(body.trip_id, 100);

  if (!tripId) {
    return res.status(400).json({
      ok: false,
      error: "Trip ID is required"
    });
  }

  const trip = await getOwnedTrip(tripId, session.user_id);

  if (!trip) {
    return res.status(404).json({
      ok: false,
      error: "Trip not found"
    });
  }

  const [payment, promoEntitlement] = await Promise.all([
    findPaidPayment(trip.id, session.user_id),
    findConsumedPromoEntitlement(trip.id, session.user_id)
  ]);
  const promoCode = promoEntitlement ? await promoCodeForRedemption(promoEntitlement) : null;
  const adminBypass = isAdminTestBypass(session.user_id);
  const authorized = Boolean(payment) || Boolean(promoEntitlement) || adminBypass;
  const infoUsed = authorized
    ? Math.min(INFO_CHAT_MAX_QUERIES, await countInfoChatQueries(trip.id, session.user_id))
    : 0;

  return res.status(200).json({
    ok: true,
    paid: authorized,
    admin_bypass: adminBypass,
    entitlement_source: payment ? "payment" : (promoEntitlement ? "promotion" : (adminBypass ? "admin_test_bypass" : null)),
    promotion_entitlement: promoEntitlement ? {
      id: promoEntitlement.id,
      promo_code_id: promoEntitlement.promo_code_id,
      code: promoCode?.code ? String(promoCode.code).toUpperCase() : null,
      discount_amount: promoEntitlement.discount_amount,
      final_amount: promoEntitlement.final_amount,
      currency: promoEntitlement.currency || CURRENCY,
      consumed_at: promoEntitlement.consumed_at
    } : null,
    info_chat_authorized: authorized,
    info_chat_limit: INFO_CHAT_MAX_QUERIES,
    info_chat_used: infoUsed,
    info_chat_remaining: authorized ? Math.max(0, INFO_CHAT_MAX_QUERIES - infoUsed) : 0,
    payment: payment
      ? {
          id: payment.id,
          provider: payment.provider,
          amount: payment.amount,
          currency: payment.currency,
          paid_at: payment.paid_at,
          status: payment.status,
          provider_order_id: payment.provider_order_id,
          provider_transaction_id: payment.provider_transaction_id
        }
      : null
  });
}

async function activeCheckoutPayment(tripId, userId) {
  const rows = await supabaseFetch(
    `/payments?select=*&trip_id=eq.${encodeURIComponent(tripId)}&user_id=eq.${encodeURIComponent(userId)}&` +
    'status=eq.pending&order=created_at.desc&limit=1'
  );
  return rows?.[0] || null;
}

function checkoutConflict(res, code) {
  return res.status(409).json({ ok: false, code });
}

async function settleCreemCheckout(payment, checkout, observation, adjustment) {
  if (!checkoutMatches(payment, checkout, configuredCreem.mode)) return { state: 'review' };
  if (checkout.status === 'expired' && payment.provider_order_id) {
    await supabaseFetch('/payments?id=eq.' + payment.id + '&status=eq.pending', {
      method: 'PATCH', body: JSON.stringify({ status:'canceled', provider_status:'expired', updated_at:nowIso() })
    });
    return { state:'canceled' };
  }
  if (checkout.status !== 'completed') return { state:'pending' };
  const id = creemTransactionId(checkout);
  if (!creemId(id, 'tran')) return { state:'review' };
  const transaction = await creemRequest(configuredCreem, 'transactions', { id });
  const totals = confirmCreemTransaction(payment, checkout, transaction, configuredCreem.mode);
  if (!totals || (adjustment && totals.status === 'paid')) return { state:'review' };

  const state = await supabaseFetch((configuredCreem.environment==='live'?'/rpc/itbmo_observe_creem_checkout_live':'/rpc/itbmo_observe_creem_checkout'), {
    method:'POST', body:JSON.stringify({
      p_id:payment.id, p_checkout:totals.checkout, p_transaction:totals.transaction,
      p_order:totals.order, p_gross:totals.gross, p_tax:totals.tax, p_refunded:totals.refunded,
      p_status:totals.status, p_observed_at:observation
    })
  });
  return { paid: state === 'paid', state:state || 'review' };
}

async function handleCreemCheckout(res, body, session, action) {
  res.setHeader('Cache-Control', 'no-store');
  if (!configuredCreem) return res.status(404).json({ ok:false, code:'CREEM_UNAVAILABLE' });
  const trip = await getOwnedTrip(normalizeString(body.trip_id, 100), session.user_id);
  if (!trip) return res.status(404).json({ ok:false, code:'TRIP_NOT_FOUND' });
  const [paid, free, active] = await Promise.all([
    findPaidPayment(trip.id, session.user_id),
    findConsumedPromoEntitlement(trip.id, session.user_id),
    activeCheckoutPayment(trip.id, session.user_id)
  ]);
  if (paid || free) return res.json({ ok:true, paid:true, state:'paid' });

  if (active?.provider === 'creem') {
    if (!active.provider_order_id || active.provider_status === 'chargeback') {
      return res.json({ ok:true, paid:false, state:'review' });
    }
    const observation = nowIso();
    const checkout = await creemRequest(configuredCreem, 'checkouts', { id:active.provider_order_id });
    const outcome = await settleCreemCheckout(active, checkout, observation);
    if (action === 'creem_status' || outcome.state !== 'pending') return res.json({ ok:true, ...outcome });
    if (active.metadata?.billing_country !== body.billing_country ||
        active.metadata?.promo_redemption_id !== (body.promo_redemption_id || null) ||
        body.expected_amount !== money(active.amount)) return checkoutConflict(res, 'CHECKOUT_ATTEMPT_ACTIVE');
    const url = hostedCheckout(checkout.checkout_url || active.metadata?.creem_checkout_url, configuredCreem.mode);
    if (!url) return checkoutConflict(res, 'CHECKOUT_ATTEMPT_ACTIVE');
    return res.json({ ok:true, checkout_url:url });
  }

  if (action === 'creem_status') return res.json({ ok:true, paid:false, state:'none' });
  if (active) return checkoutConflict(res, 'CHECKOUT_ATTEMPT_ACTIVE');
  const country = (normalizeString(body.billing_country, 2) || '').toUpperCase();
  if (!configuredCreem.markets.includes(country)) return checkoutConflict(res, 'CHECKOUT_MARKET_UNAVAILABLE');
  const offer = await resolveCheckoutOffer(body, session, trip);
  if (body.expected_amount !== money(offer.amount)) return checkoutConflict(res, 'PRICE_CHANGED');
  const cents = Math.round(offer.amount * 100);
  let productId = cents === 1199 && !offer.promoRedemptionId ? configuredCreem.product : null;
  if (offer.promoRedemptionId && cents === 959 && Math.round(offer.baseAmount * 100) === 1199) {
    const [promo] = await supabaseFetch(
      '/promo_codes?select=creator_id&id=eq.' + encodeURIComponent(offer.promoCodeId) + '&limit=1'
    );
    if (promo?.creator_id) productId = configuredCreem.partnerProduct;
  }
  if (!productId) return checkoutConflict(res, 'CREEM_OFFER_UNAVAILABLE');
  const product = await creemRequest(configuredCreem, 'products', { id:productId });
  if (!matchesProduct(product, productId, cents, configuredCreem.mode)) return checkoutConflict(res, 'CREEM_OFFER_UNAVAILABLE');

  const payment = await createPaymentRow({
    session, trip, provider:'creem', offer, attributionInput:body,
    checkoutMetadata:{ checkout_managed:true, provider_environment:configuredCreem.environment,
      billing_country:country, creem_product_id:productId }
  });
  if (!payment?.id) throw new Error('CREEM_PAYMENT_ROW_MISSING');
  // Keep the same attempt after an ambiguous provider timeout. The webhook can recover the link.
  const checkoutReturnUrl = new URL(configuredCreem.returnUrl);
  const checkoutLanguage = ['es','en','de','fr','it','pt-BR'].includes(body.checkout_language) ? body.checkout_language : 'en';
  checkoutReturnUrl.searchParams.set('lang',checkoutLanguage);
  const checkout = await creemRequest(configuredCreem, 'checkouts', { body:{
    product_id:productId, units:1, request_id:payment.id, success_url:checkoutReturnUrl.href,
    metadata:{ itbmo_payment_id:payment.id }
  } });
  const url = hostedCheckout(checkout.checkout_url, configuredCreem.mode);
  if (!checkoutMatches(payment, checkout, configuredCreem.mode) || !url) {
    const product = typeof checkout.product === 'string' ? checkout.product : checkout.product?.id;
    let host;
    try { host = new URL(checkout.checkout_url).hostname; } catch {}
    console.warn('Creem checkout response did not match the purchase', {
      hasCheckoutId: creemId(checkout.id, 'ch'),
      modeMatches: checkout.mode === configuredCreem.mode,
      requestMatches: checkout.request_id === payment.id,
      paymentMetadataMatches: checkout.metadata?.itbmo_payment_id === payment.id,
      hasUnits: checkout.units != null,
      singleUnit: checkout.units === 1,
      productMatches: product === productId,
      trustedUrl: Boolean(url),
      checkoutHost: host?.endsWith('.creem.io') || host === 'creem.io' ? host : undefined
    });
    throw new Error('CREEM_CHECKOUT_INVALID');
  }
  const linked = await supabaseFetch('/payments?id=eq.' + payment.id + '&status=eq.pending&provider_order_id=is.null', {
    method:'PATCH', headers:{ Prefer:'return=representation' }, body:JSON.stringify({
      provider_order_id:checkout.id, provider_status:'pending', updated_at:nowIso(),
      metadata:{ ...payment.metadata, creem_checkout_url:url }
    })
  });
  if (!linked?.length) return res.json({ ok:true, paid:false, state:'pending' });
  return res.status(201).json({ ok:true, checkout_url:url });
}

async function handleCreemWebhook(req, res) {
  if (!configuredCreem) return res.status(404).end();
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += Buffer.byteLength(chunk);
    if (size > 1024 * 1024) return res.status(413).end();
    chunks.push(Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks);
  if (!verifyCreemSignature(raw, req.headers['creem-signature'], configuredCreem.webhookSecret)) {
    console.warn('Creem webhook signature rejected', {
      hasSignature: typeof req.headers['creem-signature'] === 'string', bodyBytes: raw.length
    });
    return res.status(401).end();
  }
  let event;
  try { event = JSON.parse(raw.toString('utf8')); }
  catch { return res.status(400).end(); }
  if (event?.eventType === 'refund.created') {
    const refund = event.object;
    const transaction = refund?.transaction;
    const checkout = refund?.checkout;
    const order = refund?.order;
    if (refund?.mode !== configuredCreem.mode || refund.status !== 'succeeded' ||
        refund.refund_currency !== 'USD' || !Number.isInteger(refund.refund_amount) ||
        refund.refund_amount <= 0 || !creemId(refund.id, 'ref') ||
        !creemId(checkout?.id, 'ch') || !creemId(transaction?.id, 'tran') ||
        !creemId(order?.id, 'ord')) return res.status(400).end();
    const paymentUpdated = await supabaseFetch((configuredCreem.environment==='live'?'/rpc/itbmo_record_creem_refund_live':'/rpc/itbmo_record_creem_refund'), {
      method: 'POST',
      body: JSON.stringify({
        p_checkout: checkout.id, p_transaction: transaction.id, p_order: order.id,
        p_refund: refund.id, p_cents: refund.refund_amount
      })
    });
    return res.status(paymentUpdated === true ? 200 : 503).end();
  }
  const adjustment = event?.eventType === 'dispute.created';
  if (!adjustment && event?.eventType !== 'checkout.completed') return res.status(200).end();
  const object = event.object;
  const transactionId = typeof object?.transaction === 'string' ? object.transaction : object?.transaction?.id;
  const paymentId = object?.metadata?.itbmo_payment_id;
  let filter;
  if (adjustment && creemId(transactionId, 'tran')) {
    filter = 'provider_transaction_id=eq.' + transactionId;
  } else if (!adjustment && creemId(object?.id, 'ch')) {
    filter = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(paymentId || '')
      ? 'id=eq.' + paymentId : 'provider_order_id=eq.' + object.id;
  } else return res.status(400).end();

  const [payment] = await supabaseFetch('/payments?select=*&provider=eq.creem&metadata->>provider_environment=eq.' + configuredCreem.environment + '&' + filter + '&limit=1');
  if (!payment) return adjustment ? res.status(503).end() : res.status(200).end();
  const id = adjustment ? payment.provider_order_id : object.id;
  if (!creemId(id, 'ch')) return res.status(503).end();
  const observation = nowIso();
  const checkout = await creemRequest(configuredCreem, 'checkouts', { id });
  const outcome = await settleCreemCheckout(payment, checkout, observation, adjustment);
  return res.status(['paid', 'refunded', 'chargeback'].includes(outcome.state) ? 200 : 503).end();
}

async function settlePaddlePayment(payment) {
  const txn = await paddleRequest('/transactions/' + encodeURIComponent(payment.provider_order_id) + '?include=address');
  if (txn.status === 'canceled') {
    await supabaseFetch(`/payments?id=eq.${payment.id}&status=eq.pending`, {
      method: 'PATCH', body: JSON.stringify({status:'canceled', provider_status:'canceled'})
    });
    return { paid: false, state: 'canceled' };
  }
  if (!['draft','ready','completed'].includes(txn.status) && txn.status !== 'paid') {
    return { paid: false, state: 'review' };
  }
  if (txn.status !== 'completed') return { paid: false, state: 'pending' };
  const totals = confirmPaddleTransaction(payment, txn, txn.address?.country_code);
  if (!totals) {
    await supabaseFetch(`/payments?id=eq.${payment.id}&status=eq.pending`, {
      method:'PATCH', body:JSON.stringify({ provider_status:'completed', failure_code:'PADDLE_TOTAL_OR_MARKET_REVIEW' })
    });
    return { paid: false, state: 'review' };
  }
  const recorded = await supabaseFetch('/rpc/itbmo_finalize_paddle_checkout', {
    method: 'POST',
    body: JSON.stringify({
      p_payment_id: payment.id, p_provider_id: txn.id,
      p_tax_cents: totals.taxCents, p_net_cents: totals.netCents,
      p_fee_cents: txn.details?.totals?.fee == null ? null : Number(txn.details.totals.fee)
    })
  });
  return { paid: recorded === true, state: recorded === true ? 'paid' : 'review' };
}

async function handlePaddleCheckout(res, body, session, action) {
  res.setHeader('Cache-Control', 'no-store');
  if (!sandboxPaddle) return res.status(404).json({ ok: false, code: 'PADDLE_UNAVAILABLE' });
  const trip = await getOwnedTrip(normalizeString(body.trip_id, 100), session.user_id);
  if (!trip) return res.status(404).json({ ok: false, code: 'TRIP_NOT_FOUND' });
  const [paid, free, active] = await Promise.all([
    findPaidPayment(trip.id, session.user_id),
    findConsumedPromoEntitlement(trip.id, session.user_id),
    activeCheckoutPayment(trip.id, session.user_id)
  ]);
  if (paid || free) return res.json({ ok: true, paid: true, state: 'paid' });
  if (action === 'paddle_status') {
    if (!active || active.provider !== 'paddle' || !active.provider_order_id) {
      return res.json({ ok: true, paid: false, state: active?.provider === 'paddle' ? 'review' : 'none' });
    }
    return res.json({ ok: true, ...await settlePaddlePayment(active) });
  }
  const country = String(body.billing_country || '').toUpperCase();
  if (checkoutProvider(country, sandboxPaddle) !== 'paddle') return checkoutConflict(res, 'CHECKOUT_MARKET_UNAVAILABLE');
  const offer = await resolveCheckoutOffer(body, session, trip);
  if (body.expected_amount !== money(offer.amount)) return checkoutConflict(res, 'PRICE_CHANGED');
  if (active) {
    if (active.provider !== 'paddle' || active.metadata?.billing_country !== country ||
        active.metadata?.promo_redemption_id !== (offer.promoRedemptionId || null) ||
        money(active.amount) !== money(offer.amount) || !active.provider_order_id) {
      return checkoutConflict(res, 'CHECKOUT_ATTEMPT_ACTIVE');
    }
    const state = await settlePaddlePayment(active);
    if (state.state !== 'pending') return res.json({ ok: true, ...state });
    return res.json({ ok: true, transaction_id: active.provider_order_id, token: sandboxPaddle.token });
  }
  if (offer.promoRedemptionId) {
    const [reservation] = await supabaseFetch(
      `/promo_redemptions?select=creator_commission_cents,metadata&id=eq.${encodeURIComponent(offer.promoRedemptionId)}&limit=1`
    );
    if (!reservation || (reservation.creator_commission_cents > 0 && !reservation.metadata?.paddle_creator_terms)) {
      return checkoutConflict(res, 'PROMO_RESERVATION_EXPIRED');
    }
  }
  const payment = await createPaymentRow({
    session, trip, provider: 'paddle', offer, attributionInput:body,
    checkoutMetadata: { checkout_managed: true, provider_environment: 'sandbox', billing_country: country }
  });
  // A timed-out create may have succeeded. Keep the attempt reserved for reconciliation.
  const txn = await paddleRequest('/transactions', { method: 'POST', body: paddleTransaction(payment, sandboxPaddle.product) });
  if (!/^txn_[a-z0-9]+$/.test(txn?.id || '')) throw new Error('PADDLE_TRANSACTION_MISSING');
  await patchPayment(payment.id, { provider_order_id: txn.id, provider_status: txn.status });
  return res.status(201).json({ ok: true, transaction_id: txn.id, token: sandboxPaddle.token });
}

async function handlePaddleWebhook(req, res) {
  if (!sandboxPaddle) return res.status(404).end();
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += Buffer.byteLength(chunk);
    if (size > 1024 * 1024) return res.status(413).end();
    chunks.push(Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks);
  if (!verifyPaddleSignature(raw, req.headers['paddle-signature'], process.env.PADDLE_WEBHOOK_SECRET)) {
    return res.status(401).end();
  }
  const event = JSON.parse(raw.toString('utf8'));
  const isAdjustment = ['adjustment.created','adjustment.updated'].includes(event.event_type);
  if (!isAdjustment && event.event_type !== 'transaction.completed') return res.status(200).end();
  const id = isAdjustment ? event.data?.transaction_id : event.data?.id;
  if (!/^txn_[a-z0-9]+$/.test(id || '')) return res.status(400).end();
  const rows = await supabaseFetch(`/payments?select=*&provider=eq.paddle&provider_order_id=eq.${id}&limit=1`);
  let payment = rows?.[0];
  if (!payment && !isAdjustment && /^[0-9a-f-]{36}$/i.test(event.data?.custom_data?.itbmo_payment_id || '')) {
    const pending = await supabaseFetch(`/payments?select=*&provider=eq.paddle&status=eq.pending&provider_order_id=is.null&id=eq.${event.data.custom_data.itbmo_payment_id}&limit=1`);
    if (pending?.[0]) {
      const txn = await paddleRequest('/transactions/' + id);
      if (txn.custom_data?.itbmo_payment_id === pending[0].id && txn.id === id) {
        const linked = await supabaseFetch(`/payments?id=eq.${pending[0].id}&provider_order_id=is.null`, {
          method: 'PATCH', headers: { Prefer: 'return=representation' },
          body: JSON.stringify({ provider_order_id:id })
        });
        payment = linked?.[0];
      }
    }
  }
  if (payment?.status === 'pending') {
    const outcome = await settlePaddlePayment(payment);
    if (isAdjustment && !outcome.paid) return res.status(503).end();
  }
  if (payment && isAdjustment) {
    const observedAt = new Date().toISOString();
    const txn = await paddleRequest('/transactions/' + id + '?include=adjustments');
    const adjustments = txn.adjustments;
    if (!Array.isArray(adjustments)) return res.status(503).end();
    const reconciled = await supabaseFetch('/rpc/itbmo_reconcile_paddle_adjustments', {
      method:'POST', body:JSON.stringify({
        p_payment_id:payment.id, p_provider_id:id, p_observed_at:observedAt,
        p_adjustments:adjustments.map(({id, action, status, currency_code, totals}) => ({id, action, status, currency_code, totals}))
      })
    });
    if (!reconciled) return res.status(503).end();
  }
  return res.status(200).end();
}

// Approved tax-inclusive commercial price. All arithmetic uses integer cents.
function domesticPayPalTax(amount, rate = 13) {
  const gross = Math.round(Number(amount) * 100);
  if (!Number.isSafeInteger(gross) || gross <= 0 || !Number.isInteger(rate) || rate < 0 || rate > 100) {
    throw new Error('INVALID_DOMESTIC_TAX_AMOUNT');
  }
  const net = Math.round(gross * 100 / (100 + rate));
  return { gross, net, tax:gross - net, rate };
}

// Accept only PayPal's environment-specific HATEOAS approval URL for this order.
function paypalApprovalUrl(order, environment) {
  const link = order?.links?.find(item => ['approve','payer-action'].includes(item?.rel) && item.method === 'GET');
  if (!link || !paypalId(order?.id)) return null;
  try {
    const url = new URL(link.href);
    const hosts = environment === 'live' ? ['www.paypal.com','paypal.com'] : ['www.sandbox.paypal.com','sandbox.paypal.com'];
    return url.protocol === 'https:' && !url.port && !url.username && !url.password &&
      hosts.includes(url.hostname) && url.pathname === '/checkoutnow' &&
      url.searchParams.get('token') === order.id ? url.href : null;
  } catch { return null; }
}

async function handlePayPalCreateOrder(res, body, session) {
  const tripId = normalizeString(body.trip_id, 100);

  if (!tripId) {
    return res.status(400).json({
      ok: false,
      error: "Trip ID is required"
    });
  }

  const trip = await getOwnedTrip(tripId, session.user_id);

  if (!trip) {
    return res.status(404).json({
      ok: false,
      error: "Trip not found"
    });
  }

  const [existingPaid, existingPromoEntitlement] = await Promise.all([
    findPaidPayment(trip.id, session.user_id),
    findConsumedPromoEntitlement(trip.id, session.user_id)
  ]);

  if (existingPaid || existingPromoEntitlement) {
    return res.status(200).json({
      ok: true,
      already_paid: true,
      paid: true,
      payment_id: existingPaid?.id || null,
      entitlement_source: existingPaid ? "payment" : "promotion"
    });
  }

  const active = await activeCheckoutPayment(trip.id, session.user_id);
  if (['paddle','creem'].includes(active?.provider)) return checkoutConflict(res, 'CHECKOUT_ATTEMPT_ACTIVE');
  if ((creemManagedRouting && body.billing_country !== 'CR') ||
      (sandboxPaddle && checkoutProvider(body.billing_country, sandboxPaddle) !== 'paypal')) {
    return checkoutConflict(res, 'CHECKOUT_MARKET_UNAVAILABLE');
  }

  const offer = await resolveCheckoutOffer(body, session, trip);
  const domesticTax = creemManagedRouting ? domesticPayPalTax(offer.amount) : null;
  if (typeof body.expected_amount !== "string" || body.expected_amount !== money(offer.amount)) {
    return res.status(409).json({ ok: false, error: 'PRICE_CHANGED' });
  }
  if ((managedCheckout || creemManagedRouting) && active) {
    if (!active.provider_order_id || active.provider !== 'paypal' ||
        money(active.amount) !== money(offer.amount) ||
        active.metadata?.promo_redemption_id !== (offer.promoRedemptionId || null)) {
      return checkoutConflict(res, 'CHECKOUT_ATTEMPT_ACTIVE');
    }
    if(creemManagedRouting){
      if(!canCapturePayPal(active))return checkoutConflict(res,'CHECKOUT_ATTEMPT_ACTIVE');
      const order=await paypalRequest('/v2/checkout/orders/'+encodeURIComponent(active.provider_order_id));
      // Only a provider-confirmed VOIDED order may release the single-attempt lock.
      if(order?.id!==active.provider_order_id)return checkoutConflict(res,'CHECKOUT_ATTEMPT_ACTIVE');
      if(order.status==='VOIDED'){
        const canceled=await patchPayPalObserved(active,{status:'canceled',provider_status:'VOIDED'});
        if(!canceled)return checkoutConflict(res,'CHECKOUT_ATTEMPT_ACTIVE');
      }else return res.json({ok:true,order_id:active.provider_order_id,payment_id:active.id,
        checkout_url:paypalApprovalUrl(order,PAYPAL_ENV)});
    }else return res.json({ ok:true, order_id:active.provider_order_id, payment_id:active.id });
  }
  const payment = await createPaymentRow({
    session,
    trip,
    provider: "paypal",
    offer,
    attributionInput:body,
    checkoutMetadata: (managedCheckout || creemManagedRouting) ? {
      checkout_managed: true, billing_country: "CR",
      ...(domesticTax ? { tax_country:"CR", tax_rate:domesticTax.rate, tax_inclusive:true,
        tax_amount:domesticTax.tax / 100, net_amount:domesticTax.net / 100 } : {})
    } : {}
  });

  if (!payment?.id) {
    throw new Error("Payment row creation returned no ID");
  }

  try {
    const paypalOrder = await paypalRequest("/v2/checkout/orders", {
      method: "POST",
      headers: {
        "PayPal-Request-Id": payment.id
      },
      body: JSON.stringify({
        intent: "CAPTURE",
        purchase_units: [
          {
            reference_id: trip.id,
            custom_id: payment.id,
            description: "ITBMO Premium Journey",
            amount: {
              currency_code: CURRENCY,
              value: money(offer.amount),
              ...(domesticTax ? { breakdown: {
                item_total:{ currency_code:CURRENCY, value:money(domesticTax.net / 100) },
                tax_total:{ currency_code:CURRENCY, value:money(domesticTax.tax / 100) }
              } } : {})
            },
            ...(domesticTax ? { items:[{
              name:"ITBMO Premium Journey", quantity:"1", category:"DIGITAL_GOODS",
              unit_amount:{ currency_code:CURRENCY, value:money(domesticTax.net / 100) },
              tax:{ currency_code:CURRENCY, value:money(domesticTax.tax / 100) }
            }] } : {})
          }
        ],
        application_context: {
          brand_name: "I Travel By My Own",
          shipping_preference: "NO_SHIPPING",
          user_action: "PAY_NOW",
          ...(configuredCreem ? {
            return_url: configuredCreem.returnUrl + '?lang=' + encodeURIComponent(
              ['es','en','de','fr','it','pt-BR'].includes(body.checkout_language) ? body.checkout_language : 'en'),
            cancel_url: configuredCreem.returnUrl + '?lang=' + encodeURIComponent(
              ['es','en','de','fr','it','pt-BR'].includes(body.checkout_language) ? body.checkout_language : 'en')
          } : {})
        }
      })
    });

    if (!paypalOrder?.id) {
      throw new Error("PayPal returned no order ID");
    }

    await patchPayment(payment.id, {
      provider_order_id: paypalOrder.id,
      status: "pending",
      provider_status: paypalOrder.status || null
    });

    await createEvent({
      session,
      tripId: trip.id,
      eventName: "payment_started",
      properties: {
        provider: "paypal",
        payment_id: payment.id,
        amount: offer.amount,
        currency: CURRENCY,
        promotion_code: offer.promotionCode,
        promo_redemption_id: offer.promoRedemptionId || null,
        discount_amount: offer.discountAmount || 0
      }
    });

    return res.status(201).json({
      ok: true,
      order_id: paypalOrder.id,
      payment_id: payment.id,
      checkout_url: configuredCreem ? paypalApprovalUrl(paypalOrder,PAYPAL_ENV) : null,
      amount: money(offer.amount),
      currency: CURRENCY,
      promotion_code: offer.promotionCode,
      promo_redemption_id: offer.promoRedemptionId || null
    });
  } catch (error) {
    await patchPayment(payment.id, {
      status: (managedCheckout || creemManagedRouting) ? "pending" : "failed",
      failed_at: (managedCheckout || creemManagedRouting) ? null : nowIso(),
      failure_code: normalizeString(
        error?.data?.name || error?.code || "PAYPAL_CREATE_FAILED",
        120
      )
    });

    throw error;
  }
}

function extractPayPalCapture(order) {
  const capture =
    order?.purchase_units?.[0]?.payments?.captures?.[0] || null;

  return capture;
}

// Provider evidence is not a fiscal determination. Preserve only country codes
// and validated monetary amounts, never names, emails or street addresses.
function paypalCaptureEvidence(order, capture, payment) {
  const iso = value => typeof value === "string" && /^(?:[A-Z]{2}|C2)$/.test(value) ? value : null;
  const declared = iso(payment?.metadata?.billing_country);
  const sources = Object.fromEntries(Object.entries({
    paypal_account: iso(order?.payment_source?.paypal?.address?.country_code),
    payer: iso(order?.payer?.address?.country_code),
    card_billing: iso(order?.payment_source?.card?.billing_address?.country_code)
  }).filter(([,value]) => value));
  const countries = Object.values(sources);
  const country_match = !declared || !countries.length ? "missing" :
    countries.every(country => country === declared) ? "matched" : "mismatch";
  const currency = String(payment?.currency || "").toUpperCase();
  const cents = amount => {
    if (amount?.currency_code !== currency || typeof amount.value !== "string" ||
        !/^\d+(?:\.\d{1,2})?$/.test(amount.value)) return null;
    const n = Math.round(Number(amount.value) * 100);
    return Number.isSafeInteger(n) && n >= 0 ? n : null;
  };
  const breakdown = capture?.seller_receivable_breakdown;
  const gross = cents(breakdown?.gross_amount);
  const fee = cents(breakdown?.paypal_fee);
  const net = cents(breakdown?.net_amount);
  const captured = cents(capture?.amount);
  const fee_verified = gross !== null && fee !== null && net !== null &&
    gross === captured && gross === Math.round(Number(payment.amount) * 100) &&
    fee <= gross && gross - fee === net;
  return {
    version: 1,
    declared_country: declared,
    country_sources: sources,
    country_match,
    processor_breakdown_status: fee_verified ? "consistent" : "review",
    processor_breakdown: fee_verified ? { currency, gross_cents: gross, fee_cents: fee, net_cents: net } : null,
    fiscal_review_required: true
  };
}

// Compare-and-set preserves a concurrent refund/dispute from an asynchronous notification.
async function patchPayPalObserved(payment, patch) {
  if (!payment?.updated_at) return null;
  const rows = await supabaseFetch('/payments?id=eq.' + encodeURIComponent(payment.id) +
    '&provider=eq.paypal&updated_at=eq.' + encodeURIComponent(payment.updated_at), {
    method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({...patch,updated_at:nowIso()})
  });
  return rows?.[0] || null;
}
async function paypalRowBy(column, id) {
  if(!['provider_order_id','provider_transaction_id'].includes(column) || !paypalId(id)) return null;
  const rows = await supabaseFetch('/payments?select=*&provider=eq.paypal&metadata->>paypal_env=eq.' +
    PAYPAL_ENV + '&metadata->>checkout_managed=eq.true&' + column + '=eq.' + encodeURIComponent(id) + '&limit=1');
  return rows?.[0] || null;
}
async function consumePayPalPromo(payment) {
  const redemption = payment.metadata?.promo_redemption_id;
  if(!redemption) return true;
  const result = await consumePromotion({redemption_id:redemption,session:{user_id:payment.user_id},trip_id:payment.trip_id});
  return Boolean(result?.ok);
}
async function handlePayPalWebhook(req,res) {
  // Only the dedicated QA branch or explicitly gated live checkout may receive these events.
  if(!creemManagedRouting || !creemPreviewPayPalSafe || (creemLiveRequested && !configuredCreem) || !PAYPAL_WEBHOOK_ID) return res.status(404).end();
  let event;
  try {
    if(req.body && typeof req.body==='object' && !Buffer.isBuffer(req.body)) event=req.body;
    else if(typeof req.body==='string' || Buffer.isBuffer(req.body)) {
      if(Buffer.byteLength(req.body)>1024*1024) return res.status(413).end();
      event=JSON.parse(req.body.toString());
    } else {
      const chunks=[]; let size=0;
      for await(const chunk of req){size+=Buffer.byteLength(chunk);if(size>1024*1024)return res.status(413).end();chunks.push(Buffer.from(chunk));}
      event=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    }
  } catch {return res.status(400).end();}
  const verification=verificationPayload(req.headers,event,PAYPAL_WEBHOOK_ID);
  if(!verification) return res.status(400).end();
  const checked=await paypalRequest('/v1/notifications/verify-webhook-signature',{method:'POST',body:JSON.stringify(verification)});
  if(checked?.verification_status!=='SUCCESS') return res.status(401).end();
  const resource=event.resource;
  if(event.event_type==='PAYMENT.CAPTURE.COMPLETED'){
    const captureId=resource?.id, orderId=resource?.supplementary_data?.related_ids?.order_id;
    if(!paypalId(captureId))return res.status(400).end();
    const payment=await paypalRowBy('provider_order_id',orderId) || await paypalRowBy('provider_transaction_id',captureId);
    if(!payment)return res.status(503).end();
    if(payment.status==='paid')return res.status(await consumePayPalPromo(payment)?200:503).end();
    if(!canCapturePayPal(payment))return res.status(200).end();
    const order=await paypalRequest('/v2/checkout/orders/'+encodeURIComponent(payment.provider_order_id));
    const capture=verifiedOrderCapture(payment,order,captureId);
    if(!capture)return res.status(503).end();
    const saved=await patchPayPalObserved(payment,{status:'paid',provider_status:'COMPLETED',provider_transaction_id:capture.id,
      paid_at:capture.create_time || nowIso(),failed_at:null,failure_code:null,
      metadata:{...payment.metadata,paypal_capture_evidence:paypalCaptureEvidence(order,capture,payment)}});
    if(!saved)return res.status(503).end();
    await markBillingActive(payment.user_id,'paypal');
    return res.status(await consumePayPalPromo(saved)?200:503).end();
  }
  let ids=[], data;
  if(event.event_type==='PAYMENT.CAPTURE.REFUNDED'){
    if(!paypalId(resource?.id))return res.status(400).end();
    const refund=await paypalRequest('/v2/payments/refunds/'+encodeURIComponent(resource.id));
    if(refund?.id!==resource.id)return res.status(503).end();
    if(refund.status!=='COMPLETED')return res.status(503).end();
    const captureId=refundCaptureId(refund);
    if(!captureId)return res.status(503).end();
    const capture=await paypalRequest('/v2/payments/captures/'+encodeURIComponent(captureId));
    ids=[captureId]; data={kind:'refund',refund,capture};
  } else if(event.event_type==='CUSTOMER.DISPUTE.CREATED' || event.event_type==='CUSTOMER.DISPUTE.UPDATED'){
    if(!paypalId(resource?.dispute_id))return res.status(400).end();
    const dispute=await paypalRequest('/v1/customer/disputes/'+encodeURIComponent(resource.dispute_id));
    if(dispute?.dispute_id!==resource.dispute_id)return res.status(503).end();
    ids=[...new Set((dispute.disputed_transactions||[]).map(t=>t.seller_transaction_id).filter(paypalId))];
    data={kind:'dispute',disputeId:dispute.dispute_id};
  } else if(event.event_type==='PAYMENT.CAPTURE.REVERSED'){
    if(!paypalId(resource?.id))return res.status(400).end();
    ids=[resource.id];data={kind:'reversed'};
  } else return res.status(200).end();
  if(!ids.length)return res.status(503).end();
  let matched=0;
  for(const id of ids){
    const payment=await paypalRowBy('provider_transaction_id',id);
    if(!payment)continue;
    matched++;
    const patch=adjustmentPatch(payment,data);
    if(!patch)return res.status(503).end();
    if(!Object.keys(patch).length)continue;
    if(data.kind==='refund')patch.refunded_at=payment.refunded_at || nowIso();
    if(!await patchPayPalObserved(payment,patch))return res.status(503).end();
  }
  // Missing linkage is retryable: the capture may not yet have been recorded.
  return res.status(matched?200:503).end();
}

// Explicit verification from the Planner after hosted approval; never capture an unapproved order.
async function handlePayPalVerifyOrder(res, body, session) {
  if (!configuredCreem || !creemManagedRouting || !creemPreviewPayPalSafe) return checkoutConflict(res,'CHECKOUT_MARKET_UNAVAILABLE');
  const tripId = normalizeString(body.trip_id,100);
  const trip = tripId && await getOwnedTrip(tripId,session.user_id);
  if (!trip) return res.status(404).json({ok:false,error:'Trip not found'});
  const payment = await activeCheckoutPayment(trip.id,session.user_id);
  if (!payment || payment.provider !== 'paypal' || payment.metadata?.paypal_env !== PAYPAL_ENV ||
      payment.metadata?.billing_country !== 'CR' || !paypalId(payment.provider_order_id) || !canCapturePayPal(payment)) {
    return res.json({ok:true,paid:false});
  }
  const order = await paypalRequest('/v2/checkout/orders/'+encodeURIComponent(payment.provider_order_id));
  if (order?.id !== payment.provider_order_id || !['APPROVED','COMPLETED'].includes(order.status)) {
    return res.json({ok:true,paid:false});
  }
  return handlePayPalCaptureOrder(res,{...body,order_id:payment.provider_order_id},session);
}

async function handlePayPalCaptureOrder(res, body, session) {
  const tripId = normalizeString(body.trip_id, 100);
  const orderId = normalizeString(body.order_id, 100);

  if (!tripId || !orderId) {
    return res.status(400).json({
      ok: false,
      error: "Trip ID and PayPal order ID are required"
    });
  }

  const trip = await getOwnedTrip(tripId, session.user_id);

  if (!trip) {
    return res.status(404).json({
      ok: false,
      error: "Trip not found"
    });
  }

  const payment = await findPaymentByPayPalOrder(
    orderId,
    trip.id,
    session.user_id
  );

  if (!payment) {
    return res.status(404).json({
      ok: false,
      error: "Payment not found"
    });
  }
  if (creemManagedRouting && (payment.metadata?.paypal_env !== PAYPAL_ENV || payment.metadata?.billing_country !== 'CR')) {
    return checkoutConflict(res, 'CHECKOUT_ATTEMPT_ACTIVE');
  }

  if (payment.status === "paid") {
    return res.status(200).json({
      ok: true,
      paid: true,
      payment_id: payment.id,
      already_captured: true
    });
  }

  if (creemManagedRouting && !canCapturePayPal(payment)) return checkoutConflict(res,'CHECKOUT_ATTEMPT_ACTIVE');

  if (process.env.ITBMO_INSTAGRAM_CAMPAIGN_ENABLED === 'true') {
    const entitlements = await supabaseFetch(
      `/promo_redemptions?select=id&trip_id=eq.${encodeURIComponent(trip.id)}&` +
      `user_id=eq.${encodeURIComponent(session.user_id)}&status=eq.consumed&final_amount=eq.0&` +
      'metadata->>source=eq.instagram_campaign&limit=1'
    );
    if (entitlements?.length) {
      return res.status(200).json({ ok: true, paid: true, entitlement_source: 'promotion' });
    }
  }

  try {
    const orderPath = `/v2/checkout/orders/${encodeURIComponent(orderId)}`;
    let order;
    try {
      order = await paypalRequest(orderPath + "/capture", {
        method: "POST",
        headers: {
          "PayPal-Request-Id": `${payment.id}-capture`,
          ...(creemManagedRouting ? { Prefer: "return=representation" } : {})
        },
        body: JSON.stringify({})
      });
    } catch (error) {
      const details = error?.data?.details;
      if (!Array.isArray(details) || !details.some(detail => detail.issue === "ORDER_ALREADY_CAPTURED")) throw error;
      order = await paypalRequest(orderPath, { method: "GET" });
    }

    let capture = extractPayPalCapture(order);
    // Capture representations may omit purchase-unit identity; read the authoritative order before fulfillment.
    if(creemManagedRouting && capture?.status==="COMPLETED" && !verifiedOrderCapture(payment,order,capture.id)){
      order=await paypalRequest(orderPath,{method:"GET"});
      capture=extractPayPalCapture(order);
    }
    if (capture?.status === "PENDING") {
      if(creemManagedRouting) await patchPayPalObserved(payment,{provider_status:"PENDING"});
      else await patchPayment(payment.id, { provider_status: "PENDING" });
      return res.status(409).json({ ok: false, paid: false, code: "PAYMENT_PENDING" });
    }

    const capturedCurrency = String(
      capture?.amount?.currency_code || ""
    ).toUpperCase();

    const capturedValue = Number(capture?.amount?.value);

    const expectedValue = Number(payment.amount);

    const isCompleted =
      order?.status === "COMPLETED" &&
      capture?.status === "COMPLETED";

    const amountMatches =
      capturedCurrency === String(payment.currency).toUpperCase() &&
      Number.isFinite(capturedValue) &&
      Math.abs(capturedValue - expectedValue) < 0.0001;

    if (!isCompleted || !amountMatches || (creemManagedRouting && !verifiedOrderCapture(payment,order,capture?.id))) {
      await (creemManagedRouting ? patchPayPalObserved : (p,v)=>patchPayment(p.id,v))(payment, {
        status: (managedCheckout || creemManagedRouting) ? "pending" : "failed",
        provider_status:
          normalizeString(capture?.status || order?.status, 100),
        failed_at: nowIso(),
        failure_code: !isCompleted
          ? "PAYPAL_NOT_COMPLETED"
          : "PAYPAL_AMOUNT_MISMATCH"
      });

      return res.status(409).json({
        ok: false,
        paid: false,
        error: "Payment could not be verified"
      });
    }

    const paidAt =
      capture?.create_time ||
      capture?.update_time ||
      order?.update_time ||
      nowIso();

    const savedPayment=await (creemManagedRouting ? patchPayPalObserved : (p,v)=>patchPayment(p.id,v))(payment, {
      status: "paid",
      provider_status: capture.status,
      provider_transaction_id: capture.id || null,
      paid_at: paidAt,
      failed_at: null,
      failure_code: null,
      ...(creemManagedRouting ? { metadata: { ...payment.metadata,
        paypal_capture_evidence: paypalCaptureEvidence(order, capture, payment)
      } } : {})
    });

    if(creemManagedRouting && !savedPayment){
      const current=await findPaymentByPayPalOrder(orderId,trip.id,session.user_id);
      if(current?.status!=='paid')return checkoutConflict(res,'CHECKOUT_ATTEMPT_ACTIVE');
    }
    const promoRedemptionId = payment?.metadata?.promo_redemption_id || null;
    if (promoRedemptionId) {
      const promoResult = await consumePromotion({
        redemption_id: promoRedemptionId,
        session,
        trip_id: trip.id
      });
      if (!promoResult?.ok) {
        console.error("ITBMO promo consumption after paid PayPal capture failed", {
          promo_redemption_id: promoRedemptionId,
          code: promoResult?.code || null
        });
      }
    }

    await markBillingActive(session.user_id, "paypal");

    await createEvent({
      session,
      tripId: trip.id,
      eventName: "payment_completed",
      properties: {
        provider: "paypal",
        payment_id: payment.id,
        provider_order_id: orderId,
        provider_transaction_id: capture.id || null,
        amount: expectedValue,
        currency: payment.currency,
        promotion_code: payment.promotion_code || null
      }
    });

    return res.status(200).json({
      ok: true,
      paid: true,
      payment_id: payment.id,
      provider: "paypal",
      amount: money(expectedValue),
      currency: payment.currency,
      paid_at: paidAt,
      provider_order_id: orderId,
      provider_transaction_id: capture.id || null
    });
  } catch (error) {
    // Do not blindly mark failed on transport/API errors because the
    // provider may have captured successfully. The user can retry and
    // PayPal idempotency + status verification remain authoritative.
    console.error("PayPal capture error:", error);
    throw error;
  }
}

/* =========================================================
   TILOPAY
   ---------------------------------------------------------
   IMPORTANT:
   Tilopay publicly documents API/SDK availability but its exact
   merchant endpoint/credential contract is account-specific and is
   not safely inferable from public pages.

   This action therefore returns a controlled configuration response
   until the real credentials + API collection are supplied.
========================================================= */

async function handleTilopayCreateCheckout(res, body, session) {
  const tripId = normalizeString(body.trip_id, 100);

  if (!tripId) {
    return res.status(400).json({
      ok: false,
      error: "Trip ID is required"
    });
  }

  const trip = await getOwnedTrip(tripId, session.user_id);

  if (!trip) {
    return res.status(404).json({
      ok: false,
      error: "Trip not found"
    });
  }

  const existingPaid = await findPaidPayment(trip.id, session.user_id);

  if (existingPaid) {
    return res.status(200).json({
      ok: true,
      paid: true,
      payment_id: existingPaid.id
    });
  }

  if (!TILOPAY_ENABLED) {
    return res.status(503).json({
      ok: false,
      error: "Tilopay is not enabled yet",
      code: "TILOPAY_NOT_ENABLED"
    });
  }

  return res.status(501).json({
    ok: false,
    error:
      "Tilopay merchant API credentials and integration contract are required before activation",
    code: "TILOPAY_INTEGRATION_PENDING"
  });
}

/* =========================================================
   HANDLER
========================================================= */

export default async function handler(req, res) {
  if (req.method === "GET" && req.query?.action === "pricing") {
    res.setHeader("Cache-Control", "no-store");
    try {
      const { currency, regular_price, base_price } = await commercePricing();
      return res.status(200).json({ currency, regular_price, base_price });
    } catch {
      return res.status(503).json({ error: "OFFER_UNAVAILABLE" });
    }
  }
  if (req.method !== "POST") {
    return res.status(405).json({
      ok: false,
      error: "Method not allowed"
    });
  }

  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
    return res.status(500).json({
      ok: false,
      error: "Server configuration error"
    });
  }

  try {
    if (req.query?.endpoint === "creem-webhook") return await handleCreemWebhook(req, res);
    if (req.query?.endpoint === "paypal-webhook") return await handlePayPalWebhook(req, res);
    if (req.query?.endpoint === "paddle-webhook") return await handlePaddleWebhook(req, res);
    const body =
      typeof req.body === "string"
        ? JSON.parse(req.body || "{}")
        : req.body || {};

    const action = String(body.action || "").trim().toLowerCase();
    if (["creator_summary", "creator_create", "creator_enroll", "creator_payment_history", "creator_web_offer", "creator_directory", "creator_agreement_tasks", "creator_agreement_retry", "creator_quote_net", "creator_net_queue", "creator_net_reconcile", "creator_pass_configure", "creator_payout_review_qa"].includes(action)) {
      return await creatorPortal(req, res, { ...body, action });
    }
    if (["creator_payout_balances", "creator_payout_prepare", "creator_payout_submit", "creator_payout_reconcile", "creator_payout_sandbox_run"].includes(action)) {
      res.setHeader("Cache-Control", "no-store");
      if (!canOperateCreatorPayouts(req.headers?.authorization, process.env, PAYPAL_ENV)) {
        return res.status(404).json({ ok: false, code: "CREATOR_PAYOUTS_UNAVAILABLE" });
      }
      const payoutTools = { database: supabaseFetch, paypal: paypalRequest, environment: PAYPAL_ENV };
      const result = action === "creator_payout_sandbox_run"
        ? await runSandboxCreatorSettlement(payoutTools)
        : await creatorPayoutAction({ ...body, action }, payoutTools);
      return res.status(result.ok ? 200 : 409).json(result);
    }

    const checkoutAction = ["paypal_create_order", "paypal_capture_order", "tilopay_create_checkout"].includes(action);
    const creatorPreview = isCreatorPreview(process.env);
    if (checkoutAction && (creemLiveRequested && !configuredCreem || !creemPreviewPayPalSafe || sharedCampaignPreview ||
        (creatorPreview && (!isCreatorSandbox(process.env) || action === "tilopay_create_checkout")))) {
      return res.status(403).json({ ok: false, code: "PREVIEW_CHECKOUT_DISABLED" });
    }

    /*
      config still requires a valid ITBMO session because the checkout
      is available only to registered users in the current MVP.
    */
    const sessionToken = String(body.session_token || "").trim();

    if (!sessionToken) {
      return res.status(401).json({
        ok: false,
        error: "Session required"
      });
    }

    const session = await getActiveSession(sessionToken);

    if (!session) {
      return res.status(401).json({
        ok: false,
        error: "Invalid or expired session"
      });
    }

    // Fail closed on production misconfiguration: no fallback to worldwide direct PayPal.
    if (creemLiveRequested && ['config','creem_create','paypal_create_order','paddle_create','tilopay_create_checkout'].includes(action)) {
      if (!configuredCreem || !paypalId(PAYPAL_WEBHOOK_ID) || await supabaseFetch('/rpc/itbmo_creem_live_ready',{method:'POST',body:'{}'}) !== true) {
        return res.status(503).json({ok:false,code:'CHECKOUT_CONFIGURATION_UNAVAILABLE'});
      }
    }
    if (creemLiveRequested && ['paddle_create','paddle_status','tilopay_create_checkout'].includes(action)) return res.status(409).json({ok:false,code:'CHECKOUT_MARKET_UNAVAILABLE'});

    if (action === "config") {
      return await handleConfig(res);
    }

    if (action === "status") {
      return await handleStatus(res, body, session);
    }

    if (action === "creem_create" || action === "creem_status") {
      return await handleCreemCheckout(res, body, session, action);
    }

    if (action === "paddle_create" || action === "paddle_status") {
      return await handlePaddleCheckout(res, body, session, action);
    }

    if (action === "paypal_create_order") {
      return await handlePayPalCreateOrder(res, body, session);
    }

    if (action === "paypal_verify_order") {
      return await handlePayPalVerifyOrder(res, body, session);
    }

    if (action === "paypal_capture_order") {
      return await handlePayPalCaptureOrder(res, body, session);
    }

    if (action === "tilopay_create_checkout") {
      return await handleTilopayCreateCheckout(res, body, session);
    }

    return res.status(400).json({
      ok: false,
      error: "Unknown action"
    });
  } catch (error) {
    console.error("ITBMO payment endpoint error:", {
      message: error?.message,
      status: error?.status,
      data: error?.data
    });

    if (error?.data?.message === 'CHECKOUT_ENTITLEMENT_EXISTS') {
      return checkoutConflict(res, 'CHECKOUT_ENTITLEMENT_EXISTS');
    }
    if (error?.data?.code === '23505' && error?.data?.message?.includes('itbmo_one_managed_checkout')) {
      return checkoutConflict(res, 'CHECKOUT_ATTEMPT_ACTIVE');
    }
    const status =
      Number.isInteger(error?.status) &&
      error.status >= 400 &&
      error.status <= 599
        ? error.status
        : 500;

    const checkoutError = ['PROMO_REDEMPTION_INVALID','PROMO_RESERVATION_EXPIRED','PROMO_CODE_NOT_FOUND']
      .includes(error?.message) ? error.message : null;
    return res.status(status).json({
      ok: false,
      ...(checkoutError ? { code: checkoutError } : {}),
      error:
        status >= 500
          ? "Payment service error"
          : "Payment request failed"
    });
  }
}
