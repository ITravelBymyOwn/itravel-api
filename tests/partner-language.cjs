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

test('verified Airalo and Holafly Impact campaigns localize all six storefronts and retain discounts', async () => {
  const links = {airalo:'https://airalo.pxf.io/c/7727455/2071037/15608',holafly:'https://holafly.sjv.io/ZVz6e0'};
  for (const [lang, air, hola] of [['es','/es-419','/es/'],['en','/','/'],['de','/de','/de/'],['fr','/fr','/fr/'],['it','/it','/it/'],['pt-BR','/pt-BR','/pt/'],['ja','/','/']]) {
    for (const [slug, expectedPath, code, param, host] of [['airalo',air,'NEWTOAIRALO15','code','www.airalo.com'],['holafly',hola,'ITBMO','discount_code','esim.holafly.com']]) {
      const original=links[slug]+'?subId1=keep';
      const result=engine.localizedConnectivityUrl(slug,original,lang);
      const tracker=new URL(result), destination=new URL(tracker.searchParams.get('u'));
      assert.equal(tracker.origin+tracker.pathname,links[slug]);
      assert.equal(tracker.searchParams.get('subId1'),'keep');
      assert.equal(destination.hostname,host);
      assert.equal(destination.pathname,expectedPath);
      assert.equal(destination.searchParams.get(param),code);
      assert.equal(engine.hasRequiredAttribution(slug,result),true);
      tracker.searchParams.set('u','https://example.org/');
      assert.equal(engine.hasRequiredAttribution(slug,tracker.toString()),false);
    }
    const airResource=await engine.resolvePublicResourceLink('airalo',lang);
    assert.equal(new URL(new URL(airResource.url).searchParams.get('u')).pathname,air);
  }
  const unknown='https://holafly.sjv.io/unknown-campaign';
  assert.equal(engine.localizedConnectivityUrl('holafly',unknown,'fr'),unknown);
  const existing=links.airalo+'?u='+encodeURIComponent('https://www.airalo.com/fr/france-esim');
  assert.equal(engine.localizedConnectivityUrl('airalo',existing,'fr'),existing);
});

test('trip connectivity signed offers use the selected UI language, retain actual DB offer IDs and resolve to the exact localized URL', async () => {
  const crypto=require('node:crypto');
  const offers=[
    {id:'offer-air',partner_id:'partner-air',placement:'trip_connectivity',need_type:'connectivity',target_url:'https://airalo.pxf.io/c/7727455/2071037/15608',enabled:true},
    {id:'offer-hola',partner_id:'partner-hola',placement:'trip_connectivity',need_type:'connectivity',target_url:'https://holafly.sjv.io/ZVz6e0',enabled:true}
  ];
  const partners=[{id:'partner-air',slug:'airalo',name:'Airalo',status:'approved',enabled:true},{id:'partner-hola',slug:'holafly',name:'Holafly',status:'approved',enabled:true}];
  const calls=[];
  const context=vm.createContext({ process:{env:{PARTNER_CLICK_SIGNING_SECRET:'test-only'}},URL,Buffer,crypto,console,
    resolveSession:async()=>({id:'session',user_id:'user'}),
    supabaseFetch:async (route,options)=>{
      if(route.startsWith('/travel_partners?'))return partners.filter(p=>route.includes('slug=eq.'+p.slug));
      if(route.startsWith('/partner_offers?'))return offers.filter(o=>route.includes('partner_id=eq.'+o.partner_id));
      if(route==='/partner_clicks'){calls.push(JSON.parse(options.body));return [];}
      throw Error(route);
    }
  });
  vm.runInContext(source,context);
  const publicHolafly=await context.resolvePublicResourceLink('holafly','de');
  assert.equal(new URL(new URL(publicHolafly.url).searchParams.get('u')).pathname,'/de/');
  const trip=await context.resolveTripOffers({session_token:'session',trip_id:'trip',language:'en',ui_language:'pt-BR'});
  for(const offer of trip.offers.filter(o=>['holafly','airalo'].includes(o.partner.slug))){
    const signed=context.verifyPayload(offer.offer_token);
    assert.ok(signed);
    assert.equal(signed.offer_id,offer.id);
    assert.equal(signed.url,offer.target_url);
    assert.equal(signed.partner_locale,'pt');
    assert.equal(new URL(new URL(signed.url).searchParams.get('u')).pathname,offer.partner.slug==='airalo'?'/pt-BR':'/pt/');
    const click=await context.registerPartnerClick({session_token:'session',trip_id:'trip',offer_id:offer.id,offer_token:offer.offer_token,placement:offer.placement});
    assert.equal(click.ok,true);
    assert.equal(calls.at(-1).target_url,signed.url);
    assert.equal(calls.at(-1).offer_id,offer.id);
  }
  assert.equal(calls.length,2);
});
