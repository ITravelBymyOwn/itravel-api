import { parseCsv } from './accounting-paypal.js';

const MAX_ROWS = 250;
const MAX_LENGTH = 65536;

function cents(text, decimal) {
  if (!text) return 0n;
  const normalized = text.replace(decimal, '.');
  if (!/^\d{1,13}(\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
}

function amount(value) {
  const absolute = (value < 0n ? -value : value).toString().padStart(3, '0');
  return (value < 0n ? '-' : '') + absolute.slice(0, -2) + '.' + absolute.slice(-2);
}

export function previewOpeningBalances(input, accounts) {
  if (typeof input !== 'string' || !input.trim() || input.length > MAX_LENGTH) return null;
  const csv = input.replace(/^\uFEFF/, '');
  const firstLine = csv.split(/\r?\n/, 1)[0];
  const delimiter = firstLine.includes(';') ? ';' : ',';
  let parsed;
  try { parsed = parseCsv(csv, delimiter); }
  catch { return null; }
  const [header, ...rows] = parsed;
  if (header?.length !== 3 || header.map(value => value.trim().toLowerCase()).join(',') !== 'codigo,debe,haber' ||
      !rows.length || rows.length > MAX_ROWS) return null;

  const catalog = new Map(accounts.filter(account => account.postable).map(account => [account.code, account.name]));
  const used = new Set();
  const lines = [];
  const issues = [];
  let debit = 0n;
  let credit = 0n;
  for (const [index, row] of rows.entries()) {
    const line = index + 1;
    const [code, rawDebit, rawCredit] = row.map(value => value.trim());
    if (row.length !== 3 || !catalog.has(code)) {
      issues.push({ line, message: 'Usa un código de cuenta de detalle de esta entidad y tres columnas.' });
      continue;
    }
    if (used.has(code)) {
      issues.push({ line, message: 'La cuenta ' + code + ' está repetida. Consolida su saldo en una sola fila.' });
      continue;
    }
    const toCents = text => cents(text, delimiter === ';' && text.includes(',') ? ',' : '.');
    const rowDebit = toCents(rawDebit);
    const rowCredit = toCents(rawCredit);
    if (rowDebit === null || rowCredit === null || (rowDebit > 0n) === (rowCredit > 0n)) {
      issues.push({ line, message: 'Ingresa un importe positivo en el debe o el haber, con hasta dos decimales.' });
      continue;
    }
    used.add(code);
    debit += rowDebit;
    credit += rowCredit;
    lines.push({ code, name: catalog.get(code), debit: amount(rowDebit), credit: amount(rowCredit) });
  }
  const balanced = issues.length === 0 && lines.length >= 2 && debit > 0n && debit === credit;
  return { lines, issues, debit: amount(debit), credit: amount(credit), difference: amount(debit - credit), balanced };
}
