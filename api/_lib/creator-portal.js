import { payoutReview,nextPayoutDate } from './creator-payout-review.mjs';
import { astraPreview } from './astra-policy.mjs';
import { simulateNetAgreement } from './commercial-net.mjs';
import locale from '../../public/assets/js/itbmo-locale.js';
import creatorLocales from '../../public/assets/js/itbmo-creator-locales.js';
import { sendBrevo } from '../email.js';
import { resolveSession, supabaseFetch } from './itbmo-foundation.js';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const codePattern = /^[A-Z0-9][A-Z0-9_-]{2,39}$/;
const projectUrl = 'https://gpfoqnnznncqisunmrlc.supabase.co';

export function isCreatorPreview(env) {
  return astraPreview(env) || env.VERCEL_ENV === 'preview' &&
    ['preview/creator-affiliates','preview/creem-checkout'].includes(env.VERCEL_GIT_COMMIT_REF);
}

export function isCreatorQaDatabase(env) {
  return isCreatorPreview(env) && env.SUPABASE_URL?.replace(/\/$/, '') === projectUrl;
}

export function isCreatorSandbox(env) {
  return isCreatorQaDatabase(env) && env.PAYPAL_ENV === 'sandbox';
}

async function notifyCreator(result, agreement) {
  if (astraPreview(process.env)) return 'pending';
  if (result.notified) return 'sent';
  const sender = process.env.BREVO_SUPPORT_SENDER_EMAIL || process.env.BREVO_DOCUMENTS_SENDER_EMAIL;
  const lang = locale.language(result.language) || 'es';
  const t = (es, english) => lang === 'es' ? es : creatorLocales.text(english, lang);
  const money = value => locale.formatCurrency(Number(value), 'USD', lang);
  const valueLabel = (mode, value) => mode === 'fixed' ? money(value) :
    locale.formatNumber(Number(value) / 100, lang, { style: 'percent', maximumFractionDigits: 2 });
  const discount = valueLabel(agreement.p_mode, agreement.p_discount);
  const commission = valueLabel(agreement.p_commission_mode, agreement.p_commission);
  const link = 'https://itravelbymyown-api-git-preview-cfe8e9-itravelbymyowns-projects.vercel.app/creator-portal.html?lang=' + lang;
  const lines = [
    t('Tu código ITBMO ya está activo en Preview.', 'Your ITBMO code is ready in Preview.'),
    t('Código', 'Code') + ': ' + result.code,
    t('Descuento para tu audiencia', 'Customer discount') + ': ' + discount,
    t('Comisión por compra elegible', 'Commission per eligible purchase') + ': ' + commission,
    t('La comisión porcentual se calcula sobre el ingreso neto de impuestos indirectos y cargos directos. La liquidación requiere conciliación.', 'Percentage commissions are based on revenue net of indirect taxes and direct fees. Settlement requires reconciliation.'),
    t('Abre tu portal', 'Open your portal') + ': ' + link
  ];
  try {
    await sendBrevo({
      to: [{ email: result.recipient }],
      subject: t('Tu convenio ITBMO está activo', 'Your ITBMO agreement is active'),
      textContent: lines.join('\n'),
      htmlContent: `<div style="font:16px/1.55 Arial,sans-serif;color:#123b61;margin:24px auto;max-width:540px;padding:24px;background:#f0faff;border:1px solid #d9e8f2;border-radius:18px"><p style="color:#a5451d;font-weight:bold">I Travel By My Own</p><h1 style="font-size:24px">${lines[0]}</h1><p><strong>${lines[1]}</strong></p><p>${lines[2]}<br>${lines[3]}</p><p>${lines[4]}</p><p><a href="${link}" style="display:inline-block;padding:12px 18px;border-radius:12px;background:#155d91;color:#fff;font-weight:bold">${t('Abrir mi portal', 'Open my portal')}</a></p></div>`,
      headers: { idempotencyKey: result.revision }
    }, sender, AbortSignal.timeout(6500));
  } catch (error) {
    if (error.code !== 'EMAIL_DUPLICATE_REQUEST') return 'pending';
  }
  try {
    await supabaseFetch('/rpc/itbmo_mark_creator_deal_notified', {
      method: 'POST', body: JSON.stringify({ p_code: result.code, p_revision: result.revision })
    });
  } catch {
    return 'pending';
  }
  return 'sent';
}

async function notifyAdministrators(code) {
  if (astraPreview(process.env)) return {sent:0,attempted:0};
  const claims = await supabaseFetch('/rpc/itbmo_claim_creator_agreement_alerts', {
    method: 'POST', body: JSON.stringify({ p_code: code })
  });
  const sender = process.env.BREVO_SUPPORT_SENDER_EMAIL || process.env.BREVO_DOCUMENTS_SENDER_EMAIL;
  const link = 'https://itravelbymyown-api-git-preview-cfe8e9-itravelbymyowns-projects.vercel.app/creator-portal.html?lang=es&convenio=' + encodeURIComponent(code);
  const results = await Promise.allSettled(claims.map(async ({ delivery_id, recipient }) => {
    try {
      await sendBrevo({
        to: [{ email: recipient }],
        subject: 'ITBMO Preview · Configurar convenio de colaborador',
        textContent: 'El código ' + code + ' está pendiente de configurar en Preview. Inicia sesión como administrador para abrir el convenio: ' + link,
        headers: { idempotencyKey: delivery_id }
      }, sender, AbortSignal.timeout(6500));
    } catch (error) {
      if (error.code !== 'EMAIL_DUPLICATE_REQUEST') throw error;
    }
    await supabaseFetch('/creator_agreement_alerts?id=eq.' + delivery_id, {
      method: 'PATCH', body: JSON.stringify({ sent_at: new Date().toISOString() })
    });
  }));
  return { sent: results.filter(result => result.status === 'fulfilled').length, attempted: claims.length };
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

  const isAdmin = ['creator_summary', 'creator_create', 'creator_web_offer', 'creator_directory', 'creator_agreement_tasks', 'creator_agreement_retry', 'creator_quote_net', 'creator_net_queue', 'creator_net_reconcile', 'creator_pass_configure', 'creator_payout_review_qa'].includes(body.action) &&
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
    if (summary) {
      if (astraPreview(process.env)) summary.creator_pass = await supabaseFetch('/rpc/itbmo_creator_pass', {
        method: 'POST', body: JSON.stringify({ p_actor: session.user_id })
      });
      const codes = (summary.codes || []).map(c => c.code).filter(c => codePattern.test(c));
      const pending = codes.length ? await supabaseFetch('/creator_net_review_queue?select=payment_id,redemption_id,review_state&code=in.(' + codes.join(',') + ')&review_state=in.(fiscal_pending,fee_pending,review_ready,refund_review)&limit=101') : [];
      summary.pending_net_sales = Math.min(pending.length, 100);
      summary.pending_net_more = pending.length > 100;
      const reviewByRedemption = new Map(pending.map(p => [p.redemption_id,p.review_state]));
      for (const sale of summary.sales || []) if (reviewByRedemption.get(sale.reference)==='refund_review') sale.net_review_state='refund_review';
    }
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
    if (code) {
      try { await notifyAdministrators(code); }
      catch { console.warn('ITBMO: aviso de convenio pendiente'); }
    }
    return code
      ? res.status(200).json({ ok: true, code })
      : res.status(409).json({ ok: false, code: 'CREATOR_ENROLLMENT_UNAVAILABLE' });
  }

  if (!isAdmin) {
    return res.status(403).json({ ok: false, code: 'ADMIN_ACCESS_REQUIRED' });
  }

  if (body.action === 'creator_payout_review_qa') {
    if (!astraPreview(process.env) || !isCreatorSandbox(process.env)) return res.status(404).json({ok:false,code:'CREATOR_PORTAL_UNAVAILABLE'});
    const mode=body.mode;
    if(['creem_list','creem_preview','creem_record'].includes(mode)){
      const list=mode==='creem_list',record=mode==='creem_record';
      if(!list&&(typeof body.payment_id!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(body.payment_id)||!Number.isInteger(body.fee_cents)||body.fee_cents<0||body.fee_cents>100000000||typeof body.statement_reference!=='string'||body.statement_reference.trim().length<5||body.statement_reference.length>160||record&&body.confirm!==true))return res.status(400).json({ok:false,code:'INVALID_CREEM_FEE_REVIEW'});
      const review=await supabaseFetch('/rpc/itbmo_creator_creem_fee_review_qa',{method:'POST',body:JSON.stringify({p_actor:session.user_id,p_action:mode.slice(6),p_payment:list?null:body.payment_id,p_fee:list?null:body.fee_cents,p_reference:list?null:body.statement_reference,p_confirm:record})});
      return res.status(review?.status==='forbidden'?403:200).json({ok:review?.status==='ok',review});
    }
    if (['batch_inspect','batch_prepare','batch_approve','batch_discard'].includes(mode)) {
      const decision=mode==='batch_approve'||mode==='batch_discard';
      if(decision&&(body.confirm!==true||typeof body.batch_id!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(body.batch_id)))return res.status(400).json({ok:false,code:'INVALID_BATCH_REVIEW'});
      const review=await supabaseFetch('/rpc/itbmo_creator_payout_batch_qa',{method:'POST',body:JSON.stringify({p_actor:session.user_id,p_action:mode.slice(6),p_batch:decision?body.batch_id:null,p_confirm:decision})});
      return res.status(review?.status==='forbidden'?403:200).json({ok:review?.status==='ok',review});
    }
    if (typeof body.code!=='string' || !codePattern.test(body.code) || !['inspect','prepare','approve','discard'].includes(mode) ||
        (['approve','discard'].includes(mode) && (body.confirm!==true || typeof body.draft_id!=='string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(body.draft_id)))) {
      return res.status(400).json({ok:false,code:'INVALID_PAYOUT_REVIEW'});
    }
    const review=await supabaseFetch('/rpc/itbmo_creator_payout_review_qa',{
      method:'POST',body:JSON.stringify({p_actor:session.user_id,p_code:body.code,p_action:mode,p_draft:body.draft_id||null,p_confirm:body.confirm===true})
    });
    return res.status(review?.status==='forbidden'?403:200).json({ok:review?.status==='ok',review});
  }
  if (body.action === 'creator_pass_configure') {
    if (!astraPreview(process.env)) return res.status(404).json({ ok:false, code:'CREATOR_PORTAL_UNAVAILABLE' });
    if (typeof body.code !== 'string' || !codePattern.test(body.code) ||
        !Number.isInteger(body.limit) || body.limit < 0 || body.limit > 5) {
      return res.status(400).json({ ok:false, code:'INVALID_CREATOR_PASS_LIMIT' });
    }
    const pass = await supabaseFetch('/rpc/itbmo_creator_pass', {
      method:'POST', body:JSON.stringify({ p_actor:session.user_id,p_partner_code:body.code,p_limit:body.limit })
    });
    return res.status(pass ? 200 : 404).json({ok:Boolean(pass),pass});
  }
  if (body.action === 'creator_net_queue') {
    const rows = await supabaseFetch('/creator_net_review_queue?select=payment_id,code,paid_at,paid_amount,upper_bound_cents,review_state,commission_cents&review_state=not.in.(reconciled,zero_resolved)&order=paid_at.asc,payment_id.asc&limit=51');
    return res.status(200).json({ ok: true, sales: rows.slice(0,50), more: rows.length>50 });
  }
  if (body.action === 'creator_net_reconcile') {
    if (typeof body.payment_id !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(body.payment_id) || typeof body.confirm !== 'boolean')
      return res.status(400).json({ok:false,code:'INVALID_COMMERCIAL_SCENARIO'});
    const result = await supabaseFetch('/rpc/itbmo_reconcile_creator_net', {
      method:'POST', body:JSON.stringify({p_admin:session.user_id,p_payment:body.payment_id,p_confirm:body.confirm})
    });
    return res.status(result?.status==='forbidden'?403:200).json({ok:result?.status!=='forbidden',result});
  }

  if (body.action === 'creator_quote_net') {
    try {
      const quote = simulateNetAgreement(body.scenario);
      return res.status(200).json({ ok: true, quote });
    } catch (error) {
      if (!(error instanceof RangeError || error instanceof TypeError)) throw error;
      return res.status(400).json({ ok: false, code: 'INVALID_COMMERCIAL_SCENARIO' });
    }
  }

  if (body.action === 'creator_agreement_tasks') {
    const pending = await supabaseFetch('/creator_agreement_tasks?resolved_at=is.null&select=code,created_at,creator_agreement_alerts(sent_at)&order=created_at.asc&limit=50');
    return res.status(200).json({ ok: true, tasks: pending.map(task => ({
      code: task.code, sent: task.creator_agreement_alerts.filter(alert => alert.sent_at).length,
      recipients: task.creator_agreement_alerts.length
    })) });
  }

  if (body.action === 'creator_agreement_retry') {
    if (typeof body.code !== 'string' || !codePattern.test(body.code)) {
      return res.status(400).json({ ok: false, code: 'CREATOR_CODE_NOT_FOUND' });
    }
    return res.status(200).json({ ok: true, ...await notifyAdministrators(body.code) });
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
      '/creator_partners?select=id,profile_id,creator_code,display_name,status,commission_type,commission_value,payout_method,payout_reference&order=creator_code.asc&limit=13' + filter + searchFilter
    );
    let balances=null, jobs=null;
    if (astraPreview(process.env) && partners.length) {
      const ids=partners.slice(0,12).map(p=>p.id).filter(id=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id));
      if(ids.length===Math.min(partners.length,12)){
        try {
          const period=nextPayoutDate().slice(0,7)+'-01';
          [balances,jobs]=await Promise.all([
            supabaseFetch('/creator_payout_balances?select=creator_id,currency,pending_cents,payable_cents&paypal_environment=eq.sandbox&creator_id=in.('+ids.join(',')+')'),
            supabaseFetch('/creator_payouts?select=creator_id,state,period&paypal_environment=eq.sandbox&creator_id=in.('+ids.join(',')+')&or=(period.eq.'+period+',state.in.(prepared,submitting,processing,review))&limit=101')
          ]);
          if(!Array.isArray(balances)||!Array.isArray(jobs)||jobs.length>100){balances=null;jobs=null;}
        }catch{balances=null;jobs=null;}
      }
    }
    const creators = await Promise.all(partners.slice(0, 12).map(async partner => {
      const summary = partner.profile_id && await supabaseFetch('/rpc/itbmo_creator_summary', {
        method: 'POST',
        body: JSON.stringify({ p_profile: partner.profile_id, p_environment: 'sandbox' })
      });
      const pass = astraPreview(process.env) && partner.profile_id ? await supabaseFetch('/rpc/itbmo_creator_pass', {
        method:'POST',body:JSON.stringify({p_actor:session.user_id,p_partner_code:partner.creator_code})
      }) : null;
      return {
        creator_pass:pass,
        payout_review:astraPreview(process.env)?payoutReview({
          partner,balance:balances?.find(x=>x.creator_id===partner.id),jobs:jobs?.filter(x=>x.creator_id===partner.id)
        }):null,
        name: partner.display_name, code: partner.creator_code, status: partner.status,
        commission_type: partner.commission_type, commission_value: partner.commission_value,
        agreement: summary?.codes.find(code => code.code === partner.creator_code) || null,
        total_cents: summary?.total_commission_cents ?? null,
        paid_cents: summary?.paid_cents ?? null,
        available_cents: summary?.available_cents ?? null
      };
    }));
    return res.status(200).json({ ok: true, creators, more: partners.length > 12, payout_batch_qa:astraPreview(process.env) });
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
  const mode = body.discount_mode;
  const commissionMode = body.commission_mode;
  const discount = String(body.discount ?? '').trim();
  const commission = String(body.commission ?? '').trim();
  const decimal = /^\d{1,6}(\.\d{1,2})?$/;
  const modes = ['percentage', 'fixed'];
  if (!codePattern.test(code) || !modes.includes(mode) || !modes.includes(commissionMode) ||
      !decimal.test(discount) || !decimal.test(commission)) {
    return res.status(400).json({ ok: false, code: 'INVALID_CREATOR_AGREEMENT' });
  }
  const agreement = {
    p_admin: session.user_id, p_code: code, p_mode: mode, p_discount: discount,
    p_commission_mode: commissionMode, p_commission: commission
  };
  const result = await supabaseFetch('/rpc/itbmo_publish_creator_deal_v2', {
    method: 'POST', body: JSON.stringify(agreement)
  });
  if (result?.outcome === 'saved') {
    const notification = await notifyCreator(result, agreement);
    return res.status(200).json({
      ok: true, code: result.code, base_cents: result.base_cents,
      final_cents: result.final_cents, commission_cents: result.commission_cents, notification
    });
  }
  const errors = {
    forbidden: [403, 'ADMIN_ACCESS_REQUIRED'], not_found: [404, 'CREATOR_CODE_NOT_FOUND'],
    unavailable: [409, 'CREATOR_AGREEMENT_UNAVAILABLE'], account_required: [409, 'VERIFIED_PROFILE_OR_MARGIN_REQUIRED']
  };
  const [status, error] = errors[result?.outcome] || [400, 'INVALID_CREATOR_AGREEMENT'];
  return res.status(status).json({ ok: false, code: error });
}
