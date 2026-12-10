const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../api/_lib/partner-engine.js'), 'utf8')
  .replace(/^import .*;$/gm, '').replace(/^export /gm, '').replaceAll('import.meta.url', '"file:///affiliate-test/engine.js"');
const engine = vm.createContext({ process: { env: {} }, URL });
vm.runInContext(source, engine);

test('GetYourGuide uses explicit storefronts and keeps search intent and attribution', async () => {
  for (const [lang, store, intent] of [['en','en-gb','tickets'], ['es','es-es','entradas']]) {
    const result = await engine.resolvePublicResourceLink('getyourguide', lang);
    const contextual = engine.contextualSearchUrl('getyourguide', lang, lang,
      { entity_name: 'Blue Lagoon', need_type: 'ticket_required' }, 'Reykjavík');
    for (const target of [result.url, contextual]) {
      const url = new URL(target);
      assert.equal(url.pathname, `/${store}/s/`);
      assert.equal(url.searchParams.get('locale_autoredirect_optout'), 'true');
      assert.equal(engine.hasRequiredAttribution('getyourguide', target), true);
    }
    assert.match(new URL(contextual).searchParams.get('q'), new RegExp(`Blue Lagoon.*${intent}`));
  }
});

test('transport localization preserves the route, search and affiliate parameters', async () => {
  for (const [provider, url, en, es] of [
    ['12go', 'https://12go.asia/es/travel/bangkok/ayutthaya?z=1', '/en/travel/bangkok/ayutthaya', '/es/travel/bangkok/ayutthaya'],
    ['bookaway', 'https://www.bookaway.com/es/routes/spain/barcelona-to-madrid?aff_id=1', '/routes/spain/barcelona-to-madrid', '/es/routes/spain/barcelona-to-madrid']
  ]) {
    for (const [lang, expected] of [['en', en], ['es', es]]) {
      const target = new URL(engine.localizedTransportUrl(provider, url, lang));
      assert.equal(target.pathname, expected);
      assert.equal(target.search, new URL(url).search);
    }
  }
  assert.equal(new URL((await engine.resolvePublicResourceLink('bookaway','es')).url).pathname, '/es/');
  assert.equal(new URL((await engine.resolvePublicResourceLink('discovercars','es')).url).pathname, '/es');
  assert.equal(new URL((await engine.resolvePublicResourceLink('viator','es')).url).pathname, '/es-ES/');
  assert.equal(new URL((await engine.resolvePublicResourceLink('viator','en')).url).pathname, '/');
});

test('all six storefront languages retain attribution and route paths', async () => {
  const langs = [['es','es','es-ES','es-es'], ['en','en','','en-gb'], ['de','de','de-DE','de-de'], ['fr','fr','fr-FR','fr-fr'], ['it','it','it-IT','it-it'], ['pt-BR','pt','pt-BR','pt-br']];
  for (const [language, prefix, viator, gyg] of langs) {
    const links = {};
    for (const slug of ['12go','bookaway','discovercars','viator','getyourguide','omio','airalo','riseandshield']) {
      const result = await engine.resolvePublicResourceLink(slug, language);
      assert.ok(result, slug+' '+language);
      assert.ok(engine.hasRequiredAttribution(slug, result.url), slug+' '+language);
      links[slug] = new URL(result.url);
    }
    assert.match(links['12go'].pathname, new RegExp('^/'+prefix+'/?$'));
    assert.equal(links.bookaway.pathname, prefix==='en'?'/':'/'+prefix+'/');
    assert.equal(links.discovercars.pathname, prefix==='en'?'/':'/'+prefix);
    assert.equal(links.viator.pathname, viator?'/'+viator+'/':'/');
    assert.equal(links.getyourguide.pathname, '/'+gyg+'/s/');
    assert.equal(new URL(links.omio.searchParams.get('u')).hostname, prefix==='es'?'www.omio.es':'www.omio.com');
    assert.equal(engine.resolvePartnerLocale('omio',language).locale, prefix==='es'?'es':'en');
    for(const [slug, url, path] of [['12go','https://12go.asia/es/travel/bangkok/ayutthaya?z=123&sub_id=itbmo','travel/bangkok/ayutthaya'],['bookaway','https://www.bookaway.com/es/routes/italy/naples-to-sorrento?offer_id=1&aff_id=2','routes/italy/naples-to-sorrento']]) {
      const resolved=new URL(engine.localizedTransportUrl(slug,url,language));
      assert.equal(resolved.pathname, '/'+(slug==='bookaway'&&prefix==='en'?'':prefix+'/')+path);
      assert.equal(resolved.search,new URL(url).search);
    }
  }
});

test('localized connectivity and insurance copy preserves actual discount and code', () => {
  const workspace = fs.readFileSync(path.join(__dirname, '../public/trip-workspace.js'), 'utf8');
  const copy = workspace.slice(workspace.indexOf('const tripOfferCopy='), workspace.indexOf('function offerCard('));
  const context=vm.createContext({lang:'en',uiLang:'de',t:{insuranceT:'Reiseversicherung',connectivityC:'Internet'}});
  vm.runInContext(copy,context);
  for(const language of ['de','fr','pt-BR','it']){
    context.uiLang=language;
    const offer={partner:{slug:'airalo',name:'Airalo'},description_en:'Mobile data to stay connected during your trip.',metadata:{benefit_text_en:'15% off your first eSIM · Code NEWTOAIRALO15'}};
    const local=context.localizedOffer(offer);
    assert.notEqual(local.description,offer.description_en);
    assert.ok(local.benefit.includes('15')&&local.benefit.includes('NEWTOAIRALO15'));
    assert.notEqual(local.benefit,offer.metadata.benefit_text_en);
    assert.equal(context.localizedOffer({...offer,metadata:{benefit_text_en:'Different terms'}}).benefit,'');
    const holafly=context.localizedOffer({partner:{slug:'holafly',name:'Holafly'},metadata:{benefit_text_en:'5% discount when accessing through ITBMO'}});
    assert.ok(holafly.benefit.includes('5')&&holafly.benefit.includes('ITBMO'));
  }
});
