import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { localizeHome } from '../api/_lib/pricing-locales.mjs';
import { renderPublicPrice } from '../api/_lib/public-page.js';

const previewHome = await readFile(new URL('../public/preview-home-en.html', import.meta.url), 'utf8');
const showcase = await readFile(new URL('../public/assets/js/itbmo-showcase.js', import.meta.url), 'utf8');
const samples = {
  de: ['Deine Reise. Dein Stil.', 'Meine Reisen', 'Ticket erforderlich'],
  fr: ['Votre voyage. Votre style.', 'Mes voyages', 'Billet nécessaire'],
  'pt-BR': ['Sua viagem. Seu estilo.', 'Minhas viagens', 'Ingresso necessário'],
  it: ['Il tuo viaggio. Il tuo stile.', 'I miei viaggi', 'Biglietto necessario']
};

test('localized home and its interactive trip example use the same locale', () => {
  for (const [lang, [title, trips, ticket]] of Object.entries(samples)) {
    const html = localizeHome(previewHome, lang);
    assert.ok(html.includes(title));
    assert.ok(html.includes('/support-contact?lang='+lang));
    assert.ok(html.includes('/pricing?lang='+lang));
    assert.ok(html.includes('/planner.html?lang='+lang));
    assert.deepEqual([...html.matchAll(/<meta name="robots" content="([^"]+)"/g)].map(m=>m[1]), ['noindex,follow']);
    assert.equal((html.match(/data-slide/g) || []).length, (previewHome.match(/data-slide/g) || []).length);
    const places={de:'Lissabon',fr:'Lisbonne','pt-BR':'Lisboa',it:'Lisbona'};
    const captions=[...html.matchAll(/<figcaption>([^<]+)<\/figcaption>/g)].map(match=>match[1]);
    assert.equal(captions.length,16);
    assert.ok(captions.every(caption=>caption.includes(' / Unsplash')));
    assert.match(captions[2],new RegExp('^'+places[lang]+','));
    assert.ok(html.includes('data-carousel-dot="2" aria-label="'+places[lang]+'"'));
    const price = renderPublicPrice(html, { currency:'USD', base_price:'2.99', regular_price:'7.99' }, false, lang);
    assert.match(price, /US\$2\.99/);

    const copy = html.match(/<script type="application\/json" id="home-demo-copy">([\s\S]*?)<\/script>/)?.[1];
    assert.ok(copy);
    const demo = { addEventListener() {}, querySelectorAll() { return []; } };
    const document = {
      documentElement: { lang },
      getElementById: () => ({ textContent: copy }),
      querySelector: () => demo
    };
    runInNewContext(showcase, { document, window: { ITBMOLocale: { language: value => value } } });
    assert.ok(demo.innerHTML.includes(trips));
    assert.ok(demo.innerHTML.includes(ticket));
    assert.equal((demo.innerHTML.match(/data-workspace-tab="/g) || []).length, 5);
  }
});

test('localized Home renders a usable mobile nav and all planner launch links preserve language', async () => {
  const growth=await readFile(new URL('../public/assets/js/itbmo-growth.js',import.meta.url),'utf8');
  assert.match(growth,/const uiLanguage=draftPublic \? document\.documentElement\.lang : lang/);
  assert.match(growth,/planner\.html\?lang=\$\{uiLanguage\}&mode=\$\{mode\}/);
  for (const lang of Object.keys(samples)) {
    const html=localizeHome(previewHome,lang);
    const nav=html.match(/<nav class="g-mobile-nav"[^>]*data-mobile-nav[^>]*>([\s\S]*?)<\/nav>/)?.[1];
    assert.ok(nav);
    for (const link of ['/english','/how-it-works','/sample-itinerary','/destinations','/resources','/pricing']) assert.ok(nav.includes(`href="${link}?lang=${lang}"`));
    assert.ok(nav.includes(`/planner.html?lang=${lang}&mode=access`));
    assert.match(nav,new RegExp(`/planner\\.html\\?lang=${lang}(?:&|&amp;)mode=new`));
  }
});

test('all localized surfaces with prices load locale runtime and preserve the language on refresh', async()=>{
  const {localizeSupportPolicy,localizeTravelPage}=await import('../api/_lib/pricing-locales.mjs');
  const terms=await readFile(new URL('../public/terms-en.html',import.meta.url),'utf8');
  const sample=await readFile(new URL('../public/sample-itinerary.html',import.meta.url),'utf8');
  for(const lang of Object.keys(samples))for(const html of [localizeHome(previewHome,lang),localizeSupportPolicy(terms,lang,'terms'),localizeTravelPage(sample,lang,'sample')]){
    assert.match(html,/itbmo-locale\.js\?v=4/);assert.match(html,/itbmo-public-price\.js\?v=7/);
  }
  const client=await readFile(new URL('../public/assets/js/itbmo-public-price.js',import.meta.url),'utf8');
  assert.match(client,/'sample','terms'/);
});
