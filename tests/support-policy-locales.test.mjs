import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import publicPage from '../api/_lib/public-page.js';

const localized = {
  de: ['Hilfe und Kontakt', 'Erstattungsrichtlinie', 'Verbraucherrechte und Hilfe'],
  fr: ['Assistance et contact', 'Politique de remboursement', 'Droits des consommateurs et assistance'],
  'pt-BR': ['Suporte e contato', 'Política de reembolso', 'Direitos do consumidor e suporte'],
  it: ['Assistenza e contatti', 'Politica di rimborso', 'Diritti dei consumatori e assistenza']
};
const sections = [
  ['support', '/support-contact', '/soporte-contacto', 'support-content'],
  ['refund', '/refund-policy', '/reembolsos', 'withdrawal'],
  ['compliance', '/compliance', '/cumplimiento', 'consumer']
];

async function readPage(page, lang, method = 'GET') {
  const response = {
    headers: {},
    setHeader(key, value) { this.headers[key] = value; },
    status(code) { this.code = code; return this; },
    send(body) { this.body = body; return this; },
    end() { return this; }
  };
  await publicPage({ method, query: { page, lang } }, response);
  return response;
}

test('support and policy routes provide complete Preview language navigation', async () => {
  process.env.VERCEL_ENV = 'preview';
  for (const [lang, labels] of Object.entries(localized)) {
    for (const [i, [section, route, spanish, anchor]] of sections.entries()) {
      const res = await readPage(section+'-en', lang);
      assert.equal(res.code, 200);
      assert.equal(res.headers['X-Robots-Tag'], 'noindex, follow');
      assert.ok(res.body.includes('lang="'+lang+'" data-preview-'+section+'-language'));
      assert.ok(res.body.includes(labels[i]));
      assert.ok(res.body.includes('id="'+anchor+'"'));
      assert.ok(res.body.includes('href="'+route+'?lang='+lang+'" lang="'+lang+'" hreflang="'+lang+'" aria-current="true"'));
      assert.ok(res.body.includes('href="'+spanish+'" lang="es" hreflang="es"'));
      assert.equal((res.body.match(/data-preview-policy-chrome/g) || []).length, 1);
    }
  }
  const support = await readPage('support-en', 'fr');
  assert.match(support.body, /subject=ITBMO%20%C2%B7%20Signaler/);
  assert.match(support.body, /nécessite un nouveau paiement/);
  const head = await readPage('refund-en', 'de', 'HEAD');
  assert.equal(head.code, 200);
  assert.equal(head.body, undefined);
});

test('production keeps its existing English and Spanish templates', async () => {
  process.env.VERCEL_ENV = 'production';
  const res = await readPage('support-en', 'de');
  const template = await readFile(new URL('../public/support-contact-en.html', import.meta.url), 'utf8');
  assert.equal(res.body, template);
  assert.equal(res.headers['X-Robots-Tag'], undefined);
});
