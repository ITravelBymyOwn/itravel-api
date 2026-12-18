import { astraPreview } from './astra-policy.mjs';
import { collectTaxSources } from './accounting-tax-sources.js';
import { createHash } from 'node:crypto';
import { resolveSession } from './itbmo-foundation.js';
import { accountingFiscalProfile, accountingFiscalReadiness } from './accounting-fiscal.js';
import { previewOpeningBalances } from './accounting-opening.js';
import { parseCsv, parsePayPalActivity } from './accounting-paypal.js';
import { receiveImpactAction } from './accounting-impact.js';

const QA_PROJECT = 'https://gpfoqnnznncqisunmrlc.supabase.co';
const DOCUMENT_ENTITY = 'itbmo-cr';
const BUCKET = 'itbmo-accounting';
const MAX_BYTES = 3 * 1024 * 1024;
const CREATOR_CODE = /^[A-Z0-9][A-Z0-9_-]{2,39}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OPENING_FIELDS = 'id,opening_date,currency,status,total::text,created_at,approved_at,discarded_at';
const RULE_FIELDS = 'id,country,rule_kind,rule_key,version,title,criterion,source_reference,source_url,effective_from,status,review_note,reviewed_at';
const FISCAL = ['pending', 'eligible', 'ineligible', 'partial', 'not_applicable'];
const FILE_TYPES = {
  xml: ['application/xml', bytes => /^\s*(?:<\?xml\b[^]*?\?>\s*)?</i.test(bytes.toString('utf8', 0, 2048)) && !/<!doctype|<!entity/i.test(bytes.toString('utf8'))],
  pdf: ['application/pdf', bytes => bytes.subarray(0, 5).toString() === '%PDF-'],
  jpg: ['image/jpeg', bytes => bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))],
  png: ['image/png', bytes => bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))],
  webp: ['image/webp', bytes => bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP']
};

class AccountingError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

function requireValue(condition, code = 'INVALID_DOCUMENT') {
  if (!condition) throw new AccountingError(400, code);
}

export function accountingEnabled(env = process.env) {
  return env.ITBMO_ACCOUNTING_ENABLED === '1' && env.VERCEL_ENV === 'preview' &&
    (['preview/accounting', 'preview/creator-affiliates'].includes(env.VERCEL_GIT_COMMIT_REF) || astraPreview(env)) &&
    env.SUPABASE_URL?.replace(/\/$/, '') === QA_PROJECT;
}

async function privateRequest(path, options = {}) {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new AccountingError(503, 'ACCOUNTING_UNAVAILABLE');
  const response = await fetch(QA_PROJECT + path, {
    ...options,
    headers: {
      apikey: key, ...(key.startsWith('eyJ') ? { Authorization: 'Bearer ' + key } : {}),
      'Content-Type': 'application/json', ...options.headers
    },
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) {
    if (['/rest/v1/rpc/itbmo_post_accounting_opening','/rest/v1/rpc/itbmo_paypal_affiliate_journal',
      '/rest/v1/rpc/itbmo_checkout_sale_journal','/rest/v1/rpc/itbmo_checkout_fee_journal',
      '/rest/v1/rpc/itbmo_checkout_refund_journal','/rest/v1/rpc/itbmo_paypal_bank_transfer',
      '/rest/v1/rpc/itbmo_document_expense_fx','/rest/v1/rpc/itbmo_checkout_sale_journal_fx','/rest/v1/rpc/itbmo_document_expense','/rest/v1/rpc/itbmo_fx_year_end','/rest/v1/rpc/itbmo_expense_movement_fx_v2','/rest/v1/rpc/itbmo_expense_movement_fx','/rest/v1/rpc/itbmo_checkout_refund_journal_fx','/rest/v1/rpc/itbmo_expense_movement','/rest/v1/rpc/itbmo_historical_journal','/rest/v1/rpc/itbmo_owner_transfer','/rest/v1/rpc/itbmo_receivable_item','/rest/v1/rpc/itbmo_tax_event'].includes(path) && response.status === 400) {
      const error = await response.json().catch(() => null);
      if (error?.code === '23514' && error.message === 'ITBMO_BANK_REFERENCE_LINKED') {
        throw new AccountingError(409, 'BANK_REFERENCE_ALREADY_LINKED');
      }
      if (error?.code === '23514' && error.message === 'ITBMO_ACCOUNTING_PERIOD_BLOCKED') {
        throw new AccountingError(409, 'ACCOUNTING_PERIOD_BLOCKED');
      }
    }
    throw new AccountingError(502, 'ACCOUNTING_STORAGE_ERROR');
  }
  if (response.status === 204) return null;
  const raw = await response.text();
  return raw ? JSON.parse(raw) : null;
}

const rest = (path, options) => privateRequest('/rest/v1' + path, options);

function field(value, size) {
  return typeof value === 'string' ? value.trim().slice(0, size) : '';
}

function money(value, required = false) {
  if (value == null || value === '') {
    requireValue(!required);
    return null;
  }
  requireValue(typeof value === 'string' && /^\d{1,13}(\.\d{1,5})?$/.test(value));
  return value;
}

function parseBankStatement(csv, month) {
  requireValue(typeof csv === 'string' && csv.length <= 262144, 'INVALID_BANK_CSV');
  let parsed;
  try { parsed = parseCsv(csv.replace(/^\uFEFF/, '')); }
  catch { throw new AccountingError(400, 'INVALID_BANK_CSV'); }
  const [header, ...rows] = parsed;
  requireValue(header?.length === 3 && header.map(item => item.trim().toLowerCase()).join(',') === 'fecha,referencia,importe'
    && rows.length >= 1 && rows.length <= 500, 'INVALID_BANK_CSV');
  const references = new Set();
  return rows.map(row => {
    const [booked_on, rawReference, amount] = row.map(item => item.trim());
    const reference = rawReference?.toUpperCase();
    requireValue(row.length === 3 && validDate(booked_on) && booked_on.startsWith(month + '-') &&
      typeof reference === 'string' && /^[A-Z0-9/_-]{3,80}$/.test(reference) && !references.has(reference) &&
      /^-?\d{1,13}(?:\.\d{1,2})?$/.test(amount) && /[1-9]/.test(amount), 'INVALID_BANK_CSV');
    references.add(reference);
    return { booked_on, reference, amount };
  });
}

function parseHistoricalJournal(text) {
  const error = 'INVALID_HISTORICAL_CSV';
  requireValue(typeof text === 'string' && text.length <= 262144, error);
  const csv = text.replace(/^\uFEFF/, '');
  let parsed;
  try { parsed = parseCsv(csv, csv.split(/\r?\n/,1)[0].includes(';') ? ';' : ','); }
  catch { throw new AccountingError(400, error); }
  const [header, ...rows] = parsed;
  requireValue(header?.map(cell => cell.trim().toLowerCase()).join(',') ===
    'referencia,fecha,moneda,cuenta,debe,haber,concepto' && rows.length >= 2 && rows.length <= 500, error);
  const groups = new Map();
  const money = /^\d{1,13}(?:\.\d{1,2})?$/;
  for (const row of rows) {
    requireValue(row.length === 7, error);
    const [rawReference, entry_date, currency, code, debit, credit, concept] = row.map(cell => cell.trim());
    const reference = rawReference.toUpperCase();
    requireValue(/^[A-Z0-9][A-Z0-9/_.-]{2,79}$/.test(reference) &&
      validDate(entry_date) && /^[A-Z]{3}$/.test(currency) && /^\d{4}$/.test(code) &&
      money.test(debit || '0') && money.test(credit || '0') && concept.length >= 3 && concept.length <= 240, error);
    const group = groups.get(reference) || { reference, entry_date, currency, concept, lines: [] };
    requireValue(group.entry_date === entry_date && group.currency === currency &&
      group.concept === concept && group.lines.length < 25, error);
    group.lines.push({ code, debit: debit || '0', credit: credit || '0' });
    groups.set(reference, group);
  }
  requireValue(groups.size <= 100, error);
  return [...groups.values()];
}

function validDate(value) {
  const date = new Date(value + 'T00:00:00.000Z');
  return /^(19|20|21)\d{2}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function validRuleScope({ country, rule_kind, rule_key }) {
  return typeof country === 'string' && /^[A-Z]{2}$/.test(country) &&
    ['accounting','tax'].includes(rule_kind) && typeof rule_key === 'string' &&
    /^[a-z][a-z0-9_-]{1,39}$/.test(rule_key);
}

export function parseAccountingUpload(body) {
  const form = body.document || {};
  const date = field(form.issue_date, 11);
  const name = field(body.name, 160);
  const suffix = name.split('.').pop().toLowerCase();
  const extension = suffix === 'jpeg' ? 'jpg' : suffix;
  const type = Object.hasOwn(FILE_TYPES, extension) ? FILE_TYPES[extension] : null;
  requireValue(type && !/[\\/\x00-\x1f]/.test(name), 'INVALID_FILE_TYPE');
  requireValue(typeof body.file === 'string', 'INVALID_FILE');
  if (body.file.length > Math.ceil(MAX_BYTES / 3) * 4) throw new AccountingError(413, 'FILE_TOO_LARGE');
  requireValue(/^[A-Za-z0-9+/]+={0,2}$/.test(body.file) && body.file.length % 4 === 0, 'INVALID_FILE');
  const bytes = Buffer.from(body.file, 'base64');
  requireValue(bytes.length > 0 && bytes.length <= MAX_BYTES && type[1](bytes), 'INVALID_FILE');
  const issuer = field(form.issuer, 200);
  const currency = field(form.currency, 4).toUpperCase();
  const key = field(form.document_key, 51);
  const rate = money(form.exchange_rate);
  requireValue(validDate(date) && issuer && /^[A-Z]{3}$/.test(currency) && (!key || /^\d{50}$/.test(key)));
  requireValue(['expense', 'income', 'transfer'].includes(form.direction) &&
    ['invoice', 'receipt', 'credit_note', 'debit_note', 'other'].includes(form.document_kind) &&
    ['CR', 'foreign', 'pending'].includes(form.jurisdiction) &&
    FISCAL.includes(form.vat_treatment) && FISCAL.includes(form.income_tax_treatment) &&
    ['xml', 'pdf_text', 'ocr', 'mixed', 'manual'].includes(form.extraction_method) && (!rate || Number(rate) > 0));
  const metadata = {
    issue_date: date, issuer, currency, document_key: key || null,
    issuer_id: field(form.issuer_id, 50) || null,
    document_number: field(form.document_number, 90) || null,
    notes: field(form.notes, 800) || null, category: field(form.category, 100) || 'Pendiente',
    direction: form.direction, document_kind: form.document_kind, jurisdiction: form.jurisdiction,
    vat_treatment: form.vat_treatment, income_tax_treatment: form.income_tax_treatment,
    extraction_method: form.extraction_method, exchange_rate: rate,
    subtotal: money(form.subtotal), tax: money(form.tax), total: money(form.total, true),
    original_name: name, content_type: type[0], extension,
    byte_size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex')
  };
  return { metadata, bytes };
}

const affiliatePrograms = {
  getyourguide: 'GetYourGuide', viator: 'Viator', viatorinc: 'Viator',
  viatorlimited: 'Viator', viatorsystemsptylimited: 'Viator', owlpaymentslimited: 'Viator',
  holafly: 'Holafly', discovercars: 'DiscoverCars', '12go': '12Go', bookaway: 'Bookaway',
  riseshield: 'Rise & Shield', riseandshield: 'Rise & Shield', heymondo: 'Heymondo'
};

export function parseAffiliateSettlement(body) {
  const form = body.document || {};
  const issuerInput = field(form.issuer, 151);
  const issuerKey = issuerInput.toLowerCase().replace(/[^a-z0-9]/g, '');
  const issuer = Object.hasOwn(affiliatePrograms, issuerKey) ? affiliatePrograms[issuerKey] : issuerInput.replace(/ +/g, ' ');
  const reference = field(form.document_number, 91);
  const paypal = field(form.paypal_reference, 65).toUpperCase();
  const currency = field(form.currency, 4).toUpperCase();
  const total = money(form.total, true);
  requireValue(issuer.length > 0 && issuerInput.length <= 150 && !/[\x00-\x1f]/.test(issuer) &&
    !/\b(?:omio|airalo|impact(?:\.com)?)\b/i.test(issuer) &&
    reference.length > 0 && reference.length <= 90 && !/[\x00-\x1f]/.test(reference) &&
    (!paypal || /^[A-Z0-9-]{1,64}$/.test(paypal)) && validDate(field(form.issue_date, 11)) &&
    /^[A-Z]{3}$/.test(currency) && Number(total) > 0 && form.confirmed === 'on', 'INVALID_AFFILIATE_SETTLEMENT');

  const document = {
    issue_date: form.issue_date, issuer, document_number: reference, currency, total,
    direction: 'income', document_kind: 'receipt', jurisdiction: 'pending',
    category: 'Comisiones de afiliados', vat_treatment: 'pending', income_tax_treatment: 'pending',
    notes: field(form.notes, 800) || null, extraction_method: 'manual'
  };
  if (body.file !== undefined) {
    requireValue(/\.(pdf|jpe?g|png|webp)$/i.test(body.name || ''), 'INVALID_FILE_TYPE');
    document.extraction_method = form.extraction_method;
    const parsed = parseAccountingUpload({ ...body, document });
    return { ...parsed, metadata: { ...parsed.metadata, affiliate_settlement: true, paypal_reference: paypal || null } };
  }
  return { metadata: { ...document, affiliate_settlement: true, paypal_reference: paypal || null } };
}

async function saveDocument(profileId, { metadata, bytes }) {
  const [reservation] = await rest('/rpc/itbmo_accounting_reserve', {
    method: 'POST', body: JSON.stringify({ p_profile: profileId, p_document: metadata })
  });
  if (reservation.outcome === 'duplicate') throw new AccountingError(409, 'DUPLICATE_DOCUMENT');
  if (reservation.outcome === 'quota') throw new AccountingError(409, 'ACCOUNTING_QUOTA');
  if (!['reserved', 'retry'].includes(reservation.outcome)) throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');

  if (!bytes) return { id: reservation.document_id };

  // Retrying the same bytes after an interruption reuses the reserved path and digest.
  await privateRequest(`/storage/v1/object/${BUCKET}/${reservation.object_path}`, {
    method: 'POST', headers: { 'Content-Type': metadata.content_type, 'x-upsert': 'true' }, body: bytes
  });
  await rest(`/accounting_documents?id=eq.${reservation.document_id}&entity_key=eq.${DOCUMENT_ENTITY}`, {
    method: 'PATCH', body: JSON.stringify({ ready: true })
  });
  return { id: reservation.document_id };
}

const SELECT_FIELDS = 'id,issue_date,direction,document_kind,jurisdiction,issuer,issuer_id,document_number,document_key,currency,subtotal::text,tax::text,total::text,exchange_rate::text,category,vat_treatment,income_tax_treatment,extraction_method,notes,original_name,byte_size,created_at,affiliate_settlement,paypal_reference';

function listPeriod(body, dateField, timeSuffix = '') {
  const year = Number(body.year);
  const month = Number(body.month || 0);
  const offset = Number(body.offset || 0);
  requireValue(Number.isInteger(year) && year >= 1900 && year <= 2199 &&
    Number.isInteger(month) && month >= 0 && month <= 12 &&
    Number.isSafeInteger(offset) && offset >= 0, 'INVALID_PERIOD');
  const start = `${year}-${String(month || 1).padStart(2, '0')}-01`;
  const end = new Date(Date.UTC(year, month || 12, 1)).toISOString().slice(0, 10);
  const query = new URLSearchParams({ limit: '101', offset: String(offset) });
  query.append(dateField, 'gte.' + start + timeSuffix);
  query.append(dateField, 'lt.' + end + timeSuffix);
  return query;
}

function listDocuments(body) {
  const query = listPeriod(body, 'issue_date');
  query.set('select', SELECT_FIELDS);
  query.set('ready', 'eq.true');
  query.set('entity_key', 'eq.' + DOCUMENT_ENTITY);
  query.set('order', 'issue_date.desc,id.asc');
  return rest('/accounting_documents?' + query);
}

function listBillingSales(body) {
  const query = listPeriod(body, 'paid_at', 'T00:00:00-06:00');
  query.set('select', 'payment_id,provider,capture_reference,paid_at,gross_amount::text,net_amount::text,vat_amount::text,currency,fiscal_status,delivery_status,document_type,regular_amount::text,promotion_code,creator_commission::text,creator_commission_reversed::text,itbmo_share::text,refund_amount::text,web_discount::text,code_discount::text,commercial_state,commercial_rule_version,commercial_net_base::text,commercial_processing_fee::text,commercial_remaining::text');
  query.set('order', 'paid_at.desc,payment_id.asc');
  return rest('/accounting_sale_breakdown?' + query);
}

async function downloadDocument(body) {
  requireValue(typeof body.id === 'string' && UUID.test(body.id), 'INVALID_DOCUMENT');
  const [document] = await rest(`/accounting_documents?id=eq.${body.id}&entity_key=eq.${DOCUMENT_ENTITY}&ready=eq.true&select=storage_path`);
  if (!document?.storage_path) throw new AccountingError(404, 'DOCUMENT_NOT_FOUND');
  const signed = await privateRequest(`/storage/v1/object/sign/${BUCKET}/${document.storage_path}`, {
    method: 'POST', body: JSON.stringify({ expiresIn: 60 })
  });
  const url = new URL('/storage/v1' + signed.signedURL, QA_PROJECT);
  if (url.origin !== QA_PROJECT || !url.pathname.startsWith('/storage/v1/object/sign/' + BUCKET + '/')) {
    throw new AccountingError(502, 'ACCOUNTING_STORAGE_ERROR');
  }
  url.searchParams.set('download', 'true');
  return { url: url.href };
}

export function parseCreatorPayment(body) {
  const code = field(body.code, 41).toUpperCase();
  const amount = field(body.amount, 15);
  const reference = field(body.reference, 91);
  const date = field(body.date, 11);
  requireValue(CREATOR_CODE.test(code) && /^\d{1,8}(\.\d{1,2})?$/.test(amount) &&
    validDate(date) && ['bank', 'paypal', 'other'].includes(body.method) &&
    reference && reference.length <= 90 && !/[\x00-\x1f\x7f]/.test(reference) &&
    body.confirmed === 'on', 'INVALID_CREATOR_PAYMENT');
  const [units, decimals = ''] = amount.split('.');
  const cents = Number(units) * 100 + Number(decimals.padEnd(2, '0'));
  requireValue(cents > 0 && cents <= 2147483647, 'INVALID_CREATOR_PAYMENT');
  return { p_code: code, p_amount: cents, p_date: date, p_method: body.method, p_reference: reference };
}

async function saveOpeningBatch(session, entity, fields) {
  const outcome = await rest('/rpc/itbmo_opening_batch', {
    method: 'POST', body: JSON.stringify({ p_entity: entity, p_profile: session.user_id, ...fields })
  });
  if (outcome?.status === 'forbidden') throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
  if (outcome?.status === 'conflict') throw new AccountingError(409,
    fields.p_action === 'save' ? 'OPENING_DATE_CONFLICT' : 'OPENING_REVIEW_CONFLICT');
  if (!['saved','unchanged'].includes(outcome?.status)) throw new AccountingError(400,
    fields.p_action === 'save' ? 'INVALID_OPENING_BALANCES' : 'INVALID_OPENING_REVIEW');
  return { id: outcome.id, changed: outcome.status === 'saved' };
}

export default async function accounting(req, res, impactPostback = false) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (!accountingEnabled()) return res.status(404).json({ ok: false, code: 'ACCOUNTING_UNAVAILABLE' });
  if (req.method !== 'POST') return res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED' });
  try {
    if (impactPostback) {
      const { status, code } = await receiveImpactAction(req, rest);
      return res.status(status).json(code ? { ok: false, code } : { ok: true });
    }
    const rawToken = String(req.headers?.authorization || '').match(/^Bearer ([0-9a-f]{64})$/i)?.[1];
    const session = await resolveSession(rawToken);
    if (session?.auth_level !== 'supabase_auth') throw new AccountingError(401, 'ACCOUNTING_SIGN_IN');
    const [member] = await rest(`/accounting_members?select=profile_id,profiles!inner(email_verified,account_status)&profile_id=eq.${session.user_id}&enabled=eq.true&profiles.email_verified=eq.true&profiles.account_status=eq.active`);
    if (!member) throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
    const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) || {};
    const scopedActions = ['configuration','configuration_history','configuration_rename','opening_preview','opening_save','opening_list','opening_get','opening_review','opening_post','opening_journal','period_report','period_change','affiliate_journal_preview','affiliate_journal_post','sale_journal_preview','sale_journal_post','sale_fee_preview','sale_fee_post','sale_refund_preview','sale_refund_post','paypal_bank_preview','paypal_bank_post','bank_statement_report','bank_statement_import','bank_statement_check','bank_line_review','expense_document_preview','expense_document_post','expense_movement_inspect','expense_movement_preview','expense_movement_post','payables_report','receivables_report','financial_summary','formal_journal','tax_worksheet','tax_event','bccr_sale_rate','historical_journal_preview','historical_journal_post','payable_document','month_close_review','creator_journal_queue','creator_journal_action','chart_list','rules_list','rules_resolve','rules_create','rules_review','list','download','upload','affiliate_settlement'];
    const memberships = scopedActions.includes(body.action)
      ? await rest('/accounting_entity_memberships?select=entity_key,can_edit&profile_id=eq.' + session.user_id)
      : [];
    if (['list','download','upload','affiliate_settlement'].includes(body.action) &&
        !memberships.some(row => row.entity_key === DOCUMENT_ENTITY)) {
      throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
    }
    let result;
    switch (body.action) {
      case 'access': result = {}; break;
      case 'configuration': {
        if (!memberships.length) { result = { entities: [] }; break; }
        const query = new URLSearchParams({
          entity_key: 'in.(' + memberships.map(row => row.entity_key).join(',') + ')',
          select: 'entity_key,config_version,display_name,legal_form,home_country,accounting_entity_currencies(currency,usage),accounting_entity_jurisdictions(country,status),accounting_entity_providers(provider_key,display_name,category,tracking_mode)',
          order: 'display_name.asc,entity_key.asc'
        });
        const entities = await rest('/accounting_entities?' + query);
        result = { entities: entities.map(entity => ({
          ...entity, can_edit: memberships.some(row => row.entity_key === entity.entity_key && row.can_edit)
        })) };
        break;
      }
      case 'opening_preview':
      case 'opening_save': {
        const saving = body.action === 'opening_save';
        if (!memberships.some(row => row.entity_key === body.entity_key && (!saving || row.can_edit))) {
          throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        }
        const date = field(body.opening_date, 11);
        requireValue(validDate(date) && typeof body.currency === 'string' && /^[A-Z]{3}$/.test(body.currency) &&
          typeof body.csv === 'string' && body.csv.length <= 65536, 'INVALID_OPENING_BALANCES');
        const scope = 'entity_key=eq.' + encodeURIComponent(body.entity_key);
        const [currencies, accounts] = await Promise.all([
          rest('/accounting_entity_currencies?' + scope + '&select=currency'),
          rest('/accounting_chart_accounts?' + scope + '&select=code,name,postable')
        ]);
        requireValue(currencies.some(row => row.currency === body.currency), 'INVALID_OPENING_CURRENCY');
        const preview = previewOpeningBalances(body.csv, accounts);
        requireValue(preview !== null, 'INVALID_OPENING_BALANCES');
        if (saving) {
          requireValue(preview.balanced, 'OPENING_NOT_BALANCED');
          result = await saveOpeningBatch(session, body.entity_key, {
            p_action: 'save', p_date: date, p_currency: body.currency, p_lines: preview.lines
          });
        } else {
          result = { opening_date: date, currency: body.currency, preview };
        }
        break;
      }
      case 'opening_list':
      case 'opening_get': {
        if (!memberships.some(row => row.entity_key === body.entity_key)) throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        const query = new URLSearchParams({ entity_key: 'eq.' + body.entity_key });
        if (body.action === 'opening_get') {
          requireValue(typeof body.id === 'string' && UUID.test(body.id), 'INVALID_OPENING_BALANCES');
          query.set('id', 'eq.' + body.id);
          query.set('select', OPENING_FIELDS + ',lines,approval_note,discard_note,' +
            'creator:profiles!accounting_opening_batches_created_by_fkey(first_name,last_name),' +
            'approver:profiles!accounting_opening_batches_approved_by_fkey(first_name,last_name),' +
            'discarder:profiles!accounting_opening_batches_discarded_by_fkey(first_name,last_name)');
          const [batch] = await rest('/accounting_opening_batches?' + query);
          if (!batch) throw new AccountingError(404, 'OPENING_BATCH_NOT_FOUND');
          result = { batch };
        } else {
          const offset = body.offset ?? 0;
          requireValue(Number.isInteger(offset) && offset >= 0 && offset <= 100000, 'INVALID_OPENING_BALANCES');
          query.set('select', OPENING_FIELDS);
          query.set('order', 'created_at.desc,id.desc');
          query.set('limit', '21');
          query.set('offset', String(offset));
          const batches = await rest('/accounting_opening_batches?' + query);
          result = { batches: batches.slice(0, 20), more: batches.length > 20 };
        }
        break;
      }
      case 'period_report':
      case 'period_change': {
        const changing = body.action === 'period_change';
        if (!memberships.some(row => row.entity_key === body.entity_key && (!changing || row.can_edit))) {
          throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        }
        const month = typeof body.month === 'string' && /^\d{4}-\d{2}$/.test(body.month) ? body.month + '-01' : '';
        requireValue(validDate(month), 'INVALID_ACCOUNTING_PERIOD');
        const fields = { p_entity: body.entity_key, p_profile: session.user_id, p_month: month };
        if (changing) {
          const reason = field(body.reason, 501);
          requireValue(typeof body.blocked === 'boolean' && Number.isSafeInteger(body.version) &&
            body.version >= 0 && body.version < 2147483647 && reason.length >= 5 && reason.length <= 500,
          'INVALID_ACCOUNTING_PERIOD');
          const change = await rest('/rpc/itbmo_change_accounting_period', {
            method: 'POST', body: JSON.stringify({ ...fields, p_version: body.version, p_blocked: body.blocked, p_reason: reason })
          });
          if (change === 'forbidden') throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
          if (change === 'conflict') throw new AccountingError(409, 'ACCOUNTING_PERIOD_CONFLICT');
          requireValue(['changed','unchanged'].includes(change), 'INVALID_ACCOUNTING_PERIOD');
          result = { changed: change === 'changed' };
        } else {
          const { currency, code = null, offset = 0 } = body;
          requireValue(typeof currency === 'string' && /^[A-Z]{3}$/.test(currency) &&
            (code === null || (typeof code === 'string' && /^\d{4}$/.test(code))) &&
            Number.isSafeInteger(offset) && offset >= 0 && offset <= 100000, 'INVALID_ACCOUNTING_PERIOD');
          const report = await rest('/rpc/itbmo_accounting_reports', {
            method: 'POST', body: JSON.stringify({ ...fields, p_currency: currency, p_code: code, p_offset: offset })
          });
          if (report?.status === 'forbidden') throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
          requireValue(report?.status === 'ok', 'INVALID_ACCOUNTING_PERIOD');
          result = { report };
        }
        break;
      }
      case 'opening_journal': {
        if (!memberships.some(row => row.entity_key === body.entity_key)) throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        const base = { entity_key: 'eq.' + body.entity_key };
        const settingsQuery = new URLSearchParams({ ...base, select: 'functional_currency,cutoff_date' });
        const journalQuery = new URLSearchParams({
          ...base, opening_batch_id: 'not.is.null',
          select: 'id,entry_date,currency,opening_batch_id,total::text,posted_at,' +
            'poster:profiles(first_name,last_name),' +
            'lines:accounting_journal_lines(code,debit::text,credit::text,account:accounting_chart_accounts(name))',
          'lines.order': 'code.asc'
        });
        const [[settings], [entry]] = await Promise.all([
          rest('/accounting_opening_settings?' + settingsQuery),
          rest('/accounting_journal_entries?' + journalQuery)
        ]);
        result = { settings: settings || null, entry: entry || null };
        break;
      }
      case 'opening_post': {
        if (!memberships.some(row => row.entity_key === body.entity_key && row.can_edit)) {
          throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        }
        requireValue(typeof body.id === 'string' && UUID.test(body.id), 'INVALID_OPENING_BALANCES');
        const outcome = await rest('/rpc/itbmo_post_accounting_opening', {
          method: 'POST', body: JSON.stringify({ p_entity: body.entity_key, p_profile: session.user_id, p_batch: body.id })
        });
        if (outcome?.status === 'forbidden') throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        if (outcome?.status === 'missing') throw new AccountingError(404, 'OPENING_BATCH_NOT_FOUND');
        const conflicts = {
          configuration_pending: 'OPENING_CONFIGURATION_PENDING', configuration_mismatch: 'OPENING_CONFIGURATION_MISMATCH',
          not_approved: 'OPENING_REVIEW_CONFLICT', already_opened: 'OPENING_ALREADY_POSTED',
          invalid_account: 'OPENING_ACCOUNT_UNAVAILABLE'
        };
        if (Object.hasOwn(conflicts, outcome?.status)) throw new AccountingError(409, conflicts[outcome.status]);
        if (!['posted','unchanged'].includes(outcome?.status)) throw new AccountingError(502, 'ACCOUNTING_STORAGE_ERROR');
        result = { entry_id: outcome.id, changed: outcome.status === 'posted' };
        break;
      }
      case 'opening_review': {
        if (!memberships.some(row => row.entity_key === body.entity_key && row.can_edit)) {
          throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        }
        const note = field(body.note, 501);
        requireValue(typeof body.id === 'string' && UUID.test(body.id) && note.length >= 5 && note.length <= 500 &&
          ((body.decision === 'approve' && body.expected === 'draft') ||
           (body.decision === 'discard' && ['draft','approved'].includes(body.expected))), 'INVALID_OPENING_REVIEW');
        result = await saveOpeningBatch(session, body.entity_key, {
          p_action: body.decision, p_id: body.id, p_expected: body.expected, p_note: note
        });
        break;
      }
      case 'chart_list': {
        if (!memberships.some(row => row.entity_key === body.entity_key)) throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        const query = new URLSearchParams({
          entity_key: 'eq.' + body.entity_key, select: 'code,name,account_type,normal_side,parent_code,postable',
          order: 'code.asc'
        });
        result = { accounts: await rest('/accounting_chart_accounts?' + query) };
        break;
      }
      case 'rules_list': {
        if (!memberships.some(row => row.entity_key === body.entity_key)) throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        const offset = body.offset ?? 0;
        requireValue(Number.isSafeInteger(offset) && offset >= 0 && offset <= 100000, 'INVALID_ACCOUNTING_RULE');
        const query = new URLSearchParams({
          entity_key: 'eq.' + body.entity_key,
          select: RULE_FIELDS,
          order: 'created_at.desc,id.desc', offset: String(offset), limit: '26'
        });
        const rows = await rest('/accounting_rule_versions?' + query);
        result = { rules: rows.slice(0, 25), more: rows.length > 25 };
        break;
      }
      case 'rules_resolve': {
        if (!memberships.some(row => row.entity_key === body.entity_key)) throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        const date = field(body.operation_date, 11);
        requireValue(validDate(date) && validRuleScope(body), 'INVALID_ACCOUNTING_RULE');
        const query = new URLSearchParams({
          entity_key: 'eq.' + body.entity_key, country: 'eq.' + body.country,
          rule_kind: 'eq.' + body.rule_kind, rule_key: 'eq.' + body.rule_key,
          status: 'eq.approved', effective_from: 'lte.' + date, order: 'effective_from.desc',
          select: RULE_FIELDS, limit: '1'
        });
        const [rule = null] = await rest('/accounting_rule_versions?' + query);
        result = { rule };
        break;
      }
      case 'rules_create':
      case 'rules_review': {
        if (!memberships.some(row => row.entity_key === body.entity_key && row.can_edit)) {
          throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        }
        const creating = body.action === 'rules_create';
        let fields;
        if (creating) {
          const title = field(body.title, 121);
          const criterion = field(body.criterion, 2001);
          const source = field(body.source_reference, 241);
          const url = field(body.source_url, 601);
          const effective = field(body.effective_from, 11);
          const parsedUrl = url ? URL.canParse(url) && new URL(url) : null;
          requireValue(validRuleScope(body) && title.length >= 2 && title.length <= 120 &&
            criterion.length >= 5 && criterion.length <= 2000 && source.length >= 3 && source.length <= 240 &&
            (!url || (url.length <= 600 && parsedUrl?.protocol === 'https:' && !parsedUrl.username && !parsedUrl.password)) &&
            validDate(effective), 'INVALID_ACCOUNTING_RULE');
          fields = { p_country: body.country, p_kind: body.rule_kind, p_key: body.rule_key, p_title: title,
            p_criterion: criterion, p_source: source, p_url: url || null, p_effective: effective };
        } else {
          const note = field(body.note, 501);
          requireValue(typeof body.id === 'string' && UUID.test(body.id) &&
            ['approved','rejected'].includes(body.decision) && note.length >= 3 && note.length <= 500, 'INVALID_ACCOUNTING_RULE');
          fields = { p_id: body.id, p_decision: body.decision, p_note: note };
        }
        const operation = creating ? 'itbmo_create_accounting_rule' : 'itbmo_review_accounting_rule';
        const outcome = await rest('/rpc/' + operation, { method: 'POST', body: JSON.stringify({
          p_profile: session.user_id, p_entity: body.entity_key, ...fields
        }) });
        if (outcome === 'forbidden') throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        if (outcome === 'conflict') throw new AccountingError(409, 'ACCOUNTING_RULE_CONFLICT');
        if (outcome === 'effective_conflict') throw new AccountingError(409, 'ACCOUNTING_RULE_EFFECTIVE_CONFLICT');
        if (!['saved','unchanged'].includes(outcome)) throw new AccountingError(400, 'INVALID_ACCOUNTING_RULE');
        result = { changed: outcome === 'saved' };
        break;
      }
      case 'configuration_history': {
        if (!memberships.some(row => row.entity_key === body.entity_key)) throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        const query = new URLSearchParams({
          entity_key: 'eq.' + body.entity_key, select: 'version,changed_at,previous_name,display_name',
          order: 'version.desc', limit: '25'
        });
        result = { history: await rest('/accounting_entity_config_history?' + query) };
        break;
      }
      case 'configuration_rename': {
        if (!memberships.some(row => row.entity_key === body.entity_key && row.can_edit)) {
          throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        }
        requireValue(typeof body.display_name === 'string' && body.display_name.trim().length >= 2 &&
          body.display_name.length <= 100 && Number.isInteger(body.version) &&
          body.version >= 1 && body.version <= 2147483647, 'INVALID_ENTITY_CONFIGURATION');
        const outcome = await rest('/rpc/itbmo_rename_accounting_entity', {
          method: 'POST', body: JSON.stringify({
            p_profile: session.user_id, p_entity: body.entity_key, p_version: body.version, p_name: body.display_name
          })
        });
        if (outcome === 'conflict') throw new AccountingError(409, 'ENTITY_CONFIGURATION_CONFLICT');
        if (outcome === 'forbidden') throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        if (!['saved','unchanged'].includes(outcome)) throw new AccountingError(400, 'INVALID_ENTITY_CONFIGURATION');
        result = { changed: outcome === 'saved' };
        break;
      }
      case 'list': {
        const rows = await listDocuments(body);
        result = {
          documents: rows.slice(0, 100), more: rows.length > 100,
          fiscal_profile: { ...accountingFiscalProfile, readiness: accountingFiscalReadiness() }
        };
        break;
      }
      case 'upload': result = await saveDocument(session.user_id, parseAccountingUpload(body)); break;
      case 'affiliate_journal_preview':
      case 'affiliate_journal_post': {
        const posting = body.action === 'affiliate_journal_post';
        if (body.entity_key !== DOCUMENT_ENTITY ||
            !memberships.some(row => row.entity_key === DOCUMENT_ENTITY && (!posting || row.can_edit))) {
          throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        }
        const reference = field(body.reference, 65).toUpperCase();
        const evidence = field(body.evidence, 501);
        requireValue(/^[A-Z0-9-]{1,64}$/.test(reference) && (!posting || (evidence.length >= 5 && evidence.length <= 500)),
          'INVALID_AFFILIATE_JOURNAL');
        const outcome = await rest('/rpc/itbmo_paypal_affiliate_journal', {
          method: 'POST', body: JSON.stringify({
            p_entity: DOCUMENT_ENTITY, p_profile: session.user_id, p_reference: reference,
            p_post: posting, p_evidence: posting ? evidence : null
          })
        });
        if (outcome?.status === 'forbidden') throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        requireValue(outcome?.status !== 'invalid', 'INVALID_AFFILIATE_JOURNAL');
        if (!['preview','posted','document_missing','movement_missing','ineligible','mismatch',
          'accounts_missing','opening_pending','outside_opening','period_blocked','conflict'].includes(outcome?.status)) {
          throw new AccountingError(502, 'ACCOUNTING_STORAGE_ERROR');
        }
        result = { settlement: outcome };
        break;
      }
      case 'affiliate_settlement': result = await saveDocument(session.user_id, parseAffiliateSettlement(body)); break;
      case 'creator_journal_queue': {
        const scope = memberships.find(row => row.entity_key === DOCUMENT_ENTITY);
        if (!scope) throw new AccountingError(403,'ACCOUNTING_FORBIDDEN');
        const offset = body.offset ?? 0;
        requireValue(Number.isInteger(offset) && offset >= 0 && offset <= 100000,'INVALID_CREATOR_PAYMENT');
        const rows = await rest('/accounting_creator_accrual_queue?select=payment_id,creator_code,commission_cents,reversed_cents,settlement_review,created_at,sale_date,accrual_id,reversal_id,bank_payment_entry_id,capture_reference,recorded_candidate_id,recorded_reference,recorded_date&order=created_at.desc,payment_id.asc&limit=51&offset='+offset);
        result = { rows:rows.slice(0,50),more:rows.length>50,can_post:scope.can_edit };
        break;
      }
      case 'creator_journal_action': {
        const scope = memberships.find(row => row.entity_key === DOCUMENT_ENTITY);
        requireValue(typeof body.post === 'boolean' && typeof body.payment_id === 'string' && UUID.test(body.payment_id) &&
          ['accrual','reversal','bank_payment'].includes(body.kind),'INVALID_CREATOR_PAYMENT');
        if (!scope || (body.post && !scope.can_edit)) throw new AccountingError(403,'ACCOUNTING_FORBIDDEN');
        const rpc = {accrual:'itbmo_creator_accrual_journal',reversal:'itbmo_creator_reversal_journal',bank_payment:'itbmo_creator_bank_payment_journal'}[body.kind];
        const args = {p_profile:session.user_id,p_payment:body.payment_id,p_post:body.post};
        if (body.kind==='bank_payment') {
          requireValue(typeof body.recorded_id==='string' && UUID.test(body.recorded_id) &&
            typeof body.bank_account==='string' && /^[A-Z0-9-]{3,40}$/.test(body.bank_account) &&
            (!body.post || (typeof body.evidence==='string' && body.evidence.trim().length>=5 && body.evidence.trim().length<=500)),'INVALID_CREATOR_PAYMENT');
          Object.assign(args,{p_recorded:body.recorded_id,p_account:body.bank_account,p_evidence:body.post?body.evidence.trim():null});
        }
        const outcome=await rest('/rpc/'+rpc,{method:'POST',body:JSON.stringify(args)});
        if (outcome?.status==='forbidden') throw new AccountingError(403,'ACCOUNTING_FORBIDDEN');
        if (!outcome?.status) throw new AccountingError(502,'ACCOUNTING_STORAGE_ERROR');
        result={journal:outcome};
        break;
      }
      case 'creator_balance': {
        const code = field(body.code, 41).toUpperCase();
        requireValue(CREATOR_CODE.test(code), 'INVALID_CREATOR_PAYMENT');
        const creator = await rest('/rpc/itbmo_accounting_creator_balance', {
          method: 'POST', body: JSON.stringify({ p_code: code })
        });
        if (!creator) throw new AccountingError(404, 'CREATOR_CODE_NOT_FOUND');
        result = { creator };
        break;
      }
      case 'creator_payment': {
        const recorded = await rest('/rpc/itbmo_accounting_record_creator_payment', {
          method: 'POST', body: JSON.stringify({ p_profile: session.user_id, ...parseCreatorPayment(body) })
        });
        if (recorded?.outcome === 'forbidden') throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        if (recorded?.outcome === 'unknown_code') throw new AccountingError(404, 'CREATOR_CODE_NOT_FOUND');
        if (recorded?.outcome === 'reference_conflict') throw new AccountingError(409, 'CREATOR_REFERENCE_CONFLICT');
        if (recorded?.outcome === 'insufficient_balance') throw new AccountingError(409, 'CREATOR_BALANCE_CHANGED');
        if (!['recorded', 'existing'].includes(recorded?.outcome)) throw new AccountingError(400, 'INVALID_CREATOR_PAYMENT');
        result = { id: recorded.id, duplicate: recorded.outcome === 'existing' };
        break;
      }
      case 'journal': {
        const query = listPeriod(body, 'entry_date');
        query.set('select', 'entry_id,entry_date,source,description,reference,currency,amount::text,direction,category,review_status');
        query.set('order', 'entry_date.desc,entry_id.asc');
        const rows = await rest('/accounting_journal?' + query);
        result = { entries: rows.slice(0, 100), more: rows.length > 100 };
        break;
      }
      case 'paypal_import': {
        let entries;
        try { entries = parsePayPalActivity(body.csv, body.date_format); }
        catch { throw new AccountingError(400, 'INVALID_PAYPAL_CSV'); }
        const stored = entries.length ? await rest('/accounting_paypal_movements?on_conflict=reference&select=reference', {
          method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
          body: JSON.stringify(entries.map(entry => ({ parent_reference: null, ...entry, imported_by: session.user_id })))
        }) : [];
        result = { imported: stored.length, duplicates: entries.length - stored.length };
        break;
      }
      case 'expense_document_preview':
      case 'expense_document_post': {
        const posting = body.action === 'expense_document_post';
        const member = memberships.find(row => row.entity_key === DOCUMENT_ENTITY);
        if (!member || (posting && !member.can_edit)) {
          throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        }
        const evidence = field(body.evidence, 501);
        requireValue(typeof body.id === 'string' && UUID.test(body.id), 'INVALID_EXPENSE_POSTING');
        if (posting || body.account != null) {
          requireValue(typeof body.account === 'string' && /^[56]\d{3}$/.test(body.account) &&
            ['bank','payable'].includes(body.mode) && evidence.length >= 5 && evidence.length <= 500 &&
            (!posting || body.confirmed === true), 'INVALID_EXPENSE_POSTING');
        }
        requireValue(body.fx_revision == null || (Number.isInteger(body.fx_revision) && body.fx_revision > 0 && body.fx_revision <= 2147483647), 'INVALID_EXPENSE_POSTING');
        const expense = await rest('/rpc/itbmo_document_expense_fx', { method: 'POST', body: JSON.stringify({
          p_entity: DOCUMENT_ENTITY, p_profile: session.user_id, p_document: body.id, p_post: posting,
          p_account: body.account ?? null, p_mode: body.mode ?? null, p_evidence: evidence || null,
          p_fx_revision: body.fx_revision ?? null
        }) });
        if (expense?.status === 'forbidden') throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        if (expense?.status === 'invalid') throw new AccountingError(400, 'INVALID_EXPENSE_POSTING');
        if (!['select','preview','posted','missing','ineligible','tax_review','amount_review','reference_missing',
          'conflict','opening_pending','basis_pending','period_blocked','accounts_missing','fx_rate_missing',
          'fx_rate_changed','fx_amount_invalid','fx_payable_pending'].includes(expense?.status)) {
          throw new AccountingError(502, 'ACCOUNTING_STORAGE_ERROR');
        }
        result = { expense, can_post: member.can_edit };
        break;
      }
      case 'expense_movement_inspect':
      case 'expense_movement_preview':
      case 'expense_movement_post': {
        const posting = body.action === 'expense_movement_post';
        const inspect = body.action === 'expense_movement_inspect';
        const member = memberships.find(row => row.entity_key === DOCUMENT_ENTITY);
        if (!member || (posting && !member.can_edit)) throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        requireValue(typeof body.id === 'string' && UUID.test(body.id), 'INVALID_EXPENSE_MOVEMENT');
        let fields = {};
        if (!inspect) {
          const evidence = field(body.evidence, 501);
          requireValue(typeof body.date === 'string' && validDate(body.date) &&
            evidence.length >= 5 && evidence.length <= 500 &&
            ['payment','reversal'].includes(body.operation) && (!posting || body.confirmed === true), 'INVALID_EXPENSE_MOVEMENT');
          fields = { p_action: body.operation, p_post: posting, p_date: body.date, p_evidence: evidence };
          if (body.operation === 'payment') {
            const reference = field(body.reference, 81).toUpperCase();
            requireValue(/^[A-Z0-9][A-Z0-9/_.-]{2,79}$/.test(reference) &&
              typeof body.amount === 'string' && /^\d{1,13}(?:\.\d{1,2})?$/.test(body.amount), 'INVALID_EXPENSE_MOVEMENT');
            const decimal = /^\d{1,13}(?:\.\d{1,2})?$/;
            requireValue((body.usd_amount == null || (typeof body.usd_amount === 'string' && decimal.test(body.usd_amount))) &&
              (body.bank_currency == null || ['CRC','USD'].includes(body.bank_currency)) &&
              (body.expected_carry == null || (typeof body.expected_carry === 'string' && decimal.test(body.expected_carry))), 'INVALID_EXPENSE_MOVEMENT');
            Object.assign(fields, { p_amount: body.amount, p_reference: reference, p_usd_amount: body.usd_amount ?? null,
              p_expected_carry: body.expected_carry ?? null, p_bank_currency: body.bank_currency ?? 'CRC' });
          } else {
            requireValue(typeof body.target === 'string' && UUID.test(body.target), 'INVALID_EXPENSE_MOVEMENT');
            fields.p_target = body.target;
          }
        }
        const movement = await rest('/rpc/itbmo_expense_movement_fx_v2', { method: 'POST', body: JSON.stringify({
          p_entity: DOCUMENT_ENTITY, p_profile: session.user_id, p_document: body.id, ...fields
        }) });
        if (movement?.status === 'forbidden') throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        if (movement?.status === 'invalid') throw new AccountingError(400, 'INVALID_EXPENSE_MOVEMENT');
        if (!['detail','preview','posted','missing','unavailable','amount_review','date_review','period_blocked',
          'accounts_missing','reference_conflict','already_reversed','payments_active','fx_payment_changed'].includes(movement?.status)) {
          throw new AccountingError(502, 'ACCOUNTING_STORAGE_ERROR');
        }
        result = { movement, can_post: member.can_edit };
        break;
      }
      case 'payable_document': {
        const operation = body.operation ?? 'inspect';
        const member = memberships.find(row => row.entity_key === DOCUMENT_ENTITY);
        const writing = operation !== 'inspect';
        if (!member || (writing && !member.can_edit)) throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        const evidence = field(body.evidence, 501);
        requireValue(typeof body.id === 'string' && UUID.test(body.id) &&
          ['inspect','allocate','release','due'].includes(operation) && (!writing || (evidence.length >= 5 && evidence.length <= 500)),
          'INVALID_PAYABLE_DOCUMENT');
        const fields = { p_action: operation };
        if (writing) fields.p_evidence = evidence;
        if (operation === 'allocate') {
          requireValue(typeof body.amount === 'string' && /^\d{1,13}(?:\.\d{1,2})?$/.test(body.amount), 'INVALID_PAYABLE_DOCUMENT');
          fields.p_amount = body.amount;
        } else if (operation === 'release') {
          requireValue(typeof body.allocation === 'string' && UUID.test(body.allocation), 'INVALID_PAYABLE_DOCUMENT');
          fields.p_allocation = body.allocation;
        } else if (operation === 'due') {
          requireValue((body.due_date === null || (typeof body.due_date === 'string' && validDate(body.due_date))) &&
            Number.isInteger(body.revision) && body.revision >= 0 && body.revision < 2147483647, 'INVALID_PAYABLE_DOCUMENT');
          Object.assign(fields, { p_due: body.due_date, p_revision: body.revision });
        }
        const document = await rest('/rpc/itbmo_payable_document', { method: 'POST', body: JSON.stringify({
          p_entity: DOCUMENT_ENTITY, p_profile: session.user_id, p_document: body.id, ...fields
        }) });
        if (document?.status === 'forbidden') throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        if (document?.status === 'invalid') throw new AccountingError(400, 'INVALID_PAYABLE_DOCUMENT');
        if (!['detail','saved','missing','conflict','ineligible','over_balance','has_movements'].includes(document?.status)) {
          throw new AccountingError(502, 'ACCOUNTING_STORAGE_ERROR');
        }
        result = { document };
        break;
      }
      case 'owner_transfer': {
        const member = memberships.find(row => row.entity_key === DOCUMENT_ENTITY);
        const posting = body.confirmed === true;
        if (!member || (posting && !member.can_edit)) throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        const operation = body.operation ?? 'list';
        const options = {};
        if (operation !== 'list') {
          const evidence = field(body.evidence, 501);
          const reference = field(body.reference, 81).toUpperCase();
          const validAmount = value => typeof value === 'string' && /^\d{1,13}(?:\.\d{1,2})?$/.test(value) && Number(value)>0;
          requireValue(['contribution','withdrawal','reversal'].includes(operation) &&
            typeof body.date === 'string' && validDate(body.date) && /^[A-Z0-9][A-Z0-9/_.-]{2,79}$/.test(reference) &&
            evidence.length >= 5 && evidence.length <= 500, 'INVALID_OWNER_TRANSFER');
          Object.assign(options, { p_date:body.date,p_reference:reference,p_evidence:evidence });
          if (operation === 'reversal') {
            requireValue(typeof body.target === 'string' && UUID.test(body.target), 'INVALID_OWNER_TRANSFER');
            options.p_target = body.target;
          } else {
            requireValue(['CRC','USD'].includes(body.currency) && validAmount(body.amount), 'INVALID_OWNER_TRANSFER');
            Object.assign(options, { p_currency:body.currency,p_amount:body.amount });
            if (body.currency === 'USD' && operation === 'withdrawal') {
              requireValue(validAmount(body.book), 'INVALID_OWNER_TRANSFER');
              options.p_book = body.book;
            }
            if (body.currency === 'USD' && operation === 'contribution' && posting) {
              requireValue(Number.isInteger(body.revision) && body.revision>0 && body.revision<=2147483647, 'INVALID_OWNER_TRANSFER');
              options.p_revision = body.revision;
            }
          }
        } else {
          requireValue(!posting && (body.since == null || (typeof body.since === 'string' && validDate(body.since))), 'INVALID_OWNER_TRANSFER');
          options.p_before = body.since ?? null;
        }
        const movement = await rest('/rpc/itbmo_owner_transfer', { method:'POST', body:JSON.stringify({
          p_entity:DOCUMENT_ENTITY,p_profile:session.user_id,p_operation:operation,p_post:posting,...options
        }) });
        if (movement?.status === 'forbidden') throw new AccountingError(403,'ACCOUNTING_FORBIDDEN');
        if (movement?.status === 'invalid') throw new AccountingError(400,'INVALID_OWNER_TRANSFER');
        if (!['list','preview','posted','opening_pending','basis_mismatch','invalid_account','unbalanced','reference_conflict',
          'period_blocked','missing','already_reversed','fx_rate_missing','fx_rate_changed'].includes(movement?.status)) {
          throw new AccountingError(502,'ACCOUNTING_STORAGE_ERROR');
        }
        result = { movement,can_post:member.can_edit };
        break;
      }
      case 'historical_journal_preview':
      case 'historical_journal_post': {
        const posting = body.action === 'historical_journal_post';
        const member = memberships.find(row => row.entity_key === DOCUMENT_ENTITY);
        if (body.entity_key !== DOCUMENT_ENTITY || !member || (posting && !member.can_edit)) {
          throw new AccountingError(403,'ACCOUNTING_FORBIDDEN');
        }
        const evidence = field(body.evidence,501);
        requireValue(evidence.length >= 5 && evidence.length <= 500 &&
          (!posting || body.confirmed === true), 'INVALID_HISTORICAL_CSV');
        const batch = await rest('/rpc/itbmo_historical_journal', { method:'POST', body:JSON.stringify({
          p_entity:DOCUMENT_ENTITY,p_profile:session.user_id,p_entries:parseHistoricalJournal(body.csv),
          p_evidence:evidence,p_post:posting
        }) });
        if (batch?.status === 'forbidden') throw new AccountingError(403,'ACCOUNTING_FORBIDDEN');
        if (batch?.status === 'invalid') throw new AccountingError(400,'INVALID_HISTORICAL_CSV');
        if (!['preview','posted','opening_pending','basis_mismatch','invalid_account','unbalanced',
          'reference_conflict','period_blocked'].includes(batch?.status)) throw new AccountingError(502,'ACCOUNTING_STORAGE_ERROR');
        result = { batch };
        break;
      }
      case 'bccr_sale_rate': {
        const member = memberships.find(row => row.entity_key === DOCUMENT_ENTITY);
        const writing = body.rate !== undefined;
        if (!member || (writing && !member.can_edit)) throw new AccountingError(403,'ACCOUNTING_FORBIDDEN');
        requireValue(typeof body.date === 'string' && validDate(body.date),'INVALID_BCCR_RATE');
        const fields = {};
        if (writing) {
          const evidence = field(body.evidence,501);
          requireValue(typeof body.rate === 'string' && /^\d{1,6}(?:\.\d{1,5})?$/.test(body.rate) &&
            Number(body.rate)>0 && evidence.length>=5 && evidence.length<=500 &&
            Number.isInteger(body.revision) && body.revision>=0 && body.revision<2147483647,'INVALID_BCCR_RATE');
          Object.assign(fields,{p_rate:body.rate,p_evidence:evidence,p_revision:body.revision});
        }
        const rate = await rest('/rpc/itbmo_bccr_sale_rate',{method:'POST',body:JSON.stringify({
          p_entity:DOCUMENT_ENTITY,p_profile:session.user_id,p_date:body.date,...fields
        })});
        if (rate?.status==='forbidden') throw new AccountingError(403,'ACCOUNTING_FORBIDDEN');
        if (rate?.status==='invalid') throw new AccountingError(400,'INVALID_BCCR_RATE');
        if (!['detail','saved','conflict'].includes(rate?.status)) throw new AccountingError(502,'ACCOUNTING_STORAGE_ERROR');
        result={rate};
        break;
      }
      case 'tax_event': {
        const {tax,operation}=body;
        const member=memberships.find(row=>row.entity_key===DOCUMENT_ENTITY);
        if(!member?.can_edit) throw new AccountingError(403,'ACCOUNTING_FORBIDDEN');
        const period=typeof body.period==='string' && (tax==='iva'?/^\d{4}-\d{2}$/.test(body.period):/^\d{4}$/.test(body.period))
          ?body.period+(tax==='iva'?'-01':'-01-01'):'';
        const evidence=field(body.evidence,501);
        requireValue(['iva','isu'].includes(tax) && ['declaration','accrual','payment'].includes(operation) &&
          validDate(period) && body.confirmed===true && evidence.length>=5 && evidence.length<=500,'INVALID_TAX_EVENT');
        const fields={};
        if(operation!=='accrual') {
          const reference=field(body.reference,81).toUpperCase();
          requireValue(typeof body.date==='string' && validDate(body.date) && /^[A-Z0-9][A-Z0-9/_.-]{2,79}$/.test(reference) &&
            typeof body.amount==='string' && /^\d{1,13}(?:\.\d{1,2})?$/.test(body.amount),'INVALID_TAX_EVENT');
          Object.assign(fields,{p_date:body.date,p_amount:body.amount,p_reference:reference});
        }
        if(operation==='declaration') {
          requireValue(Number.isInteger(body.revision)&&body.revision>0&&body.revision<2147483647,'INVALID_TAX_EVENT');
          fields.p_revision=body.revision;
        }
        const event=await rest('/rpc/itbmo_tax_event',{method:'POST',body:JSON.stringify({
          p_entity:DOCUMENT_ENTITY,p_profile:session.user_id,p_tax:tax,p_period:period,p_action:operation,p_evidence:evidence,...fields
        })});
        if(event?.status==='forbidden') throw new AccountingError(403,'ACCOUNTING_FORBIDDEN');
        if(event?.status==='invalid') throw new AccountingError(400,'INVALID_TAX_EVENT');
        if(!['saved','conflict','needs_worksheet','amount_mismatch','needs_declaration','needs_accrual','opening_required',
          'period_blocked','no_payable','needs_reconciliation','accounts_missing'].includes(event?.status))
          throw new AccountingError(502,'ACCOUNTING_STORAGE_ERROR');
        result={event};
        break;
      }
      case 'tax_worksheet': {
        const { tax, operation = 'read' } = body;
        const member = memberships.find(row => row.entity_key === DOCUMENT_ENTITY);
        if (!member || (operation === 'save' && !member.can_edit)) throw new AccountingError(403,'ACCOUNTING_FORBIDDEN');
        const period = typeof body.period === 'string' &&
          (tax === 'iva' ? /^\d{4}-\d{2}$/.test(body.period) : /^\d{4}$/.test(body.period))
          ? body.period + (tax === 'iva' ? '-01' : '-01-01') : '';
        requireValue(['iva','isu'].includes(tax) && ['read','calculate','save'].includes(operation) &&
          validDate(period), 'INVALID_TAX_WORKSHEET');
        const fields = {};
        if (operation !== 'read') {
          const names = tax === 'iva' ? ['debit','credit','carry'] : ['base','used_exemption','credits','payments'];
          const values = body.values;
          requireValue(values && typeof values === 'object' && Object.keys(values).length === names.length &&
            names.every(key => typeof values[key] === 'string' &&
              (/^(?:base|debit)$/.test(key) ? /^-?\d{1,13}(?:\.\d{1,2})?$/ : /^\d{1,13}(?:\.\d{1,2})?$/).test(values[key])),
            'INVALID_TAX_WORKSHEET');
          fields.p_values = values;
        }
        if (operation === 'save') {
          const evidence = field(body.evidence,501);
          requireValue(evidence.length >= 5 && evidence.length <= 500 && Number.isInteger(body.revision) &&
            body.revision >= 0 && body.revision < 2147483647, 'INVALID_TAX_WORKSHEET');
          Object.assign(fields,{p_evidence:evidence,p_revision:body.revision});
        }
        const sheet = await rest('/rpc/itbmo_tax_worksheet', { method:'POST', body:JSON.stringify({
          p_entity:DOCUMENT_ENTITY,p_profile:session.user_id,p_tax:tax,p_period:period,p_action:operation,...fields
        }) });
        if (sheet?.status === 'forbidden') throw new AccountingError(403,'ACCOUNTING_FORBIDDEN');
        if (sheet?.status === 'invalid') throw new AccountingError(400,'INVALID_TAX_WORKSHEET');
        if (!['detail','calculated','saved','conflict','unsupported_period'].includes(sheet?.status))
          throw new AccountingError(502,'ACCOUNTING_STORAGE_ERROR');
        let crc=null,events=null,sources=null;
        if(operation==='read') {
          const payload={method:'POST',body:JSON.stringify({p_entity:DOCUMENT_ENTITY,p_profile:session.user_id,p_tax:tax,p_period:period})};
          [crc,events]=await Promise.all([rest('/rpc/itbmo_fiscal_crc_reference',payload),rest('/rpc/itbmo_tax_event',payload)]);
          if(crc?.status!=='ok' || events?.status!=='detail') throw new AccountingError(502,'ACCOUNTING_STORAGE_ERROR');
          // The existing internal worksheet remains available if the additional references fail.
          try { sources=await collectTaxSources(rest,{entity:DOCUMENT_ENTITY,profile:session.user_id,from:sheet.starts,to:sheet.ends}); }
          catch { sources={status:'unavailable'}; }
        }
        result = { sheet, crc, events, sources };
        break;
      }
      case 'fx_year_end': {
        const member = memberships.find(row => row.entity_key === DOCUMENT_ENTITY);
        const posting = body.confirmed === true;
        if (!member || (posting && !member.can_edit)) throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        const decimal = /^\d{1,13}(?:\.\d{1,2})?$/;
        const evidence = field(body.evidence, 501);
        requireValue(typeof body.date === 'string' && validDate(body.date) && body.date.endsWith('-12-31') &&
          ['1100','1110','2100'].includes(body.account) && typeof body.usd === 'string' && decimal.test(body.usd) &&
          typeof body.carrying === 'string' && decimal.test(body.carrying) && evidence.length >= 5 && evidence.length <= 500 &&
          (!posting || (Number.isInteger(body.revision) && body.revision > 0 && body.revision <= 2147483647 &&
            typeof body.balance === 'string' && /^\d+(?:\.\d{1,2})?$/.test(body.balance) && body.balance.length <= 40)),
          'INVALID_FX_YEAR_END');
        const closing = await rest('/rpc/itbmo_fx_year_end', { method:'POST', body:JSON.stringify({
          p_entity:DOCUMENT_ENTITY,p_profile:session.user_id,p_date:body.date,p_code:body.account,p_usd:body.usd,
          p_carrying:body.carrying,p_evidence:evidence,p_post:posting,p_revision:posting?body.revision:null,
          p_expected_balance:posting?body.balance:null
        }) });
        if (closing?.status === 'forbidden') throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        if (closing?.status === 'invalid') throw new AccountingError(400, 'INVALID_FX_YEAR_END');
        if (!['preview','posted','conflict','unchanged','opening_pending','period_blocked','fx_carrying_review',
          'fx_payment_changed','fx_rate_missing','fx_rate_changed','fx_amount_invalid','accounts_missing'].includes(closing?.status)) {
          throw new AccountingError(502, 'ACCOUNTING_STORAGE_ERROR');
        }
        result = { closing, can_post:member.can_edit };
        break;
      }
      case 'formal_journal': {
        if (!memberships.some(row=>row.entity_key===body.entity_key)) throw new AccountingError(403,'ACCOUNTING_FORBIDDEN');
        const offset=body.offset??0;
        requireValue(typeof body.from==='string' && validDate(body.from) && typeof body.to==='string' && validDate(body.to) &&
          body.from<=body.to && typeof body.currency==='string' && /^[A-Z]{3}$/.test(body.currency) &&
          Number.isInteger(offset) && offset>=0 && offset<=100000,'INVALID_FINANCIAL_SUMMARY');
        const query=new URLSearchParams({entity_key:'eq.'+body.entity_key,currency:'eq.'+body.currency,
          select:'id,entry_date,currency,total::text,opening_batch_id,billing_capture_reference,paypal_movement_reference,refund_paypal_reference,fee_paypal_reference,lines:accounting_journal_lines(code,debit::text,credit::text,account:accounting_chart_accounts(name))',
          order:'entry_date.asc,id.asc','lines.order':'code.asc',limit:'51',offset:String(offset)});
        query.append('entry_date','gte.'+body.from);query.append('entry_date','lte.'+body.to);
        const entries=await rest('/accounting_journal_entries?'+query);
        result={entries:entries.slice(0,50),more:entries.length>50};
        break;
      }
      case 'financial_summary': {
        if (!memberships.some(row => row.entity_key === body.entity_key)) {
          throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        }
        requireValue(typeof body.from === 'string' && validDate(body.from) &&
          typeof body.to === 'string' && validDate(body.to) && body.from <= body.to &&
          typeof body.currency === 'string' && /^[A-Z]{3}$/.test(body.currency), 'INVALID_FINANCIAL_SUMMARY');
        const report = await rest('/rpc/itbmo_financial_summary', { method: 'POST', body: JSON.stringify({
          p_entity: body.entity_key, p_profile: session.user_id, p_from: body.from,
          p_to: body.to, p_currency: body.currency
        }) });
        if (report?.status === 'forbidden') throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        if (report?.status === 'invalid') throw new AccountingError(400, 'INVALID_FINANCIAL_SUMMARY');
        if (report?.status !== 'ok') throw new AccountingError(502, 'ACCOUNTING_STORAGE_ERROR');
        result = { report };
        break;
      }
      case 'receivable_item': {
        const member = memberships.find(row => row.entity_key === DOCUMENT_ENTITY);
        const posting = body.confirmed === true;
        if (!member || (posting && !member.can_edit)) throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        const operation = body.operation ?? 'inspect';
        const evidence = field(body.evidence, 501);
        requireValue(typeof body.origin === 'string' && UUID.test(body.origin) && ['1200','1210'].includes(body.code) &&
          ['inspect','assign','collect','reverse','link'].includes(operation) &&
          (operation === 'inspect' ? !posting : evidence.length>=5 && evidence.length<=500), 'INVALID_RECEIVABLE_ITEM');
        const data = { p_entity:DOCUMENT_ENTITY,p_profile:session.user_id,p_origin:body.origin,p_code:body.code,
          p_operation:operation,p_post:posting,p_evidence:evidence||null };
        if (operation === 'assign') {
          const party = field(body.party,151), reference = field(body.reference,101);
          requireValue(posting && party.length>=2 && party.length<=150 && reference.length>=3 && reference.length<=100 &&
            (body.due == null || (typeof body.due === 'string' && validDate(body.due))), 'INVALID_RECEIVABLE_ITEM');
          Object.assign(data,{p_party:party,p_reference:reference,p_due:body.due??null});
        }
        if (operation === 'collect' || operation === 'reverse') {
          const reference = field(body.reference,81).toUpperCase();
          requireValue(typeof body.date === 'string' && validDate(body.date) && /^[A-Z0-9][A-Z0-9/_.-]{2,79}$/.test(reference), 'INVALID_RECEIVABLE_ITEM');
          Object.assign(data,{p_date:body.date,p_reference:reference});
        }
        if (operation === 'collect') {
          requireValue(typeof body.amount === 'string' && /^\d{1,13}(?:\.\d{1,2})?$/.test(body.amount), 'INVALID_RECEIVABLE_ITEM');
          data.p_amount = body.amount;
        }
        if (operation === 'reverse' || operation === 'link') {
          requireValue(typeof body.target === 'string' && UUID.test(body.target), 'INVALID_RECEIVABLE_ITEM');
          data.p_target = body.target;
        }
        const item = await rest('/rpc/itbmo_receivable_item',{method:'POST',body:JSON.stringify(data)});
        if (item?.status==='forbidden') throw new AccountingError(403,'ACCOUNTING_FORBIDDEN');
        if (item?.status==='invalid') throw new AccountingError(400,'INVALID_RECEIVABLE_ITEM');
        if (!['detail','assigned','posted','preview','missing','assignment_required','assigned_conflict','date_review',
          'balance_review','already_reversed','opening_pending','basis_mismatch','invalid_account','unbalanced','reference_conflict',
          'period_blocked','unavailable','unassigned_credit'].includes(item?.status)) throw new AccountingError(502,'ACCOUNTING_STORAGE_ERROR');
        result = {item,can_post:member.can_edit};
        break;
      }
      case 'receivables_report': {
        if (body.entity_key !== DOCUMENT_ENTITY || !memberships.some(row => row.entity_key === DOCUMENT_ENTITY)) {
          throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        }
        const offset = body.offset ?? 0;
        const account = body.code ?? null;
        requireValue(typeof body.as_of === 'string' && validDate(body.as_of) &&
          typeof body.currency === 'string' && /^[A-Z]{3}$/.test(body.currency) &&
          (account === null || ['1200','1210'].includes(account)) &&
          Number.isInteger(offset) && offset >= 0 && offset <= 100000, 'INVALID_RECEIVABLES_REPORT');
        const report = await rest('/rpc/itbmo_receivables_report', { method: 'POST', body: JSON.stringify({
          p_entity: DOCUMENT_ENTITY, p_profile: session.user_id, p_as_of: body.as_of,
          p_currency: body.currency, p_code: account, p_offset: offset
        }) });
        if (report?.status === 'forbidden') throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        if (report?.status === 'invalid') throw new AccountingError(400, 'INVALID_RECEIVABLES_REPORT');
        if (report?.status !== 'ok') throw new AccountingError(502, 'ACCOUNTING_STORAGE_ERROR');
        result = { report };
        break;
      }
      case 'payables_report': {
        if (body.entity_key !== DOCUMENT_ENTITY || !memberships.some(row => row.entity_key === DOCUMENT_ENTITY)) {
          throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        }
        const offset = body.offset ?? 0;
        const supplier = body.supplier ?? '';
        requireValue(typeof body.as_of === 'string' && validDate(body.as_of) &&
          typeof body.currency === 'string' && /^[A-Z]{3}$/.test(body.currency) &&
          typeof supplier === 'string' && supplier.trim().length <= 100 &&
          Number.isInteger(offset) && offset >= 0 && offset <= 100000, 'INVALID_PAYABLES_REPORT');
        const report = await rest('/rpc/itbmo_payables_report', { method: 'POST', body: JSON.stringify({
          p_entity: DOCUMENT_ENTITY, p_profile: session.user_id, p_as_of: body.as_of,
          p_currency: body.currency, p_supplier: supplier.trim(), p_offset: offset
        }) });
        if (report?.status === 'forbidden') throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        if (report?.status === 'invalid') throw new AccountingError(400, 'INVALID_PAYABLES_REPORT');
        if (report?.status !== 'ok') throw new AccountingError(502, 'ACCOUNTING_STORAGE_ERROR');
        result = { report };
        break;
      }
      case 'month_close_review': {
        if (!memberships.some(row => row.entity_key === body.entity_key)) {
          throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        }
        const month = typeof body.month === 'string' && /^\d{4}-\d{2}$/.test(body.month) ? body.month + '-01' : '';
        requireValue(validDate(month) && typeof body.currency === 'string' &&
          /^[A-Z]{3}$/.test(body.currency), 'INVALID_CLOSE_REVIEW');
        const review = await rest('/rpc/itbmo_month_close_review', { method: 'POST', body: JSON.stringify({
          p_entity: body.entity_key, p_profile: session.user_id, p_month: month, p_currency: body.currency
        }) });
        if (review?.status === 'forbidden') throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        if (review?.status === 'invalid') throw new AccountingError(400, 'INVALID_CLOSE_REVIEW');
        if (!['review','unavailable'].includes(review?.status)) throw new AccountingError(502, 'ACCOUNTING_STORAGE_ERROR');
        result = { review };
        break;
      }
      case 'bank_line_review': {
        const { operation, revision } = body;
        const editing = operation !== 'inspect';
        const member = memberships.find(row => row.entity_key === DOCUMENT_ENTITY);
        if (body.entity_key !== DOCUMENT_ENTITY || !member || (editing && !member.can_edit)) {
          throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        }
        const alias = field(body.bank_account, 41).toUpperCase();
        const reference = field(body.reference, 81).toUpperCase();
        const reason = field(body.reason, 501);
        requireValue(['inspect','correct','exclude','restore','link','unlink'].includes(operation) &&
          /^[A-Z0-9-]{3,40}$/.test(alias) && /^[A-Z0-9/_-]{3,80}$/.test(reference) &&
          typeof body.currency === 'string' && /^[A-Z]{3}$/.test(body.currency) &&
          (!editing || (Number.isSafeInteger(revision) && revision >= 0 && revision < 2147483647
            && reason.length >= 5 && reason.length <= 500)), 'INVALID_BANK_LINE');
        let evidence = {};
        if (operation === 'correct') {
          requireValue(typeof body.date === 'string' && validDate(body.date) && typeof body.amount === 'string' &&
            /^-?\d{1,13}(?:\.\d{1,2})?$/.test(body.amount), 'INVALID_BANK_LINE');
          evidence = { p_date: body.date, p_amount: body.amount };
        } else if (operation === 'link') {
          const entries = body.entry_ids ?? [body.entry_id];
          requireValue(Array.isArray(entries) && entries.length >= 1 && entries.length <= 10 &&
            entries.every(id => typeof id === 'string' && UUID.test(id)) &&
            new Set(entries.map(id => id.toLowerCase())).size === entries.length, 'INVALID_BANK_LINE');
          evidence = { p_entries: entries };
        }
        const review = await rest('/rpc/itbmo_bank_line_review_v2', { method: 'POST', body: JSON.stringify({
          p_entity: DOCUMENT_ENTITY, p_profile: session.user_id, p_account: alias, p_currency: body.currency,
          p_reference: reference, p_action: operation, p_revision: editing ? revision : null,
          p_reason: editing ? reason : null, ...evidence
        }) });
        const errors = { forbidden: [403,'ACCOUNTING_FORBIDDEN'], missing: [404,'BANK_LINE_NOT_FOUND'],
          invalid: [400,'INVALID_BANK_LINE'], conflict: [409,'BANK_LINE_REVISION_CONFLICT'],
          unlink_first: [409,'BANK_LINE_UNLINK_FIRST'], unavailable: [409,'BANK_LINE_MATCH_UNAVAILABLE'] };
        if (Object.hasOwn(errors, review?.status)) throw new AccountingError(...errors[review.status]);
        if (!['detail','saved'].includes(review?.status)) throw new AccountingError(502, 'ACCOUNTING_STORAGE_ERROR');
        result = { review };
        break;
      }
      case 'bank_statement_report':
      case 'bank_statement_import':
      case 'bank_statement_check': {
        const writing = body.action !== 'bank_statement_report';
        const member = memberships.find(row => row.entity_key === DOCUMENT_ENTITY);
        if (body.entity_key !== DOCUMENT_ENTITY || !member || (writing && !member.can_edit)) {
          throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        }
        const alias = field(body.bank_account, 41).toUpperCase();
        const month = typeof body.month === 'string' && /^\d{4}-\d{2}$/.test(body.month) ? body.month + '-01' : '';
        const offset = body.offset ?? 0;
        requireValue(/^[A-Z0-9-]{3,40}$/.test(alias) && validDate(month) &&
          typeof body.currency === 'string' && /^[A-Z]{3}$/.test(body.currency) &&
          Number.isSafeInteger(offset) && offset >= 0 && offset <= 100000, 'INVALID_BANK_STATEMENT');
        let options = {};
        if (body.action === 'bank_statement_import') options = { p_rows: parseBankStatement(body.csv, body.month) };
        if (body.action === 'bank_statement_check') {
          const decimal = /^-?\d{1,13}(?:\.\d{1,2})?$/;
          const evidence = field(body.evidence, 501);
          requireValue(typeof body.opening === 'string' && decimal.test(body.opening) &&
            typeof body.closing === 'string' && decimal.test(body.closing) &&
            evidence.length >= 5 && evidence.length <= 500 && body.confirmed === true, 'INVALID_BANK_STATEMENT');
          options = { p_opening: body.opening, p_closing: body.closing, p_evidence: evidence };
        }
        const statement = await rest('/rpc/itbmo_bank_statement', { method: 'POST', body: JSON.stringify({
          p_entity: DOCUMENT_ENTITY, p_profile: session.user_id, p_account: alias, p_currency: body.currency,
          p_month: month, p_offset: offset, ...options
        }) });
        if (statement?.status === 'forbidden') throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        if (statement?.status === 'invalid') throw new AccountingError(400, 'INVALID_BANK_STATEMENT');
        if (statement?.status === 'conflict') throw new AccountingError(409, 'BANK_STATEMENT_CONFLICT');
        if (!['report','imported','saved'].includes(statement?.status)) throw new AccountingError(502, 'ACCOUNTING_STORAGE_ERROR');
        result = { statement };
        break;
      }
      case 'paypal_bank_preview':
      case 'paypal_bank_post': {
        const posting = body.action === 'paypal_bank_post';
        const member = memberships.find(row => row.entity_key === DOCUMENT_ENTITY);
        if (body.entity_key !== DOCUMENT_ENTITY || !member || (posting && !member.can_edit)) {
          throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        }
        const reference = typeof body.reference === 'string' ? body.reference.trim() : null;
        requireValue(reference === null ? !posting : /^[A-Za-z0-9-]{1,64}$/.test(reference), 'INVALID_PAYPAL_BANK');
        let evidence = {};
        if (posting || body.bank_date != null) {
          const decimal = /^\d{1,13}(?:\.\d{1,2})?$/;
          const bankProof = field(body.bank_evidence, 501);
          const bookProof = field(body.book_evidence, 501);
          const bankAccount = field(body.bank_account, 41).toUpperCase();
          const bankReference = field(body.bank_reference, 81).toUpperCase();
          requireValue(typeof body.bank_date === 'string' && validDate(body.bank_date) &&
            typeof body.bank_currency === 'string' && /^[A-Z]{3}$/.test(body.bank_currency) &&
            typeof body.bank_amount === 'string' && decimal.test(body.bank_amount) &&
            /^[A-Z0-9-]{3,40}$/.test(bankAccount) && /^[A-Z0-9/_-]{3,80}$/.test(bankReference) &&
            bankProof.length >= 5 && bankProof.length <= 500 && bookProof.length <= 500 &&
            (body.book_gross == null || (typeof body.book_gross === 'string' && decimal.test(body.book_gross))) &&
            body.confirmed === true, 'INVALID_PAYPAL_BANK');
          evidence = { p_bank_date: body.bank_date, p_bank_currency: body.bank_currency, p_bank_amount: body.bank_amount,
            p_bank_account: bankAccount, p_bank_reference: bankReference, p_bank_evidence: bankProof,
            p_book_gross: body.book_gross ?? null, p_book_evidence: bookProof || null };
        }
        const transfer = await rest('/rpc/itbmo_paypal_bank_transfer', {
          method: 'POST', body: JSON.stringify({ p_entity: DOCUMENT_ENTITY, p_profile: session.user_id,
            p_reference: reference, p_post: posting, ...evidence })
        });
        if (transfer?.status === 'forbidden') throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        if (transfer?.status === 'invalid') throw new AccountingError(400, 'INVALID_PAYPAL_BANK');
        if (!['history','preview','posted','transfer_evidence_needed','movement_missing','transfer_mismatch','opening_pending',
          'transfer_basis','fx_month','fx_evidence','conflict','accounts_missing','period_blocked'].includes(transfer?.status)) {
          throw new AccountingError(502, 'ACCOUNTING_STORAGE_ERROR');
        }
        result = { transfer, can_post: member.can_edit && transfer.posting_status === 'ready' };
        break;
      }
      case 'sale_refund_preview':
      case 'sale_refund_post': {
        const posting = body.action === 'sale_refund_post';
        const member = memberships.find(row => row.entity_key === DOCUMENT_ENTITY);
        if (!member || (posting && !member.can_edit)) throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        const reference = typeof body.reference === 'string' ? body.reference.trim() : null;
        requireValue(typeof body.id === 'string' && UUID.test(body.id) &&
          (reference === null ? !posting : /^[A-Za-z0-9-]{1,64}$/.test(reference)), 'INVALID_SALE_JOURNAL');
        let note = {};
        if (posting || body.credit_note != null) {
          const decimal = /^\d{1,13}(?:\.\d{1,2})?$/;
          requireValue(typeof body.credit_note === 'string' && /^[0-9]{50}$/.test(body.credit_note)
            && typeof body.note_date === 'string' && validDate(body.note_date)
            && typeof body.base === 'string' && decimal.test(body.base)
            && typeof body.vat === 'string' && decimal.test(body.vat)
            && typeof body.evidence === 'string' && body.evidence.trim().length >= 5 && body.evidence.trim().length <= 500
            && body.confirmed === true, 'INVALID_REFUND_EVIDENCE');
          note = { p_key: body.credit_note, p_note_date: body.note_date, p_base: body.base,
            p_vat: body.vat, p_evidence: body.evidence.trim() };
          requireValue((body.note_rate == null || (typeof body.note_rate === 'string' && /^\d{1,6}(?:\.\d{1,5})?$/.test(body.note_rate))) &&
            (body.fx_revision == null || (Number.isInteger(body.fx_revision) && body.fx_revision > 0 && body.fx_revision <= 2147483647)), 'INVALID_REFUND_EVIDENCE');
          Object.assign(note, { p_note_rate: body.note_rate ?? null, p_fx_revision: body.fx_revision ?? null });
        }
        const refund = await rest('/rpc/itbmo_checkout_refund_journal_fx', {
          method: 'POST', body: JSON.stringify({
            p_entity: DOCUMENT_ENTITY, p_profile: session.user_id, p_payment: body.id,
            p_reference: reference, p_post: posting, ...note
          })
        });
        if (refund?.status === 'forbidden') throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        if (!['history','preview','posted','sale_pending','refund_movement_missing','refund_mismatch','refund_limit',
          'refund_fee_pending','refund_evidence_needed','refund_evidence_invalid','accounts_missing',
          'period_blocked','conflict','fx_note_rate_mismatch','fx_rate_missing','fx_rate_changed','fx_amount_invalid'].includes(refund?.status)) throw new AccountingError(502, 'ACCOUNTING_STORAGE_ERROR');
        result = { refund, can_post: member.can_edit && refund.posting_status === 'ready' };
        break;
      }
      case 'sale_journal_preview':
      case 'sale_journal_post':
      case 'sale_fee_preview':
      case 'sale_fee_post': {
        const fee = body.action.startsWith('sale_fee_');
        const posting = body.action.endsWith('_post');
        const member = memberships.find(row => row.entity_key === DOCUMENT_ENTITY);
        if (!member || (posting && !member.can_edit)) throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        requireValue(typeof body.id === 'string' && UUID.test(body.id), 'INVALID_SALE_JOURNAL');
        const fxEvidence = field(body.fx_evidence, 501);
        requireValue((body.fx_revision == null || (Number.isInteger(body.fx_revision) && body.fx_revision > 0 && body.fx_revision <= 2147483647)) &&
          (body.fx_evidence == null || (fxEvidence.length >= 5 && fxEvidence.length <= 500)), 'INVALID_SALE_JOURNAL');
        const sale = await rest(fee ? '/rpc/itbmo_checkout_fee_journal' : '/rpc/itbmo_checkout_sale_journal_fx', {
          method: 'POST', body: JSON.stringify({
            p_entity: DOCUMENT_ENTITY, p_profile: session.user_id, p_payment: body.id, p_post: posting,
            ...(fee ? {} : { p_fx_revision: body.fx_revision ?? null, p_fx_evidence: fxEvidence || null })
          })
        });
        if (sale?.status === 'forbidden') throw new AccountingError(403, 'ACCOUNTING_FORBIDDEN');
        if (!['preview','posted','missing','capture_not_verified','fiscal_review_pending','fiscal_values_invalid',
          'fiscal_acceptance_pending','accounts_missing','opening_pending','outside_opening','period_blocked','conflict',
          'sale_pending','movement_missing','fee_ineligible','fee_mismatch','no_fee','fx_rate_missing','fx_rate_changed',
          'fx_evidence_needed','fx_amount_invalid'].includes(sale?.status)) {
          throw new AccountingError(502, 'ACCOUNTING_STORAGE_ERROR');
        }
        result = { sale, can_post: member.can_edit && sale.posting_status === 'ready' };
        break;
      }
      case 'billing_sales': {
        const rows = await listBillingSales(body);
        result = { sales: rows.slice(0, 100), more: rows.length > 100 };
        break;
      }
      case 'billing_review': {
        requireValue(typeof body.id === 'string' && UUID.test(body.id) && typeof body.evidence === 'string' &&
          body.evidence.trim().length >= 5 && body.evidence.trim().length <= 500 &&
          ['domestic', 'export'].includes(body.treatment) && ['01', '04', '09'].includes(body.document_type),
        'INVALID_BILLING_REVIEW');
        const reviewed = await rest('/rpc/itbmo_review_billing_sale', {
          method: 'POST', body: JSON.stringify({
            p_payment: body.id, p_treatment: body.treatment, p_type: body.document_type,
            p_evidence: body.evidence.trim(), p_profile: session.user_id
          })
        });
        if (!reviewed) throw new AccountingError(409, 'INVALID_BILLING_REVIEW');
        result = {};
        break;
      }
      case 'download': result = await downloadDocument(body); break;
      default: throw new AccountingError(400, 'UNKNOWN_ACTION');
    }
    return res.status(200).json({ ok: true, ...result });
  } catch (error) {
    const status = error instanceof AccountingError ? error.status : error instanceof SyntaxError ? 400 : 502;
    return res.status(status).json({ ok: false, code: error instanceof AccountingError ? error.message : 'ACCOUNTING_REQUEST_FAILED' });
  }
}
