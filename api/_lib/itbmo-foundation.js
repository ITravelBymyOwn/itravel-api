import crypto from 'crypto';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY;
const REST_URL = SUPABASE_URL ? `${SUPABASE_URL}/rest/v1` : '';

export const FOUNDATION_EVENT_NAMES = new Set([
  'view_home',
  'planner_open',
  'planner_started',
  'guest_started',
  'sign_up',
  'login',
  'trip_configuration_started',
  'destinations_saved',
  'checkout_started',
  'checkout_opened',
  'purchase',
  'payment_approved',
  'payment_cancelled',
  'payment_failed',
  'generation_started',
  'generation_completed',
  'itinerary_generated',
  'workspace_opened',
  'city_workspace_opened',
  'partner_offer_view',
  'partner_offer_click',
  'affiliate_click',
  'trip_shared',
  'trip_reopened',
  'new_trip_started',
  'new_planning_started',
  'export_pdf',
  'export_csv',
  'export_receipt',
  'info_chat_question',
  'start_chat',
  'promo_code_applied',
  'promo_code_consumed','instagram_benefit_claimed','instagram_benefit_redeemed','social_link_clicked','support_channel_opened','support_channel_unavailable',
  'feedback_prompt_viewed','feedback_started','feedback_dismissed','feedback_submitted',
  'mobility_route_prepared','live_location_granted','live_location_denied',
  'travel_graph_requested','live_context_requested','itinerary_change_proposed',
  'itinerary_change_approved','itinerary_change_rejected'
]);

const ALLOWED_EVENT_PROPERTIES = new Set([
  'language',
  'city_count',
  'days_total',
  'payment_provider',
  'currency',
  'generation_mode',
  'partner',
  'partner_name',
  'placement',
  'destination',
  'queries_used',
  'queries_remaining',
  'file_type',
  'error_stage',
  'campaign_id',
  'campaign_key',
  'channel',
  'source',
  'medium',
  'content',
  'creator',
  'referral',
  'landing_page',
  'first_touch_source',
  'last_touch_source',
  'value','transaction_id','promotion_code',
  'promo_type',
  'discount_amount',
  'partner_slug',
  'need_type',
  'entity_name',
  'resolution_type',
  'travel_date','feedback_type','rating','capability','provider','action','proposal_status'
]);

export function sanitizeEventName(value = '') {
  const name = String(value || '').trim().toLowerCase();
  return FOUNDATION_EVENT_NAMES.has(name) ? name : '';
}

export function sanitizeProperties(input = {}) {
  const clean = {};

  for (const [key, value] of Object.entries(input || {})) {
    if (
      !ALLOWED_EVENT_PROPERTIES.has(key) ||
      value === undefined ||
      value === null
    ) {
      continue;
    }

    if (typeof value === 'number' && Number.isFinite(value)) {
      clean[key] = value;
    } else if (typeof value === 'boolean') {
      clean[key] = value;
    } else {
      clean[key] = String(value).slice(0, 160);
    }
  }

  return clean;
}

function headers(extra = {}) {
  return {
    apikey: SUPABASE_SECRET_KEY,
    // Legacy Supabase service keys are JWTs and PostgREST uses the bearer role.
    ...(SUPABASE_SECRET_KEY?.startsWith('eyJ') ? { Authorization: `Bearer ${SUPABASE_SECRET_KEY}` } : {}),
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...extra
  };
}

export async function supabaseFetch(path, options = {}) {
  if (!REST_URL || !SUPABASE_SECRET_KEY) {
    const error = new Error('SUPABASE_NOT_CONFIGURED');
    error.code = 'SUPABASE_NOT_CONFIGURED';
    throw error;
  }

  const response = await fetch(`${REST_URL}${path}`, {
    ...options,
    headers: headers(options.headers || {})
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');

    console.error('ITBMO Supabase REST error', {
      path,
      method: options.method || 'GET',
      status: response.status,
      response: text
    });

    const error = new Error(
      `SUPABASE_REQUEST_FAILED_${response.status}`
    );

    error.code = 'SUPABASE_REQUEST_FAILED';
    error.status = response.status;
    error.data = text;

    throw error;
  }

  if (response.status === 204) {
    return null;
  }

  const text = await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch (error) {
    console.error('ITBMO Supabase invalid JSON response', {
      path,
      response: text
    });

    const parseError = new Error('SUPABASE_INVALID_JSON');
    parseError.code = 'SUPABASE_INVALID_JSON';
    throw parseError;
  }
}

export function hashSessionToken(rawToken = '') {
  return crypto
    .createHash('sha256')
    .update(String(rawToken || ''))
    .digest('hex');
}

export async function resolveSession(rawToken = '') {
  const token = String(rawToken || '').trim();

  if (!token) {
    return null;
  }

  const tokenHash = hashSessionToken(token);

  const rows = await supabaseFetch(
    `/user_sessions?select=id,user_id,auth_level,expires_at,revoked_at&token_hash=eq.${encodeURIComponent(
      tokenHash
    )}&limit=1`
  );

  const session = Array.isArray(rows) ? rows[0] : null;

  if (!session || session.revoked_at) {
    return null;
  }

  if (
    session.expires_at &&
    new Date(session.expires_at).getTime() <= Date.now()
  ) {
    return null;
  }

  return session;
}

export function newEventId() {
  return crypto.randomUUID();
}
