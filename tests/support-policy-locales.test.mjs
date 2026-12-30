import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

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
  const {default:publicPage}=await import('../api/_lib/public-page.js?qa-env='+process.env.VERCEL_ENV);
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

test('affiliate disclosure retains all ten sections, program names and legal terms in each additional language', async()=>{
  process.env.VERCEL_ENV='preview';
  for(const [lang,heading] of Object.entries({de:'Kommerzielle Transparenz',fr:'Transparence commerciale','pt-BR':'Transparência comercial',it:'Trasparenza commerciale'})){
    const res=await readPage('affiliates-en',lang);assert.equal(res.code,200);assert.ok(res.body.includes(heading));
    assert.equal((res.body.match(/class="legal-section(?: legal-section--contact)?" id=/g)||[]).length,10);
    for(const name of ['Airalo','Holafly','Viator','GetYourGuide','Omio','Global Privacy Control (GPC)','CCPA'])assert.ok(res.body.includes(name));
    assert.ok(res.body.includes(`/advertising-affiliates?lang=${lang}`));
    assert.ok(res.body.includes(`/planner.html?lang=${lang}`));
    assert.doesNotMatch(res.body,/How ITBMO Monetizes|An affiliate link contains attribution|Third-Party Purchases and Services/);
  }
  process.env.VERCEL_ENV='production';
  const original=await readFile(new URL('../public/ads-affiliates-en.html',import.meta.url),'utf8');
  assert.equal((await readPage('affiliates-en','fr')).body,original);
});

test('localized terms and privacy preserve all sections, legal identifiers, notices and cross-language links', async()=>{
  process.env.VERCEL_ENV='preview';
  const titles={de:['Annahme der Bedingungen','Deine Rechte'],fr:['Acceptation des Conditions','Vos droits'],'pt-BR':['Aceitação dos Termos','Seus direitos'],it:['Accettazione delle Condizioni','I tuoi diritti']};
  for(const [lang,[termsTitle,privacyTitle]] of Object.entries(titles)){
    const [terms,privacy]=await Promise.all([readPage('terms-en',lang),readPage('privacy-en',lang)]);
    for(const [page,html,sections,title] of [['terms',terms.body,18,termsTitle],['privacy',privacy.body,16,privacyTitle]]){
      assert.ok(html.includes(`lang="${lang}" data-preview-${page}-language`));
      assert.equal((html.match(/class="legal-section(?: legal-section--contact)?" id=/g)||[]).length,sections);
      assert.ok(html.includes(title));
      assert.ok(html.includes(`/planner.html?lang=${lang}`));
      for(const href of ['/terms','/privacy-cookies','/advertising-affiliates','/compliance','/refund-policy'])assert.ok(html.includes(`${href}?lang=${lang}`),`${page} ${lang} ${href}`);
      assert.ok(html.includes('PayPal'));
      assert.ok(html.includes('Esteban Rojas Abarca'));
      assert.doesNotMatch(html,/The rules governing the use|The Planner shows the amount due|How We Use Your Data|ITBMO checkout is processed/);
    }
    assert.ok(privacy.body.includes('8968'));assert.ok(privacy.body.includes('CCPA'));assert.ok(privacy.body.includes('Global Privacy Control (GPC)'));
    assert.ok(terms.body.includes('30'));assert.ok(terms.body.includes('10'));assert.ok(terms.body.includes('GeoNames'));
  }
});
