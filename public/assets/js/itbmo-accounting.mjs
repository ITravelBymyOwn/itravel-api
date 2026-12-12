import { buildTaxReferences } from './itbmo-tax-mapping.mjs';
import { taxAnnexSources, matrixVariants, normalizeAmount, formatAmount, computeAnnexFields } from './itbmo-tax-form-rules.mjs';
import { taxInputDefinitions, taxResultRows, taxValuePresent } from './itbmo-tax-overview.mjs';
import { defaultReportCurrency, completeAccountRows, journalPageRows, loadOnce } from './itbmo-report-overview.mjs';
import { reportExportButtons, numericCell, makeCsv } from './itbmo-report-export.mjs';
import { extractAccountingFile, prepareCameraPhoto } from './itbmo-accounting-extract.mjs';

const byId = id => document.getElementById(id);
const intake = byId('intake');
const period = byId('period');
const archive = byId('documents');
const status = byId('status');
const intakeStatus = byId('intake-status');
const archiveStatus = byId('archive-status');
const fiscalLabels = {
  pending: 'Por revisar', eligible: 'Aplica', ineligible: 'No aplica', partial: 'Parcial', not_applicable: 'No corresponde'
};
const kindLabels = { invoice: 'Factura', receipt: 'Tiquete o recibo', credit_note: 'Nota de crédito', debit_note: 'Nota de débito', other: 'Otro' };
const fieldLabels = {
  document_kind: 'Tipo', jurisdiction: 'Origen fiscal', issuer_id: 'Identificación del emisor', document_number: 'Número', document_key: 'Clave electrónica',
  subtotal: 'Subtotal', tax: 'Impuesto', exchange_rate: 'Tipo de cambio a CRC', vat_treatment: 'Crédito de IVA',
  income_tax_treatment: 'Deducibilidad de renta', paypal_reference: 'ID de PayPal', notes: 'Notas', original_name: 'Archivo'
};
const errorMessages = {
  INVALID_RECEIVABLE_ITEM: 'Verifica el tercero, la referencia, los importes y el respaldo.',
  INVALID_OWNER_TRANSFER: 'Verifica la fecha, el importe y el respaldo bancario del movimiento.',
  INVALID_FX_YEAR_END: 'Verifica el ejercicio, los importes y la referencia de la conciliación.',
  ENTITY_CONFIGURATION_CONFLICT: 'Otro administrador actualizó la configuración. Revisa el nombre actual antes de volver a guardar.',
  INVALID_ENTITY_CONFIGURATION: 'Ingresa un nombre de 2 a 100 caracteres.',
  INVALID_ACCOUNTING_RULE: 'Revisa los datos de la regla y su jurisdicción.',
  ACCOUNTING_RULE_CONFLICT: 'La versión ya fue revisada o no está disponible. Actualiza el listado.',
  ACCOUNTING_RULE_EFFECTIVE_CONFLICT: 'Ya hay una versión aprobada de esta regla con esa fecha de vigencia.',
  INVALID_OPENING_BALANCES: 'Revisa la fecha y el CSV. Usa las columnas codigo, debe y haber, con un máximo de 250 filas.',
  OPENING_NOT_BALANCED: 'Corrige el lote y vuelve a validarlo antes de guardarlo.',
  OPENING_DATE_CONFLICT: 'Ya hay un lote activo para esa fecha. Revisa los lotes guardados antes de sustituirlo.',
  OPENING_REVIEW_CONFLICT: 'El lote cambió o el catálogo ya no admite alguna cuenta. Actualiza y revisa nuevamente.',
  INVALID_EXPENSE_MOVEMENT: 'Revisa la fecha, la referencia, el importe y el respaldo del movimiento.',
  INVALID_EXPENSE_POSTING: 'Verifica la cuenta, la forma de registro y el respaldo del comprobante.',
  INVALID_PAYABLE_DOCUMENT: 'Verifica la fecha, el importe y el respaldo de la operación.',
  INVALID_HISTORICAL_CSV: 'El CSV, sus importes o la referencia de respaldo no cumplen el formato indicado.',
  INVALID_BCCR_RATE: 'Revisa la fecha, la tasa de venta y el respaldo del BCCR.',
  INVALID_TAX_EVENT: 'Revisa la fecha, la referencia y los importes del comprobante.',
  INVALID_TAX_WORKSHEET: 'Revisa el período y escribe los importes en colones, sin separadores de miles.',
  INVALID_FINANCIAL_SUMMARY: 'Selecciona una moneda y un intervalo de fechas válido.',
  INVALID_RECEIVABLES_REPORT: 'Revisa la fecha de corte, la moneda y la cuenta contable.',
  INVALID_PAYABLES_REPORT: 'Revisa la fecha de corte, la moneda y el filtro de proveedor.',
  INVALID_CLOSE_REVIEW: 'Selecciona un mes y una moneda válidos.',
  INVALID_BANK_LINE: 'Revisa la operación, el motivo y los datos de la partida.',
  BANK_LINE_NOT_FOUND: 'La fila ya no está disponible para esta cuenta.',
  BANK_LINE_REVISION_CONFLICT: 'Otra persona actualizó la fila. Ábrela de nuevo para ver la última revisión.',
  BANK_LINE_UNLINK_FIRST: 'Desvincula el asiento antes de modificar o excluir esta fila.',
  BANK_LINE_MATCH_UNAVAILABLE: 'Verifica que los asientos estén disponibles y que coincidan en fecha, moneda y sentido. Su suma debe igualar la partida.',
  BANK_REFERENCE_ALREADY_LINKED: 'La referencia bancaria ya está conciliada manualmente. Revisa ese vínculo.',
  INVALID_BANK_STATEMENT: 'Revisa el mes, la moneda, el alias y los saldos del estado de cuenta.',
  INVALID_BANK_CSV: 'Usa el CSV indicado, con referencias únicas y fechas dentro del mes. El máximo es 500 filas.',
  BANK_STATEMENT_CONFLICT: 'Una referencia ya existe con otra fecha o importe. Se rechazó toda la importación.',
  INVALID_PAYPAL_BANK: 'Revisa la referencia de PayPal y los datos del depósito bancario.',
  INVALID_REFUND_EVIDENCE: 'Revisa la clave, fecha, importes y confirmación de la nota de crédito.',
  INVALID_SALE_JOURNAL: 'Selecciona una venta de itinerario para cotejar.',
  INVALID_AFFILIATE_JOURNAL: 'Revisa el ID de PayPal y el respaldo de la liquidación.',
  INVALID_ACCOUNTING_PERIOD: 'Revisa el mes, la moneda y los datos del período.',
  ACCOUNTING_PERIOD_CONFLICT: 'Otro administrador cambió este período. Consulta el mes otra vez antes de continuar.',
  ACCOUNTING_PERIOD_BLOCKED: 'El mes del asiento está bloqueado. Revisa el período contable antes de contabilizar.',
  OPENING_CONFIGURATION_PENDING: 'Falta confirmar la moneda funcional y la fecha de corte de esta entidad.',
  OPENING_CONFIGURATION_MISMATCH: 'La moneda o la fecha del lote no coincide con la configuración de apertura.',
  OPENING_ALREADY_POSTED: 'Esta entidad ya tiene un asiento de apertura.',
  OPENING_ACCOUNT_UNAVAILABLE: 'Alguna cuenta del lote ya no admite asientos. Revisa el catálogo.',
  OPENING_BATCH_NOT_FOUND: 'No se encontró este lote en la entidad seleccionada.',
  INVALID_OPENING_REVIEW: 'Revisa el estado y escribe un motivo de 5 a 500 caracteres.',
  INVALID_OPENING_CURRENCY: 'Selecciona una moneda registrada para esta entidad.',
  ACCOUNTING_UNAVAILABLE: 'El módulo aún no está habilitado en este entorno.',
  ACCOUNTING_SIGN_IN: 'Inicia sesión con tu cuenta de ITBMO.',
  ACCOUNTING_FORBIDDEN: 'Esta cuenta no tiene acceso al archivo contable.',
  ACCOUNTING_QUOTA: 'El archivo alcanzó su límite de almacenamiento configurado.',
  DUPLICATE_DOCUMENT: 'Este comprobante ya está registrado o tiene una carga pendiente con la misma clave.',
  FILE_TOO_LARGE: 'Este archivo supera el límite de 3 MB.',
  INVALID_FILE_TYPE: 'Selecciona un XML, PDF, JPG, PNG o WebP.',
  INVALID_FILE: 'El archivo no coincide con su formato o está dañado.',
  INVALID_DOCUMENT: 'Revisa la fecha, los importes y la información del comprobante.',
  INVALID_AFFILIATE_SETTLEMENT: 'Confirma una liquidación pagada y revisa el programa, la fecha, la referencia y la comisión bruta. Omio y Airalo corresponden a Impact.',
  INVALID_CREATOR_PAYMENT: 'Revisa el código, la fecha, el importe, el medio y la referencia del pago.',
  CREATOR_CODE_NOT_FOUND: 'No se encontró este código de colaborador.',
  CREATOR_REFERENCE_CONFLICT: 'Esa referencia ya está registrada para otro pago.',
  CREATOR_BALANCE_CHANGED: 'El importe supera el saldo disponible. Vuelve a consultar el código.',
  INVALID_PAYPAL_CSV: 'Usa el CSV de actividad de PayPal en inglés con código de evento, hasta 1.000 filas y el orden de fechas correcto.',
  INVALID_BILLING_REVIEW: 'Revisa la clasificación y la evidencia. Si la venta ya fue revisada, vuelve a consultar.',
  ACCOUNTING_STORAGE_ERROR: 'No pudimos guardar o consultar el archivo. Si estabas cargándolo, conserva esta selección y vuelve a intentar.'
};
let file;
let extractionMethod = 'manual';
let selectionVersion = 0;
let periodVersion = 0;
let rows = [];
let activePeriod;
let fiscalProfile;

for (const select of document.querySelectorAll('[data-fiscal]')) {
  for (const [value, label] of Object.entries(fiscalLabels)) select.append(new Option(label, value));
}
const monthFormat = new Intl.DateTimeFormat('es-CR', { month: 'long', timeZone: 'UTC' });
for (let i = 0; i < 12; i++) {
  period.elements.month.append(new Option(monthFormat.format(new Date(Date.UTC(2026, i, 1))), String(i + 1)));
}
period.elements.year.value = new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'America/Costa_Rica' }).format();

const sessionKey = 'itbmo_session_token';
const linkedCode = new URLSearchParams(location.search).get('colaborador');
const selectedCreator = /^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(linkedCode || '') ? linkedCode : '';
if (selectedCreator) {
  byId('accounting-sign-in').href += '&colaborador=' + encodeURIComponent(selectedCreator);
}
byId('admin-planner-link').addEventListener('click', () => {
  try { sessionStorage.setItem('itbmo_planner_tab_established_v2', '1'); } catch {}
});
window.addEventListener('storage', event => {
  if (event.key === sessionKey || event.key === null) location.reload();
});
window.addEventListener('pageshow', event => {
  if (event.persisted && !byId('ledger').hidden) void loadArchive();
});

async function request(action, fields = {}) {
  let token;
  try { token = localStorage.getItem(sessionKey); } catch {}
  const response = await fetch('/api/accounting', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify({ action, ...fields })
  });
  if (response.status === 413) throw new Error(errorMessages.FILE_TOO_LARGE);
  const data = await response.json();
  if (data.code === 'ACCOUNTING_SIGN_IN' || data.code === 'ACCOUNTING_FORBIDDEN' || data.code === 'ACCOUNTING_UNAVAILABLE') {
    byId('ledger').hidden = true;
    byId('admin-nav').hidden = true;
    byId('login').hidden = data.code === 'ACCOUNTING_UNAVAILABLE';
    byId('login-help').textContent = data.code === 'ACCOUNTING_FORBIDDEN'
      ? 'Inicia sesión con una cuenta autorizada para acceder al módulo.'
      : 'Ingresa con la cuenta de ITBMO que usas en el Planner.';
    status.textContent = errorMessages[data.code];
  }
  if (!response.ok || !data.ok) throw new Error(errorMessages[data.code] || 'No se pudo completar la operación. Intenta de nuevo.');
  return data;
}

function resetSelection() {
  selectionVersion++;
  file = undefined;
  extractionMethod = 'manual';
  intake.reset();
  updateCategoryOptions();
  intake.hidden = true;
  intakeStatus.textContent = '';
  byId('file').value = byId('camera').value = '';
}

async function selectFile(input, fromCamera) {
  const selected = input.files[0];
  if (!selected) return;
  resetSelection();
  const version = selectionVersion;
  intakeStatus.textContent = 'Leyendo comprobante en tu dispositivo…';
  try {
    const prepared = fromCamera ? await prepareCameraPhoto(selected) : selected;
    if (version !== selectionVersion) return;
    if (prepared.size > 3 * 1024 * 1024) throw new Error(errorMessages.FILE_TOO_LARGE);
    if (!prepared.size || !/\.(xml|pdf|jpe?g|png|webp)$/i.test(prepared.name)) throw new Error(errorMessages.INVALID_FILE_TYPE);
    file = prepared;
  } catch (error) {
    if (version === selectionVersion) intakeStatus.textContent = error.message;
    return;
  }
  try {
    const { fields, method, limited } = await extractAccountingFile(file);
    if (version !== selectionVersion) return;
    extractionMethod = method;
    for (const [name, value] of Object.entries(fields)) {
      if (value) intake.elements[name].value = value;
    }
    updateCategoryOptions();
    intakeStatus.textContent = limited
      ? 'Se analizaron las primeras 8 páginas. Completa los datos y revisa el comprobante completo antes de guardar.'
      : 'Revisa los campos propuestos y completa los que falten antes de guardar.';
  } catch {
    if (version !== selectionVersion) return;
    intakeStatus.textContent = 'La lectura automática no produjo datos utilizables. Puedes completar la ficha manualmente.';
  }
  intake.hidden = false;
  intake.elements.issue_date.focus();
}

function fileBase64(attachment) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
    reader.readAsDataURL(attachment);
  });
}

function makeNode(tag, label, className) {
  const element = document.createElement(tag);
  if (label) element.textContent = label;
  if (className) element.className = className;
  return element;
}

function updateCategoryOptions() {
  const choices = fiscalProfile?.categories[intake.elements.direction.value] || [];
  byId('categories').replaceChildren(...choices.map(category => new Option(category)));
}

function renderFiscalProfile(profile) {
  if (!profile) return;
  fiscalProfile = profile;
  for (const [id, info] of [
    ['fiscal-activity', profile.activity], ['fiscal-cabys', profile.itinerary_cabys],
    ['fiscal-affiliate', profile.affiliate_activity], ['fiscal-affiliate-cabys', profile.affiliate_cabys]
  ]) {
    if (!info) continue;
    const link = makeNode('a', `${info.code} · ${info.label}`);
    link.href = info.source_url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    byId(id).replaceChildren(link);
  }
  byId('fiscal-description').textContent = profile.activity.business_description;
  const checks = [
    ['Datos del emisor', 'issuer_configured'],
    ['Sucursal y terminal', 'numbering_configured'],
    ['Usuario y contraseña de Hacienda en pruebas', 'sandbox_credentials_configured'],
    ['Llave de firma y PIN de pruebas', 'sandbox_key_configured']
  ];
  const readiness = checks.map(([label, key]) =>
    makeNode('li', label + ' · ' + (profile.readiness?.[key] ? 'Cargados' : 'Pendientes')));
  readiness.push(makeNode('li', 'Emisión automática · Pendiente de conexión y prueba con Hacienda'));
  byId('fiscal-readiness').replaceChildren(...readiness);
  byId('fiscal-profile').hidden = false;
  updateCategoryOptions();
}

function documentRow(row) {
  const card = makeNode('article', '', 'document');
  const heading = makeNode('div');
  heading.append(makeNode('p', row.issuer), makeNode('p', [movementLabels[row.direction], row.category, row.currency + ' ' + row.total].join(' · '), 'metadata'));
  const download = makeNode('button', 'Descargar');
  download.type = 'button';
  download.addEventListener('click', async () => {
    download.disabled = true;
    try {
      const { url } = await request('download', { id: row.id });
      window.location.assign(url);
    } catch (error) {
      archiveStatus.textContent = error.message;
    } finally {
      download.disabled = false;
    }
  });
  const details = makeNode('details');
  const values = makeNode('dl');
  const formatted = {
    ...row,
    document_kind: kindLabels[row.document_kind],
    jurisdiction: { pending: 'Por revisar', CR: 'Costa Rica', foreign: 'Exterior' }[row.jurisdiction],
    vat_treatment: fiscalLabels[row.vat_treatment], income_tax_treatment: fiscalLabels[row.income_tax_treatment]
  };
  for (const [key, label] of Object.entries(fieldLabels)) {
    const value = formatted[key];
    if (value != null && value !== '') values.append(makeNode('dt', label), makeNode('dd', String(value)));
  }
  details.append(makeNode('summary', 'Ver ficha'), values);
  if (row.affiliate_settlement) heading.append(makeNode('p', 'Liquidación de afiliados · Revisión fiscal pendiente', 'metadata'));
  card.append(heading);
  if (row.original_name) card.append(download);
  card.append(details);
  if (row.direction === 'expense' && ['invoice','receipt'].includes(row.document_kind)) {
    card.append(renderDocumentExpense(row.id), renderPayableDocument(row.id));
  }
  return card;
}

const fxPostingMessages = {
  fx_rate_missing: 'Registra y verifica el tipo de cambio de venta del BCCR para la fecha indicada.',
  fx_rate_changed: 'El tipo de cambio cambió. Actualiza y revisa el asiento.',
  fx_evidence_needed: 'Indica el respaldo de la fecha fiscal para contabilizar la venta.',
  fx_amount_invalid: 'Los importes convertidos requieren revisión.',
  fx_payable_pending: 'Las obligaciones en USD requieren conciliación multimoneda.'
};

function appendFxEvidence(container, fx) {
  if (!fx) return;
  container.append(makeNode('p', 'Importe original ' + fx.original + ' USD'
    + (Number(fx.original_tax) > 0 ? ' · IVA original ' + fx.original_tax + ' USD' : '')),
    makeNode('p', 'BCCR · ' + fx.date + ' · ' + fx.rate + ' CRC por USD · versión ' + fx.revision));
  if (fx.evidence) container.append(makeNode('p', 'Respaldo de la operación ' + fx.evidence));
  if (fx.rate_evidence) container.append(makeNode('p', 'Respaldo del tipo de cambio ' + fx.rate_evidence));
}

const expensePostingMessages = {
  ...fxPostingMessages,
  missing: 'El comprobante ya no está disponible.',
  ineligible: 'El comprobante no reúne las condiciones para contabilizar un gasto.',
  tax_review: 'Pendiente de revisión del IVA del comprobante.',
  amount_review: 'El subtotal y el impuesto no coinciden con el total registrado.',
  reference_missing: 'Falta la clave electrónica o el número de comprobante.',
  conflict: 'Ya se contabilizó un comprobante con la misma identificación.',
  opening_pending: 'Falta contabilizar el saldo de apertura.',
  basis_pending: 'Verifica que la fecha sea posterior al corte y que la moneda coincida con la moneda de apertura.',
  period_blocked: 'El mes de emisión está bloqueado.',
  accounts_missing: 'Las cuentas necesarias para este asiento no están habilitadas.'
};

function renderDocumentExpense(id) {
  const panel = makeNode('details');
  const status = makeNode('p');
  status.setAttribute('role', 'status');
  const content = makeNode('div');
  let busy = false;
  let canEdit = false;

  async function run(message, task) {
    if (busy) return;
    busy = true;
    status.textContent = message;
    try {
      await task();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      busy = false;
    }
  }

  function renderResult(expense) {
    content.replaceChildren();
    status.textContent = expense.status === 'posted'
      ? 'Gasto contabilizado · Asiento ' + expense.entry_id
      : expensePostingMessages[expense.status] + (expense.date ? ' ' + expense.date : '');
    if (expense.status === 'posted') content.append(renderExpenseMovements(id, canEdit));
  }

  function renderChoices(expense, canPost) {
    status.textContent = expense.date + ' · ' + expense.total + ' ' + expense.currency;
    appendFxEvidence(content, expense.fx);
    if (expense.posting_status !== 'ready' || !expense.accounts.length) {
      content.append(makeNode('p', expensePostingMessages[expense.posting_status] || expensePostingMessages.accounts_missing));
      return;
    }
    if (!canPost) {
      content.append(makeNode('p', 'Disponible para contabilización por un usuario con permiso de edición.'));
      return;
    }

    const form = makeNode('form', '', 'filters');
    function control(name, tag, attributes = {}) {
      const label = makeNode('label', name);
      const element = Object.assign(document.createElement(tag), { required: true }, attributes);
      label.append(element);
      form.append(label);
      return element;
    }
    const account = control('Cuenta de gasto', 'select');
    account.append(new Option('Selecciona una cuenta', ''));
    for (const item of expense.accounts) account.append(new Option(item.code + ' · ' + item.name, item.code));
    const mode = control('Forma de registro', 'select');
    mode.append(new Option('Selecciona una opción', ''), new Option('Pagado por banco el día de emisión', 'bank'));
    mode.append(new Option('Pendiente de pagar a proveedor', 'payable'));
    if (expense.fx) form.append(makeNode('p', 'Si el débito en colones difiere del importe convertido, registra primero la obligación y luego su pago.', 'hint'));
    const evidence = control('Referencia del pago o de la obligación', 'input', { minLength: 5, maxLength: 500 });
    const preview = makeNode('button', 'Revisar asiento', 'g-button');
    preview.type = 'submit';
    form.append(preview);
    const proposal = makeNode('div');
    content.append(form, proposal);

    form.addEventListener('input', () => proposal.replaceChildren());
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (busy) return;
      proposal.replaceChildren();
      const fields = { id, account: account.value, mode: mode.value, evidence: evidence.value.trim() };
      if (fields.evidence.length < 5) {
        status.textContent = errorMessages.INVALID_EXPENSE_POSTING;
        return;
      }
      void run('Preparando asiento…', async () => {
        preview.disabled = true;
        try {
          const { expense: proposed } = await request('expense_document_preview', fields);
          if (proposed.status !== 'preview') {
            renderResult(proposed);
            return;
          }
          if (account.value !== fields.account || mode.value !== fields.mode || evidence.value.trim() !== fields.evidence) {
            status.textContent = 'Datos modificados. Revisa nuevamente el asiento.';
            return;
          }
          status.textContent = 'Asiento propuesto';
          const label = makeNode('label', 'Verifiqué el comprobante, la cuenta y el respaldo.');
          const confirmed = document.createElement('input');
          confirmed.type = 'checkbox';
          label.prepend(confirmed);
          const post = makeNode('button', 'Contabilizar gasto', 'g-button g-button--primary');
          const cancel = makeNode('button', 'Editar propuesta', 'g-button');
          post.type = cancel.type = 'button';
          post.disabled = true;
          confirmed.addEventListener('change', () => { post.disabled = !confirmed.checked; });
          cancel.addEventListener('click', () => {
            proposal.replaceChildren();
            status.textContent = 'Puedes ajustar los datos y volver a revisar el asiento.';
            account.focus();
          });
          post.addEventListener('click', () => {
            if (busy || !confirmed.checked) return;
            void run('Contabilizando gasto…', async () => {
              const controls = [...form.elements, confirmed, post, cancel];
              controls.forEach(element => { element.disabled = true; });
              try {
                const { expense: posted } = await request('expense_document_post', { ...fields, confirmed: true, fx_revision: proposed.fx?.revision });
                renderResult(posted);
              } finally {
                controls.forEach(element => { element.disabled = false; });
                post.disabled = !confirmed.checked;
              }
            });
          });
          appendFxEvidence(proposal, proposed.fx);
          proposal.append(makeNode('p', proposed.date + ' · ' + proposed.currency), openingLines(proposed.lines), label, post, cancel);
        } finally {
          preview.disabled = false;
        }
      });
    });
  }

  panel.addEventListener('toggle', () => {
    if (!panel.open || busy) return;
    content.replaceChildren();
    void run('Consultando comprobante…', async () => {
      const { expense, can_post: canPost } = await request('expense_document_preview', { id });
      canEdit = canPost;
      if (expense.status === 'select') renderChoices(expense, canPost);
      else renderResult(expense);
    });
  });
  panel.append(makeNode('summary', 'Contabilizar gasto'), status, content);
  return panel;
}

const expenseMovementErrors = {
  fx_payment_changed: 'El saldo contable cambió. Actualiza el historial y revisa el pago nuevamente.',
  missing: 'El asiento no está disponible para este comprobante.',
  unavailable: 'El comprobante ya no admite este movimiento.',
  amount_review: 'El importe del pago debe ser mayor que cero y no superar el saldo pendiente.',
  date_review: 'Usa una fecha igual o posterior al último movimiento del comprobante.',
  period_blocked: 'El mes seleccionado está bloqueado.',
  accounts_missing: 'Verifica que las cuentas del asiento estén habilitadas.',
  reference_conflict: 'Esta referencia ya está registrada para el comprobante con datos diferentes.',
  already_reversed: 'Este asiento ya tiene una reversión.',
  payments_active: 'Si corresponde revertir el gasto completo, primero registra la reversión de sus pagos activos.'
};

function renderExpenseMovements(id, canEdit) {
  const panel = makeNode('details');
  const status = makeNode('p');
  status.setAttribute('role', 'status');
  const content = makeNode('div');
  let busy = false;

  async function run(message, task) {
    if (busy) return;
    busy = true;
    status.textContent = message;
    try { await task(); }
    catch (error) { status.textContent = error.message; }
    finally { busy = false; }
  }

  async function load(posted) {
    const { movement } = await request('expense_movement_inspect', { id });
    content.replaceChildren();
    if (movement.status !== 'detail') {
      status.textContent = expenseMovementErrors[movement.status];
      return;
    }
    status.textContent = posted ? 'Movimiento registrado · Asiento ' + posted : '';
    content.append(makeNode('p', 'Saldo pendiente ' + movement.outstanding + ' ' + movement.currency +
      (movement.reversed ? ' · Gasto revertido' : '')));
    if (movement.outstanding_usd != null) content.append(makeNode('p', 'Saldo original ' + movement.outstanding_usd + ' USD'));
    const history = makeNode('ul');
    for (const row of movement.history) {
      const isPayment = row.operation === 'payment';
      const item = makeNode('li');
      const trace = makeNode('details');
      trace.style.overflowWrap = 'anywhere';
      trace.append(makeNode('summary', row.date + ' · ' + (isPayment ? 'Pago a proveedor' : 'Reversión') +
        ' · ' + row.amount + ' ' + movement.currency + (row.reversed ? ' · Revertido' : '')),
      makeNode('p', 'Asiento ' + row.entry_id),
      makeNode('p', row.reference ? 'Referencia ' + row.reference : 'Asiento revertido ' + row.target),
      makeNode('p', 'Respaldo ' + row.evidence), makeNode('p', 'Registrado por ' + row.author));
      if (row.original_usd != null) trace.append(makeNode('p', row.original_usd + ' USD cancelados · Cuenta bancaria en ' +
        (row.bank_currency || 'CRC') + ' · Salida contabilizada ' + row.bank_crc + ' CRC · Diferencia ' + row.difference_crc + ' CRC'));
      item.append(trace);
      history.append(item);
    }
    if (history.childElementCount) content.append(history);
    else content.append(makeNode('p', 'Sin pagos ni reversiones posteriores.'));
    if (!canEdit || movement.reversed) return;

    const actions = makeNode('div', '', 'filters');
    const editor = makeNode('div');
    function action(label, operation, target) {
      const button = makeNode('button', label, 'g-button');
      button.type = 'button';
      button.addEventListener('click', () => {
        if (busy) return;
        status.textContent = '';
        edit(movement, operation, target, editor, button);
      });
      actions.append(button);
    }
    if (Number(movement.outstanding) > 0) action('Registrar pago', 'payment');
    if (!movement.opening && (movement.mode === 'bank' || Number(movement.outstanding) === Number(movement.total))) {
      action('Revertir gasto', 'reversal', movement.entry_id);
    }
    for (const payment of movement.history.filter(row => row.operation === 'payment' && !row.reversed)) {
      action('Revertir pago ' + payment.reference, 'reversal', payment.entry_id);
    }
    content.append(actions, editor);
  }

  function edit(movement, operation, target, editor, trigger) {
    const payment = operation === 'payment';
    const form = makeNode('form', '', 'filters');
    function field(label, tag, attributes) {
      const group = makeNode('label', label);
      const input = Object.assign(document.createElement(tag), { required: true }, attributes);
      group.append(input);
      form.append(group);
      return input;
    }
    const today = [todayParts.year, todayParts.month, todayParts.day].join('-');
    const date = field(payment ? 'Fecha del pago' : 'Fecha de reversión', 'input',
      { type: 'date', min: movement.last_date, max: '2199-12-31', value: today >= movement.last_date ? today : movement.last_date });
    const fx = payment && movement.outstanding_usd != null;
    const money = { inputMode: 'decimal', pattern: '[0-9]{1,13}([.,][0-9]{1,2})?' };
    const usd = fx ? field('Saldo cancelado al proveedor en USD', 'input', { ...money, value: movement.outstanding_usd }) : null;
    const bankCurrency = fx ? field('Moneda de la cuenta bancaria', 'select') : null;
    if (bankCurrency) bankCurrency.append(new Option('CRC', 'CRC'), new Option('USD', 'USD'));
    if (fx) form.append(makeNode('p', 'Si pagaste desde una cuenta en USD, usa el valor en libros en CRC de los dólares que salieron. Registra por separado cualquier tarifa bancaria.', 'hint'));
    const amount = payment ? field(fx ? 'Salida bancaria en CRC o su valor en libros' : 'Importe del pago en ' + movement.currency, 'input',
      { ...money, value: fx ? '' : movement.outstanding }) : null;
    const reference = payment ? field('Referencia bancaria', 'input', { maxLength: 80, minLength: 3 }) : null;
    const evidence = field(payment ? 'Respaldo del pago' : 'Motivo y respaldo de la reversión', 'textarea', { minLength: 5, maxLength: 500 });
    const preview = makeNode('button', 'Revisar asiento', 'g-button');
    preview.type = 'submit';
    const cancel = makeNode('button', 'Cancelar', 'g-button');
    cancel.type = 'button';
    cancel.addEventListener('click', () => {
      if (busy) return;
      editor.replaceChildren();
      status.textContent = '';
      trigger.focus();
    });
    form.append(preview, cancel);
    const proposal = makeNode('div');
    editor.replaceChildren(makeNode('h4', trigger.textContent));
    if (!payment) editor.append(makeNode('p', 'La reversión conserva el asiento original. Si afecta Bancos, verifica el respaldo del movimiento o de la corrección.'));
    editor.append(form, proposal);
    date.focus();

    function fields() {
      return { id, operation, date: date.value, evidence: evidence.value.trim(), ...(payment
        ? { amount: amount.value.trim().replace(',', '.'), reference: reference.value.trim(), usd_amount: usd?.value.trim().replace(',', '.'), bank_currency: bankCurrency?.value } : { target }) };
    }
    form.addEventListener('input', () => proposal.replaceChildren());
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (busy) return;
      proposal.replaceChildren();
      const reviewed = fields();
      void run('Preparando asiento…', async () => {
        const { movement: draft } = await request('expense_movement_preview', reviewed);
        if (draft.status === 'posted') { await load(draft.entry_id); return; }
        if (draft.status !== 'preview') { status.textContent = expenseMovementErrors[draft.status]; return; }
        if (JSON.stringify(fields()) !== JSON.stringify(reviewed)) {
          status.textContent = 'Los datos cambiaron. Vuelve a revisar el asiento.';
          return;
        }
        status.textContent = 'Asiento propuesto · ' + draft.date + ' · ' + draft.currency;
        const confirmed = document.createElement('input');
        confirmed.type = 'checkbox';
        const label = makeNode('label', 'Verifiqué el asiento y su respaldo.');
        label.prepend(confirmed);
        const post = makeNode('button', 'Confirmar y contabilizar', 'g-button g-button--primary');
        post.type = 'button';
        post.disabled = true;
        confirmed.addEventListener('change', () => { post.disabled = !confirmed.checked; });
        post.addEventListener('click', () => {
          if (busy || !confirmed.checked) return;
          void run('Contabilizando movimiento…', async () => {
            const { movement: saved } = await request('expense_movement_post', { ...reviewed, confirmed: true, expected_carry: fx ? draft.carrying_crc : undefined });
            if (saved.status === 'posted') { await load(saved.entry_id); return; }
            status.textContent = expenseMovementErrors[saved.status];
          });
        });
        proposal.append(openingLines(draft.lines), label, post);
      });
    });
  }

  panel.addEventListener('toggle', () => {
    if (panel.open) void run('Consultando historial…', () => load());
  });
  panel.append(makeNode('summary', 'Pagos y reversiones'), status, content);
  return panel;
}

function renderArchive() {
  const fragment = document.createDocumentFragment();
  let month = '';
  let day = '';
  for (const row of rows) {
    const yearMonth = row.issue_date.slice(0, 7);
    if (month !== yearMonth) {
      month = yearMonth;
      const date = new Date(row.issue_date + 'T00:00:00Z');
      fragment.append(makeNode('h3', monthFormat.format(date) + ' de ' + row.issue_date.slice(0, 4)));
    }
    if (day !== row.issue_date) {
      day = row.issue_date;
      fragment.append(makeNode('h4', 'Día ' + Number(day.slice(-2))));
    }
    fragment.append(documentRow(row));
  }
  archive.replaceChildren(fragment);
}

async function loadArchive(append = false) {
  const version = ++periodVersion;
  if (!append) activePeriod = Object.fromEntries(new FormData(period));
  const offset = append ? rows.length : 0;
  byId('more').disabled = true;
  byId('export').disabled = true;
  archiveStatus.textContent = 'Buscando comprobantes…';
  try {
    const data = await request('list', { ...activePeriod, offset });
    if (version !== periodVersion) return;
    rows = append ? [...rows, ...data.documents] : data.documents;
    renderFiscalProfile(data.fiscal_profile);
    renderArchive();
    byId('ledger').hidden = false;
    if (byId('estados-financieros')?.classList.contains('bc-active')) void ensureReports();
    if (byId('iva-renta')?.classList.contains('bc-active')) activateTaxView();
    byId('admin-nav').hidden = false;
    byId('login').hidden = true;
    if (selectedCreator && creatorCode.value === '' && !linkedCreatorLoaded) {
      linkedCreatorLoaded = true;
      creatorCode.value = selectedCreator;
      creatorLookup.click();
    }
    if (!initialPositionRestored) {
      initialPositionRestored = true;
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
    }
    byId('more').hidden = !data.more;
    status.textContent = '';
    archiveStatus.textContent = rows.length ? `${rows.length} comprobante${rows.length === 1 ? '' : 's'} en pantalla.` : 'No hay comprobantes en este período.';
  } catch (error) {
    if (version === periodVersion) (byId('ledger').hidden ? status : archiveStatus).textContent = error.message;
  } finally {
    if (version === periodVersion) {
      byId('more').disabled = false;
      byId('export').disabled = false;
    }
  }
}

const columns = {
  issue_date: 'Fecha de emisión', direction: 'Movimiento', document_kind: 'Tipo', issuer: 'Emisor',
  issuer_id: 'Identificación del emisor', jurisdiction: 'Origen fiscal', document_number: 'Número', document_key: 'Clave', currency: 'Moneda',
  subtotal: 'Subtotal', tax: 'Impuesto', total: 'Total', exchange_rate: 'Tipo de cambio a CRC',
  category: 'Categoría', vat_treatment: 'Crédito de IVA', income_tax_treatment: 'Deducibilidad de renta',
  paypal_reference: 'ID de PayPal', notes: 'Notas', original_name: 'Archivo'
};

function csv(value) {
  const text = String(value ?? '');
  const escaped = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + escaped.replaceAll('"', '""') + '"';
}

byId('export').addEventListener('click', async () => {
  if (!period.reportValidity()) return;
  const filters = Object.fromEntries(new FormData(period));
  const button = byId('export');
  button.disabled = true;
  archiveStatus.textContent = 'Preparando la exportación…';
  try {
    const result = [];
    let more;
    do {
      const data = await request('list', { ...filters, offset: result.length });
      result.push(...data.documents);
      more = data.more;
    } while (more);
    const lines = [Object.values(columns).map(csv).join(',')];
    lines.push(...result.map(row => Object.keys(columns).map(key => csv(key === 'document_key' && row[key] ? "'" + row[key] : row[key])).join(',')));
    const url = URL.createObjectURL(new Blob(['\uFEFF', lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const anchor = makeNode('a');
    anchor.href = url;
    anchor.download = ['ITBMO-contabilidad', filters.year, filters.month].filter(Boolean).join('-') + '.csv';
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    archiveStatus.textContent = 'Exportación preparada.';
  } catch (error) {
    archiveStatus.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

for (const id of ['file', 'camera']) {
  byId(id).addEventListener('change', event => { void selectFile(event.currentTarget, id === 'camera'); });
}
byId('clear').addEventListener('click', resetSelection);
intake.elements.direction.addEventListener('change', updateCategoryOptions);
byId('retry').addEventListener('click', () => { void loadArchive(); });
byId('more').addEventListener('click', () => { void loadArchive(true); });
period.addEventListener('submit', event => {
  event.preventDefault();
  void loadArchive();
  void loadJournal();
  void loadBillingSales();
});

const movementLabels = { income: 'Ingreso', expense: 'Gasto', transfer: 'Transferencia propia', unclassified: 'Conciliación de PayPal' };
const journalButton = byId('journal-load');
const journalMore = byId('journal-more');
const journalStatus = byId('journal-status');
const journalContainer = byId('journal-entries');
let journalPeriod;
let journalOffset = 0;
let journalVersion = 0;

async function loadJournal(append = false) {
  if (!append && !period.reportValidity()) return;
  const version = ++journalVersion;
  const filters = append ? journalPeriod : Object.fromEntries(new FormData(period));
  const offset = append ? journalOffset : 0;
  journalButton.disabled = journalMore.disabled = true;
  journalStatus.textContent = 'Consultando movimientos…';
  try {
    const data = await request('journal', { ...filters, offset });
    if (version !== journalVersion) return;
    if (!append) journalContainer.replaceChildren();
    for (const row of data.entries) {
      const article = makeNode('article', '', 'document');
      const detail = makeNode('div');
      const review = {
        matched: 'Conciliado por referencia', pending_review: 'Pendiente de revisión',
        affiliate_settlement: 'Liquidación registrada · Revisión fiscal pendiente',
        pending: 'Comisión pendiente', approved: 'Comisión aprobada', reversed: 'Comisión anulada'
      }[row.review_status];
      detail.append(makeNode('p', `${row.entry_date} · ${row.description} · ${row.currency} ${row.amount}`),
        makeNode('p', [row.source === 'impact' ? 'Impact.com' : movementLabels[row.direction], row.category, row.reference, review].filter(Boolean).join(' · '), 'metadata'));
      article.append(detail);
      journalContainer.append(article);
    }
    journalPeriod = filters;
    journalOffset = offset + data.entries.length;
    journalMore.hidden = !data.more;
    journalStatus.textContent = journalOffset ? `${journalOffset} movimientos en pantalla.` : 'Sin movimientos en el período.';
  } catch (error) {
    if (version === journalVersion) journalStatus.textContent = error.message;
  } finally {
    if (version === journalVersion) journalButton.disabled = journalMore.disabled = false;
  }
}

journalButton.addEventListener('click', () => { void loadJournal(); });
journalMore.addEventListener('click', () => { void loadJournal(true); });
const paypalImport = byId('paypal-import');
paypalImport.addEventListener('submit', async event => {
  event.preventDefault();
  const file = paypalImport.elements.file.files[0];
  const button = paypalImport.querySelector('button[type="submit"]');
  const status = byId('paypal-status');
  if (file.size > 1024 * 1024) { status.textContent = 'El CSV supera 1 MiB.'; return; }
  button.disabled = true;
  status.textContent = 'Importando actividad…';
  try {
    const result = await request('paypal_import', { csv: await file.text(), date_format: paypalImport.elements.format.value });
    status.textContent = `${result.imported} movimientos nuevos. ${result.duplicates} referencias repetidas.`;
    await loadJournal();
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

let salesPeriod;
let salesOffset = 0;
const salesStatus = byId('billing-status');
const salesMore = byId('billing-more');
const salesLoad = byId('billing-load');
const salesContainer = byId('billing-sales');
const saleDate = new Intl.DateTimeFormat('es-CR', { dateStyle: 'medium', timeZone: 'America/Costa_Rica' });
const saleStates = { pending_review: 'Pendiente de revisión fiscal', ready: 'Revisión fiscal completada',
  submitted: 'En validación', accepted: 'Aceptado por Hacienda', rejected: 'Rechazado por Hacienda' };

function billingReview(row) {
  const form = makeNode('form', '', 'fields');
  const typeLabel = makeNode('label', 'Tratamiento y comprobante');
  const type = makeNode('select');
  type.required = true;
  type.append(new Option('Seleccionar', ''), new Option('Costa Rica · Factura', '01'),
    new Option('Costa Rica · Tiquete', '04'), new Option('Exportación · Factura de exportación', '09'));
  typeLabel.append(type);
  const evidenceLabel = makeNode('label', 'Evidencia del lugar de uso');
  const evidence = makeNode('input');
  evidence.minLength = 5;
  evidence.maxLength = 500;
  evidence.required = true;
  evidenceLabel.append(evidence);
  const submit = makeNode('button', 'Guardar revisión');
  form.append(typeLabel, evidenceLabel, submit);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    submit.disabled = true;
    try {
      await request('billing_review', { id: row.payment_id, document_type: type.value,
        treatment: type.value === '09' ? 'export' : 'domestic', evidence: evidence.value });
      await loadBillingSales();
    } catch (error) {
      salesStatus.textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  });
  const details = makeNode('details');
  details.append(makeNode('summary', 'Revisar venta'), form);
  return details;
}

let salesVersion = 0;

const saleJournalMessages = {
  ...fxPostingMessages,
  sale_pending: 'Contabiliza primero el asiento de la venta.',
  movement_missing: 'Importa el CSV de actividad de la cuenta de pruebas de PayPal que contiene esta captura.',
  fee_ineligible: 'El tipo de movimiento o el signo de la tarifa requiere revisión.',
  fee_mismatch: 'La fecha, la moneda o los importes del movimiento requieren revisión.',
  no_fee: 'La captura cuadra y el reporte no indica una tarifa para registrar.',
  missing: 'La venta no figura en la cola de facturación de pruebas.',
  capture_not_verified: 'El cobro y la factura no coinciden, o la venta tiene un reembolso.',
  fiscal_review_pending: 'Completa primero la revisión fiscal y su evidencia.',
  fiscal_values_invalid: 'La base, el impuesto o el tipo de documento requieren revisión.',
  fiscal_acceptance_pending: 'Asiento preliminar. La contabilización espera la aceptación del comprobante por Hacienda.',
  accounts_missing: 'Alguna cuenta del asiento ya no admite registros. Revisa el catálogo.',
  opening_pending: 'La contabilización espera el asiento de apertura de la entidad.',
  outside_opening: 'La contabilización exige la moneda funcional y una fecha posterior al corte de apertura.',
  period_blocked: 'El mes del cobro está bloqueado.',
  conflict: 'La referencia del cobro ya está vinculada a otro asiento.'
};

function renderSaleJournal(row, fee = false) {
  const panel = makeNode('details');
  const status = makeNode('p');
  status.setAttribute('role', 'status');
  const output = makeNode('div');
  const refresh = makeNode('button', 'Actualizar cotejo', 'g-button');
  refresh.type = 'button';

  async function load(posting = false, fxFields = {}) {
    if (refresh.disabled) return;
    refresh.disabled = true;
    output.replaceChildren();
    status.textContent = posting ? 'Contabilizando…' : (fee ? 'Cotejando tarifa de PayPal…' : 'Cotejando cobro y comprobante…');
    try {
      const action = fee ? 'sale_fee' : 'sale_journal';
      const { sale, can_post } = await request(action + (posting ? '_post' : '_preview'), { id: row.payment_id, ...fxFields });
      if (sale.status === 'posted') {
        status.textContent = fee ? 'Tarifa contabilizada.' : 'Venta contabilizada.';
        output.append(makeNode('p', 'Referencia del asiento ' + sale.id),
          makeNode('p', 'Consulta la cuenta ' + (fee ? '5100' : '4100') + ' en el mayor general para ver el asiento.'));
      } else if (sale.status === 'preview') {
        status.textContent = sale.posting_status === 'ready' ? (fee ? 'Tarifa de PayPal cotejada.' : 'Cobro y comprobante cotejados.') : saleJournalMessages[sale.posting_status];
        output.append(makeNode('h4', 'Asiento propuesto'),
          makeNode('p', sale.date + ' · ' + sale.currency + ' · PayPal ' + sale.reference),
          openingLines(sale.lines));
        appendFxEvidence(output, sale.fx);
        if (fee) output.append(makeNode('p', 'Bruto ' + sale.gross + ' · Tarifa ' + sale.fee + ' · Neto ' + sale.net + ' ' + (sale.movement_currency || sale.currency)),
          makeNode('p', 'Asiento de la venta ' + sale.sale_id));
        if (can_post) {
          const post = makeNode('button', fee ? 'Contabilizar tarifa' : 'Contabilizar venta', 'g-button g-button--primary');
          post.type = 'button';
          let evidence;
          if (!fee && sale.fx) {
            const label = makeNode('label', 'Documento que confirma que la fecha fiscal es ' + sale.fx.date);
            evidence = Object.assign(document.createElement('input'), { minLength: 5, maxLength: 500, required: true });
            label.append(evidence);
            output.append(label);
          }
          post.addEventListener('click', () => {
            const reference = evidence?.value.trim();
            if (evidence && reference.length < 5) {
              status.textContent = saleJournalMessages.fx_evidence_needed;
              evidence.focus();
              return;
            }
            if (window.confirm(fee ? '¿Contabilizar esta tarifa de PayPal?' : '¿Contabilizar esta venta de itinerario en el diario?')) {
              void load(true, evidence ? { fx_revision: sale.fx.revision, fx_evidence: reference } : {});
            }
          });
          output.append(post);
        }
      } else status.textContent = saleJournalMessages[sale.status] + (sale.date ? ' ' + sale.date : '');
    } catch (error) {
      status.textContent = error.message;
    } finally {
      refresh.disabled = false;
    }
  }

  refresh.addEventListener('click', () => { void load(); });
  panel.addEventListener('toggle', () => { if (panel.open) void load(); });
  panel.append(makeNode('summary', fee ? 'Conciliar tarifa de PayPal' : 'Revisar asiento de la venta'), refresh, status, output);
  return panel;
}

const refundMessages = {
  ...fxPostingMessages,
  fx_note_rate_mismatch: 'El tipo de cambio de la nota de crédito requiere cotejo con el comprobante original.',
  sale_pending: 'Primero contabiliza el asiento de la venta.',
  refund_movement_missing: 'Importa el movimiento de devolución desde la actividad de PayPal Sandbox.',
  refund_mismatch: 'Revisa el tipo de movimiento, el ID de la captura original, la fecha, la moneda y el cuadre.',
  refund_limit: 'La devolución excede el saldo disponible del cobro, la base o el IVA.',
  refund_fee_pending: 'Revisa la tarifa original y sus abonos antes de contabilizar.',
  refund_evidence_invalid: 'Revisa la clave de nota de crédito, la fecha, el respaldo y que base e IVA sumen el bruto devuelto.',
  conflict: 'La nota de crédito o el movimiento ya está vinculado a otro asiento.'
};

function renderSaleRefund(row) {
  const panel = makeNode('details');
  const history = makeNode('div');
  const status = makeNode('p');
  status.setAttribute('role', 'status');
  const output = makeNode('div');
  const form = makeNode('form', '', 'filters');
  const reference = field(form, 'ID de la devolución en PayPal', 'text');
  reference.maxLength = 64;
  reference.pattern = '[A-Za-z0-9\\-]{1,64}';
  const check = makeNode('button', 'Cotejar devolución', 'g-button g-button--primary');
  check.type = 'submit';
  const refresh = makeNode('button', 'Actualizar historial', 'g-button');
  refresh.type = 'button';
  form.append(check);
  let busy = false;

  function field(container, name, type) {
    const label = makeNode('label', name);
    const input = document.createElement('input');
    input.type = type;
    input.required = true;
    label.append(input);
    container.append(label);
    return input;
  }

  function renderHistory(data) {
    history.replaceChildren();
    form.hidden = data.status !== 'history';
    if (form.hidden) {
      history.append(makeNode('p', refundMessages[data.status]));
      return;
    }
    history.append(makeNode('p', 'Bruto de la venta ' + data.gross + ' · Devuelto ' + data.refunded +
      ' · Disponible ' + data.remaining + ' ' + data.currency));
    if (!data.history.length) {
      history.append(makeNode('p', 'Sin devoluciones contabilizadas.'));
      return;
    }
    for (const recorded of data.history) {
      const details = makeNode('details');
      details.append(makeNode('summary', recorded.date + ' · ' + recorded.reference + ' · ' + recorded.gross + ' ' + data.currency),
        makeNode('p', 'Asiento ' + recorded.id), makeNode('p', 'Nota de crédito ' + recorded.credit_note),
        makeNode('p', 'Respaldo ' + recorded.evidence));
      history.append(details);
    }
  }

  async function requestRefund(fields, posting = false) {
    return request(posting ? 'sale_refund_post' : 'sale_refund_preview', { id: row.payment_id, ...fields });
  }

  async function load(fields, render, posting = false) {
    if (busy) return;
    const controls = [...output.querySelectorAll('input,select,button')].filter(control => !control.disabled);
    for (const control of controls) control.disabled = true;
    busy = reference.disabled = check.disabled = refresh.disabled = true;
    status.textContent = posting ? 'Contabilizando devolución…' : 'Consultando devolución…';
    try {
      const { refund, can_post } = await requestRefund(fields, posting);
      status.textContent = '';
      await render(refund, can_post);
    } catch (error) {
      status.textContent = error.message;
    } finally {
      busy = reference.disabled = check.disabled = refresh.disabled = false;
      for (const control of controls) control.disabled = false;
    }
  }

  function renderNote(info, fields) {
    output.append(makeNode('h4', 'Nota de crédito aceptada'),
      makeNode('p', 'Comprobante original ' + info.original_key),
      makeNode('p', info.date + ' · Bruto devuelto ' + info.gross + ' · Tarifa recuperada ' + info.fee +
        ' · Salida neta ' + info.net + ' ' + info.currency));
    const note = makeNode('form', '', 'filters');
    const key = field(note, 'Clave de la nota de crédito', 'text');
    key.pattern = '[0-9]{50}';
    key.maxLength = 50;
    key.inputMode = 'numeric';
    const date = field(note, 'Fecha de emisión de la nota', 'date');
    date.value = info.date;
    const base = field(note, 'Base devuelta en ' + info.currency, 'text');
    const vat = field(note, 'IVA devuelto en ' + info.currency, 'text');
    const noteRate = info.original_rate == null ? null : field(note, 'Tipo de cambio indicado en la nota · CRC por USD', 'text');
    if (noteRate) {
      noteRate.inputMode = 'decimal';
      noteRate.pattern = '[0-9]{1,6}([.,][0-9]{1,5})?';
      output.append(makeNode('p', 'Ten a mano la nota aceptada. El comprobante original se registró a ' + info.original_rate + ' CRC por USD.'));
    }
    for (const value of [base, vat]) {
      value.inputMode = 'decimal';
      value.pattern = '[0-9]{1,13}([.][0-9]{1,2})?';
    }
    const evidence = field(note, 'Referencia de la respuesta de Hacienda', 'text');
    evidence.minLength = 5;
    evidence.maxLength = 500;
    const attestation = field(note, 'Verifiqué la aceptación, el comprobante original y los importes en la nota de crédito.', 'checkbox');
    const submit = makeNode('button', 'Revisar asiento de devolución', 'g-button');
    submit.type = 'submit';
    note.append(submit);
    const preview = makeNode('div');
    note.addEventListener('input', () => preview.replaceChildren());
    note.addEventListener('submit', event => {
      event.preventDefault();
      const evidenceFields = { ...fields, credit_note: key.value.trim(), note_date: date.value, base: base.value,
        vat: vat.value, evidence: evidence.value, confirmed: attestation.checked,
        note_rate: noteRate?.value.trim().replace(',', '.') };
      preview.replaceChildren();
      void load(evidenceFields, (result, canPost) => {
        if (result.status !== 'preview') {
          renderResult(result, fields, preview);
          return;
        }
        preview.append(makeNode('h4', 'Asiento propuesto'), openingLines(result.lines),
          makeNode('p', 'Saldo por devolver después de este asiento ' + result.remaining_after.replace(/(\.\d{2})0+$/, '$1') + ' ' + (result.remaining_currency || result.currency)));
        appendFxEvidence(preview, result.fx);
        if (result.posting_status !== 'ready') {
          preview.append(makeNode('p', saleJournalMessages[result.posting_status]));
        } else if (canPost) {
          const post = makeNode('button', 'Contabilizar devolución', 'g-button g-button--primary');
          post.type = 'button';
          post.addEventListener('click', () => {
            if (!window.confirm('¿Registrar este asiento de devolución en el diario?')) return;
            void load({ ...evidenceFields, fx_revision: result.fx?.revision }, async posted => {
              preview.replaceChildren();
              renderResult(posted, fields, preview);
              if (posted.status === 'posted') renderHistory((await requestRefund({})).refund);
            }, true);
          });
          preview.append(post);
        }
      });
    });
    output.append(note, preview);
  }

  function renderResult(result, fields, target = output) {
    if (result.status === 'refund_evidence_needed') renderNote(result, fields);
    else if (result.status === 'posted') target.append(makeNode('p', 'Devolución contabilizada · Asiento ' + result.id));
    else target.append(makeNode('p', refundMessages[result.status] || saleJournalMessages[result.status]));
  }

  function reload() { void load({}, renderHistory); }
  reference.addEventListener('input', () => output.replaceChildren());
  form.addEventListener('submit', event => {
    event.preventDefault();
    output.replaceChildren();
    const fields = { reference: reference.value.trim() };
    void load(fields, result => renderResult(result, fields));
  });
  form.hidden = true;
  refresh.addEventListener('click', reload);
  panel.addEventListener('toggle', () => { if (panel.open) reload(); });
  panel.append(makeNode('summary', 'Conciliar devoluciones de PayPal'),
    makeNode('p', 'Consulta devoluciones registradas o coteja un ID del reporte de PayPal con esta venta.'),
    refresh, history, form, status, output);
  return panel;
}

async function loadBillingSales(append = false) {
  if (!append && !period.reportValidity()) return;
  const version = ++salesVersion;
  salesLoad.disabled = salesMore.disabled = true;
  const filters = append ? salesPeriod : Object.fromEntries(new FormData(period));
  const offset = append ? salesOffset : 0;
  salesStatus.textContent = 'Buscando ventas…';
  try {
    const data = await request('billing_sales', { ...filters, offset });
    if (version !== salesVersion) return;
    const items = data.sales.map(row => {
      const entry = makeNode('article', '', 'document');
      const detail = makeNode('div');
      detail.append(makeNode('p', `${saleDate.format(new Date(row.paid_at))} · ${row.currency} ${row.gross_amount}`),
        makeNode('p', `PayPal · ${row.capture_reference} · ${saleStates[row.fiscal_status]}`, 'metadata'));
      if (row.promotion_code) {
        const figures = [
          ['Precio regular', row.regular_amount]
        ];
        if (Number(row.web_discount) > 0) figures.push(['Descuento de la web', row.web_discount]);
        if (row.promotion_code !== 'site_promotion') {
          figures.push(['Código', row.promotion_code]);
          if (Number(row.code_discount) > 0) figures.push(['Descuento por código', row.code_discount]);
        }
        figures.push(['Facturado', row.gross_amount]);
        if (row.commercial_state) {
          const states={fiscal_pending:'Revisión fiscal pendiente',fee_pending:'Falta movimiento PayPal',review_ready:'Pendiente de conciliación',refund_review:'Reembolso en revisión',reconciled:'Conciliada',zero_resolved:'Sin comisión'};
          detail.append(makeNode('p','Comisión neta · '+(states[row.commercial_state]||'Revisión requerida'),'metadata'));
          if (['reconciled','zero_resolved'].includes(row.commercial_state)) {
            figures.push(['IVA',row.vat_amount],['Cargo PayPal',row.commercial_processing_fee],
              ['Base comercial neta',row.commercial_net_base],['Comisión conciliada',row.creator_commission],
              ['ITBMO antes de costos operativos',row.commercial_remaining]);
          } else if (row.commercial_state==='refund_review' && row.commercial_net_base!=null) {
            figures.push(['Comisión original (en revisión)',row.creator_commission]);
          }
        } else {
          figures.push(['Comisión', row.creator_commission], ['ITBMO antes de cargos e impuestos', row.itbmo_share]);
        }
        if (Number(row.refund_amount) > 0) figures.push(['Reembolso', row.refund_amount]);
        if (Number(row.creator_commission_reversed) > 0) figures.push(['Comisión revertida', row.creator_commission_reversed]);
        const breakdown = makeNode('dl');
        for (const [label, value] of figures) {
          breakdown.append(makeNode('dt', label), makeNode('dd',
            label === 'Código' ? value : new Intl.NumberFormat('es-CR', { style: 'currency', currency: row.currency }).format(Number(value))));
        }
        detail.append(breakdown);
      }
      entry.append(detail);
      if (row.fiscal_status === 'pending_review') entry.append(billingReview(row));
      entry.append(renderSaleJournal(row), renderSaleJournal(row, true), renderSaleRefund(row));
      if (row.vat_amount != null) {
        detail.append(makeNode('p', `Base ${row.net_amount} · IVA ${row.vat_amount} ${row.currency}`, 'metadata'));
      }
      return entry;
    });
    if (!append) salesContainer.replaceChildren();
    salesContainer.append(...items);
    salesPeriod = filters;
    salesOffset = offset + data.sales.length;
    salesMore.hidden = !data.more;
    const label = filters.month ? `${filters.year}/${String(filters.month).padStart(2, '0')}` : filters.year;
    salesStatus.textContent = salesOffset ? `${label} · ${salesOffset} ventas en pantalla.` : `${label} · Sin ventas de prueba.`;
  } catch (error) {
    if (version === salesVersion) salesStatus.textContent = error.message;
  } finally {
    if (version === salesVersion) salesLoad.disabled = salesMore.disabled = false;
  }
}

salesLoad.addEventListener('click', () => { void loadBillingSales(); });
salesMore.addEventListener('click', () => { void loadBillingSales(true); });

intake.addEventListener('submit', async event => {
  event.preventDefault();
  if (!file) return;
  const attachment = file;
  const form = Object.fromEntries(new FormData(intake));
  form.extraction_method = extractionMethod;
  const controls = ['save', 'file', 'camera', 'clear'].map(byId);
  for (const control of controls) control.disabled = true;
  intakeStatus.textContent = 'Archivando comprobante…';
  try {
    await request('upload', { document: form, name: attachment.name, file: await fileBase64(attachment) });
    resetSelection();
    period.elements.year.value = form.issue_date.slice(0, 4);
    period.elements.month.value = String(Number(form.issue_date.slice(5, 7)));
    await loadArchive();
    intakeStatus.textContent = 'Comprobante archivado por su fecha de emisión.';
  } catch (error) {
    intakeStatus.textContent = error.message;
  } finally {
    for (const control of controls) control.disabled = false;
  }
});

const affiliateIntake = byId('affiliate-intake');
const affiliateStatus = byId('affiliate-status');
const affiliateClear = byId('affiliate-clear');
let affiliateAttachment;
let affiliateExtraction = 'manual';
let affiliateSelection = 0;

function clearAffiliateAttachment() {
  affiliateSelection++;
  affiliateAttachment = undefined;
  affiliateExtraction = 'manual';
  byId('affiliate-file').value = byId('affiliate-camera').value = '';
  affiliateClear.hidden = true;
}

async function readAffiliateAttachment(input) {
  const selected = input.files[0];
  if (!selected) return;
  clearAffiliateAttachment();
  const version = affiliateSelection;
  const submit = affiliateIntake.querySelector('button[type="submit"]');
  submit.disabled = true;
  affiliateIntake.elements.confirmed.checked = false;
  affiliateStatus.textContent = 'Leyendo el respaldo en tu dispositivo…';
  try {
    const prepared = input.id === 'affiliate-camera' ? await prepareCameraPhoto(selected) : selected;
    if (version !== affiliateSelection) return;
    if (prepared.size > 3 * 1024 * 1024) throw new Error(errorMessages.FILE_TOO_LARGE);
    if (!prepared.size || !/\.(pdf|jpe?g|png|webp)$/i.test(prepared.name)) throw new Error(errorMessages.INVALID_FILE_TYPE);
    affiliateAttachment = prepared;
    affiliateClear.hidden = false;
    const { fields, method, limited } = await extractAccountingFile(prepared, { affiliate: true });
    if (version !== affiliateSelection) return;
    affiliateExtraction = method;
    for (const [name, value] of Object.entries(fields)) {
      if (value && !affiliateIntake.elements[name].value) affiliateIntake.elements[name].value = value;
    }
    affiliateStatus.textContent = limited
      ? 'Se leyeron las primeras 8 páginas. Verifica los datos contra el respaldo completo.'
      : 'Respaldo listo. Verifica los datos sugeridos y completa los campos faltantes.';
  } catch (error) {
    if (version === affiliateSelection) {
      affiliateStatus.textContent = affiliateAttachment
        ? 'Se adjuntó el respaldo. Completa los datos manualmente.'
        : error.message;
    }
  } finally {
    if (version === affiliateSelection) submit.disabled = false;
  }
}

for (const id of ['affiliate-file', 'affiliate-camera']) {
  byId(id).addEventListener('change', event => { void readAffiliateAttachment(event.currentTarget); });
}
affiliateClear.addEventListener('click', () => {
  clearAffiliateAttachment();
  affiliateIntake.elements.confirmed.checked = false;
  affiliateIntake.querySelector('button[type="submit"]').disabled = false;
  affiliateStatus.textContent = 'Respaldo quitado. Revisa los datos antes de registrar.';
});
affiliateIntake.addEventListener('submit', async event => {
  event.preventDefault();
  const form = Object.fromEntries(new FormData(affiliateIntake));
  const attachment = affiliateAttachment;
  const controls = [...affiliateIntake.elements, byId('affiliate-file'), byId('affiliate-camera')];
  for (const control of controls) control.disabled = true;
  affiliateStatus.textContent = 'Registrando liquidación…';
  try {
    const evidence = attachment ? { name: attachment.name, file: await fileBase64(attachment) } : {};
    await request('affiliate_settlement', { document: { ...form, extraction_method: affiliateExtraction }, ...evidence });
    affiliateIntake.reset();
    clearAffiliateAttachment();
    period.elements.year.value = form.issue_date.slice(0, 4);
    period.elements.month.value = String(Number(form.issue_date.slice(5, 7)));
    await Promise.all([loadArchive(), loadJournal()]);
    affiliateStatus.textContent = 'Comisión registrada como ingreso. Revisión fiscal pendiente.';
  } catch (error) {
    affiliateStatus.textContent = error.message;
  } finally {
    for (const control of controls) control.disabled = false;
  }
});

const creatorPayment = byId('creator-payment');
const creatorDetails = byId('creator-payment-details');
const creatorResult = byId('creator-result');
const creatorPaymentStatus = byId('creator-payment-status');
const creatorLookup = byId('creator-lookup');
const creatorCode = creatorPayment.elements.code;
let linkedCreatorLoaded = false;
let initialPositionRestored = false;
const creatorDate = creatorPayment.elements.date;
const today = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/Costa_Rica' }).formatToParts(new Date());
const todayParts = Object.fromEntries(today.map(({ type, value }) => [type, value]));
creatorDate.max = [todayParts.year, todayParts.month, todayParts.day].join('-');

function closeCreatorDetails() {
  creatorDetails.hidden = true;
  creatorDetails.disabled = true;
  creatorPayment.elements.confirmed.checked = false;
}
creatorCode.addEventListener('input', () => {
  closeCreatorDetails();
  creatorResult.textContent = '';
  creatorPaymentStatus.textContent = '';
});
creatorLookup.addEventListener('click', async () => {
  const code = creatorCode.value.trim();
  if (!creatorCode.reportValidity()) return;
  closeCreatorDetails();
  creatorLookup.disabled = true;
  creatorResult.textContent = 'Consultando saldo…';
  creatorPaymentStatus.textContent = '';
  try {
    const { creator } = await request('creator_balance', { code });
    if (creatorCode.value.trim() !== code) return;
    const balance = new Intl.NumberFormat('es-CR', { style: 'currency', currency: creator.currency }).format(creator.available_cents / 100);
    creatorCode.value = creator.code;
    creatorResult.textContent = `${creator.name} · ${creator.code} · Disponible ${balance}`;
    creatorDetails.hidden = false;
    creatorDetails.disabled = false;
  } catch (error) {
    if (creatorCode.value.trim() === code) creatorResult.textContent = error.message;
  } finally {
    creatorLookup.disabled = false;
  }
});
creatorPayment.addEventListener('submit', async event => {
  event.preventDefault();
  if (creatorDetails.disabled) return;
  const form = Object.fromEntries(new FormData(creatorPayment));
  creatorDetails.disabled = creatorLookup.disabled = creatorCode.disabled = true;
  creatorPaymentStatus.textContent = 'Registrando pago…';
  try {
    const data = await request('creator_payment', form);
    creatorPayment.reset();
    closeCreatorDetails();
    creatorResult.textContent = '';
    period.elements.year.value = form.date.slice(0, 4);
    period.elements.month.value = String(Number(form.date.slice(5, 7)));
    await loadJournal();
    creatorPaymentStatus.textContent = data.duplicate ? 'Este pago ya estaba registrado.' :
      'Pago registrado en el historial. Revisa abajo la conciliación bancaria y el asiento contable.';
  } catch (error) {
    creatorDetails.disabled = false;
    creatorPaymentStatus.textContent = error.message;
  } finally {
    creatorLookup.disabled = creatorCode.disabled = false;
  }
});

const creatorJournalPanel=byId('creator-journal-panel');
const creatorJournalStatus=byId('creator-journal-status');
const creatorJournalList=byId('creator-journal-list');
const creatorJournalMore=byId('creator-journal-more');
let creatorJournalOffset=0;
const creatorJournalLabels={
 opening_pending:'La apertura contable aún no está aprobada.',sale_pending:'Falta contabilizar la venta de origen.',
 period_blocked:'El período está cerrado. Requiere revisión administrativa.',fx_pending:'Falta respaldo del tipo de cambio.',
 source_mismatch:'La venta no coincide con la comisión.',currency_review:'Moneda requiere revisión.',
 accounts_missing:'Faltan cuentas contables habilitadas.',refund_review:'Reembolso en revisión.',
 refund_evidence_pending:'Faltan movimientos de devolución y notas de crédito contabilizadas.',
 recovery_review:'Existe un pago o liquidación previa; requiere revisión de recuperación.',
 accrual_pending:'Falta el asiento de devengo.',bank_evidence_pending:'No se encontró el débito bancario importado con la referencia y fecha exactas.',
 bank_mismatch:'El movimiento bancario no coincide con el importe o tipo de cambio verificado.',
 allocation_review:'Requiere asignación de pago: no corresponde a un único devengo pagado íntegramente.',
 conflict:'Registro existente o referencia en conflicto.',missing:'No existe la comisión.',ineligible:'No corresponde a una comisión nueva conciliada.',
 invalid:'Revisa los datos requeridos.'
};
function creatorJournalAction(row,kind,canPost) {
 const box=makeNode('div');const message=makeNode('p');message.setAttribute('role','status');
 const name={accrual:'Verificar devengo',reversal:'Verificar reversión',bank_payment:'Verificar pago bancario'}[kind];
 const check=makeNode('button',name);check.type='button';
 const confirm=makeNode('button','Contabilizar asiento');confirm.type='button';confirm.hidden=true;
 let account,proof;
 if(kind==='bank_payment'){
   const label=makeNode('label','Alias de cuenta bancaria');account=makeNode('input');account.maxLength=40;account.placeholder='BANCO-1234';label.append(account);box.append(label);
   const evidence=makeNode('label','Respaldo del débito verificado (sin cargos incluidos)');proof=makeNode('input');proof.maxLength=500;evidence.append(proof);box.append(evidence);
   account.addEventListener('input',()=>{confirm.hidden=true;message.textContent='';});
 }
 const run=async post=>{
   const fields={kind,payment_id:row.payment_id,post};
   if(account){fields.recorded_id=row.recorded_candidate_id;fields.bank_account=account.value.trim().toUpperCase();fields.evidence=proof.value.trim();
     if(!/^[A-Z0-9-]{3,40}$/.test(fields.bank_account)||(post&&fields.evidence.length<5)){message.textContent='Indica un alias válido y el respaldo antes de contabilizar.';return;}}
   confirm.hidden=true;check.disabled=confirm.disabled=true;
   try{
     const {journal}=await request('creator_journal_action',fields);
     if(journal.status==='preview'){
       message.textContent=kind==='bank_payment'?'Debe 2110: '+journal.liability+' · Haber 1100: '+journal.cash+' · Diferencia cambiaria: '+journal.fx_difference+' '+journal.currency:
         journal.date+' · Debe '+journal.debit+' / Haber '+journal.credit+' · '+journal.amount+' '+journal.currency;
       confirm.hidden=!canPost;
     }else if(journal.status==='posted'){message.textContent='Asiento contabilizado: '+journal.id;await loadCreatorJournals();}
     else message.textContent=creatorJournalLabels[journal.status]||'Requiere revisión administrativa.';
   }catch(error){message.textContent=error.message;}finally{check.disabled=confirm.disabled=false;}
 };
 check.addEventListener('click',()=>run(false));confirm.addEventListener('click',()=>run(true));
 box.append(check,confirm,message);return box;
}
async function loadCreatorJournals(append=false){
 if(!creatorJournalPanel)return;
 creatorJournalStatus.textContent='Consultando comisiones…';
 if(!append)creatorJournalOffset=0;
 try{
   const data=await request('creator_journal_queue',{offset:creatorJournalOffset});
   if(!append)creatorJournalList.replaceChildren();
   for(const row of data.rows){
     const article=makeNode('article','','document');
     const heading=makeNode('h3',row.creator_code+' · USD '+(row.commission_cents/100).toFixed(2));
     const state=makeNode('p',row.capture_reference+' · '+(row.sale_date||'Venta pendiente')+' · '+(row.accrual_id?'Devengada':'Pendiente de devengo'));
     article.append(heading,state);
     if(row.accrual_id)article.append(makeNode('p','Devengo: '+row.accrual_id));
     if(row.reversal_id)article.append(makeNode('p','Reversión: '+row.reversal_id));
     if(row.bank_payment_entry_id)article.append(makeNode('p','Pago bancario: '+row.bank_payment_entry_id));
     if(!row.accrual_id)article.append(creatorJournalAction(row,'accrual',data.can_post));
     else if(row.settlement_review&&!row.reversal_id)article.append(creatorJournalAction(row,'reversal',data.can_post));
     else if(row.recorded_candidate_id&&!row.bank_payment_entry_id&&!row.reversal_id){
       article.append(makeNode('p','Pago registrado: '+row.recorded_reference+' · '+row.recorded_date),creatorJournalAction(row,'bank_payment',data.can_post));
     }
     creatorJournalList.append(article);
   }
   creatorJournalOffset+=data.rows.length;creatorJournalMore.hidden=!data.more;
   creatorJournalStatus.textContent=creatorJournalOffset?'Comisiones mostradas: '+creatorJournalOffset:'No hay comisiones conciliadas en QA.';
 }catch(error){creatorJournalStatus.textContent=error.message;}
}
creatorJournalPanel?.addEventListener('toggle',()=>{if(creatorJournalPanel.open)void loadCreatorJournals();});
byId('creator-journal-refresh')?.addEventListener('click',()=>loadCreatorJournals());
creatorJournalMore?.addEventListener('click',()=>loadCreatorJournals(true));

void loadArchive();

const configuration = byId('configuracion-contable');
const entitySelector = byId('configuration-entity');
const configurationStatus = byId('configuration-status');
const configurationContent = byId('configuration-content');
const refreshConfiguration = byId('configuration-refresh');
let configuredEntities = [];
let configurationLoaded = false;

function renderEntityEditor(entity) {
  const form = makeNode('form', '', 'filters');
  const label = makeNode('label', 'Nombre visible de la entidad');
  const input = document.createElement('input');
  input.value = entity.display_name;
  input.required = true;
  input.minLength = 2;
  input.maxLength = 100;
  const save = makeNode('button', 'Guardar nombre', 'g-button g-button--primary');
  save.type = 'submit';
  label.append(input);
  form.append(label, save);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    input.disabled = save.disabled = entitySelector.disabled = refreshConfiguration.disabled = true;
    configurationStatus.textContent = 'Guardando configuración…';
    let message;
    let refresh = false;
    try {
      const data = await request('configuration_rename', {
        entity_key: entity.entity_key, version: entity.config_version, display_name: input.value.trim()
      });
      refresh = true;
      message = data.changed ? 'Nombre actualizado.' : 'El nombre ya estaba actualizado.';
    } catch (error) {
      refresh = error.message === errorMessages.ENTITY_CONFIGURATION_CONFLICT;
      message = error.message;
    } finally {
      input.disabled = save.disabled = entitySelector.disabled = refreshConfiguration.disabled = false;
    }
    if (refresh) {
      const loaded = await loadConfiguration();
      if (!loaded) return;
    }
    configurationStatus.textContent = message;
  });
  return form;
}

function renderEntityHistory(entity) {
  const details = document.createElement('details');
  const entries = makeNode('ul');
  const status = makeNode('p');
  status.setAttribute('role','status');
  details.append(makeNode('summary', 'Historial de nombres'), status, entries);
  details.addEventListener('toggle', async () => {
    if (!details.open) return;
    status.textContent = 'Consultando historial…';
    try {
      const data = await request('configuration_history', { entity_key: entity.entity_key });
      const formatter = new Intl.DateTimeFormat('es-CR', {
        dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Costa_Rica'
      });
      entries.replaceChildren(...data.history.map(row => makeNode('li',
        formatter.format(new Date(row.changed_at)) + ' · ' + row.previous_name + ' → ' + row.display_name)));
      status.textContent = data.history.length ? '' : 'Sin cambios registrados.';
    } catch (error) {
      status.textContent = error.message;
    }
  });
  return details;
}

function renderEntityRules(entity) {
  const details = makeNode('details');
  const status = makeNode('p');
  status.setAttribute('role', 'status');
  const list = makeNode('div');
  const more = makeNode('button', 'Cargar más versiones');
  more.type = 'button';
  more.hidden = true;
  let offset = 0;
  let busy = false;
  let loaded = false;
  let mutating = false;

  function attachField(form, labelText, name, control) {
    const label = makeNode('label', labelText);
    control.name = name;
    label.append(control);
    form.append(label);
    return control;
  }

  function input(type, min, max) {
    const element = document.createElement(type === 'textarea' ? 'textarea' : 'input');
    if (type !== 'textarea') element.type = type;
    if (min) element.minLength = min;
    if (max) element.maxLength = max;
    element.required = true;
    return element;
  }

  async function submit(form, action, fixed = {}) {
    if (busy || mutating) return;
    mutating = true;
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    status.textContent = 'Guardando…';
    try {
      await request(action, { ...Object.fromEntries(new FormData(form)), ...fixed, entity_key: entity.entity_key });
      form.reset();
      if (await load(false)) status.textContent = action === 'rules_create' ? 'Borrador registrado.' : 'Revisión registrada.';
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
      mutating = false;
    }
  }

  function card(rule) {
    const article = makeNode('article', '', 'card');
    const kinds = { accounting: 'Contable', tax: 'Fiscal' };
    const states = { approved: 'Aprobada', rejected: 'Rechazada', draft: 'Borrador' };
    article.append(makeNode('h4', rule.title), makeNode('p',
      [kinds[rule.rule_kind], rule.country, rule.rule_key, 'Versión ' + rule.version, states[rule.status]].join(' · ')),
      makeNode('p', 'Vigencia desde ' + rule.effective_from), makeNode('p', rule.criterion));
    const source = makeNode('p', 'Fuente · ' + rule.source_reference);
    if (rule.source_url) {
      const url = URL.canParse(rule.source_url) && new URL(rule.source_url);
      if (url?.protocol === 'https:') {
        const link = makeNode('a', 'Abrir fuente');
        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        source.append(' — ', link);
      }
    }
    article.append(source);
    if (rule.review_note) article.append(makeNode('p', 'Motivo de revisión · ' + rule.review_note));
    if (entity.can_edit && rule.status === 'draft') {
      const form = makeNode('form', '', 'filters');
      const decision = document.createElement('select');
      decision.required = true;
      decision.append(new Option('Seleccionar decisión', ''), new Option('Aprobar', 'approved'), new Option('Rechazar', 'rejected'));
      attachField(form, 'Decisión', 'decision', decision);
      attachField(form, 'Motivo', 'note', input('text', 3, 500));
      const button = makeNode('button', 'Guardar revisión');
      button.type = 'submit';
      form.append(button);
      form.addEventListener('submit', event => {
        event.preventDefault();
        void submit(form, 'rules_review', { id: rule.id });
      });
      article.append(form);
    }
    return article;
  }

  async function load(append) {
    if (busy) return false;
    busy = more.disabled = true;
    status.textContent = 'Consultando reglas…';
    try {
      const data = await request('rules_list', { entity_key: entity.entity_key, offset: append ? offset : 0 });
      const cards = data.rules.map(card);
      if (append) list.append(...cards);
      else list.replaceChildren(...cards);
      offset = (append ? offset : 0) + cards.length;
      more.hidden = !data.more;
      status.textContent = offset ? '' : 'Aún no hay reglas registradas.';
      loaded = true;
      return true;
    } catch (error) {
      status.textContent = error.message;
      return false;
    } finally {
      busy = more.disabled = false;
    }
  }

  details.append(makeNode('summary', 'Reglas contables y fiscales'),
    makeNode('p', 'Registra las fuentes y revisa cada versión. Estas reglas están en preparación para el motor fiscal.'));
  if (entity.can_edit && entity.accounting_entity_jurisdictions.length) {
    const editor = makeNode('details');
    const form = makeNode('form', '', 'filters');
    const country = document.createElement('select');
    for (const row of entity.accounting_entity_jurisdictions) country.append(new Option(row.country, row.country));
    const kind = document.createElement('select');
    kind.append(new Option('Contable', 'accounting'), new Option('Fiscal', 'tax'));
    attachField(form, 'Jurisdicción', 'country', country);
    attachField(form, 'Tipo', 'rule_kind', kind);
    const key = attachField(form, 'Código de regla', 'rule_key', input('text', 2, 40));
    key.pattern = '[a-z][a-z0-9_\\-]{1,39}';
    key.placeholder = 'por ejemplo, iva-servicios';
    attachField(form, 'Título', 'title', input('text', 2, 120));
    attachField(form, 'Criterio', 'criterion', input('textarea', 5, 2000));
    attachField(form, 'Fuente de respaldo', 'source_reference', input('text', 3, 240));
    attachField(form, 'Enlace HTTPS de la fuente (opcional)', 'source_url', input('url', 0, 600)).required = false;
    attachField(form, 'Vigente desde', 'effective_from', input('date'));
    const save = makeNode('button', 'Guardar borrador', 'g-button g-button--primary');
    save.type = 'submit';
    form.append(save);
    form.addEventListener('submit', event => {
      event.preventDefault();
      void submit(form, 'rules_create');
    });
    editor.append(makeNode('summary', 'Registrar versión'), makeNode('p', 'Reutiliza el código de regla para registrar otra versión.'), form);
    details.append(editor);
  }
  if (entity.accounting_entity_jurisdictions.length) {
    const preview = makeNode('details');
    const form = makeNode('form', '', 'filters');
    const country = document.createElement('select');
    for (const row of entity.accounting_entity_jurisdictions) country.append(new Option(row.country, row.country));
    const kind = document.createElement('select');
    kind.append(new Option('Contable', 'accounting'), new Option('Fiscal', 'tax'));
    attachField(form, 'Jurisdicción de la operación', 'country', country);
    attachField(form, 'Tipo de regla', 'rule_kind', kind);
    const key = attachField(form, 'Código de regla', 'rule_key', input('text', 2, 40));
    key.pattern = '[a-z][a-z0-9_\\-]{1,39}';
    attachField(form, 'Fecha de la operación', 'operation_date', input('date'));
    const button = makeNode('button', 'Consultar versión aplicable', 'g-button g-button--primary');
    button.type = 'submit';
    form.append(button);
    const previewStatus = makeNode('p');
    previewStatus.setAttribute('role', 'status');
    const output = makeNode('div');
    const clear = () => { output.replaceChildren(); previewStatus.textContent = ''; };
    form.addEventListener('input', clear);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (button.disabled) return;
      const filters = Object.fromEntries(new FormData(form));
      const controls = Array.from(form.elements);
      for (const control of controls) control.disabled = true;
      clear();
      previewStatus.textContent = 'Consultando versión…';
      try {
        const { rule } = await request('rules_resolve', { ...filters, entity_key: entity.entity_key });
        previewStatus.textContent = rule
          ? 'Versión aplicable al ' + filters.operation_date + '.'
          : 'No hay una versión aprobada vigente para ese código, jurisdicción y fecha.';
        if (rule) output.append(card(rule));
      } catch (error) {
        previewStatus.textContent = error.message;
      } finally {
        for (const control of controls) control.disabled = false;
      }
    });
    preview.append(makeNode('summary', 'Simular vigencia por fecha'),
      makeNode('p', 'Consulta de solo lectura para una fecha de operación.'), form, previewStatus, output);
    details.append(preview);
  }
  details.append(status, list, more);
  details.addEventListener('toggle', () => { if (details.open && !loaded) void load(false); });
  more.addEventListener('click', () => { if (!mutating) void load(true); });
  return details;
}

function renderChartOfAccounts(entity) {
  const details = makeNode('details');
  const status = makeNode('p');
  status.setAttribute('role', 'status');
  const results = makeNode('div');
  const label = makeNode('label', 'Buscar cuenta por código o nombre');
  const search = document.createElement('input');
  search.type = 'search';
  label.hidden = true;
  label.append(search);
  const accountTypes = {
    asset: 'Activos', liability: 'Pasivos', equity: 'Patrimonio',
    income: 'Ingresos', cost: 'Costos directos', expense: 'Gastos operativos'
  };
  const normalize = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es');
  let accounts;
  let loading = false;

  function showMatches() {
    const term = normalize(search.value.trim());
    const matches = accounts.filter(row => row.postable && normalize(row.code + ' ' + row.name).includes(term));
    results.replaceChildren();
    status.textContent = matches.length
      ? matches.length + (matches.length === 1 ? ' cuenta' : ' cuentas')
      : 'No hay cuentas para mostrar.';
    for (const [type, title] of Object.entries(accountTypes)) {
      const rows = matches.filter(row => row.account_type === type);
      if (!rows.length) continue;
      const list = makeNode('ul');
      list.append(...rows.map(row => makeNode('li',
        row.code + ' · ' + row.name + ' · ' + (row.normal_side === 'debit' ? 'Deudora' : 'Acreedora'))));
      results.append(makeNode('h3', title), list);
    }
  }

  search.addEventListener('input', showMatches);
  details.addEventListener('toggle', async () => {
    if (!details.open || accounts || loading) return;
    loading = true;
    status.textContent = 'Consultando catálogo…';
    try {
      const data = await request('chart_list', { entity_key: entity.entity_key });
      accounts = data.accounts;
      label.hidden = false;
      showMatches();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      loading = false;
    }
  });
  details.append(makeNode('summary', 'Catálogo de cuentas'),
    makeNode('p', 'Catálogo inicial para revisar antes de registrar saldos de apertura.'), label, status, results);
  return details;
}

const openingStates = { draft: 'Borrador', approved: 'Aprobado para apertura', discarded: 'Descartado', posted: 'Contabilizado' };

function openingLines(lines) {
  const rows = makeNode('ul');
  rows.append(...lines.map(row => makeNode('li', row.code + ' · ' + row.name +
    ' · Debe ' + row.debit + ' · Haber ' + row.credit)));
  return rows;
}

function renderOpeningJournal(entity) {
  const panel = makeNode('details');
  const status = makeNode('p');
  status.setAttribute('role', 'status');
  const output = makeNode('div');
  const refresh = makeNode('button', 'Actualizar diario', 'g-button');
  refresh.type = 'button';

  async function load() {
    if (refresh.disabled) return;
    refresh.disabled = true;
    status.textContent = 'Consultando diario…';
    try {
      const { settings, entry } = await request('opening_journal', { entity_key: entity.entity_key });
      output.replaceChildren();
      if (settings) output.append(makeNode('p', 'Moneda funcional ' + settings.functional_currency +
        ' · Fecha de corte ' + settings.cutoff_date));
      if (entry) {
        const poster = [entry.poster?.first_name, entry.poster?.last_name].filter(Boolean).join(' ');
        output.append(makeNode('h4', 'Asiento de apertura del ' + entry.entry_date),
          makeNode('p', 'Debe ' + entry.total + ' ' + entry.currency + ' · Haber ' + entry.total + ' ' + entry.currency),
          makeNode('p', 'Referencia del asiento ' + entry.id),
          makeNode('p', 'Contabilizado el ' + new Intl.DateTimeFormat('es-CR', {
            dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Costa_Rica'
          }).format(new Date(entry.posted_at)) + (poster ? ' · ' + poster : '')),
          openingLines(entry.lines.map(row => ({ ...row, name: row.account?.name || 'Cuenta contable' }))));
      }
      status.textContent = entry ? '' : (settings ? 'Aún no hay un asiento de apertura.' : errorMessages.OPENING_CONFIGURATION_PENDING);
    } catch (error) {
      status.textContent = error.message;
    } finally {
      refresh.disabled = false;
    }
  }

  refresh.addEventListener('click', load);
  panel.addEventListener('toggle', () => { if (panel.open) void load(); });
  panel.append(makeNode('summary', 'Diario de partida doble'), refresh, status, output);
  return { panel, load };
}

function renderOpeningHistory(entity, journal) {
  const panel = makeNode('details');
  const message = makeNode('p');
  message.setAttribute('role', 'status');
  const items = makeNode('ul');
  const selected = makeNode('section');
  const refresh = makeNode('button', 'Actualizar lotes', 'g-button');
  const previous = makeNode('button', 'Anteriores', 'g-button');
  const next = makeNode('button', 'Siguientes', 'g-button');
  previous.hidden = next.hidden = true;
  let offset = 0;
  let selection = 0;

  async function load(target = 0) {
    if (refresh.disabled) return;
    refresh.disabled = previous.disabled = next.disabled = true;
    message.textContent = 'Cargando lotes…';
    try {
      const { batches, more } = await request('opening_list', { entity_key: entity.entity_key, offset: target });
      items.replaceChildren();
      for (const batch of batches) {
        const row = makeNode('li');
        const view = makeNode('button', 'Revisar lote del ' + batch.opening_date, 'g-button');
        view.addEventListener('click', () => show(batch.id));
        row.append(makeNode('p', batch.opening_date + ' · ' + openingStates[batch.status] + ' · ' +
          batch.total + ' ' + batch.currency), view);
        items.append(row);
      }
      offset = target;
      previous.hidden = !offset;
      next.hidden = !more;
      message.textContent = batches.length ? '' : 'Aún no hay lotes en esta página.';
    } catch (error) {
      message.textContent = error.message;
    } finally {
      refresh.disabled = previous.disabled = next.disabled = false;
    }
  }

  async function show(id) {
    const version = ++selection;
    const feedback = makeNode('p', 'Cargando detalle…');
    feedback.setAttribute('role', 'status');
    selected.replaceChildren(feedback);
    try {
      const { batch } = await request('opening_get', { entity_key: entity.entity_key, id });
      if (version !== selection) return;
      feedback.textContent = '';
      const close = makeNode('button', 'Cerrar detalle', 'g-button');
      close.addEventListener('click', () => { selection++; selected.replaceChildren(); });
      selected.append(makeNode('h4', 'Apertura del ' + batch.opening_date), close,
        makeNode('p', openingStates[batch.status] + ' · ' + batch.total + ' ' + batch.currency),
        openingLines(batch.lines));
      const dateTime = new Intl.DateTimeFormat('es-CR', {
        dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Costa_Rica'
      });
      for (const [label, date, person, note] of [
        ['Creación', batch.created_at, batch.creator, null],
        ['Aprobación', batch.approved_at, batch.approver, batch.approval_note],
        ['Descarte', batch.discarded_at, batch.discarder, batch.discard_note]
      ]) {
        if (!date) continue;
        const name = [person?.first_name, person?.last_name].filter(Boolean).join(' ');
        selected.append(makeNode('p', label + ' · ' + dateTime.format(new Date(date)) +
          (name ? ' · ' + name : '') + (note ? ' · ' + note : '')));
      }
      if (batch.status === 'posted') {
        const link = makeNode('button', 'Ver asiento en el diario', 'g-button');
        link.type = 'button';
        link.addEventListener('click', () => {
          if (journal.panel.open) void journal.load();
          else journal.panel.open = true;
          journal.panel.scrollIntoView({ block: 'start' });
        });
        selected.append(link);
        return;
      }
      if (!entity.can_edit || batch.status === 'discarded') return;
      let post;
      if (batch.status === 'approved') {
        const readiness = makeNode('p', 'Verificando requisitos para contabilizar…');
        readiness.setAttribute('role', 'status');
        selected.append(readiness);
        try {
          const { settings, entry } = await request('opening_journal', { entity_key: entity.entity_key });
          if (version !== selection) return;
          if (!settings) readiness.textContent = errorMessages.OPENING_CONFIGURATION_PENDING;
          else if (entry) readiness.textContent = errorMessages.OPENING_ALREADY_POSTED;
          else if (settings.cutoff_date !== batch.opening_date || settings.functional_currency !== batch.currency) {
            readiness.textContent = errorMessages.OPENING_CONFIGURATION_MISMATCH;
          } else {
            readiness.textContent = 'El lote coincide con la moneda funcional y la fecha de corte confirmadas.';
            post = makeNode('button', 'Contabilizar apertura', 'g-button g-button--primary');
            post.type = 'button';
            post.addEventListener('click', async () => {
              if (!window.confirm('¿Contabilizar este lote como asiento de apertura? Una vez contabilizado, el lote queda bloqueado.')) return;
              const controls = [...review.elements, post];
              for (const control of controls) control.disabled = true;
              try {
                await request('opening_post', { entity_key: entity.entity_key, id });
                if (journal.panel.open) void journal.load();
                await load(offset);
                if (version === selection) await show(id);
              } catch (error) {
                readiness.textContent = error.message;
              } finally {
                for (const control of controls) control.disabled = false;
              }
            });
            selected.append(post);
          }
        } catch (error) {
          readiness.textContent = error.message;
        }
      }
      const review = makeNode('form', '', 'filters');
      const label = makeNode('label', 'Motivo de la revisión');
      const note = document.createElement('textarea');
      note.required = true;
      note.minLength = 5;
      note.maxLength = 500;
      label.append(note);
      review.append(label);
      if (batch.status === 'draft') {
        const approve = makeNode('button', 'Aprobar lote', 'g-button g-button--primary');
        approve.type = 'submit';
        approve.value = 'approve';
        review.append(approve);
      }
      const discard = makeNode('button', 'Descartar lote', 'g-button');
      discard.type = 'submit';
      discard.value = 'discard';
      review.append(discard);
      const cancel = makeNode('button', 'Limpiar motivo', 'g-button');
      cancel.type = 'button';
      cancel.addEventListener('click', () => { review.reset(); note.focus(); });
      review.append(cancel);
      review.addEventListener('submit', async event => {
        event.preventDefault();
        const decision = event.submitter?.value;
        if (!['approve','discard'].includes(decision)) return;
        if (decision === 'discard' && !window.confirm('¿Descartar el lote? El historial se conserva y podrás cargar otro para la misma fecha.')) return;
        const fields = { entity_key: entity.entity_key, id, decision, expected: batch.status, note: note.value };
        const controls = post ? [...review.elements, post] : Array.from(review.elements);
        for (const control of controls) control.disabled = true;
        try {
          await request('opening_review', fields);
          await load(offset);
          if (version === selection) await show(id);
        } catch (error) {
          feedback.textContent = error.message;
        } finally {
          for (const control of controls) control.disabled = false;
        }
      });
      selected.append(review);
    } catch (error) {
      if (version === selection) feedback.textContent = error.message;
    }
  }

  refresh.addEventListener('click', () => {
    selection++;
    selected.replaceChildren();
    load();
  });
  previous.addEventListener('click', () => load(Math.max(0, offset - 20)));
  next.addEventListener('click', () => load(offset + 20));
  panel.append(makeNode('summary', 'Lotes e historial de apertura'), refresh, previous, next, message, items, selected);
  panel.addEventListener('toggle', () => { if (panel.open) load(); });
  return { panel, load };
}

function renderOpeningBalances(entity, journal) {
  const details = makeNode('details');
  const form = makeNode('form', '', 'filters');
  const status = makeNode('p');
  status.setAttribute('role', 'status');
  const output = makeNode('div');
  const history = renderOpeningHistory(entity, journal);

  function field(label, element) {
    const wrapper = makeNode('label', label);
    element.required = true;
    wrapper.append(element);
    form.append(wrapper);
  }

  const date = document.createElement('input');
  date.type = 'date';
  const currency = document.createElement('select');
  currency.append(new Option('Selecciona la moneda', ''));
  for (const { currency: code } of entity.accounting_entity_currencies) currency.append(new Option(code, code));
  const upload = document.createElement('input');
  upload.type = 'file';
  upload.accept = '.csv,text/csv';
  field('Fecha de apertura', date);
  field('Moneda del lote', currency);
  field('Archivo CSV', upload);
  const button = makeNode('button', 'Validar saldos', 'g-button g-button--primary');
  button.type = 'submit';
  form.append(button);

  function clear() {
    status.textContent = '';
    output.replaceChildren();
  }
  form.addEventListener('input', clear);
  form.addEventListener('change', clear);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    clear();
    const file = upload.files[0];
    if (!file || file.size > 65536) {
      status.textContent = 'Selecciona un CSV de hasta 64 KB.';
      return;
    }
    const fields = { entity_key: entity.entity_key, opening_date: date.value, currency: currency.value };
    const controls = Array.from(form.elements);
    for (const element of controls) element.disabled = true;
    status.textContent = 'Validando saldos…';
    try {
      const csv = await file.text();
      const { preview, currency: code, opening_date } = await request('opening_preview', { ...fields, csv });
      status.textContent = preview.balanced ? 'El lote cuadra y está listo para revisión.' : 'El lote requiere correcciones.';
      output.append(makeNode('h4', 'Resultados para ' + opening_date),
        makeNode('p', 'Debe: ' + preview.debit + ' ' + code + ' · Haber: ' + preview.credit + ' ' + code +
          ' · Diferencia: ' + preview.difference + ' ' + code));
      if (preview.issues.length) {
        const issues = makeNode('ul');
        issues.append(...preview.issues.map(issue => makeNode('li', 'Fila de datos ' + issue.line + '. ' + issue.message)));
        output.append(makeNode('h4', 'Filas por corregir'), issues);
      }
      if (preview.lines.length) {
        output.append(makeNode('h4', 'Cuentas reconocidas'), openingLines(preview.lines));
      }
      if (entity.can_edit && preview.balanced) {
        const save = makeNode('button', 'Guardar borrador', 'g-button g-button--primary');
        save.type = 'button';
        save.addEventListener('click', async () => {
          save.disabled = true;
          for (const element of controls) element.disabled = true;
          let saved = false;
          try {
            const { changed } = await request('opening_save', { ...fields, csv });
            saved = true;
            status.textContent = changed ? 'Borrador guardado.' : 'El lote ya está guardado.';
            if (history.panel.open) await history.load();
            else history.panel.open = true;
          } catch (error) {
            status.textContent = error.message;
          } finally {
            save.disabled = saved;
            for (const element of controls) element.disabled = false;
          }
        });
        output.append(save);
      }
    } catch (error) {
      status.textContent = error.message;
    } finally {
      for (const element of controls) element.disabled = false;
    }
  });

  const template = makeNode('a', 'Descargar ejemplo de CSV');
  template.download = 'ejemplo-saldos-apertura.csv';
  template.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent('codigo,debe,haber\r\n1100,100.00,\r\n3100,,100.00\r\n');
  details.append(makeNode('summary', 'Saldos de apertura'),
    makeNode('p', 'Usa importes expresados en una sola moneda. La selección se aplica solo a esta revisión. Puedes usar el archivo de ejemplo para probar. Guarda el lote validado como borrador para revisarlo. Contabiliza un lote aprobado cuando la moneda funcional y la fecha de corte estén confirmadas.'),
    template, form, status, output, history.panel);
  return details;
}

function reportTable(headers, rows, caption) {
  const region = makeNode('div');
  region.style.overflowX = 'auto';
  region.tabIndex = 0;
  region.setAttribute('role', 'region');
  region.setAttribute('aria-label', caption);
  const table = makeNode('table');
  table.style.width = '100%';
  const head = table.createTHead().insertRow();
  for (const title of headers) {
    const cell = makeNode('th', title);
    cell.scope = 'col';
    head.append(cell);
  }
  const body = table.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    for (const value of values) row.insertCell().append(value);
  }
  region.append(table);
  return region;
}

function reportMetrics(pairs, currency='') {
  const metrics=makeNode('dl','','payables-totals bc-report-metrics');
  for(const [label,value] of pairs){const item=makeNode('div');item.append(makeNode('dt',label),makeNode('dd',String(value)+(currency?' '+currency:'')));metrics.append(item);}
  return metrics;
}

function accountingSide(amount) {
  if (/^0(?:\.0+)?$/.test(amount)) return amount;
  return amount.startsWith('-') ? amount.slice(1) + ' acreedor' : amount + ' deudor';
}

const journalSourceLabels = {
  fx_year_end: 'Valoración cambiaria de cierre', fx_year_end_reversal: 'Reversión de valoración cambiaria',
  opening: 'Apertura', sale: 'Venta', fee: 'Tarifa de PayPal', refund: 'Devolución',
  affiliate: 'Liquidación de afiliados', expense: 'Gasto desde comprobante',
  creator_accrual: 'Devengo de comisión', creator_reversal: 'Reversión de comisión', creator_bank_payment: 'Pago bancario de comisión',
  tax_accrual: 'Liquidación tributaria', tax_payment: 'Pago de impuesto',
  historical: 'Asiento de importación histórica', expense_payment: 'Pago a proveedor', expense_reversal: 'Reversión de gasto o pago', paypal_departure: 'Retiro de PayPal', bank_credit: 'Abono bancario'
};

function journalTrace(row) {
  const details = makeNode('details');
  details.style.overflowWrap = 'anywhere';
  details.append(makeNode('summary', journalSourceLabels[row.source] || (row.opening ? 'Apertura' : 'Asiento')),
    makeNode('p', 'Asiento ' + row.id));
  if (row.source_reference) details.append(makeNode('p', 'Referencia ' + row.source_reference));
  if (row.source_description) details.append(makeNode('p', row.source_description));
  appendFxEvidence(details, row.fx);
  if (row.related_id) details.append(makeNode('p', 'Asiento relacionado ' + row.related_id));
  return details;
}

const payableDocumentErrors = {
  missing: 'Este comprobante de gasto todavía no está disponible.',
  conflict: 'Ya existe una asignación para este comprobante o cambió la información. Vuelve a abrir el detalle.',
  ineligible: 'El comprobante no corresponde a un saldo de apertura disponible en su moneda.',
  over_balance: 'El importe debe ser positivo y no superar el saldo de apertura disponible ni el importe del comprobante.',
  has_movements: 'La asignación tiene pagos o reversiones y requiere una corrección contable específica.'
};

function renderPayableDocument(id) {
  const panel = makeNode('details');
  const status = makeNode('p');
  status.setAttribute('role','status');
  const content = makeNode('div');
  let busy = false;

  async function load(message = '') {
    const { document: data } = await request('payable_document', { id });
    content.replaceChildren();
    if (data.status !== 'detail') {
      status.textContent = payableDocumentErrors[data.status];
      return;
    }
    status.textContent = message;
    content.append(makeNode('p', data.due_date ? 'Vencimiento confirmado · ' + data.due_date : 'Vencimiento pendiente de confirmar'));
    if (data.due_evidence) content.append(makeNode('p','Respaldo del vencimiento · ' + data.due_evidence,'hint'));
    if (data.can_edit) {
      editor('Vencimiento', 'Guardar vencimiento', 'due','Referencia o motivo del cambio',
        { name:'Fecha de vencimiento', type:'date', value:data.due_date || '', min:data.issue_date, max:'2199-12-31',
          required:!data.due_date, hint:data.due_date ? 'Para quitar la fecha, deja el campo vacío e indica el motivo.' : 'Registra la fecha indicada en el comprobante o acuerdo.' },
        control => ({ due_date:control.value || null, revision:data.revision }));
    }
    if (data.allocation_id) {
      content.append(makeNode('p', 'Saldo asignado al corte ' + data.opening_date + ' · ' + data.allocated + ' ' + data.currency),
        makeNode('p','Respaldo de la asignación · ' + data.allocation_evidence,'hint'),
        renderExpenseMovements(id,data.can_edit));
      if (data.can_edit && data.can_release) {
        editor('Corregir asignación', 'Retirar asignación', 'release','Motivo del retiro', null,
          () => ({ allocation:data.allocation_id }));
      } else if (data.can_edit) {
        content.append(makeNode('p','Esta asignación tiene movimientos y requiere una corrección contable para retirarla.','hint'));
      }
    } else if (data.eligible) {
      content.append(makeNode('p','Disponible en el saldo de apertura del ' + data.opening_date + ' · ' + data.available + ' ' + data.currency,'hint'));
      if (data.can_edit && Number(data.available)>0) {
        editor('Saldo de apertura', 'Asignar saldo', 'allocate','Respaldo del saldo al corte',
          { name:'Importe pendiente al corte en ' + data.currency, inputMode:'decimal', pattern:'[0-9]{1,13}([.,][0-9]{1,2})?',
            required:true, hint:'Usa el importe que seguía pendiente a la fecha de apertura.' },
          control => ({ amount:control.value.trim().replace(',','.') }));
      }
    }
  }

  function editor(title, buttonText, operation, evidenceLabel, attributes, fields) {
    const disclosure = makeNode('details');
    const form = makeNode('form','','filters');
    let input;
    if (attributes) {
      const { name,hint,...options } = attributes;
      const label = makeNode('label',name);
      input = Object.assign(document.createElement('input'),options);
      label.append(input);
      form.append(label);
      if (hint) disclosure.append(makeNode('summary',title),makeNode('p',hint,'hint'));
    } else disclosure.append(makeNode('summary',title));
    const label = makeNode('label',evidenceLabel);
    const evidence = Object.assign(document.createElement('input'),{ required:true,minLength:5,maxLength:500 });
    label.append(evidence);
    const submit = makeNode('button',buttonText,'g-button g-button--primary');
    submit.type = 'submit';
    const cancel = makeNode('button','Cancelar','g-button');
    cancel.type = 'button';
    cancel.addEventListener('click',() => {
      if (busy) return;
      form.reset();
      if (input) input.value = attributes.value || '';
      disclosure.open = false;
      disclosure.querySelector('summary').focus();
    });
    form.append(label,submit,cancel);
    form.addEventListener('submit',event => {
      event.preventDefault();
      if (busy) return;
      busy = true;
      submit.disabled = true;
      status.textContent = 'Guardando…';
      void (async () => {
        try {
          const { document: result } = await request('payable_document', {
            id,operation,evidence:evidence.value.trim(),...fields(input)
          });
          if (result.status === 'saved') await load('Cambio registrado.');
          else status.textContent = payableDocumentErrors[result.status];
        } catch (error) { status.textContent = error.message; }
        finally { submit.disabled = false; busy = false; }
      })();
    });
    disclosure.append(form);
    content.append(disclosure);
  }
  panel.addEventListener('toggle',async () => {
    if (!panel.open || busy) return;
    busy = true;
    status.textContent = 'Consultando comprobante…';
    try { await load(); }
    catch (error) { status.textContent = error.message; }
    finally { busy = false; }
  });
  panel.append(makeNode('summary','Vencimiento y saldo de apertura'),status,content);
  return panel;
}

function renderPayablesReport(entity) {
  const panel = makeNode('details');
  const form = makeNode('form', '', 'filters');
  const status = makeNode('p');
  status.setAttribute('role', 'status');
  const output = makeNode('div', '', 'payables-output');
  const pagination = makeNode('div', '', 'actions');
  function field(label, tag, options) {
    const group = makeNode('label', label);
    const control = Object.assign(document.createElement(tag), options);
    group.append(control);
    form.append(group);
    return control;
  }
  const date = field('Fecha de corte', 'input', { type: 'date', required: true, min: '1900-01-01',
    max: '2199-12-31', value: [todayParts.year,todayParts.month,todayParts.day].join('-') });
  const currency = field('Moneda', 'select', { required: true });
  currency.append(new Option('Selecciona una moneda', ''));
  for (const row of entity.accounting_entity_currencies) currency.append(new Option(row.currency, row.currency));
  currency.value=defaultReportCurrency(entity.accounting_entity_currencies);
  const supplier = field('Proveedor o identificación', 'input', { type: 'search', maxLength: 100 });
  const submit = makeNode('button', 'Consultar saldos', 'g-button g-button--primary');
  submit.type = 'submit';
  form.append(submit);
  let version = 0;

  function render(report, fields, offset) {
    const money = amount => amount + ' ' + fields.currency;
    output.replaceChildren();
    const totals = makeNode('dl', '', 'payables-totals');
    for (const [label, value] of [
      ['Saldo del filtro',report.total], ['0 a 30 días',report.aging.days_0_30],
      ['31 a 60 días',report.aging.days_31_60], ['61 a 90 días',report.aging.days_61_90],
      ['Más de 90 días',report.aging.days_over_90], ['Vencido al corte',report.overdue], ['Sin fecha de vencimiento',report.without_due_date]
    ]) {
      const item = makeNode('div');
      item.append(makeNode('dt', label), makeNode('dd', money(value)));
      totals.append(item);
    }
    const control = makeNode('details', '', 'payables-control');
    const matches = /^0(?:\.0+)?$/.test(report.difference);
    control.open = !matches;
    control.append(makeNode('summary', matches ? 'Control con el mayor · Cuadra' : 'Control con el mayor · Diferencia por revisar'),
      makeNode('p', 'Mayor de Proveedores (2100) ' + money(report.ledger) +
        ' · Auxiliar documentado ' + money(report.documented) + ' · Diferencia ' + money(report.difference)),
      makeNode('p', 'Este control incluye todos los proveedores. La diferencia puede incluir saldos de apertura y otros asientos sin vínculo con un comprobante.','hint'));
    output.append(makeNode('h3', 'Saldos al ' + fields.as_of),
      makeNode('p', report.count + ' comprobantes abiertos · ' + report.suppliers + ' proveedores'), totals, control);
    {
      output.append(reportTable(['Proveedor','Comprobante','Emisión','Días','Vencimiento','Importe base','Pago neto','Saldo del comprobante'],
        report.rows.map(row => {
          const name = makeNode('div');
          name.append(makeNode('strong', row.issuer));
          if (row.issuer_id) name.append(makeNode('div', row.issuer_id,'hint'));
          name.append(makeNode('div', 'Saldo del proveedor ' + money(row.supplier_balance),'hint'));
          const trace = makeNode('details');
          trace.append(makeNode('summary', row.reference || 'Ver asiento'),
            makeNode('p', (row.opening ? 'Asiento de apertura ' : 'Asiento original ') + row.entry_id));
          const history = renderExpenseMovements(row.document_id, false);
          history.querySelector('summary').textContent = 'Historial actual de pagos y reversiones';
          trace.append(history);
          const due = row.due_date ? row.due_date + (row.due_date < fields.as_of ? ' · Vencido' : '') : 'Por confirmar';
          return [name,trace,row.issue_date,String(row.age),due,money(row.amount),money(row.net_paid),money(row.outstanding)];
        }), 'Detalle de cuentas por pagar'));
    }
    if(!report.rows.length)output.append(makeNode('p', 'Sin comprobantes pendientes para los filtros indicados.','bc-report-empty'));
    output.append(reportExportButtons({title:'Cuentas por pagar',notes:['Entidad: '+entity.display_name,'Corte: '+fields.as_of,'Moneda: '+fields.currency,'Página '+(offset/50+1)+' de movimientos · Saldo del filtro: '+report.total],tables:[{title:'Comprobantes',headers:['Proveedor','Referencia','Fecha','Vencimiento','Importe','Pago neto','Saldo'],rows:report.rows.map(r=>[r.issuer,r.reference||r.entry_id,r.issue_date,r.due_date||'Por confirmar',... [r.amount,r.net_paid,r.outstanding].map(numericCell)])}]},'ITBMO-pagar-'+fields.as_of+'-p'+(offset/50+1)));
    pagination.replaceChildren();
    for (const [show, label, next] of [
      [offset>0,'Página anterior',offset-50], [offset+50<report.count && offset<100000,'Página siguiente',offset+50]
    ]) {
      if (!show) continue;
      const button = makeNode('button',label,'g-button');
      button.type = 'button';
      button.addEventListener('click', () => { void load(fields,next); });
      pagination.append(button);
    }
    if (report.rows.length && pagination.childElementCount) {
      pagination.prepend(makeNode('span', (offset+1) + '–' + (offset+report.rows.length) + ' de ' + report.count));
    }
  }

  async function load(fields, offset = 0) {
    const current = ++version;
    submit.disabled = true;
    for (const button of pagination.querySelectorAll('button')) button.disabled = true;
    status.textContent = 'Consultando cuentas por pagar…';
    try {
      const { report } = await request('payables_report', { ...fields, offset });
      if (current !== version) return;
      render(report, fields, offset);
      status.textContent = 'Consulta actualizada.';
    } catch (error) {
      if (current === version) status.textContent = error.message;
    } finally {
      if (current === version) {
        submit.disabled = false;
        for (const button of pagination.querySelectorAll('button')) button.disabled = false;
      }
    }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    void load({ entity_key: entity.entity_key, as_of: date.value, currency: currency.value, supplier: supplier.value.trim() });
  });
  form.addEventListener('input', () => {
    version++;
    submit.disabled = false;
    status.textContent = '';
    output.replaceChildren();
    pagination.replaceChildren();
  });
  panel.append(makeNode('summary','Cuentas por pagar por proveedor'),
    makeNode('p','Consulta el saldo pendiente a la fecha de corte. La antigüedad se cuenta desde la emisión del comprobante.','hint'),
    form,status,output,pagination);
  panel.open=true;panel.loadReport=loadOnce(()=>form.requestSubmit());return panel;
}

function renderReceivableItem(row, refreshReport) {
  const panel = makeNode('details');
  const status = makeNode('p');
  status.setAttribute('role','status');
  const content = makeNode('div');
  const formArea = makeNode('div');
  const source = {origin:row.entry_id,code:row.code};
  const messages = {
    missing:'La partida indicada ya no está disponible.',
    assignment_required:'Asigna primero el tercero.',
    assigned_conflict:'La partida ya tiene una asignación. Actualiza la consulta.',
    balance_review:'El cobro supera el saldo pendiente o el importe no es válido.',
    date_review:'Revisa la fecha de la partida y el orden de los cobros.',
    already_reversed:'Este cobro ya tiene reversión.',
    opening_pending:'Registra la apertura contable para continuar.',
    basis_mismatch:'Verifica el corte y la moneda funcional.',
    invalid_account:'Revisa el catálogo de cuentas.',
    unbalanced:'El asiento requiere revisión.',
    reference_conflict:'La referencia o el asiento ya se aplicó.',
    period_blocked:'El período está bloqueado.',
    unavailable:'El asiento debe corresponder a un ingreso bancario ya registrado contra esta cuenta por cobrar, en la misma moneda.',
    unassigned_credit:'Hay abonos ya contabilizados sin asignar. Vincúlalos antes de registrar otro cobro.'
  };
  let busy = false;

  function button(name, onClick) {
    const control = makeNode('button',name,'g-button');
    control.type='button';
    control.addEventListener('click',onClick);
    return control;
  }
  function describe(item) {
    status.textContent = item.status==='assigned' ? 'Tercero registrado.' :
      item.status==='posted' ? 'Movimiento aplicado · '+item.entry_id : messages[item.status] || 'Revisa el movimiento.';
  }
  async function read() {
    if (busy) return;
    busy=true;
    try {
      const {item,can_post} = await request('receivable_item',source);
      content.replaceChildren();
      if(item.status!=='detail') {describe(item);return;}
      content.append(makeNode('p',item.party ? item.party+' · '+item.reference : 'Partida sin tercero asignado.'),
        makeNode('p','Saldo actual '+item.balance+' '+item.currency+(item.due_on?' · Vencimiento '+item.due_on:'')));
      if (!item.party && can_post) content.append(button('Asignar tercero',()=>edit('assign',item)));
      if (item.party && can_post && Number(item.balance)>0) content.append(
        button('Registrar cobro bancario',()=>edit('collect',item)),
        button('Vincular cobro ya contabilizado',()=>edit('link',item)));
      for(const movement of item.history) {
        const detail=makeNode('details');
        detail.append(makeNode('summary',movement.date+' · '+(movement.reverses?'Reversión':'Cobro')+' · '+movement.amount+' '+item.currency),
          makeNode('p','Asiento '+movement.id+' · '+movement.reference),makeNode('p',movement.evidence));
        if(can_post && !movement.reversed_by && !movement.reverses) detail.append(button('Revertir cobro',()=>edit('reverse',item,movement)));
        content.append(detail);
      }
    } catch(error) {status.textContent=error.message;}
    finally {busy=false;}
  }
  function edit(operation,item,movement) {
    if (busy) return;
    const form=makeNode('form','','filters');
    const proposal=makeNode('div');
    function field(label,attrs={}) {
      const group=makeNode('label',label);
      const input=Object.assign(document.createElement('input'),{required:true,...attrs});
      group.append(input);form.append(group);return input;
    }
    const assign=operation==='assign', link=operation==='link';
    const today=[todayParts.year,todayParts.month,todayParts.day].join('-');
    const party=assign?field(row.code==='1210'?'Programa de afiliados':'Cliente',{maxLength:150,minLength:2}):null;
    const due=assign?field('Vencimiento',{type:'date',required:false}):null;
    const date=!assign&&!link?field('Fecha del movimiento',{type:'date',value:today,min:movement?.date||item.date,max:today}):null;
    const reference=!link?field(assign?'Referencia del documento':'Referencia bancaria',{maxLength:assign?100:80,minLength:3}):null;
    const evidence=field('Referencia del respaldo',{maxLength:500,minLength:5});
    const amount=operation==='collect'?field('Importe en '+item.currency,{value:item.balance,inputMode:'decimal',pattern:'[0-9]{1,13}([.,][0-9]{1,2})?'}):null;
    const target=link?field('ID del asiento bancario ya contabilizado',{minLength:36,maxLength:36}):null;
    const submit=makeNode('button',assign?'Guardar tercero':'Revisar movimiento','g-button');
    submit.type='submit';
    form.append(submit,button('Cancelar',()=>{if(!busy)formArea.replaceChildren();}));
    formArea.replaceChildren(form,proposal);
    form.addEventListener('input',()=>proposal.replaceChildren());
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(busy)return;
      proposal.replaceChildren();
      const data={...source,operation,reference:reference?.value.trim(),evidence:evidence.value.trim(),
        due:due?.value||undefined,party:party?.value.trim(),date:date?.value,
        amount:amount?.value.trim().replace(',','.'),target:target?.value.trim()||movement?.id};
      async function send(confirmed) {
        busy=true;
        const controls=[...form.elements,...proposal.querySelectorAll('button')];
        controls.forEach(control=>{control.disabled=true;});
        try {
          const {item:result}=await request('receivable_item',{...data,confirmed});
          if (result.status==='preview') {
            proposal.replaceChildren(openingLines(result.lines),makeNode('p','Saldo posterior '+result.remaining+' '+result.currency),
              button(link?'Confirmar vínculo':'Confirmar asiento',()=>{
                if(!busy && window.confirm(link?'¿Aplicar este asiento existente?':'¿Contabilizar el movimiento bancario respaldado?'))void send(true);
              }));
            return;
          }
          describe(result);
          if (result.status==='assigned' || result.status==='posted') {
            formArea.replaceChildren();
            await refreshReport();
          }
        } catch(error) {status.textContent=error.message;}
        finally {busy=false;controls.forEach(control=>{control.disabled=false;});}
      }
      await send(assign);
    });
  }
  panel.append(makeNode('summary',row.party ? 'Gestionar partida · '+row.party : 'Asignar o consultar tercero'),status,content,formArea);
  panel.addEventListener('toggle',()=>{if(panel.open)void read();});
  return panel;
}

function renderReceivablesReport(entity) {
  const panel = makeNode('details');
  const form = makeNode('form','','filters');
  const output = makeNode('div','','payables-output');
  const navigation = makeNode('div','','actions');
  const status = makeNode('p');
  status.setAttribute('role','status');
  function field(name, tag, props) {
    const label = makeNode('label',name);
    const control = Object.assign(document.createElement(tag),props);
    label.append(control);
    form.append(label);
    return control;
  }
  const date = field('Fecha de corte','input',{type:'date',required:true,min:'1900-01-01',max:'2199-12-31',
    value:[todayParts.year,todayParts.month,todayParts.day].join('-')});
  const currency = field('Moneda','select',{required:true});
  currency.append(new Option('Selecciona una moneda',''));
  for (const row of entity.accounting_entity_currencies) currency.append(new Option(row.currency,row.currency));
  currency.value=defaultReportCurrency(entity.accounting_entity_currencies);
  const code = field('Movimientos de la cuenta','select');
  code.append(new Option('Ambas cuentas',''),new Option('1200 · Clientes','1200'),new Option('1210 · Afiliados','1210'));
  const submit = makeNode('button','Consultar cuentas por cobrar','g-button g-button--primary');
  submit.type='submit';
  form.append(submit);

  let version=0;
  async function load(fields,offset=0) {
    const current=++version;
    submit.disabled=true;
    for(const button of navigation.querySelectorAll('button')) button.disabled=true;
    status.textContent='Consultando cuentas por cobrar…';
    try {
      const { report } = await request('receivables_report',{...fields,offset});
      if(current!==version) return;
      render(fields,report,offset);
      status.textContent='Consulta actualizada.';
    } catch(error) { if(current===version) status.textContent=error.message; }
    finally {
      if(current===version) {
        submit.disabled=false;
        for(const button of navigation.querySelectorAll('button')) button.disabled=false;
      }
    }
  }

  function render(fields,report,offset) {
    const money = amount => amount + ' ' + fields.currency;
    output.replaceChildren(makeNode('h3','Corte al '+fields.as_of),
      reportMetrics([['Saldo de ambas cuentas',report.total]],fields.currency));
    output.append(reportTable(['Cuenta','Saldo al corte','Auxiliar asignado','Diferencia por conciliar'],
      report.accounts.map(row => [row.code+' · '+row.name,money(row.balance),money(row.assigned),money(row.difference)]),
      'Saldos de cuentas por cobrar'));
    {
      const rows=report.rows.map(row=>{
        const trace=makeNode('details');
        trace.append(makeNode('summary',row.opening?'Asiento de apertura':'Ver asiento'),
          makeNode('p','Asiento '+row.entry_id),openingLines(row.lines));
        if (row.assignable) trace.append(renderReceivableItem(row,()=>load(fields,offset)));
        return [row.date,row.code,money(row.debit),money(row.credit),trace];
      });
      output.append(makeNode('h3','Movimientos contabilizados'),
        reportTable(['Fecha','Cuenta','Debe','Haber','Asiento'],rows,'Movimientos de cuentas por cobrar'));
    }
    if(!report.rows.length)output.append(makeNode('p','Sin movimientos contabilizados para el corte y los filtros indicados.','bc-report-empty'));
    output.append(reportExportButtons({title:'Cuentas por cobrar',notes:['Entidad: '+entity.display_name,'Corte: '+fields.as_of,'Moneda: '+fields.currency,'Página '+(offset/50+1)+' de movimientos'],tables:[{title:'Saldos',headers:['Cuenta','Nombre','Saldo','Auxiliar asignado','Diferencia'],rows:report.accounts.map(r=>[r.code,r.name,...[r.balance,r.assigned,r.difference].map(numericCell)])},{title:'Movimientos',headers:['Fecha','Cuenta','Debe','Haber','Asiento'],rows:report.rows.map(r=>[r.date,r.code,numericCell(r.debit),numericCell(r.credit),r.entry_id])}]},'ITBMO-cobrar-'+fields.as_of+'-p'+(offset/50+1)));
    navigation.replaceChildren();
    for (const [visible,label,page] of [
      [offset>0,'Página anterior',offset-50],[offset+50<report.count&&offset<100000,'Página siguiente',offset+50]
    ]) {
      if (!visible) continue;
      const button=makeNode('button',label,'g-button');
      button.type='button';
      button.addEventListener('click',()=>{void load(fields,page);});
      navigation.append(button);
    }
    if(report.rows.length) {
      navigation.prepend(makeNode('span',(offset+1)+'–'+(offset+report.rows.length)+' de '+report.count+' movimientos'));
    }
  }

  form.addEventListener('input',()=>{
    version++;
    submit.disabled=false;
    status.textContent='';
    output.replaceChildren();
    navigation.replaceChildren();
  });
  form.addEventListener('submit',event=>{
    event.preventDefault();
    void load({entity_key:entity.entity_key,as_of:date.value,currency:currency.value,code:code.value || null});
  });
  panel.append(makeNode('summary','Cuentas por cobrar al corte'),
    makeNode('p','Consulta los asientos registrados a clientes y afiliados. Las ventas y comisiones ya cobradas por PayPal se registran en Fondos en PayPal (1110).','hint'),
    form,status,output,navigation);
  panel.open=true;panel.loadReport=loadOnce(()=>form.requestSubmit());return panel;
}

const historicalIssues = {
  opening_pending: 'Primero contabiliza la apertura.',
  basis_mismatch: 'Verifica que la fecha sea posterior a la apertura y corresponda a su moneda.',
  invalid_account: 'Hay una cuenta repetida, inexistente o no habilitada para contabilizar.',
  unbalanced: 'El Debe y el Haber no coinciden o el total supera el límite por asiento.',
  reference_conflict: 'La referencia ya identifica un asiento con un origen o contenido distinto.',
  period_blocked: 'El asiento corresponde a un mes bloqueado.'
};

function renderHistoricalJournal(entity) {
  const panel = makeNode('details');
  const form = makeNode('form', '', 'filters');
  const status = makeNode('p');
  status.setAttribute('role','status');
  const output = makeNode('div');
  function field(name, attributes) {
    const label = makeNode('label',name);
    const input = Object.assign(document.createElement('input'),{ required:true,...attributes });
    label.append(input);
    form.append(label);
    return input;
  }
  const file = field('Archivo CSV del diario',{type:'file',accept:'.csv,text/csv'});
  const evidence = field('Referencia del respaldo de origen',{maxLength:500,minLength:5});
  const preview = makeNode('button','Revisar asientos','g-button g-button--primary');
  preview.type = 'submit';
  form.append(preview);
  const template = makeNode('a','Descargar encabezado CSV','admin-inline-link');
  template.href = 'data:text/csv;charset=utf-8,referencia%2Cfecha%2Cmoneda%2Ccuenta%2Cdebe%2Chaber%2Cconcepto%0A';
  template.download = 'formato-diario-itbmo.csv';
  let busy = false;

  async function run(message, action) {
    if (busy) return;
    busy = true;
    const controls = [...form.elements,...output.querySelectorAll('input,button')].filter(control=>!control.disabled);
    for (const element of controls) element.disabled=true;
    status.textContent=message;
    try { await action(); }
    catch(error) { status.textContent=error.message; }
    finally {
      for (const element of controls) element.disabled=false;
      busy=false;
    }
  }

  function show(batch, fields) {
    output.replaceChildren();
    if (!['preview','posted'].includes(batch.status)) {
      status.textContent=historicalIssues[batch.status]+(batch.reference ? ' Referencia '+batch.reference+'.' : '');
      return;
    }
    const names = { new:'Listo para contabilizar', existing:'Ya contabilizado', posted:'Contabilizado' };
    status.textContent=batch.status==='posted'?'Resultado de contabilización':'Revisión completada';
    output.append(reportTable(['Referencia','Fecha','Importe','Estado','Detalle'],
      batch.entries.map(row=>{
        const detail=makeNode('details');
        detail.append(makeNode('summary','Ver líneas'),makeNode('p',row.concept),
          reportTable(['Cuenta','Debe','Haber'],row.lines.map(line=>[line.code,line.debit,line.credit]),'Líneas de '+row.reference));
        if (row.entry_id) detail.append(makeNode('p','Asiento '+row.entry_id));
        return [row.reference,row.date,row.total+' '+row.currency,names[row.state],detail];
      }),'Detalle de asientos históricos'));
    if (batch.status==='posted' || !entity.can_edit || !batch.entries.some(row=>row.state==='new')) return;
    const confirmed = document.createElement('input');
    confirmed.type='checkbox';
    const label=makeNode('label','Confirmo que revisé las líneas y que estos movimientos todavía no se han registrado por otra vía.');
    label.prepend(confirmed);
    const save=makeNode('button','Contabilizar lote','g-button g-button--primary');
    save.type='button';
    save.disabled=true;
    confirmed.addEventListener('change',()=>{save.disabled=!confirmed.checked;});
    save.addEventListener('click',()=>{
      if (!confirmed.checked) return;
      void run('Contabilizando lote…',async()=>{
        const { batch:posted }=await request('historical_journal_post',{...fields,confirmed:true});
        show(posted,fields);
      });
    });
    output.append(label,save);
  }

  form.addEventListener('input',()=>{
    output.replaceChildren();
    status.textContent='';
  });
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const selected=file.files[0];
    if (!selected || selected.size>262144) {
      status.textContent='Selecciona un CSV de hasta 256 KiB.';
      return;
    }
    output.replaceChildren();
    void run('Validando archivo…',async()=>{
      const fields={entity_key:entity.entity_key,csv:await selected.text(),evidence:evidence.value.trim()};
      const { batch }=await request('historical_journal_preview',fields);
      show(batch,fields);
    });
  });
  panel.append(makeNode('summary','Importar asientos históricos'),
    makeNode('p','Usa asientos posteriores a la apertura, en su misma moneda. Repite la fecha, referencia y concepto en todas las líneas de cada asiento. Usa punto decimal.','hint'),
    template,form,status,output);
  return panel;
}

function convertCrcForDisplay(amount, rate) {
  const colones = /^(-?)(\d+)(?:\.(\d+))?$/.exec(amount);
  const exchange = /^(\d+)(?:\.(\d+))?$/.exec(rate);
  if (!colones || !exchange) throw new Error('Formato de importe o tipo de cambio no válido.');
  const [, sign, whole, decimals = ''] = colones;
  const [, rateWhole, rateDecimals = ''] = exchange;
  const divisor = BigInt(rateWhole + rateDecimals) * 10n ** BigInt(decimals.length);
  if (divisor === 0n) throw new Error('El tipo de cambio debe ser mayor que cero.');
  const scaled = BigInt(whole + decimals) * 10n ** BigInt(rateDecimals.length + 2);
  const cents = (scaled + divisor / 2n) / divisor;
  return (sign && cents !== 0n ? '-' : '') + (cents / 100n) + '.' +
    (cents % 100n).toString().padStart(2, '0');
}

function reportPanel(key){
  const el=makeNode('section','','bc-report-pane');el.id='report-'+key;el.dataset.reportView=key;el.setAttribute('role','tabpanel');el.setAttribute('aria-labelledby','report-tab-'+key);return el;
}
function wireTabs(container, select){
  const buttons=[...container.querySelectorAll('[role=tab]')];
  function activate(button,focus=false){for(const b of buttons){const active=b===button;b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1;}select(button);if(focus)button.focus();}
  for(const [i,b] of buttons.entries()){b.addEventListener('click',()=>activate(b));b.addEventListener('keydown',e=>{const index=e.key==='ArrowRight'?(i+1)%buttons.length:e.key==='ArrowLeft'?(i+buttons.length-1)%buttons.length:e.key==='Home'?0:e.key==='End'?buttons.length-1:null;if(index!==null){e.preventDefault();activate(buttons[index],true);}});}
  activate(buttons[0]);return id=>{const b=buttons.find(b=>b.id===id);if(b)activate(b);};
}
const reportLoaders=new Map();
function activateReportView(key){reportLoaders.get(key)?.();}
const selectReport=wireTabs(byId('report-tabs'),b=>{byId('reports-body').dataset.activeReport=b.dataset.reportTab;activateReportView(b.dataset.reportTab);});
function selectReportHash(){
  const key=({'#informes-diario':'diario','#informes-libros':'comprobacion','#informes-auxiliares':'cobrar','#informes-estados':'balance'})[location.hash]||(/^#report-(balance|resultados|patrimonio|fondos|comprobacion|mayor|diario|cobrar|pagar)$/.exec(location.hash)||[])[1];
  if(key)selectReport('report-tab-'+key);
}
window.addEventListener('hashchange',selectReportHash);selectReportHash();

function renderFinancialSummary(entity) {
  const panel = makeNode('details');
  const form = makeNode('form', '', 'filters');
  const output = makeNode('div');
  const status = makeNode('p');
  status.setAttribute('role', 'status');

  function field(name, tag, attributes) {
    const label = makeNode('label', name);
    const control = Object.assign(document.createElement(tag), { required: true }, attributes);
    label.append(control);
    form.append(label);
    return control;
  }
  const date = { type:'date', min:'1900-01-01', max:'2199-12-31' };
  const from = field('Desde','input',{...date,value:[todayParts.year,todayParts.month,'01'].join('-')});
  const to = field('Hasta','input',{...date,value:[todayParts.year,todayParts.month,todayParts.day].join('-')});
  const preset = field('Consulta rápida','select');
  preset.required=false;preset.append(new Option('Personalizado',''),new Option('Mes actual','month'),new Option('Año actual','year'));
  preset.addEventListener('change',()=>{if(preset.value){from.value=todayParts.year+'-'+(preset.value==='year'?'01':todayParts.month)+'-01';to.value=[todayParts.year,todayParts.month,todayParts.day].join('-');}});
  from.addEventListener('input',()=>{preset.value='';});to.addEventListener('input',()=>{preset.value='';});
  const currency = field('Moneda de los asientos','select');
  currency.append(new Option('Selecciona una moneda',''));
  const isCostaRica = entity.entity_key === 'itbmo-cr';
  for (const row of entity.accounting_entity_currencies) {
    const label = row.currency === 'USD' && isCostaRica ? 'USD · Solo asientos en USD' : row.currency;
    currency.append(new Option(label, row.currency));
  }
  const equivalentLabel = makeNode('label', 'Incluir equivalente de gestión en USD');
  const equivalent = Object.assign(document.createElement('input'), { type: 'checkbox' });
  equivalentLabel.prepend(equivalent);
  if (!isCostaRica && currency.options.length===2) currency.selectedIndex=1;
  if (isCostaRica) {
    if ([...currency.options].some(option => option.value === 'CRC')) currency.value = 'CRC';
    form.append(equivalentLabel);
  }
  equivalentLabel.hidden = currency.value !== 'CRC';
  const submit = makeNode('button','Consultar estados','g-button g-button--primary');
  submit.type = 'submit';
  form.append(submit);

  function render(report, fields, quote, fxNotice) {
    const names = { asset:'Activos', liability:'Pasivos', equity:'Patrimonio',
      income:'Ingresos netos', cost:'Costos directos', expense:'Gastos' };
    const { position,results,funds,equity_changes: equity } = report;
    const money = value => value+' '+fields.currency;
    const equivalentAmount = value => convertCrcForDisplay(value, quote.rate);
    const amountHeaders = quote ? ['Importe CRC', 'Equivalente USD'] : ['Importe'];
    const amounts = value => quote ? [money(value), equivalentAmount(value) + ' USD'] : [money(value)];
    const groups = [
      ['Estado de situación financiera (balance general)',[
        ['Activos',position.assets],['Pasivos',position.liabilities],['Patrimonio registrado',position.equity],
        ['Resultado acumulado en cuentas de ingresos y gastos',position.accumulated_result],['Diferencia del balance',position.difference]
      ],position.rows],
      ['Estado de resultados',[
        ['Ingresos netos',results.income],['Costos directos',results.costs],
        ['Gastos',results.expenses],['Resultado del período',results.net]
      ],results.rows],
      ['Movimiento de fondos',[
        ['Saldo antes del período',funds.initial],['Apertura contabilizada en el período',funds.opening],
        ['Entradas netas por asiento',funds.inflows],['Salidas netas por asiento',funds.outflows],
        ['Saldo al corte',funds.closing],['Diferencia del control de fondos',funds.difference]
      ],[]]
    ];

    if (equity) groups.splice(2,0,['Cambios en el patrimonio',[
      ['Patrimonio antes del período',equity.initial],['Apertura registrada en el período',equity.opening],
      ['Aportes netos',equity.contributed],['Retiros netos',equity.withdrawn],['Otros movimientos patrimoniales',equity.other],
      ['Resultado del período',equity.net],['Patrimonio al corte',equity.closing],['Diferencia de conciliación',equity.difference]
    ],equity.rows]);

    output.replaceChildren(makeNode('h3','Estados internos · '+fields.currency),
      makeNode('p','Período del '+fields.from+' al '+fields.to+'. La situación financiera se presenta al '+fields.to+'.'));
    if (fxNotice) output.append(makeNode('p', fxNotice, 'hint'));
    if (quote) output.append(makeNode('p', 'Referencia de gestión al ' + fields.to + ' · ' + quote.rate +
      ' CRC por USD · BCCR, revisión ' + quote.revision + ' · ' + quote.evidence +
      '. La misma tasa se aplica a cada saldo y resultado. El redondeo por renglón puede generar diferencias de centavos.', 'hint'));
    if (!report.opening_posted) output.append(makeNode('p','BORRADOR · La apertura contable aún está pendiente para esta moneda y corte. Los saldos no representan estados financieros completos.','hint'));
    if (!/^0(?:\.0+)?$/.test(position.other_net)) {
      output.append(makeNode('p','Hay saldo fuera de las clases del estado financiero · '+money(position.other_net),'hint'));
    }
    for (const [name,totals,rows] of groups) {
      const key= name.startsWith('Estado de situación')?'balance':name==='Estado de resultados'?'resultados':name==='Cambios en el patrimonio'?'patrimonio':'fondos';
      const section = reportPanel(key);
      const title=key==='fondos'?'Flujo de efectivo · control de fondos (parcial)':name;
      const notes=['Entidad: '+entity.display_name,'Período: '+fields.from+' al '+fields.to,'Moneda: '+fields.currency];
      if(!report.opening_posted)notes.push('BORRADOR · Apertura contable pendiente.');
      if(key==='fondos')notes.push('Control interno; falta clasificación de operación, inversión y financiación.');
      if(fxNotice)notes.push(fxNotice);
      if(quote)notes.push('Equivalente USD de gestión: '+quote.rate+' CRC por USD · BCCR, revisión '+quote.revision+' · '+quote.evidence);
      const numericAmounts=v=>quote?[numericCell(v),numericCell(equivalentAmount(v))]:[numericCell(v)];
      const tables=[{title:name,headers:['Concepto',...amountHeaders],rows:totals.map(([label,value])=>[label,...numericAmounts(value)])}];
      section.append(makeNode('h4',title),reportTable(['Concepto',...amountHeaders],totals.map(([label,value])=>[label,...amounts(value)]),name));
      if (rows.length) {
        const details = makeNode('details');
        details.append(makeNode('summary','Ver detalle por cuenta'),reportTable(['Cuenta','Grupo',...amountHeaders],
          rows.map(row=>[row.code+' · '+row.name,names[row.type],...amounts(row.amount)]),name+' por cuenta'));
        section.append(details);
        tables.push({title:'Detalle por cuenta',headers:['Código','Cuenta','Grupo',...amountHeaders],rows:rows.map(row=>[row.code,row.name,names[row.type],...numericAmounts(row.amount)])});
      }
      if (key==='fondos') section.append(makeNode('p',notes[notes.findIndex(n=>n.startsWith('Control interno'))],'hint'));
      section.append(reportExportButtons({title,notes,tables},'ITBMO-'+key+'-'+fields.currency+'-'+fields.to));
      output.append(section);
    }
    const all=makeNode('button','CSV consolidado de los estados','g-button');all.type='button';all.addEventListener('click',()=>{
      const tables=groups.map(([name,totals,rows])=>({title:name,headers:['Grupo','Código','Concepto','Importe '+fields.currency,...(quote?['Equivalente USD']:[])],rows:[...totals.map(([l,v])=>['Total','',l,numericCell(v),...(quote?[numericCell(equivalentAmount(v))]:[])]),...rows.map(r=>[names[r.type],r.code,r.name,numericCell(r.amount),...(quote?[numericCell(equivalentAmount(r.amount))]:[])])]}));
      const blob=makeCsv({title:'Estados consolidados',notes:['Entidad: '+entity.display_name,'Período: '+fields.from+' al '+fields.to,...(!report.opening_posted?['BORRADOR · Apertura pendiente']:[]),...(quote?['Referencia BCCR: '+quote.rate+' · '+quote.evidence]:[])],tables});const url=URL.createObjectURL(blob);const link=makeNode('a');link.href=url;link.download='ITBMO-estados-'+fields.currency+'-'+fields.to+'.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    });output.append(all);
    if(!equity) { const section=reportPanel('patrimonio');section.append(makeNode('p','Estado de cambios en el patrimonio no disponible para esta consulta.'));output.append(section); }

  }

  let version = 0;
  form.addEventListener('input',()=>{
    equivalentLabel.hidden = currency.value !== 'CRC';
    version++;
    submit.disabled = false;
    status.textContent = '';
    output.replaceChildren();
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const current = ++version;
    const fields = { entity_key:entity.entity_key, from:from.value, to:to.value, currency:currency.value };
    status.textContent = 'Consultando estados…';
    submit.disabled = true;
    output.replaceChildren();
    try {
      const includeUsd = isCostaRica && fields.currency === 'CRC' && equivalent.checked;
      const rates = includeUsd ? request('bccr_sale_rate', { date: fields.to }).catch(() => null) : null;
      const [{ report }, quoteResult] = await Promise.all([request('financial_summary', fields), rates]);
      if (current !== version) return;
      const quote = quoteResult?.rate?.rate ? quoteResult.rate : null;
      let fxNotice;
      if (includeUsd && !quote) {
        fxNotice = quoteResult ? 'Para ver el equivalente en USD, registra la tasa BCCR del ' + fields.to + ' en IVA y renta.'
          : 'No se pudo consultar la tasa BCCR. El estado en colones está disponible.';
      }
      render(report, fields, quote, fxNotice);
      status.textContent = 'Consulta actualizada.';
    } catch(error) { if (current===version) status.textContent=error.message; }
    finally { if (current===version) submit.disabled=false; }
  });
  panel.append(makeNode('summary','Estados financieros y movimiento de fondos'),form,status,output);
  panel.open = true;
  panel.loadReport = () => form.requestSubmit();
  return panel;
}

function renderOwnerTransfers() {
  const panel = makeNode('details');
  const status = makeNode('p');
  status.setAttribute('role','status');
  const editor = makeNode('div');
  const history = makeNode('div');
  const filter = makeNode('form','','filters');
  const historyStatus = makeNode('p');
  historyStatus.setAttribute('role','status');
  const since = control(filter,'Desde','input',{type:'date'});
  since.required = false;
  const refresh = makeNode('button','Consultar historial','g-button');
  refresh.type = 'submit';
  filter.append(refresh);
  const actions = makeNode('div','','filters');
  const messages = {
    ...fxPostingMessages,
    opening_pending:'Registra la apertura contable para continuar.',
    basis_mismatch:'Selecciona una fecha posterior al corte del libro en colones.',
    invalid_account:'Verifica que Bancos, Aportes y Retiros admitan movimientos.',
    reference_conflict:'La referencia ya se utilizó. Revisa el mayor o el historial.',
    period_blocked:'El período está bloqueado.',
    missing:'El asiento original no está disponible para reversión.',
    already_reversed:'El movimiento ya tiene una reversión.'
  };
  let busy = false;

  function control(form,label,tag,attrs = {}) {
    const group = makeNode('label',label);
    const input = Object.assign(document.createElement(tag),{required:true,...attrs});
    group.append(input);
    form.append(group);
    return input;
  }
  function button(label,handler) {
    const action = makeNode('button',label,'g-button');
    action.type = 'button';
    action.addEventListener('click',handler);
    return action;
  }
  async function load() {
    if (refresh.disabled) return;
    refresh.disabled = true;
    historyStatus.textContent = 'Consultando movimientos…';
    try {
      const {movement,can_post} = await request('owner_transfer',{since:since.value || undefined});
      actions.replaceChildren();
      history.replaceChildren();
      if (can_post) actions.append(button('Registrar aporte',()=>edit('contribution')),button('Registrar retiro',()=>edit('withdrawal')));
      historyStatus.textContent = movement.rows.length ? (movement.rows.length===100 ? 'Se muestran los 100 movimientos más recientes de la consulta.' : '') :
        'Sin movimientos en el intervalo consultado.';
      for (const row of movement.rows) {
        const label = row.direction === 'contribution' ? 'Aporte' : 'Retiro';
        const details = makeNode('details');
        details.append(makeNode('summary',row.date+' · '+(row.reverses_entry_id ? 'Reversión de '+label.toLowerCase() : label)+
          ' · '+row.original_amount+' '+row.original_currency),
          makeNode('p','Asiento '+row.entry_id+' · '+row.book+' CRC'),
          makeNode('p','Referencia '+row.reference+' · '+row.evidence));
        if (row.reversal_id || row.reverses_entry_id) details.append(makeNode('p','Asiento relacionado '+(row.reversal_id || row.reverses_entry_id)));
        if (can_post && !row.reversal_id && !row.reverses_entry_id) details.append(button('Revertir movimiento',()=>edit('reversal',row)));
        history.append(details);
      }
    } catch (error) { historyStatus.textContent=error.message; }
    finally { refresh.disabled=false; }
  }

  function edit(operation, original) {
    if (busy) return;
    const form = makeNode('form','','filters');
    const proposal = makeNode('div');
    const title = original ? 'Revertir '+original.reference : operation==='contribution' ? 'Registrar aporte' : 'Registrar retiro';
    const today = [todayParts.year,todayParts.month,todayParts.day].join('-');
    const date = control(form,'Fecha del movimiento','input',{type:'date',value:today,min:original?.date || '1900-01-01',max:today});
    const reference = control(form,'Referencia bancaria','input',{minLength:3,maxLength:80});
    const evidence = control(form,original ? 'Motivo y respaldo bancario de la reversión' : 'Referencia del respaldo bancario','input',{minLength:5,maxLength:500});
    const numeric = {inputMode:'decimal',pattern:'[0-9]{1,13}([.,][0-9]{1,2})?'};
    const currency = original ? null : control(form,'Moneda de la cuenta','select');
    if (currency) currency.append(new Option('CRC','CRC'),new Option('USD','USD'));
    const amount = currency ? control(form,'Importe del movimiento','input',numeric) : null;
    const book = operation==='withdrawal' ? control(form,'Valor en libros de los dólares retirados en CRC','input',numeric) : null;
    function showBook() {
      if (!book) return;
      book.disabled = currency.value!=='USD';
      book.parentElement.hidden = book.disabled;
    }
    showBook();
    const submit = makeNode('button','Revisar asiento','g-button');
    submit.type='submit';
    form.append(submit,button('Cancelar',()=>{
      if (busy) return;
      editor.replaceChildren();status.textContent='';
    }));
    editor.replaceChildren(makeNode('h4',title),form,proposal);
    status.textContent='';
    date.focus();
    form.addEventListener('input',()=>{showBook();proposal.replaceChildren();});
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if (busy) return;
      busy = true;
      proposal.replaceChildren();
      const base = {operation,date:date.value,reference:reference.value.trim(),evidence:evidence.value.trim()};
      const fields = {...base,...(original ? {target:original.entry_id} : {
        currency:currency.value,amount:amount.value.trim().replace(',','.'),book:book?.disabled ? undefined : book?.value.trim().replace(',','.')
      })};
      const controls = [...form.elements].filter(input=>!input.disabled);
      controls.forEach(input=>{input.disabled=true;});
      function display(movement) {
        status.textContent = movement.status==='posted' ? 'Movimiento contabilizado · '+movement.entry_id :
          messages[movement.status] || 'Revisa el movimiento antes de continuar.';
      }
      try {
        const {movement,can_post} = await request('owner_transfer',fields);
        if (movement.status !== 'preview') { display(movement); if(movement.status==='posted') await load(); return; }
        status.textContent='Asiento propuesto · '+movement.date+' · '+movement.book+' CRC';
        proposal.append(makeNode('p',movement.concept+' · '+movement.original_amount+' '+movement.original_currency),
          openingLines(movement.lines));
        appendFxEvidence(proposal,movement.fx);
        if (!can_post) return;
        const post = button('Contabilizar',async ()=>{
          if (busy || !window.confirm('¿Contabilizar el movimiento respaldado por el banco?')) return;
          busy=true;
          for(const input of [...controls,post]) input.disabled=true;
          try {
            const result = await request('owner_transfer',{...fields,confirmed:true,revision:movement.fx?.revision});
            display(result.movement);
            if (result.movement.status==='posted') { editor.replaceChildren(); await load(); }
          } catch (error) {status.textContent=error.message;}
          finally {busy=false;for(const input of [...controls,post]) input.disabled=false;showBook();}
        });
        proposal.append(post);
      } catch(error) {status.textContent=error.message;}
      finally {busy=false;controls.forEach(input=>{input.disabled=false;});showBook();}
    });
  }

  panel.addEventListener('toggle',()=>{if(panel.open) void load();});
  filter.addEventListener('submit',event=>{event.preventDefault();void load();});
  panel.append(makeNode('summary','Aportes y retiros del propietario'),
    makeNode('p','Registra transferencias bancarias del propietario que afectan el patrimonio de ITBMO.'),
    actions,status,editor,filter,historyStatus,history);
  return panel;
}

function renderFxYearEnd() {
  const panel = makeNode('details');
  const form = makeNode('form', '', 'filters');
  const status = makeNode('p');
  status.setAttribute('role','status');
  const output = makeNode('div');
  const messages = {
    ...fxPostingMessages,
    invalid: 'Verifica el 31 de diciembre de un ejercicio finalizado, los importes y el respaldo.',
    unchanged: 'El valor convertido coincide con el valor en libros.',
    opening_pending: 'La valoración requiere una apertura en colones anterior al cierre.',
    period_blocked: 'La valoración requiere diciembre y enero abiertos para poder registrar ambos asientos.',
    conflict: 'La cuenta ya tiene una valoración registrada para este ejercicio.',
    accounts_missing: 'Revisa las cuentas de valoración y diferencia cambiaria del catálogo.',
    fx_payment_changed: 'Cambió el saldo del mayor. Vuelve a conciliar el importe y revisa la propuesta.',
    fx_carrying_review: 'El componente en dólares no puede exceder el saldo de la cuenta en el mayor.'
  };
  function field(name, tag, attributes) {
    const label = makeNode('label', name);
    const element = Object.assign(document.createElement(tag), { required:true, ...attributes });
    label.append(element);
    form.append(label);
    return element;
  }
  const latestYear = Number(todayParts.year) - (todayParts.month === '12' && todayParts.day === '31' ? 0 : 1);
  const year = field('Ejercicio','input',{type:'number',min:1900,max:latestYear,value:latestYear,step:1});
  const account = field('Cuenta','select');
  account.append(new Option('Selecciona una cuenta',''), new Option('Bancos','1100'),
    new Option('PayPal','1110'),new Option('Proveedores por pagar','2100'));
  const money = {inputMode:'decimal',pattern:'[0-9]{1,13}([.,][0-9]{1,2})?'};
  const usd = field('Saldo conciliado en USD','input',money);
  const carrying = field('Valor en libros en CRC de ese saldo','input',money);
  const evidence = field('Referencia de la conciliación o del auxiliar','input',{minLength:5,maxLength:500});
  const submit = makeNode('button','Revisar valoración','g-button');
  submit.type = 'submit';
  form.append(submit);
  let generation = 0;
  let posting = false;
  function report(close) {
    status.textContent = close.status === 'posted' ? 'Valoración contabilizada.' :
      close.status === 'preview' ? 'Propuesta lista para revisar.' : messages[close.status];
    if (close.status === 'posted') {
      output.replaceChildren(makeNode('p','Asiento de cierre ' + close.entry_id),
        makeNode('p','Asiento de reversión ' + close.reversal_id));
    }
    if (close.status === 'fx_carrying_review') output.append(makeNode('p','Saldo del mayor ' + close.balance + ' CRC'));
  }
  form.addEventListener('input',()=>{
    generation++;
    submit.disabled = posting;
    status.textContent = '';
    output.replaceChildren();
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if (posting) return;
    const current = ++generation;
    const fields = {date:year.value + '-12-31',account:account.value,usd:usd.value.replace(',','.'),
      carrying:carrying.value.replace(',','.'),evidence:evidence.value.trim()};
    output.replaceChildren();
    status.textContent = 'Consultando valoración…';
    submit.disabled = true;
    try {
      const {closing,can_post} = await request('fx_year_end',fields);
      if (current !== generation) return;
      report(closing);
      if (closing.status !== 'preview') return;
      appendFxEvidence(output, closing.fx);
      output.append(makeNode('p','Valor de cierre ' + closing.crc_at_close + ' CRC · Reversión el ' + closing.reversal_date),
        openingLines(closing.lines));
      if (!can_post) return;
      const confirm = document.createElement('input');
      confirm.type = 'checkbox';
      const label = makeNode('label','Verifiqué el saldo conciliado, su valor en libros y los dos asientos.');
      label.prepend(confirm);
      const post = makeNode('button','Contabilizar valoración y reversión','g-button g-button--primary');
      post.type = 'button';
      post.disabled = true;
      confirm.addEventListener('change',()=>{ post.disabled = !confirm.checked; });
      post.addEventListener('click',async ()=>{
        if (posting || !confirm.checked || current !== generation) return;
        posting = true;
        const controls = [...form.elements,confirm,post];
        controls.forEach(control=>{control.disabled=true;});
        try {
          const result = await request('fx_year_end',{...fields,confirmed:true,revision:closing.fx.revision,balance:closing.balance});
          output.replaceChildren();
          report(result.closing);
        } catch(error) { status.textContent=error.message; }
        finally {
          posting = false;
          controls.forEach(control=>{control.disabled=false;});
          post.disabled = !confirm.checked;
        }
      });
      output.append(label,post);
    } catch(error) {
      if(current===generation) status.textContent=error.message;
    } finally {
      if(current===generation) submit.disabled=false;
    }
  });
  panel.append(makeNode('summary','Valoración anual de saldos en USD'),
    makeNode('p','Usa el saldo en USD del estado de cuenta o auxiliar y el valor de ese mismo saldo en el libro en colones. El ajuste se registra al 31 de diciembre y se revierte el 1 de enero.'),
    form,status,output);
  return panel;
}

function renderMonthCloseReview(fields) {
  const panel = makeNode('details');
  const status = makeNode('p');
  status.setAttribute('role', 'status');
  const results = makeNode('div');
  const refresh = makeNode('button', 'Actualizar controles', 'g-button');
  refresh.type = 'button';

  async function load() {
    if (refresh.disabled) return;
    refresh.disabled = true;
    status.textContent = 'Consultando controles…';
    results.replaceChildren();
    try {
      const { review } = await request('month_close_review', fields);
      if (review.status !== 'review') {
        status.textContent = 'Los controles no están disponibles para esta entidad.';
        return;
      }
      status.textContent = review.ready ? 'Controles consultados al día' : 'Hay controles pendientes';
      results.append(makeNode('p', review.opening_booked ? 'Apertura contabilizada' : 'Apertura pendiente'),
        makeNode('p', 'Comprobantes de gasto sin contabilizar · ' + review.expense_pending),
        makeNode('p', 'Asientos de banco sin vínculo · ' + review.bank_unlinked));
      if (!review.bank_accounts.length) results.append(makeNode('p', 'Sin extractos importados para este mes y moneda.'));
      for (const bank of review.bank_accounts) {
        results.append(makeNode('p', bank.account + (bank.ready ? ' · Conciliado' : ' · Requiere revisión') +
          ' · Diferencias ' + bank.differences + ' · Filas bancarias pendientes ' + bank.bank_pending +
          ' · Asientos pendientes ' + bank.ledger_pending +
          (bank.balance_difference == null ? '' : ' · Diferencia de saldos ' + bank.balance_difference)));
      }
    } catch (error) {
      status.textContent = error.message;
    } finally {
      refresh.disabled = false;
    }
  }
  refresh.addEventListener('click', load);
  panel.addEventListener('toggle', () => { if (panel.open) void load(); });
  panel.append(makeNode('summary', 'Controles previos al cierre'),
    makeNode('p', 'Consulta la apertura, los comprobantes pendientes y la conciliación. El bloqueo del período se gestiona en su propio control.'),
    status, results, refresh);
  return panel;
}

function renderAccountingReports(entity) {
  const panel = makeNode('details');
  const form = makeNode('form', '', 'filters');
  const month = document.createElement('input');
  month.type = 'month';
  month.min = '1900-01';
  month.max = '2199-12';
  month.required = true;
  month.placeholder = 'AAAA-MM';
  month.pattern = '[0-9]{4}-[0-9]{2}';
  month.value = todayParts.year + '-' + todayParts.month;
  const currency = document.createElement('select');
  currency.required = true;
  currency.append(new Option('Selecciona una moneda', ''));
  for (const row of entity.accounting_entity_currencies) currency.append(new Option(row.currency, row.currency));
  currency.value=defaultReportCurrency(entity.accounting_entity_currencies);
  const monthLabel = makeNode('label', 'Mes contable');
  monthLabel.append(month);
  const currencyLabel = makeNode('label', 'Moneda del reporte');
  currencyLabel.append(currency);
  const submit = makeNode('button', 'Consultar mes contable', 'g-button g-button--primary');
  submit.type = 'submit';
  form.append(monthLabel, currencyLabel, submit);
  const status = makeNode('p');
  status.setAttribute('role', 'status');
  const output = makeNode('div');
  let chart;
  let version = 0;

  function clear() {
    version++;
    output.replaceChildren();
    status.textContent = '';
  }
  form.addEventListener('change', clear);
  form.addEventListener('submit', event => { event.preventDefault(); void load(); });

  async function load() {
    clear();
    const current = version;
    const fields = { entity_key: entity.entity_key, month: month.value, currency: currency.value };
    status.textContent = 'Consultando período…';
    try {
      const [{ report }, accounts] = await Promise.all([
        request('period_report', fields),
        chart || request('chart_list', { entity_key: entity.entity_key }).then(result => result.accounts)
      ]);
      if (current !== version) return;
      chart = accounts;
      status.textContent = '';
      const trial=reportPanel('comprobacion');output.append(trial);
      const rows=completeAccountRows(accounts,report.rows);
      const notes=['Entidad: '+entity.display_name,'Mes: '+fields.month,'Moneda: '+fields.currency,
        'Saldos iniciales/finales con signo: positivo deudor, negativo acreedor.'];
      const summaryRows=[['Debe del mes',report.debit],['Haber del mes',report.credit],
        ['Saldos finales deudores',report.closing_debit],['Saldos finales acreedores',report.closing_credit]];
      const headers=['Cuenta','Saldo inicial','Debe','Haber','Saldo final'];
      const balanceRows=rows.map(row=>[row.code+' · '+row.name,accountingSide(row.initial),row.debit,row.credit,accountingSide(row.closing)]);
      const exportTable={title:'Saldos por cuenta',headers:['Código','Cuenta','Saldo inicial','Debe','Haber','Saldo final'],rows:rows.map(r=>[r.code,r.name,...[r.initial,r.debit,r.credit,r.closing].map(numericCell)])};
      trial.append(makeNode('h4','Balance de comprobación'),makeNode('p','Mes '+fields.month+' · '+fields.currency),
        reportMetrics(summaryRows,fields.currency),reportTable(headers,balanceRows,'Balance de comprobación por cuenta'));
      if (!report.rows.length) trial.append(makeNode('p','No hay saldos ni movimientos contabilizados para esta moneda y período. Se muestran las cuentas habilitadas sin saldos registrados.','bc-report-empty'));
      else if(rows.some(r=>!r.hasReportedBalance))trial.append(makeNode('p','Las cuentas sin movimientos ni saldo registrado se muestran en cero.','hint'));
      trial.append(reportExportButtons({title:'Balance de comprobación',notes,tables:[{title:'Totales',headers:['Concepto','Importe'],rows:summaryRows.map(([label,value])=>[label,numericCell(value)])},exportTable]},'ITBMO-comprobacion-'+fields.month+'-'+fields.currency));
      const controls=makeNode('details');controls.append(makeNode('summary','Estado del período y controles de cierre'));renderPeriod(report.history,fields,controls);
      if(fields.entity_key==='itbmo-cr')controls.append(renderMonthCloseReview(fields));trial.append(controls);
      renderGeneralLedger(fields, accounts, rows);
    } catch (error) {
      if (current === version) status.textContent = error.message;
    }
  }

  function renderPeriod(history, fields, target) {
    const last = history[0];
    const blocked = last?.blocked || false;
    target.append(makeNode('h4', blocked ? 'Período bloqueado' : 'Período abierto'));
    if (history.length) {
      const details = makeNode('details');
      const items = makeNode('ul');
      const date = new Intl.DateTimeFormat('es-CR', { dateStyle:'medium', timeStyle:'short', timeZone:'America/Costa_Rica' });
      for (const event of history) {
        const who = [event.first_name, event.last_name].filter(Boolean).join(' ');
        items.append(makeNode('li', (event.blocked ? 'Bloqueado' : 'Reabierto') + ' · ' +
          date.format(new Date(event.recorded_at)) + (who ? ' · ' + who : '') + ' · ' + event.reason));
      }
      details.append(makeNode('summary', 'Historial reciente del período'), items);
      target.append(details);
    }
    if (!entity.can_edit) return;
    const edit = makeNode('form', '', 'filters');
    const reasonLabel = makeNode('label', 'Motivo del cambio de período');
    const reason = document.createElement('textarea');
    reason.required = true;
    reason.minLength = 5;
    reason.maxLength = 500;
    reasonLabel.append(reason);
    const button = makeNode('button', blocked ? 'Reabrir período' : 'Bloquear período', 'g-button');
    button.type = 'submit';
    const feedback = makeNode('p');
    feedback.setAttribute('role', 'status');
    edit.append(reasonLabel, button);
    edit.addEventListener('submit', async event => {
      event.preventDefault();
      const question = blocked ? '¿Reabrir este mes para permitir nuevos asientos?' : '¿Bloquear este mes para impedir nuevos asientos?';
      if (!window.confirm(question)) return;
      const current = version;
      reason.disabled = button.disabled = true;
      try {
        await request('period_change', { entity_key: fields.entity_key, month: fields.month,
          blocked: !blocked, version: last?.version || 0, reason: reason.value });
        if (current === version) await load();
      } catch (error) {
        feedback.textContent = error.message;
      } finally {
        reason.disabled = button.disabled = false;
      }
    });
    target.append(edit, feedback);
  }

  function renderGeneralLedger(fields, accounts, trialRows) {
    const ledger = makeNode('form', '', 'filters');
    const selector = document.createElement('select');
    selector.required = false;
    selector.append(new Option('Todas las cuentas', ''));
    const active = new Set(trialRows.map(row => row.code));
    for (const account of accounts.filter(row => row.postable || active.has(row.code))) {
      selector.append(new Option(account.code + ' · ' + account.name, account.code));
    }
    for(const row of trialRows)if(![...selector.options].some(o=>o.value===row.code))selector.append(new Option(row.code+' · '+row.name,row.code));
    const label = makeNode('label', 'Cuenta del mayor');
    label.append(selector);
    const search = makeNode('button', 'Consultar movimientos', 'g-button');
    search.type = 'submit';
    ledger.append(label, search);
    const note = makeNode('p');
    note.setAttribute('role', 'status');
    const result = makeNode('div');
    let requestVersion = 0;
    const overview=makeNode('div');
    function renderOverview(){
      overview.replaceChildren(makeNode('p','Mes '+fields.month+' · '+fields.currency),
        reportMetrics([['Cuentas habilitadas o con saldo',trialRows.length],['Cuentas con saldo o movimientos',trialRows.filter(r=>[r.initial,r.debit,r.credit,r.closing].some(v=>!/^[-+]?0(?:\.0+)?$/.test(String(v)))).length]]));
      const visible=selector.value?trialRows.filter(row=>row.code===selector.value):trialRows;
      const rows=visible.map(row=>{
        const button=makeNode('button','Ver movimientos','g-button');button.type='button';
        button.setAttribute('aria-label','Ver movimientos de '+row.code+' · '+row.name);
        button.addEventListener('click',()=>{selector.value=row.code;renderOverview();void loadPage(0);});
        return [row.code+' · '+row.name,accountingSide(row.initial),row.debit,row.credit,accountingSide(row.closing),button];
      });
      overview.append(reportTable(['Cuenta','Saldo inicial','Debe','Haber','Saldo final','Detalle'],rows,'Libro mayor por cuenta'));
      if(!visible.length)overview.append(makeNode('p','No hay cuentas para los filtros indicados.','bc-report-empty'));
      else if(visible.every(r=>!r.hasReportedBalance))overview.append(makeNode('p','No hay saldos o movimientos registrados en estas cuentas para el período seleccionado.','bc-report-empty'));
      const notes=['Entidad: '+entity.display_name,'Mes: '+fields.month,'Moneda: '+fields.currency,
        'Resumen por cuenta. Saldos positivos deudores, negativos acreedores. Los movimientos del mayor se exportan por cuenta y página.'];
      overview.append(reportExportButtons({title:'Libro mayor · '+(selector.value||'Todas las cuentas'),notes,tables:[{title:'Saldos y movimientos por cuenta',headers:['Código','Cuenta','Saldo inicial','Debe','Haber','Saldo final'],rows:visible.map(r=>[r.code,r.name,...[r.initial,r.debit,r.credit,r.closing].map(numericCell)])}]},'ITBMO-mayor-resumen-'+(selector.value||'todas')+'-'+fields.month));
    }
    function loadSelection(){
      requestVersion++;note.textContent='';result.replaceChildren();renderOverview();
      if(selector.value)void loadPage(0);
    }
    selector.addEventListener('change',loadSelection);
    ledger.addEventListener('submit',event=>{event.preventDefault();loadSelection();});
    renderOverview();

    async function loadPage(offset) {
      const current = ++requestVersion;
      note.textContent = 'Consultando cuenta…';
      result.replaceChildren();
      try {
        const { report } = await request('period_report', { ...fields, code: selector.value, offset });
        if (current !== requestVersion) return;
        note.textContent = '';
        result.append(makeNode('p', 'Saldo inicial ' + accountingSide(report.initial) + ' · Saldo final ' +
          accountingSide(report.closing) + ' · ' + fields.currency));
        if (report.rows.length) {
          result.append(reportTable(['Fecha','Asiento','Debe','Haber','Saldo'],
            report.rows.map(row => [row.date, journalTrace(row),
              row.debit,row.credit,accountingSide(row.balance)]), 'Mayor general de la cuenta'));
        } else result.append(makeNode('p', 'Esta cuenta no tiene asientos en el mes seleccionado.'));
        const exportRows=report.rows.map(r=>[r.date,r.id||'',numericCell(r.debit),numericCell(r.credit),numericCell(r.balance)]);
        result.append(reportExportButtons({title:'Libro mayor · '+selector.value,notes:['Entidad: '+entity.display_name,'Mes: '+fields.month,'Moneda: '+fields.currency,'Página '+(offset/50+1),'Saldo inicial: '+report.initial+' · Saldo final: '+report.closing],tables:[{title:'Movimientos de la cuenta',headers:['Fecha','Asiento','Debe','Haber','Saldo'],rows:exportRows}]},'ITBMO-mayor-'+selector.value+'-'+fields.month+'-p'+(offset/50+1)));
        for (const [show, text, target] of [[offset>0,'Movimientos anteriores',offset-50],
          [report.more,'Movimientos siguientes',offset+50]]) {
          if (!show) continue;
          const button = makeNode('button', text, 'g-button');
          button.type = 'button';
          button.addEventListener('click', () => loadPage(target));
          result.append(button);
        }
      } catch (error) {
        if (current === requestVersion) note.textContent = error.message;
      }
    }
    const mayor=reportPanel('mayor');mayor.append(makeNode('h4','Libro mayor general'),makeNode('p','Todas las cuentas del período. Selecciona una cuenta para consultar los asientos y el saldo acumulado.'),ledger,overview,note,result);output.append(mayor);
  }

  panel.append(makeNode('summary', 'Períodos y libros contables'),
    makeNode('p', 'Consulta los saldos y movimientos del diario por mes y moneda.'), form, status, output);
  panel.open = true;
  panel.loadReport = () => form.requestSubmit();
  return panel;
}

const affiliateJournalMessages = {
  document_missing: 'Registra la liquidación pagada con este ID de PayPal y completa el ingreso antes de cotejar.',
  movement_missing: 'El ID no figura en la actividad importada. Revisa el ID o importa el CSV de PayPal.',
  ineligible: 'Este movimiento no corresponde a los tipos de cobro admitidos o coincide con una venta del checkout.',
  mismatch: 'Revisa que coincidan fecha, moneda y bruto, y que bruto, tarifa y neto cuadren con dos decimales.',
  accounts_missing: 'Alguna de las cuentas de registro ya no admite asientos. Revisa el catálogo.',
  opening_pending: 'El cotejo está disponible. La contabilización se habilita cuando la entidad tenga su asiento de apertura.',
  outside_opening: 'La contabilización exige la moneda funcional y una fecha posterior al corte de apertura.',
  period_blocked: 'El mes del cobro está bloqueado.',
  conflict: 'La liquidación o el movimiento está vinculado a otro asiento. Revisa las referencias.'
};

function renderAffiliateJournal(entity) {
  const panel = makeNode('details');
  const form = makeNode('form', '', 'filters');
  const label = makeNode('label', 'ID de PayPal para cotejar');
  const reference = document.createElement('input');
  reference.required = true;
  reference.maxLength = 64;
  reference.pattern = '[A-Za-z0-9\\-]{1,64}';
  reference.autocomplete = 'off';
  reference.spellcheck = false;
  label.append(reference);
  const check = makeNode('button', 'Cotejar liquidación', 'g-button g-button--primary');
  check.type = 'submit';
  form.append(label, check);
  const status = makeNode('p');
  status.setAttribute('role', 'status');
  const result = makeNode('div');

  function render(settlement, fields) {
    result.replaceChildren();
    if (settlement.status === 'posted') {
      status.textContent = 'Liquidación contabilizada.';
      result.append(makeNode('p', 'Referencia del asiento ' + settlement.id),
        makeNode('p', 'Puedes ubicar el asiento en Períodos y libros contables, cuenta 4200.'));
      return;
    }
    if (settlement.status !== 'preview') {
      status.textContent = affiliateJournalMessages[settlement.status];
      return;
    }
    status.textContent = 'Liquidación y movimiento de PayPal cotejados.';
    result.append(makeNode('h4', 'Asiento propuesto'),
      makeNode('p', settlement.issuer + ' · Liquidación ' + settlement.document +
        ' · ' + settlement.date + ' · ' + settlement.currency),
      openingLines(settlement.lines));
    if (settlement.posting_status !== 'ready') {
      result.append(makeNode('p', affiliateJournalMessages[settlement.posting_status]));
      return;
    }
    if (!entity.can_edit) return;
    const confirmForm = makeNode('form', '', 'filters');
    const evidenceLabel = makeNode('label', 'Referencia o nota de respaldo verificado');
    const evidence = document.createElement('textarea');
    evidence.required = true;
    evidence.minLength = 5;
    evidence.maxLength = 500;
    evidenceLabel.append(evidence);
    const button = makeNode('button', 'Contabilizar liquidación', 'g-button g-button--primary');
    button.type = 'submit';
    confirmForm.append(evidenceLabel, button);
    confirmForm.addEventListener('submit', async event => {
      event.preventDefault();
      if (!window.confirm('¿Confirmas que verificaste el respaldo del afiliado y autorizas registrar este asiento?')) return;
      reference.disabled = check.disabled = evidence.disabled = button.disabled = true;
      try {
        const data = await request('affiliate_journal_post', { ...fields, evidence: evidence.value });
        render(data.settlement, fields);
      } catch (error) {
        status.textContent = error.message;
      } finally {
        reference.disabled = check.disabled = evidence.disabled = button.disabled = false;
      }
    });
    result.append(confirmForm);
  }

  reference.addEventListener('input', () => {
    status.textContent = '';
    result.replaceChildren();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const fields = { entity_key: entity.entity_key, reference: reference.value.trim() };
    reference.disabled = check.disabled = true;
    result.replaceChildren();
    status.textContent = 'Cotejando liquidación…';
    try {
      const data = await request('affiliate_journal_preview', fields);
      render(data.settlement, fields);
    } catch (error) {
      status.textContent = error.message;
    } finally {
      reference.disabled = check.disabled = false;
    }
  });
  panel.append(makeNode('summary', 'Conciliar comisiones de afiliados en PayPal'),
    makeNode('p', 'Registra la liquidación pagada con el ID de PayPal e importa el CSV de actividad para cotejarlos.'), form, status, result);
  return panel;
}

const paypalBankMessages = {
  movement_missing: 'Importa el retiro desde la actividad de PayPal Sandbox.',
  transfer_mismatch: 'Verifica que sea un retiro bancario y que cuadren los importes de PayPal y del banco.',
  opening_pending: 'La contabilización espera el asiento de apertura de la entidad.',
  transfer_basis: 'El abono debe estar en la moneda funcional y el retiro debe ser posterior al corte.',
  fx_month: 'Una transferencia con cambio de moneda entre meses requiere revisar la revaluación de cierre.',
  fx_evidence: 'Ingresa el valor contable del retiro y su respaldo en moneda funcional.',
  conflict: 'Esta referencia bancaria ya está conciliada para la cuenta indicada.',
  accounts_missing: 'Alguna cuenta del asiento ya no admite registros. Revisa el catálogo.',
  period_blocked: 'El período del retiro o del abono está bloqueado.'
};

function renderPayPalBank(entity) {
  const panel = makeNode('details');
  const status = makeNode('p');
  status.setAttribute('role', 'status');
  const history = makeNode('div');
  const report = makeNode('div');
  const form = makeNode('form', '', 'filters');
  let busy = false;

  function control(target, labelText, attributes = {}) {
    const label = makeNode('label', labelText);
    const input = document.createElement('input');
    Object.assign(input, { required: true, ...attributes });
    label.append(input);
    target.append(label);
    return input;
  }

  const reference = control(form, 'ID del retiro de PayPal', { maxLength: 64, pattern: '[A-Za-z0-9\\-]{1,64}' });
  const lookup = makeNode('button', 'Cotejar retiro', 'g-button g-button--primary');
  lookup.type = 'submit';
  const refresh = makeNode('button', 'Actualizar retiros conciliados', 'g-button');
  refresh.type = 'button';
  form.append(lookup);
  reference.addEventListener('input', () => report.replaceChildren());
  form.addEventListener('submit', event => {
    event.preventDefault();
    report.replaceChildren();
    const fields = { reference: reference.value.trim() };
    void load(fields, result => show(result, fields));
  });

  const requestTransfer = (fields, posting = false) => request(posting ? 'paypal_bank_post' : 'paypal_bank_preview',
    { entity_key: entity.entity_key, ...fields });

  async function load(fields, render, posting = false) {
    if (busy) return;
    const controls = [reference, lookup, refresh, ...report.querySelectorAll('input,button')].filter(item => !item.disabled);
    busy = true;
    for (const item of controls) item.disabled = true;
    status.textContent = posting ? 'Contabilizando transferencia…' : 'Consultando transferencia…';
    try {
      const { transfer, can_post } = await requestTransfer(fields, posting);
      status.textContent = '';
      await render(transfer, can_post);
    } catch (error) {
      status.textContent = error.message;
    } finally {
      for (const item of controls) item.disabled = false;
      busy = false;
    }
  }

  function showHistory(data) {
    history.replaceChildren(makeNode('h4', 'Retiros conciliados recientemente'));
    if (!data.rows.length) history.append(makeNode('p', 'Sin retiros conciliados.'));
    for (const row of data.rows) {
      const item = makeNode('details');
      item.append(makeNode('summary', row.bank_date + ' · ' + row.bank_amount + ' ' + row.currency + ' · ' + row.bank_reference),
        makeNode('p', 'Retiro ' + row.paypal_reference + ' del ' + row.paypal_date + ' · ' + row.source_gross + ' ' + row.source_currency),
        makeNode('p', 'Cuenta bancaria ' + row.bank_account + ' · Diferencia ' + row.difference + ' ' + row.currency),
        makeNode('p', 'Asiento de salida ' + row.departure_id), makeNode('p', 'Asiento del abono ' + row.deposit_id));
      history.append(item);
    }
  }

  function show(result, fields, target = report) {
    if (result.status === 'posted') {
      target.append(makeNode('h4', 'Transferencia contabilizada'),
        makeNode('p', 'Asiento de salida ' + result.departure_id), makeNode('p', 'Asiento del abono ' + result.deposit_id));
      if (result.bank_reference) {
        target.append(makeNode('p', 'Cuenta ' + result.bank_account + ' · Referencia bancaria ' + result.bank_reference),
          makeNode('p', 'Respaldo bancario ' + result.bank_evidence));
        if (result.source_evidence) target.append(makeNode('p', 'Respaldo del valor contable ' + result.source_evidence));
      }
    } else if (result.status === 'transfer_evidence_needed') {
      target.append(makeNode('h4', 'Retiro localizado'),
        makeNode('p', result.date + ' · Importe ' + result.gross + ' · Cargo ' + result.fee +
          ' · Salida total ' + result.net + ' ' + result.currency));
      if (result.posting_status !== 'ready') target.append(makeNode('p', paypalBankMessages[result.posting_status]));
      else renderEvidence(result, fields);
    } else target.append(makeNode('p', paypalBankMessages[result.status]));
  }

  function renderEvidence(info, fields) {
    const source = makeNode('form', '', 'filters');
    const isFx = info.currency !== info.functional_currency;
    const money = { inputMode: 'decimal', pattern: '[0-9]{1,13}([.][0-9]{1,2})?' };
    const date = control(source, 'Fecha del abono bancario', { type: 'date', min: info.date });
    const currency = control(source, 'Moneda del abono bancario', { value: info.functional_currency, maxLength: 3, pattern: '[A-Za-z]{3}' });
    const amount = control(source, 'Importe abonado por el banco', money);
    const account = control(source, 'Alias de cuenta bancaria', { maxLength: 40, placeholder: 'BANCO-1234' });
    const bankRef = control(source, 'Referencia bancaria', { maxLength: 80 });
    const proof = control(source, 'Referencia de respaldo bancario', { minLength: 5, maxLength: 500 });
    let book;
    let bookProof;
    if (isFx) source.append(makeNode('p', 'Usa el abono antes de cargos bancarios registrados por separado.'));
    if (isFx) {
      book = control(source, 'Valor contable retirado incluido el cargo, en ' + info.functional_currency, money);
      bookProof = control(source, 'Respaldo del valor contable antes del retiro', { minLength: 5, maxLength: 500 });
    }
    const confirmed = control(source, 'Verifiqué el abono, la titularidad de la cuenta y sus respaldos.', { type: 'checkbox' });
    const submit = makeNode('button', 'Revisar asientos de la transferencia', 'g-button');
    submit.type = 'submit';
    source.append(submit);
    const result = makeNode('div');
    source.addEventListener('input', () => result.replaceChildren());
    source.addEventListener('submit', event => {
      event.preventDefault();
      result.replaceChildren();
      const values = { ...fields, bank_date: date.value, bank_currency: currency.value.toUpperCase(), bank_amount: amount.value,
        bank_account: account.value, bank_reference: bankRef.value, bank_evidence: proof.value,
        book_gross: book?.value, book_evidence: bookProof?.value, confirmed: confirmed.checked };
      void load(values, (data, canPost) => {
        if (data.status !== 'preview') { show(data, fields, result); return; }
        result.append(makeNode('h4', 'Salida de PayPal del ' + data.paypal_date),
          openingLines(data.lines.filter(line => line.leg === 'departure')),
          makeNode('h4', 'Abono bancario del ' + data.bank_date),
          openingLines(data.lines.filter(line => line.leg === 'deposit')),
          makeNode('p', 'Diferencia cambiaria ' + data.difference + ' ' + data.currency));
        if (data.posting_status !== 'ready') result.append(makeNode('p', paypalBankMessages[data.posting_status]));
        else if (canPost) {
          const post = makeNode('button', 'Contabilizar transferencia', 'g-button g-button--primary');
          post.type = 'button';
          post.addEventListener('click', () => {
            if (!window.confirm('¿Registrar el retiro y el abono en el diario?')) return;
            void load(values, async saved => {
              result.replaceChildren();
              show(saved, fields, result);
              if (saved.status === 'posted') showHistory((await requestTransfer({})).transfer);
            }, true);
          });
          result.append(post);
        }
      });
    });
    report.append(source, result);
  }

  const reload = () => { void load({}, showHistory); };
  refresh.addEventListener('click', reload);
  panel.addEventListener('toggle', () => { if (panel.open) reload(); });
  panel.append(makeNode('summary', 'Conciliar retiros de PayPal al banco'),
    makeNode('p', 'Importa la actividad de PayPal Sandbox y usa el respaldo del depósito bancario.'), form, status, report, refresh, history);
  return panel;
}

const bankReviewLabels = {
  correct: 'Corregir fecha o importe', exclude: 'Excluir fila del extracto', restore: 'Restaurar fila',
  link: 'Vincular asientos', unlink: 'Desvincular asientos'
};

const bankStatementLabels = {
  matched: 'Conciliado', difference: 'Diferencia', bank_pending: 'Pendiente de cotejo',
  ledger_pending: 'Pendiente en el extracto', excluded: 'Excluido'
};

function renderBankStatements(entity) {
  const panel = makeNode('details');
  const search = makeNode('form', '', 'filters');
  const status = makeNode('p');
  status.setAttribute('role', 'status');
  const output = makeNode('div');
  let active = null;

  function input(form, name, options) {
    const label = makeNode('label', name);
    const element = document.createElement(options.tag || 'input');
    Object.assign(element, { required: true }, options.attributes);
    label.append(element);
    form.append(label);
    return element;
  }

  const alias = input(search, 'Alias del extracto bancario', { attributes: { maxLength: 40, placeholder: 'BANCO-1234', pattern: '[A-Za-z0-9\\-]{3,40}' } });
  const month = input(search, 'Mes del extracto', { attributes: { type: 'month', value: todayParts.year + '-' + todayParts.month,
    min: '1900-01', max: '2199-12', placeholder: 'AAAA-MM', pattern: '[0-9]{4}-[0-9]{2}' } });
  const currency = input(search, 'Moneda del extracto', { tag: 'select' });
  currency.append(new Option('Selecciona una moneda', ''));
  for (const row of entity.accounting_entity_currencies) currency.append(new Option(row.currency, row.currency));
  const go = makeNode('button', 'Consultar conciliación', 'g-button g-button--primary');
  go.type = 'submit';
  search.append(go);

  let busy = false;
  async function operation(task, message) {
    if (busy) return;
    busy = true;
    const controls = [...search.elements, ...output.querySelectorAll('input,button')].filter(item => !item.disabled);
    for (const control of controls) control.disabled = true;
    status.textContent = message;
    try { await task(); }
    catch (error) { status.textContent = error.message; }
    finally {
      for (const control of controls) control.disabled = false;
      busy = false;
    }
  }

  async function show(fields, offset = 0, message = '') {
    const { statement } = await request('bank_statement_report', { ...fields, offset });
    active = fields;
    output.replaceChildren();
    status.textContent = message;
    const title = statement.ready ? 'Controles bancarios de este extracto en orden' : 'Conciliación con pendientes';
    output.append(makeNode('h4', title),
      makeNode('p', statement.period_blocked ? 'Período contable bloqueado.' : 'Período contable abierto.'),
      makeNode('p', 'Conciliados ' + statement.matched + ' · Diferencias ' + statement.differences +
        ' · Filas bancarias pendientes ' + statement.bank_pending + ' · Abonos de PayPal pendientes ' + statement.ledger_pending +
        ' · Excluidas ' + (statement.excluded ?? 0)),
      makeNode('p', 'Movimiento neto del extracto importado ' + statement.statement_net + ' ' + fields.currency));
    if (statement.check) {
      const check = statement.check;
      output.append(makeNode('p', 'Saldo inicial ' + check.opening + ' · Saldo final ' + check.closing +
        ' · Diferencia de control ' + check.difference + ' ' + fields.currency),
        makeNode('p', 'Respaldo de saldos ' + check.evidence + ' · Revisión ' + check.revision));
    } else output.append(makeNode('p', 'Falta registrar los saldos de control del estado de cuenta.'));
    if (statement.rows.length) {
      const reviewTarget = makeNode('div');
      output.append(reportTable(['Estado','Referencia','Fecha banco','Importe banco','Asiento','Revisión'],
        statement.rows.map(row => {
          let detail = '—';
          if (row.entry_id) {
            detail = makeNode('details');
            detail.style.overflowWrap = 'anywhere';
            detail.append(makeNode('summary', row.journal_date + ' · ' + row.journal_amount + ' ' + row.journal_currency),
              makeNode('p', 'Asiento ' + row.entry_id));
            for (const id of row.matched_entries || []) {
              if (id !== row.entry_id) detail.append(makeNode('p', 'Asiento ' + id));
            }
            if (row.paypal_reference) detail.append(makeNode('p', 'Retiro PayPal ' + row.paypal_reference));
          }
          let review = '—';
          if (row.revision != null) {
            review = makeNode('button', 'Revisar ' + row.reference, 'g-button');
            review.type = 'button';
            review.addEventListener('click', () => {
              const panel = renderLineReview(fields,row,offset);
              reviewTarget.replaceChildren(panel);
              panel.open = true;
              panel.scrollIntoView({block:'nearest'});
            });
          }
          return [bankStatementLabels[row.state],row.reference,row.date || '—',row.amount || '—',detail,review];
        }), 'Detalle de conciliación bancaria'), reviewTarget);
    } else output.append(makeNode('p', 'Sin partidas para este mes.'));
    for (const [visible,label,target] of [[offset>0,'Partidas anteriores',offset-50],[statement.more,'Partidas siguientes',offset+50]]) {
      if (!visible) continue;
      const button = makeNode('button', label, 'g-button');
      button.type = 'button';
      button.addEventListener('click', () => operation(() => show(fields,target), 'Consultando partidas…'));
      output.append(button);
    }
    if (entity.can_edit) renderEditor(fields, statement.check);
  }

  function renderLineReview(fields, row, offset) {
    const reviewPanel = makeNode('details');
    const content = makeNode('section');
    const message = makeNode('p');
    message.setAttribute('role', 'status');
    const ref = { entity_key: fields.entity_key, bank_account: fields.bank_account, currency: fields.currency, reference: row.reference };

    function renderHistory(detail) {
      const history = makeNode('details');
      history.append(makeNode('summary', 'Historial de revisiones'));
      if (!detail.history.length) history.append(makeNode('p', 'Sin correcciones ni cambios de vínculo.'));
      for (const event of detail.history) {
        const change = makeNode('div');
        const state = value => value.date + ' · ' + value.amount +
          (value.excluded ? ' · Excluida' : '') + (value.linked
            ? ' · Asientos ' + (value.linked_entries?.length ? value.linked_entries : [value.linked]).join(', ') : '');
        change.append(makeNode('p', 'Revisión ' + event.revision + ' · ' + bankReviewLabels[event.action] +
          ' · ' + event.author + ' · ' + event.recorded_at.slice(0,10) + ' · ' + event.reason),
          makeNode('p', 'Antes ' + state(event.previous_state)), makeNode('p', 'Después ' + state(event.new_state)));
        history.append(change);
      }
      content.append(history);
    }

    function renderActions(detail) {
      const form = makeNode('form', '', 'filters');
      const select = input(form, 'Acción sobre ' + row.reference, { tag: 'select' });
      select.append(new Option('Selecciona una acción', ''));
      const choices = detail.linked ? ['unlink'] : detail.excluded ? ['restore'] : ['correct','exclude'];
      if (detail.candidates.length) choices.push('link');
      for (const choice of choices) select.append(new Option(bankReviewLabels[choice], choice));
      const extra = makeNode('div');
      form.append(extra);
      const reason = input(form, 'Motivo y referencia de respaldo', { attributes: { minLength: 5, maxLength: 500 } });
      const submit = makeNode('button', 'Guardar revisión', 'g-button');
      submit.type = 'submit';
      form.append(submit);
      let date, amount;
      select.addEventListener('change', () => {
        extra.replaceChildren();
        if (select.value === 'correct') {
          date = input(extra, 'Fecha corregida', { attributes: { type: 'date', value: detail.date } });
          amount = input(extra, 'Importe corregido', { attributes: { inputMode: 'decimal', value: detail.amount,
            pattern: '-?[0-9]{1,13}([.][0-9]{1,2})?' } });
        }
        if (select.value === 'link') {
          const group = makeNode('fieldset');
          group.append(makeNode('legend', 'Asientos candidatos'),
            makeNode('p', 'Selecciona de 1 a 10 asientos. La suma debe ser ' + detail.amount + ' ' + ref.currency + '.'));
          for (const candidate of detail.candidates) {
            input(group, candidate.entry_date + ' · ' + candidate.amount + ' · ' + candidate.id,
              { attributes: { type: 'checkbox', name: 'candidate', value: candidate.id, required: false } });
          }
          extra.append(group);
        }
      });
      if (!detail.linked && !detail.excluded && !detail.candidates.length && row.state === 'bank_pending') {
        content.append(makeNode('p', 'Sin asientos candidatos disponibles con la misma fecha, moneda y sentido en Bancos (1100).'));
      }
      form.addEventListener('submit', event => {
        event.preventDefault();
        const action = select.value;
        const payload = { ...ref, operation: action, revision: detail.revision, reason: reason.value };
        if (action === 'link') {
          payload.entry_ids = [...extra.querySelectorAll('input[name="candidate"]:checked')].map(item => item.value);
          if (payload.entry_ids.length < 1 || payload.entry_ids.length > 10) {
            status.textContent = 'Selecciona de 1 a 10 asientos candidatos.';
            return;
          }
        }
        if (action === 'correct') Object.assign(payload,{date:date.value,amount:amount.value});
        if (!window.confirm('¿Guardar la revisión de esta partida?')) return;
        void operation(async () => {
          await request('bank_line_review',payload);
          await show(fields,offset,'Revisión guardada.');
        }, 'Guardando revisión…');
      });
      content.append(form);
    }

    let loading = false;
    reviewPanel.addEventListener('toggle', async () => {
      if (!reviewPanel.open || loading) return;
      loading = true;
      content.replaceChildren();
      message.textContent = 'Consultando partida…';
      try {
        const { review } = await request('bank_line_review',{ ...ref, operation: 'inspect' });
        message.textContent = 'Revisión ' + review.revision;
        renderHistory(review);
        if (entity.can_edit) renderActions(review);
      } catch (error) { message.textContent = error.message; }
      finally { loading = false; }
    });
    reviewPanel.append(makeNode('summary','Partida ' + row.reference),message,content);
    return reviewPanel;
  }

  function renderEditor(fields, check) {
    const importer = makeNode('form', '', 'filters');
    const file = input(importer, 'CSV del estado bancario', { attributes: { type: 'file', accept: '.csv,text/csv' } });
    const importButton = makeNode('button', 'Importar extracto', 'g-button');
    importButton.type = 'submit';
    importer.append(importButton);
    const sample = makeNode('a', 'Descargar encabezado CSV', 'admin-inline-link');
    sample.href = 'data:text/csv;charset=utf-8,fecha%2Creferencia%2Cimporte%0A';
    sample.download = 'formato-estado-bancario.csv';
    importer.addEventListener('submit', event => {
      event.preventDefault();
      const selected = file.files[0];
      if (!selected || selected.size > 262144) { status.textContent = errorMessages.INVALID_BANK_CSV; return; }
      void operation(async () => {
        const { statement } = await request('bank_statement_import', { ...fields, csv: await selected.text() });
        await show(fields,0,'Importadas ' + statement.inserted + ' · Duplicadas ' + statement.duplicates);
      }, 'Importando extracto…');
    });

    const balances = makeNode('form', '', 'filters');
    const money = { inputMode: 'decimal', pattern: '-?[0-9]{1,13}([.][0-9]{1,2})?' };
    const opening = input(balances, 'Saldo inicial del extracto', { attributes: { ...money, value: check?.opening || '' } });
    const closing = input(balances, 'Saldo final del extracto', { attributes: { ...money, value: check?.closing || '' } });
    const evidence = input(balances, 'Referencia del estado de cuenta', { attributes: { minLength: 5, maxLength: 500, value: check?.evidence || '' } });
    const confirmed = input(balances, 'Verifiqué los saldos contra el estado bancario.', { attributes: { type: 'checkbox' } });
    const record = makeNode('button', 'Guardar saldos de control', 'g-button');
    record.type = 'submit';
    balances.append(record);
    balances.addEventListener('submit', event => {
      event.preventDefault();
      const values = { ...fields, opening: opening.value, closing: closing.value, evidence: evidence.value, confirmed: confirmed.checked };
      void operation(async () => {
        await request('bank_statement_check', values);
        await show(fields,0,'Saldos de control guardados.');
      }, 'Guardando saldos…');
    });
    output.append(makeNode('h4', 'Estado de cuenta'),
      makeNode('p', 'Usa fecha AAAA-MM-DD, referencia única e importe con punto decimal. Escribe los cargos con signo negativo.'),
      sample, importer, balances);
  }

  search.addEventListener('change', () => {
    if (!active) return;
    active = null;
    output.replaceChildren();
    status.textContent = '';
  });
  search.addEventListener('submit', event => {
    event.preventDefault();
    const fields = { entity_key: entity.entity_key, bank_account: alias.value.trim().toUpperCase(), month: month.value, currency: currency.value };
    output.replaceChildren();
    void operation(() => show(fields), 'Consultando conciliación…');
  });
  panel.append(makeNode('summary', 'Estados de cuenta y conciliación mensual'),
    makeNode('p', 'Usa el mismo alias que en los retiros de PayPal. El cotejo cruza los abonos ya contabilizados.'), search, status, output);
  return panel;
}

function renderConfiguration() {
  const entity = configuredEntities.find(item => item.entity_key === entitySelector.value);
  configurationContent.replaceChildren();
  if (!entity) return;
  const countryNames = new Intl.DisplayNames(['es-CR'], { type: 'region' });
  const currencyNames = new Intl.DisplayNames(['es-CR'], { type: 'currency' });
  const taxStatus = { domestic_pending_verification: 'Verificación de OVi pendiente', under_review: 'En revisión', reviewed: 'Revisada' };
  const categoryNames = { payments: 'Pagos', infrastructure: 'Infraestructura', ai: 'IA', communications: 'Comunicaciones',
    development: 'Desarrollo', domain: 'Dominio', tax: 'Tributación', marketing: 'Marketing', design: 'Diseño' };
  const legalForm = entity.legal_form === 'individual' ? 'Persona física' : 'Persona jurídica';
  configurationContent.append(makeNode('p', legalForm + ' · ' + countryNames.of(entity.home_country)));
  if (entity.can_edit) configurationContent.append(renderEntityEditor(entity));
  const journal = renderOpeningJournal(entity);
  configurationContent.append(renderEntityHistory(entity), renderChartOfAccounts(entity),
    renderOpeningBalances(entity, journal), journal.panel, renderEntityRules(entity));

  if (entity.entity_key === 'itbmo-cr') configurationContent.append(renderFxYearEnd(), renderOwnerTransfers(), renderHistoricalJournal(entity), renderAffiliateJournal(entity), renderPayPalBank(entity), renderBankStatements(entity));

  function appendList(title, values) {
    const list = document.createElement('ul');
    list.append(...values.map(value => makeNode('li', value)));
    configurationContent.append(makeNode('h3', title), list);
  }

  appendList('Monedas', [...entity.accounting_entity_currencies].sort((a,b) => a.currency.localeCompare(b.currency))
    .map(row => row.currency + ' · ' + currencyNames.of(row.currency) + ' · ' +
      (row.usage === 'reporting_reference' ? 'Referencia para reportes' : 'Moneda de operación')));
  appendList('Jurisdicción fiscal', [...entity.accounting_entity_jurisdictions].sort((a,b) => a.country.localeCompare(b.country))
    .map(row => countryNames.of(row.country) + ' · ' + taxStatus[row.status]));
  appendList('Proveedores', [...entity.accounting_entity_providers].sort((a,b) => a.display_name.localeCompare(b.display_name,'es'))
    .map(row => row.display_name + ' · ' + categoryNames[row.category] + ' · ' +
      (row.tracking_mode === 'existing_flow' ? 'Uso identificado en ITBMO' : 'Seguimiento pendiente de configurar')));

  const fiscalLink = makeNode('a', 'Revisar requisitos de Hacienda');
  fiscalLink.href = '#fiscal-profile';
  fiscalLink.addEventListener('click', () => { byId('fiscal-profile').open = true; });
  if (entity.home_country === 'CR') configurationContent.append(fiscalLink);
}

async function loadConfiguration() {
  if (refreshConfiguration.disabled) return;
  refreshConfiguration.disabled = true;
  configurationStatus.textContent = 'Consultando configuración…';
  try {
    const data = await request('configuration');
    const selected = entitySelector.value;
    configuredEntities = data.entities;
    entitySelector.replaceChildren(...configuredEntities.map(entity => new Option(entity.display_name, entity.entity_key)));
    if (configuredEntities.some(entity => entity.entity_key === selected)) entitySelector.value = selected;
    entitySelector.hidden = configuredEntities.length === 0;
    configurationStatus.textContent = configuredEntities.length ? '' : 'No hay entidades registradas.';
    renderConfiguration();
    configurationLoaded = true;
    syncReportEntities();
    return true;
  } catch (error) {
    configurationStatus.textContent = error.message;
    return false;
  } finally {
    refreshConfiguration.disabled = false;
  }
}

const reportsEntity = byId('reports-entity');
const reportsStatus = byId('reports-status');
let reportsRendered = null;
function syncReportEntities() {
  const selected = reportsEntity.value;
  reportsEntity.replaceChildren(...configuredEntities.map(entity => new Option(entity.display_name, entity.entity_key)));
  if (configuredEntities.some(entity => entity.entity_key === selected)) reportsEntity.value = selected;
  else if (configuredEntities.some(entity => entity.entity_key === 'itbmo-cr')) reportsEntity.value = 'itbmo-cr';
  reportsEntity.disabled = !configuredEntities.length;
  if (!configuredEntities.length) {
    reportsRendered=null;reportLoaders.clear();
    for(const id of ['informes-estados','informes-libros','informes-diario','informes-auxiliares']) byId(id).replaceChildren();
    reportsStatus.textContent = 'No hay entidades autorizadas.';
  }
  if (byId('estados-financieros').classList.contains('bc-active')) renderReportCenter();
}
function renderFullJournal(entity) {
  const panel=makeNode('details');panel.open=true;
  const form=makeNode('form','','filters');
  const status=makeNode('p');status.setAttribute('role','status');
  const output=makeNode('div');
  const field=(name,tag,attrs)=>{
    const label=makeNode('label',name),input=Object.assign(document.createElement(tag),{required:true,...attrs});
    label.append(input);form.append(label);return input;
  };
  const from=field('Desde','input',{type:'date',value:todayParts.year+'-'+todayParts.month+'-01'});
  const to=field('Hasta','input',{type:'date',value:[todayParts.year,todayParts.month,todayParts.day].join('-')});
  const currency=field('Moneda','select',{});
  for (const c of entity.accounting_entity_currencies) currency.append(new Option(c.currency,c.currency));
  currency.value=defaultReportCurrency(entity.accounting_entity_currencies);
  const submit=makeNode('button','Consultar libro diario','g-button g-button--primary');submit.type='submit';form.append(submit);
  let version=0;
  async function load(offset=0){
    const current=++version;
    output.replaceChildren();status.textContent='Consultando libro diario…';submit.disabled=true;
    const fields={entity_key:entity.entity_key,from:from.value,to:to.value,currency:currency.value,offset};
    try{
      const data=await request('formal_journal',fields);
      if(current!==version)return;
      status.textContent=data.entries.length?'Asientos '+(offset+1)+'–'+(offset+data.entries.length):'No hay asientos contabilizados para este período y moneda.';
      const rows=journalPageRows(data.entries);
      output.append(makeNode('h4','Libro diario · asientos contabilizados'),makeNode('p','Del '+fields.from+' al '+fields.to+' · '+fields.currency),
        reportMetrics([['Asientos en esta página',data.entries.length],['Líneas contables en esta página',rows.length]]),
        reportTable(['Fecha','Asiento / referencia','Cuenta','Debe','Haber'],
          rows.map(r=>[r[1],r[2]===r[0]?r[0]:r[2]+' · '+r[0],r[4]+' · '+r[5],r[6],r[7]]),'Libro diario por partida doble'));
      if(!rows.length)output.append(makeNode('p','No hay asientos contabilizados para el período y moneda seleccionados.','bc-report-empty'));
      output.append(reportExportButtons({title:'Libro diario',notes:['Entidad: '+entity.display_name,'Período: '+fields.from+' al '+fields.to,'Moneda: '+fields.currency,'Página '+(offset/50+1)+' · Exporta únicamente esta página'],tables:[{title:'Asientos y líneas',headers:['Asiento','Fecha','Referencia','Moneda','Código','Cuenta','Debe','Haber'],rows:rows.map(r=>[...r.slice(0,6),numericCell(r[6]),numericCell(r[7])])}]},'ITBMO-diario-'+fields.from+'-'+fields.currency+'-p'+(offset/50+1)));
      for(const [show,label,next] of [[offset>0,'Página anterior',Math.max(0,offset-50)],[data.more,'Página siguiente',offset+50]]){
        if(show){const b=makeNode('button',label,'g-button');b.type='button';b.addEventListener('click',()=>load(next));output.append(b);}
      }
    }catch(error){if(current===version)status.textContent=error.message;}
    finally{if(current===version)submit.disabled=false;}
  }
  form.addEventListener('input',()=>{version++;output.replaceChildren();status.textContent='';submit.disabled=false;});
  form.addEventListener('submit',event=>{event.preventDefault();void load();});
  panel.append(makeNode('summary','Libro diario · partida doble'),makeNode('p','Asientos contabilizados y sus líneas de Debe/Haber. No incluye borradores ni movimientos sin contabilizar.'),form,status,output);
  panel.loadReport=loadOnce(()=>form.requestSubmit());return panel;
}
function renderReportCenter(force = false) {
  const entity = configuredEntities.find(item => item.entity_key === reportsEntity.value);
  if (!entity) return;
  if (!force && reportsRendered === entity.entity_key) return;
  reportsRendered = entity.entity_key;
  reportsStatus.textContent = 'Informes de ' + entity.display_name + ' · Solo asientos contabilizados.';
  const financial = renderFinancialSummary(entity), books = renderAccountingReports(entity);
  byId('informes-estados').replaceChildren(financial);
  byId('informes-libros').replaceChildren(books);
  reportLoaders.clear();
  const diario=reportPanel('diario'),journal=renderFullJournal(entity);diario.append(journal);byId('informes-diario').replaceChildren(diario);reportLoaders.set('diario',journal.loadReport);
  byId('informes-auxiliares').replaceChildren();
  if (entity.entity_key === 'itbmo-cr') { const pagar=reportPanel('pagar'), cobrar=reportPanel('cobrar'),payables=renderPayablesReport(entity),receivables=renderReceivablesReport(entity);pagar.append(payables);cobrar.append(receivables);byId('informes-auxiliares').append(pagar,cobrar);reportLoaders.set('pagar',payables.loadReport);reportLoaders.set('cobrar',receivables.loadReport); }
  else byId('informes-auxiliares').append(makeNode('p','Auxiliares específicos no configurados para esta entidad.'));
  financial.loadReport(); books.loadReport();activateReportView(byId('reports-body').dataset.activeReport);
}
async function ensureReports(force = false) {
  if (byId('ledger').hidden) return;
  const before = reportsRendered;
  if (!configurationLoaded || force) {
    reportsStatus.textContent = 'Consultando entidades autorizadas…';
    const loaded = await loadConfiguration();
    if (!loaded) { reportsStatus.textContent = configurationStatus.textContent || 'No fue posible consultar las entidades. Reintenta.'; return; }
  }
  renderReportCenter(force && before === reportsRendered);
}
reportsEntity.addEventListener('change',()=>renderReportCenter(true));
byId('reports-refresh').addEventListener('click',()=>ensureReports(true));
window.addEventListener('itbmo-business-section',event=>{if(event.detail==='estados')void ensureReports();});

byId('affiliate-journal-link').addEventListener('click', () => { configuration.open = true; });
entitySelector.addEventListener('change', renderConfiguration);
refreshConfiguration.addEventListener('click', loadConfiguration);
configuration.addEventListener('toggle', () => {
  if (configuration.open && !configurationLoaded) void loadConfiguration();
});

function renderPublishedTaxForm(tax,period,reference){
  const pane=makeNode('section','','bc-tax-section');
  const number=tax==='iva'?'150':'101';
  pane.append(makeNode('h4',number+' · Formulario de preparación según anexo oficial'),
    makeNode('p','Orden y nombres publicados por Hacienda. El formulario es un papel de trabajo interno: los campos condicionales, la navegación y formatos de la OVi real todavía requieren cotejo.','bc-notice'));
  const links=makeNode('div','','actions');
  for(const [label,url] of [['Anexo oficial',taxAnnexSources[tax].base],['Reforma noviembre 2026',taxAnnexSources[tax].reform],['Abrir OVi','https://ovitribucr.hacienda.go.cr/']]){
    const link=makeNode('a',label,'g-button');link.href=url;link.target='_blank';link.rel='noopener noreferrer';links.append(link);
  }
  pane.append(links);
  if(tax==='iva')pane.append(makeNode('p','Sin ventas pero con compras: registra las compras según la tarifa y verifica en Cálculo del impuesto la opción habilitada por Hacienda para reconocer el crédito fiscal. No agregues ventas ficticias. Las matrices por tarifa son variantes derivadas de las instrucciones, no casillas verificadas en OVi.','hint'));
  for(const note of reference.warnings)pane.append(makeNode('p',note,'hint'));
  pane.append(makeNode('p','Las referencias se cargan desde contabilidad y se distinguen de los importes revisados. Los cambios de este papel de trabajo son temporales: descarga el Excel o PDF antes de cambiar de período. El borrador fiscal guardado por el sistema se conserva por separado.','hint'));
  const status=makeNode('p','','hint');status.setAttribute('role','status');pane.append(status);
  const values=new Map(),reviewed=new Set(),widgets=new Map(),tables=[];
  const roles={input:'Traslado manual',conditional:'Condicional · cotejar OVi',calculated:'Calcula Hacienda',prefilled:'Dato de Hacienda',period:'Período seleccionado',blocked:'Método no autorizado',unverified:'Control por verificar'};
  function addGroup(title,fields,{derived=false,open=false}={}){
    if(!fields.length){pane.append(makeNode('h4',title));return;}
    const detail=makeNode('details');detail.open=open;
    detail.append(makeNode('summary',title+(derived?' · plantilla derivada':'')));
    const exportTable={title,headers:['Casilla','Valor de trabajo','Tipo','Origen contable','Revisión'],rows:[]};tables.push(exportTable);
    const rows=fields.map(f=>{
      const key=f.key;
      const initial=f.role==='period'?period:f.role==='blocked'?'0,00':f.reference?.value??'';
      const money=f.kind==='amount'||f.kind==='percent';
      const editable=['input','conditional','unverified'].includes(f.role);
      const control=makeNode(f.kind==='choice'?'select':'input');
      if(f.kind==='choice'){for(const option of ['','SI','NO']){const node=makeNode('option',option||'Selecciona');node.value=option;control.append(node);}}
      else control.type='text';
      control.value=money&&normalizeAmount(initial)!==null?formatAmount(normalizeAmount(initial)):initial;
      control.inputMode=money?'decimal':'text';control.maxLength=money?18:150;
      control.setAttribute('aria-label',f.label+' · '+title);
      control.readOnly=!editable;if(f.kind==='choice')control.disabled=!editable;control.placeholder=f.role==='prefilled'?'Precargado en OVi':'Pendiente';
      if(initial!=='')values.set(key,control.value);
      const review=makeNode('input');review.type='checkbox';review.setAttribute('aria-label','Confirmar revisión de '+f.label+' · '+title);
      const reviewLabel=makeNode('label','Revisado');reviewLabel.prepend(review);
      const copy=makeNode('button','Copiar para cotejo','g-button');copy.type='button';copy.disabled=true;
      const isProfessional=title.includes('Profesional que elaboró');
      const choiceKey=fields.find(v=>v.label==='SI: NO:')?.key;
      const applies=()=>!isProfessional||f.kind==='choice'||values.get(choiceKey)==='SI';
      const valid=()=>['input','conditional'].includes(f.role)&&applies()&&control.value.trim()!==''&&(!money||normalizeAmount(control.value)!==null);
      // Copy is an explicit action on an individually reviewed, manually entered value only.
      review.disabled=!valid();
      copy.addEventListener('click',async()=>{
        if(!reviewed.has(key)||!valid())return;
        const v=money?formatAmount(normalizeAmount(control.value)):control.value.trim();
        try{await navigator.clipboard.writeText(v);copy.textContent='Copiado';}catch{copy.textContent='No se pudo copiar';}
      });
      control.addEventListener('input',()=>{values.set(key,control.value);review.checked=false;reviewed.delete(key);review.disabled=!valid();copy.disabled=true;copy.textContent='Copiar para cotejo';refresh();});
      review.addEventListener('change',()=>{if(review.checked&&valid())reviewed.add(key);else reviewed.delete(key);copy.disabled=!reviewed.has(key);refresh();});
      const action=makeNode('div');if(['input','conditional'].includes(f.role))action.append(reviewLabel,copy);else action.append(makeNode('span',roles[f.role],'hint'));
      const source=makeNode('div',f.reference?.source??(f.role==='prefilled'?'Verificar directamente en OVi':f.role==='blocked'?'Gastos reales: activo; 25% bloqueado':'Sin referencia automática confirmada'),'hint');
      const exportRow=[f.label,'',roles[f.role],f.reference?.source??'', 'Pendiente'];
      exportTable.rows.push(exportRow);
      widgets.set(key,{field:f,control,exportRow,money,editable,applies,valid,review,copy});
      return [f.label,control,roles[f.role]+(derived?' · variante':''),source,action];
    });
    detail.append(reportTable(['Casilla publicada','Valor de trabajo','Tipo de casilla','Origen','Revisión'],rows,title));
    pane.append(detail);
  }
  function refresh(){
    const computed=computeAnnexFields(tax,reference.sections,values);
    let refCount=0,calculated=0;
    for(const [key,w] of widgets){
      if(w.field.reference)refCount++;
      if(w.editable&&!w.applies()){w.control.disabled=true;w.review.checked=false;reviewed.delete(key);w.copy.disabled=true;w.review.disabled=true;}else if(w.editable){w.control.disabled=false;w.review.disabled=!w.valid();w.copy.disabled=!reviewed.has(key)||!w.valid();}
      if(w.field.role==='calculated'){
        if(computed.has(key)){w.control.value=computed.get(key);calculated++;}
        else w.control.value=w.field.reference?.value??'';
      }
      const value=w.applies()?w.control.value:'';
      w.exportRow[1]=w.money&&normalizeAmount(value)!==null?numericCell(formatAmount(normalizeAmount(value)).replace(',','.')):value||'Pendiente';
      w.exportRow[4]=!w.applies()?'No aplica':w.field.role==='blocked'?'No aplicable por método aprobado':reviewed.has(key)?'Revisado para cotejo':computed.has(key)?'Cálculo interno · cotejar':w.field.reference?'Referencia · revisar':'Pendiente';
    }
    status.textContent='Referencias contables: '+refCount+' · Cálculos internos: '+calculated+' · Casillas revisadas: '+reviewed.size+' · No constituye una declaración oficial.';
  }
  for(const [i,group] of reference.sections.entries()){
    addGroup(group.title,group.fields,{open:i===0||i===2});
    if(tax==='iva'&&[12,13,15].includes(i)){
      for(const rate of ['0,5','1','3','4','13']){
        const fields=matrixVariants(group.fields,rate,i);
        addGroup(group.title+' · compras '+rate+'%',fields,{derived:true});
      }
    }
  }
  refresh();
  pane.append(reportExportButtons({title:number+' · Papel de trabajo según anexo oficial',notes:['Período: '+period,'Documento interno de preparación; no es una declaración oficial.','Casillas y formato OVi aún pendientes de cotejo. Las referencias no son importes fiscales aprobados. Las variantes de matriz derivadas de las instrucciones no son verificaciones de OVi.',...reference.warnings],tables},'ITBMO-casillas-'+tax+'-'+period));
  return pane;
}

function renderTaxWorksheet(tax) {
  const annual = tax === 'isu';
  const panel = makeNode('details');
  const picker = makeNode('form','','filters');
  const status = makeNode('p');
  status.setAttribute('role','status');
  const output = makeNode('div');
  const period = document.createElement('input');
  Object.assign(period, annual
    ? {type:'number',min:'1900',max:'2199',step:'1',value:todayParts.year,required:true}
    : {type:'month',min:'1900-01',max:'2199-12',value:todayParts.year+'-'+todayParts.month,required:true});
  const periodLabel = makeNode('label',annual?'Ejercicio fiscal':'Mes del IVA');
  periodLabel.append(period);
  const consult = makeNode('button','Consultar período','g-button');
  consult.type='submit';
  picker.append(periodLabel,consult);
  let generation=0;

  function details(sheet, selected, crc, events, sources) {
    output.replaceChildren(makeNode('h3',annual?'Impuesto sobre las utilidades · Preparación anual':'Impuesto al valor agregado · Preparación mensual'),
      makeNode('p','Período del '+sheet.starts+' al '+sheet.ends+' · CRC'));
    const reference=buildTaxReferences(tax,selected,sheet,crc,sources);
    const preparation=sheet.supported?(sheet.revision?'Borrador guardado · revisión '+sheet.revision:'Borrador sin guardar'):'Reglas pendientes de verificación';
    output.append(reportMetrics([['Preparación',preparation],['Presentación',events.declaration?'Acuse registrado':'Sin acuse registrado'],
      ['Gastos por revisar',sheet.expense_review_count],['Ventas PayPal de prueba sin asiento',sheet.unposted_sales]]));
    const accounting=makeNode('section','','bc-tax-section');
    accounting.append(makeNode('h4','Respaldo contable del período'),
      reportTable(['Moneda','Asientos','Importe registrado en el diario'],
        sheet.accounting.map(item=>[item.currency,String(item.entries),item.amount]),
        annual?'Resultado antes del impuesto por moneda':'IVA registrado en asientos de ventas y devoluciones'));
    if(!sheet.accounting.length)accounting.append(makeNode('p','El diario carece de asientos de operación para este período.','bc-report-empty'));
    accounting.append(makeNode('p',annual
      ? 'El resultado contable antes del impuesto es una referencia. Usa la renta neta fiscal en colones, con ajustes y deducciones ya revisados.'
      : 'El diario muestra el IVA de ventas y devoluciones contabilizadas. Usa los importes fiscales conciliados en colones, incluido solo el crédito aplicable.',
      'hint'));
    const conversion=renderFiscalCRCReference(crc);conversion.open=true;accounting.append(conversion);
    output.append(accounting);
    const draft=makeNode('section','','bc-tax-section');
    draft.append(makeNode('h4','Importes para preparar el borrador'),makeNode('p','Conceptos internos de cálculo en colones. Ingresa 0 únicamente cuando el concepto no aplique. Los campos sin confirmar quedan pendientes.','hint'));
    if(!sheet.supported)draft.append(makeNode('p','No se han verificado las reglas de este período. El cálculo y guardado están deshabilitados.','bc-report-empty'));
    if(sheet.revision)draft.append(makeNode('p','Borrador guardado · Revisión '+sheet.revision+' · Respaldo '+sheet.evidence,'hint'));
    const form=makeNode('form','','bc-tax-form');
    const results=makeNode('div');
    const definitions=taxInputDefinitions(tax),controls=new Map();
    const inputRows=definitions.map(([key,label])=>{
      const input=Object.assign(document.createElement('input'),{required:true,inputMode:'decimal',
        value:sheet.inputs?.[key]??'',maxLength:17,disabled:!sheet.supported,
        pattern:(key==='base'||key==='debit'?'-?':'')+'[0-9]{1,13}([.,][0-9]{1,2})?'});
      input.setAttribute('aria-label',label);controls.set(key,input);
      const proposal=reference.proposals[key];
      const note=makeNode('div',proposal?proposal.value+' CRC · '+proposal.source:'Pendiente de respaldo fiscal','hint');
      if(proposal&&sheet.supported){const use=makeNode('button','Usar referencia','g-button');use.type='button';use.addEventListener('click',()=>{input.value=proposal.value;input.dispatchEvent(new Event('input',{bubbles:true}));});note.append(use);}
      return [label,input,note];
    });
    form.append(reportTable(['Concepto interno','Importe en CRC','Referencia automática'],inputRows,'Importes del borrador '+tax));
    const calculate=makeNode('button','Calcular borrador','g-button g-button--primary');
    calculate.type='submit';calculate.disabled=!sheet.supported;form.append(calculate);
    draft.append(form,results);output.append(draft,renderPublishedTaxForm(tax,selected,reference));
    const workflow=makeNode('section','','bc-tax-section');
    const eventsPanel=renderTaxEvents(events,tax,selected,sheet.revision,()=>load('Registro actualizado.'));
    eventsPanel.open=true;
    workflow.append(makeNode('h4','Presentación y seguimiento'),eventsPanel);
    output.append(workflow);
    let requestId=0;
    const values = () => Object.fromEntries([...controls].map(([k,input])=>[k,input.value.trim().replace(',','.')]));
    const showResult = result => {
      results.replaceChildren(makeNode('h4','Resultado del borrador'));
      const totals=taxResultRows(tax,result);
      const rows=totals.map(([label,amount])=>{
        const present=taxValuePresent(amount);
        const copy=makeNode('button','Copiar importe interno','g-button');copy.type='button';copy.disabled=!present;
        copy.addEventListener('click',async()=>{if(!present)return;try{await navigator.clipboard.writeText(String(amount).replace('.',','));copy.textContent='Copiado';}catch{copy.textContent='No se pudo copiar';}});
        return [label,present?String(amount)+' CRC':'Pendiente de cálculo',copy];
      });
      if(!result)results.append(makeNode('p',sheet.supported?'Completa los importes y calcula el borrador para obtener los resultados.':'Resultados pendientes de reglas verificadas.','bc-report-empty'));
      results.append(reportTable(['Concepto interno','Importe','Acción'],rows,'Resultado del borrador '+tax));
      const amounts=values();
      const tables=[
        {title:'Importes para preparación',headers:['Concepto interno','CRC'],rows:definitions.map(([key,label])=>[label,taxValuePresent(amounts[key])?numericCell(amounts[key]):'Pendiente'])},
        {title:'Importes calculados',headers:['Concepto interno','CRC'],rows:totals.map(([label,value])=>[label,taxValuePresent(value)?numericCell(value):'Pendiente de cálculo'])},
        {title:'Respaldo del diario',headers:['Moneda','Asientos','Importe registrado'],rows:sheet.accounting.map(item=>[item.currency,numericCell(item.entries),numericCell(item.amount)])}
      ];
      results.append(reportExportButtons({title:annual?'101 · Borrador interno de renta':'150 · Borrador interno de IVA',notes:['Período: '+selected,'CRC · No es una declaración oficial.',result?'Resultado calculado; requiere validación fiscal.':'Hoja sin cálculo completo; contiene conceptos pendientes.','Casillas OVi pendientes de cotejo; los valores no constituyen un formulario espejo.'],tables},'ITBMO-borrador-'+tax+'-'+selected));
    };
    showResult(sheet.supported?sheet.result:null);
    form.addEventListener('input',()=>{
      requestId++;
      calculate.disabled=!sheet.supported;
      status.textContent='';
      showResult(null);
    });
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if (calculate.disabled || !sheet.supported) return;
      const id=++requestId, stamp=generation, amounts=values();
      calculate.disabled=true;
      status.textContent='Calculando…';
      try {
        const { sheet:response } = await request('tax_worksheet',{tax,period:selected,operation:'calculate',values:amounts});
        if(id!==requestId||stamp!==generation) return;
        if(response.status!=='calculated'){status.textContent='El cálculo está pendiente de configurar.';return;}
        showResult(response.result);
        status.textContent='Borrador calculado.';
        if (!sheet.can_edit) return;
        const saveForm=makeNode('form','','filters');
        const label=makeNode('label','Referencia al respaldo del cálculo');
        const evidence=Object.assign(document.createElement('input'),{required:true,minLength:5,maxLength:500,value:sheet.evidence??''});
        label.append(evidence);
        const save=makeNode('button','Guardar borrador','g-button');
        save.type='submit';
        saveForm.append(label,save);
        results.append(saveForm);
        saveForm.addEventListener('submit',async saveEvent=>{
          saveEvent.preventDefault();
          if(save.disabled || id!==requestId || stamp!==generation) return;
          save.disabled=true;
          status.textContent='Guardando…';
          try {
            const { sheet:saved } = await request('tax_worksheet',{tax,period:selected,operation:'save',
              values:amounts,revision:sheet.revision,evidence:evidence.value.trim()});
            if(stamp!==generation||id!==requestId) return;
            if(saved.status==='conflict') {status.textContent='Hay una revisión más reciente. Consulta el período antes de volver a guardar.';return;}
            if(saved.status==='saved') await load('Borrador guardado.');
          } catch(error){if(stamp===generation && id===requestId)status.textContent=error.message;}
          finally{save.disabled=false;}
        });
      }catch(error){if(id===requestId && stamp===generation)status.textContent=error.message;}
      finally{if(id===requestId)calculate.disabled=false;}
    });
  }

  async function load(success='') {
    const stamp=++generation, selected=period.value;
    status.textContent='Consultando período…';
    consult.disabled=true;
    output.replaceChildren();
    try {
      const { sheet,crc,events,sources } = await request('tax_worksheet',{tax,period:selected});
      if(stamp!==generation) return;
      details(sheet,selected,crc,events,sources);
      status.textContent=success;
    } catch(error){if(stamp===generation)status.textContent=error.message;}
    finally{if(stamp===generation)consult.disabled=false;}
  }

  period.addEventListener('input',()=>{
    generation++;
    consult.disabled=false;
    status.textContent='';
    output.replaceChildren();
  });
  period.addEventListener('change',()=>{if(period.validity.valid)void load();});
  picker.addEventListener('submit',event=>{event.preventDefault();void load();});
  panel.append(makeNode('summary',annual?'101 · Impuesto sobre las Utilidades – Persona Física':'150 · Impuesto al Valor Agregado'),picker,status,output);
  panel.open=true;
  const official=makeNode('a','Abrir TRIBU-CR (OVi)','admin-inline-link');official.href='https://www.hacienda.go.cr/TRIBU-CR.html';official.target='_blank';official.rel='noopener';panel.insertBefore(official,picker);
  const annex=makeNode('a','Consultar anexo oficial publicado','admin-inline-link');annex.target='_blank';annex.rel='noopener';annex.href=annual?'https://direccionejecutiva.poder-judicial.go.cr/index.php/servicios/edictos/72-publicados-en-el-diario-oficial-la-gaceta-segun-articulos-81-y-172?download=497%3Adel-14-al-18-de-julio-2025-alcance-95-gaceta-140-del-30-de-julio-2025&start=40#page=115':'https://www.imprentanacional.go.cr/pub/2025/09/02/ALCA113_02_09_2025.pdf#page=49';panel.insertBefore(annex,picker);
  const notice=makeNode('p',annual?'Referencia oficial: MH-DGT-RES-0020-2025 y reforma MH-DGT-RES-0039-2026; sección profesional aplicable desde ejercicio 2026 cuando corresponda.':'Referencia oficial: MH-DGT-RES-0033-2025 y reforma MH-DGT-RES-0033-2026; proporcionalidad y sección profesional sujetas al período y validación.','hint');panel.append(notice);
  panel.loadReport=loadOnce(()=>picker.requestSubmit());return panel;
}

const taxEventMessages = {
  conflict:'La referencia corresponde a otro registro o el período ya tiene una declaración.',
  needs_worksheet:'Actualiza y guarda el borrador de este período.',
  amount_mismatch:'El monto difiere del borrador o excede el saldo pendiente.',
  needs_declaration:'Registra el acuse de la declaración presentada.',
  needs_accrual:'Contabiliza primero la liquidación.',
  opening_required:'Se requiere una apertura contabilizada en CRC, anterior a la fecha del asiento.',
  period_blocked:'El mes de contabilización está bloqueado.',
  no_payable:'La declaración tiene saldo por pagar de cero.',
  needs_reconciliation:'Este caso necesita conciliar los créditos, anticipos o el IVA del diario con el respaldo fiscal.',
  accounts_missing:'Faltan cuentas habilitadas para contabilizar.'
};

function renderTaxEvents(data,tax,period,revision,refresh) {
  const panel=makeNode('details');
  panel.append(makeNode('summary','Declaración, liquidación y pagos'),
    makeNode('p','Registra aquí la declaración ya presentada y los pagos que ya realizaste.','hint'));
  const today=[todayParts.year,todayParts.month,todayParts.day].join('-');
  const hasDeclaration=Boolean(data.declaration);
  if(hasDeclaration) {
    const d=data.declaration;
    panel.append(makeNode('p','Presentada el '+d.date+' · Acuse '+d.reference+' · Revisión '+d.revision),
      makeNode('p','Monto declarado '+d.amount+' CRC · Pendiente '+data.outstanding+' CRC'));
    if(data.accrual_id) panel.append(makeNode('p','Asiento de liquidación '+data.accrual_id));
    if(data.payments.length) panel.append(reportTable(['Fecha','Referencia','Pago CRC','Asiento'],
      data.payments.map(row=>[row.date,row.reference,row.amount,row.entry_id]),'Pagos del período'));
  } else panel.append(makeNode('p','Acuse de presentación pendiente.'));
  if(!data.can_edit) return panel;
  if(today<data.period_end) {
    panel.append(makeNode('p','El período cierra el '+data.period_end+'.'));
    return panel;
  }
  if(!hasDeclaration && !revision) {
    panel.append(makeNode('p','Guarda primero el borrador revisado del período.'));
    return panel;
  }
  if(hasDeclaration && Number(data.outstanding)===0) return panel;

  const operation=!hasDeclaration?'declaration':data.accrual_id?'payment':'accrual';
  const captions={declaration:'Registrar declaración presentada',accrual:'Contabilizar liquidación',payment:'Contabilizar pago realizado'};
  const form=makeNode('form','','filters');
  function field(name,options) {
    const label=makeNode('label',name);
    const input=Object.assign(document.createElement('input'),{required:true,...options});
    label.append(input);
    form.append(label);
    return input;
  }
  let date, amount, reference;
  if(operation!=='accrual') {
    date=field(operation==='payment'?'Fecha del pago':'Fecha de presentación',{
      type:'date',min:operation==='payment'?data.declaration.date:data.period_end,max:today});
    amount=field(operation==='payment'?'Monto pagado (CRC)':'Monto por pagar según el acuse (CRC)',{
      inputMode:'decimal',pattern:'[0-9]{1,13}([.,][0-9]{1,2})?',maxLength:16});
    reference=field(operation==='payment'?'Referencia del pago':'Número de acuse de TRIBU-CR',{maxLength:80,minLength:3});
  }
  if(operation==='accrual') panel.append(makeNode('p','La liquidación se registra al '+data.period_end+'.'));
  const evidence=field('Referencia al respaldo',{maxLength:500,minLength:5});
  const confirmed=field('Confirmo que revisé los importes y el respaldo.',{type:'checkbox'});
  const result=makeNode('p');
  result.setAttribute('role','status');
  const submit=makeNode('button',captions[operation],'g-button g-button--primary');
  submit.type='submit';
  form.append(submit);
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(submit.disabled||!confirmed.checked) return;
    const payload={tax,period,operation,confirmed:true,evidence:evidence.value.trim(),revision};
    if(operation!=='accrual') Object.assign(payload,{date:date.value,amount:amount.value.trim().replace(',','.'),reference:reference.value.trim()});
    submit.disabled=true;
    result.textContent='Registrando…';
    try {
      const {event:saved}=await request('tax_event',payload);
      if(saved.status==='saved') await refresh();
      else result.textContent=taxEventMessages[saved.status];
    } catch(error){result.textContent=error.message;}
    finally{submit.disabled=false;}
  });
  panel.append(makeNode('h4',captions[operation]),form,result);
  return panel;
}

function renderFiscalCRCReference(crc) {
  const panel = makeNode('details');
  panel.append(makeNode('summary','Conciliar importes del diario en colones'));
  if (!crc.entries) {
    panel.append(makeNode('p','Sin asientos con importes pertinentes en el período.'));
    return panel;
  }
  if (crc.missing) {
    panel.open=true;
    panel.append(makeNode('p','Falta conversión para '+crc.missing+' asientos. Completa las fechas en Tipo de cambio BCCR.'));
  } else {
    panel.append(makeNode('p','Importe del diario convertido · '+crc.amount_crc+' CRC'));
  }
  panel.append(makeNode('p','Referencia por fecha contable. Antes de usarla en el borrador, concilia la fecha fiscal, los comprobantes y los ajustes que correspondan.','hint'));
  panel.append(reportTable(['Fecha','Moneda','Asientos','Importe original','Tasa de venta','CRC','Fuente'],
    crc.rows.map(row=>[row.date,row.currency,String(row.count),row.original,
      row.rate ?? (row.currency==='CRC'?'—':'Pendiente'),row.crc ?? 'Pendiente',
      row.evidence ? 'Revisión '+row.revision+' · '+row.evidence : '—']),
    'Conversión fiscal por fecha y moneda'));
  return panel;
}

function renderBccrRate() {
  const panel=makeNode('details');
  const picker=makeNode('form','','filters');
  const status=makeNode('p');
  status.setAttribute('role','status');
  const output=makeNode('div');
  const label=makeNode('label','Fecha de vigencia');
  const date=Object.assign(document.createElement('input'),{required:true,type:'date',min:'1900-01-01',max:'2199-12-31',
    value:[todayParts.year,todayParts.month,todayParts.day].join('-')});
  const query=makeNode('button','Consultar tasa','g-button');
  query.type='submit';
  label.append(date);
  picker.append(label,query);
  const source=makeNode('a','Consultar tipo de cambio de venta del BCCR','admin-inline-link');
  source.href='https://www.bccr.fi.cr/';
  source.target='_blank';
  source.rel='noopener';
  let requestId=0;

  function clear() {
    requestId++;
    status.textContent='';
    query.disabled=false;
    output.replaceChildren();
  }
  async function load(message='') {
    const stamp=++requestId, selected=date.value;
    query.disabled=true;
    status.textContent='Consultando tasa…';
    output.replaceChildren();
    try {
      const {rate}=await request('bccr_sale_rate',{date:selected});
      if(stamp!==requestId) return;
      status.textContent=message || (rate.rate ? 'Tasa vigente cargada · Revisión '+rate.revision : 'Fecha pendiente de cargar.');
      if(rate.rate) output.append(makeNode('p',rate.rate+' CRC por USD · '+rate.evidence));
      if(!rate.can_edit) return;
      const form=makeNode('form','','filters');
      const rateLabel=makeNode('label','Colones por USD · Venta');
      const value=Object.assign(document.createElement('input'),{required:true,inputMode:'decimal',value:rate.rate??'',
        maxLength:12,pattern:'[0-9]{1,6}([.,][0-9]{1,5})?'});
      rateLabel.append(value);
      const evidenceLabel=makeNode('label','Referencia al cuadro oficial');
      const evidence=Object.assign(document.createElement('input'),{required:true,value:rate.evidence??'',minLength:5,maxLength:500});
      evidenceLabel.append(evidence);
      const save=makeNode('button','Guardar tasa','g-button g-button--primary');
      save.type='submit';
      form.append(rateLabel,evidenceLabel,save);
      form.addEventListener('submit',async event=>{
        event.preventDefault();
        if(save.disabled || stamp!==requestId) return;
        save.disabled=true;
        status.textContent='Guardando…';
        try {
          const {rate:result}=await request('bccr_sale_rate',{date:selected,rate:value.value.trim().replace(',','.'),
            evidence:evidence.value.trim(),revision:rate.revision});
          if(stamp!==requestId) return;
          if(result.status==='conflict') {status.textContent='Otra persona cambió la tasa. Vuelve a consultarla.';return;}
          if(result.status==='saved') await load('Tasa de venta guardada. Vuelve a consultar el período fiscal para ver el efecto.');
        }catch(error){if(stamp===requestId)status.textContent=error.message;}
        finally{save.disabled=false;}
      });
      output.append(form);
    }catch(error){if(stamp===requestId)status.textContent=error.message;}
    finally{if(stamp===requestId)query.disabled=false;}
  }
  date.addEventListener('input',clear);
  picker.addEventListener('submit',event=>{event.preventDefault();void load();});
  panel.append(makeNode('summary','Tipo de cambio BCCR · USD a CRC'),source,picker,status,output);
  return panel;
}

const taxPanels=new Map([['iva',renderTaxWorksheet('iva')],['isu',renderTaxWorksheet('isu')]]);
let activeTax='iva';
function activateTaxView(){
  if(!byId('ledger').hidden&&byId('iva-renta').classList.contains('bc-active'))taxPanels.get(activeTax)?.loadReport();
}
for(const [tax,panel] of taxPanels)byId('tax-'+tax).append(panel);
byId('tax-bccr').append(renderBccrRate());
const selectTax=wireTabs(byId('tax-tabs'),b=>{
  activeTax=b.id==='tax-tab-isu'?'isu':'iva';
  for(const type of ['iva','isu'])byId('tax-'+type).hidden=activeTax!==type;
  activateTaxView();
});
function selectTaxHash(){
  if(location.hash==='#tax-iva'||location.hash==='#tax-isu')selectTax('tax-tab-'+location.hash.slice(5));
}
window.addEventListener('hashchange',selectTaxHash);selectTaxHash();
window.addEventListener('itbmo-business-section',event=>{if(event.detail==='declaraciones')activateTaxView();});
