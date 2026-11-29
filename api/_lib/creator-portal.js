import { resolveSession, supabaseFetch } from './itbmo-foundation.js';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const codePattern = /^[A-Z0-9][A-Z0-9_-]{2,39}$/;
const projectUrl = 'https://gpfoqnnznncqisunmrlc.supabase.co';

export function isCreatorPreview(env) {
  return env.VERCEL_ENV === 'preview' &&
    env.VERCEL_GIT_COMMIT_REF === 'preview/creator-affiliates';
}

export function isCreatorQaDatabase(env) {
  return isCreatorPreview(env) && env.SUPABASE_URL?.replace(/\/$/, '') === projectUrl;
}

export function isCreatorSandbox(env) {
  return isCreatorQaDatabase(env) && env.PAYPAL_ENV === 'sandbox';
}

export async function creatorPortal(req, res, body) {
  res.setHeader('Cache-Control', 'no-store');

  // This pilot must not return creator data from an inherited production database.
  if (!isCreatorQaDatabase(process.env)) {
    return res.status(404).json({ ok: false, code: 'CREATOR_PORTAL_UNAVAILABLE' });
  }

  const session = await resolveSession(body.session_token);
  if (session?.auth_level !== 'supabase_auth') {
    return res.status(401).json({ ok: false, code: 'REGISTERED_SESSION_REQUIRED' });
  }

  const isAdmin = ['creator_summary', 'creator_create', 'creator_web_offer', 'creator_directory'].includes(body.action) &&
    await supabaseFetch('/rpc/itbmo_accounting_admin', {
      method: 'POST', body: JSON.stringify({ p_profile: session.user_id })
    }) === true;
  if (body.action === 'creator_summary') {
    const summary = await supabaseFetch('/rpc/itbmo_creator_summary', {
      method: 'POST',
      body: JSON.stringify({ p_profile: session.user_id, p_environment: 'sandbox' })
    });
    const webOffer = isAdmin ? await supabaseFetch('/rpc/itbmo_admin_web_offer', {
      method: 'POST', body: JSON.stringify({ p_profile: session.user_id })
    }) : null;
    return res.status(200).json({ ok: true, summary, is_admin: isAdmin, web_offer: webOffer });
  }

  if (body.action === 'creator_payment_history') {
    const before = body.before;
    const id = body.before_id;
    if (typeof before !== 'string' || before.length > 40 || !Number.isFinite(Date.parse(before)) ||
        typeof id !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) {
      return res.status(400).json({ ok: false, code: 'INVALID_HISTORY_CURSOR' });
    }
    const rows = await supabaseFetch('/rpc/itbmo_creator_payment_history', {
      method: 'POST',
      body: JSON.stringify({ p_profile: session.user_id, p_environment: 'sandbox', p_before: before, p_before_id: id })
    });
    return res.status(200).json({ ok: true, payments: rows.slice(0, 24), more: rows.length > 24 });
  }

  if (body.action === 'creator_enroll') {
    const name = String(body.name || '').trim();
    const payoutEmail = String(body.payout_email || '').trim().toLowerCase();
    if (!name || name.length > 100 || !emailPattern.test(payoutEmail) || payoutEmail.length > 254) {
      return res.status(400).json({ ok: false, code: 'INVALID_CREATOR_AGREEMENT' });
    }
    const code = await supabaseFetch('/rpc/itbmo_enroll_creator', {
      method: 'POST',
      body: JSON.stringify({ p_profile: session.user_id, p_name: name, p_payout_email: payoutEmail })
    });
    return code
      ? res.status(200).json({ ok: true, code })
      : res.status(409).json({ ok: false, code: 'CREATOR_ENROLLMENT_UNAVAILABLE' });
  }

  if (!isAdmin) {
    return res.status(403).json({ ok: false, code: 'ADMIN_ACCESS_REQUIRED' });
  }

  if (body.action === 'creator_directory') {
    const after = body.after || '';
    if (typeof after !== 'string' || (after && !codePattern.test(after))) {
      return res.status(400).json({ ok: false, code: 'INVALID_DIRECTORY_CURSOR' });
    }
    const search = typeof body.search === 'string' ? body.search.trim().slice(0, 100) : '';
    const term = search.replace(/[^\p{L}\p{M}\p{N} ._'-]/gu, '').replaceAll('_', '\\_');
    const searchFilter = term ? '&or=' + encodeURIComponent(
      '(display_name.ilike."%' + term + '%",creator_code.ilike."%' + term + '%")'
    ) : '';
    const filter = after ? '&creator_code=gt.' + encodeURIComponent(after) : '';
    const partners = await supabaseFetch(
      '/creator_partners?select=profile_id,creator_code,display_name,status,commission_type,commission_value&order=creator_code.asc&limit=13' + filter + searchFilter
    );
    const creators = await Promise.all(partners.slice(0, 12).map(async partner => {
      const summary = partner.profile_id && await supabaseFetch('/rpc/itbmo_creator_summary', {
        method: 'POST',
        body: JSON.stringify({ p_profile: partner.profile_id, p_environment: 'sandbox' })
      });
      return {
        name: partner.display_name, code: partner.creator_code, active: partner.status === 'active',
        commission_type: partner.commission_type, commission_value: partner.commission_value,
        agreement: summary?.codes.find(code => code.code === partner.creator_code) || null,
        total_cents: summary?.total_commission_cents ?? null,
        paid_cents: summary?.paid_cents ?? null,
        available_cents: summary?.available_cents ?? null
      };
    }));
    return res.status(200).json({ ok: true, creators, more: partners.length > 12 });
  }

  if (body.action === 'creator_web_offer') {
    const toCents = value => {
      if (typeof value !== 'string' || !/^\d{1,6}(\.\d{1,2})?$/.test(value)) return null;
      const [units, fraction = ''] = value.split('.');
      return Number(units) * 100 + Number(fraction.padEnd(2, '0'));
    };
    const regular = toCents(body.regular);
    const promotion = body.promotion === '' ? null : toCents(body.promotion);
    if (regular === null || (body.promotion !== '' && promotion === null)) {
      return res.status(400).json({ ok: false, code: 'INVALID_WEB_OFFER' });
    }
    const offer = await supabaseFetch('/rpc/itbmo_admin_web_offer', {
      method: 'POST', body: JSON.stringify({ p_profile: session.user_id, p_regular: regular, p_promotion: promotion })
    });
    if (!offer) return res.status(403).json({ ok: false, code: 'ADMIN_ACCESS_REQUIRED' });
    if (offer.outcome === 'invalid') return res.status(400).json({ ok: false, code: 'INVALID_WEB_OFFER' });
    return res.status(200).json({ ok: true, offer });
  }

  const code = String(body.code || '').trim().toUpperCase();
  const operation = body.operation || 'create';
  const mode = body.discount_mode || 'percentage';
  const name = String(body.name || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const payoutEmail = String(body.payout_email || '').trim().toLowerCase();
  const discount = String(body.discount || '').trim();
  const commission = String(body.commission || '').trim();
  if (!codePattern.test(code) || !['create', 'edit'].includes(operation) ||
      !['percentage', 'fixed'].includes(mode) || !/^\d{1,6}(\.\d{1,2})?$/.test(discount) ||
      !/^\d{1,6}(\.\d{1,2})?$/.test(commission) ||
      (operation === 'create' && (!name || name.length > 100 ||
        !emailPattern.test(email) || !emailPattern.test(payoutEmail) || email.length > 254 || payoutEmail.length > 254))) {
    return res.status(400).json({ ok: false, code: 'INVALID_CREATOR_AGREEMENT' });
  }
  const [units, fraction = ''] = commission.split('.');
  const result = await supabaseFetch('/rpc/itbmo_admin_creator_deal', {
    method: 'POST',
    body: JSON.stringify({
      p_admin: session.user_id, p_code: code, p_mode: mode, p_discount: discount,
      p_commission_cents: Number(units) * 100 + Number(fraction.padEnd(2, '0')),
      p_name: operation === 'create' ? name : null,
      p_email: operation === 'create' ? email : null,
      p_payout_email: operation === 'create' ? payoutEmail : null
    })
  });
  if (result?.outcome === 'saved') return res.status(200).json({ ok: true, ...result });
  const errors = {
    forbidden: [403, 'ADMIN_ACCESS_REQUIRED'], not_found: [404, 'CREATOR_CODE_NOT_FOUND'],
    exists: [409, 'CREATOR_OR_CODE_EXISTS'], account_required: [409, 'VERIFIED_PROFILE_OR_MARGIN_REQUIRED']
  };
  const [status, error] = errors[result?.outcome] || [400, 'INVALID_CREATOR_AGREEMENT'];
  return res.status(status).json({ ok: false, code: error });
}
