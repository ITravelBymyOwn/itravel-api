import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import publicPage from '../api/_lib/public-page.js';
import locales from '../public/assets/js/itbmo-locale.js';
import documentCopy from '../public/assets/js/itbmo-document-copy.js';

const authSource = await readFile(new URL('../public/assets/js/itbmo-planner-copy.js',import.meta.url),'utf8');
const window = {};
runInNewContext(authSource,{window});
const languages = ['de','fr','pt-BR','it'];

async function render(page, lang) {
  const result = {headers:new Map()};
  const res = {
    setHeader(k,v){ result.headers.set(k,v); },
    status(status){result.status=status;return this;},
    send(html){result.html=html;},
    end(){}
  };
  await publicPage({method:'GET',query:{page,lang}},res);
  return result;
}

test('Planner and confirmation pages accept additional language only in Preview', async () => {
  const current = process.env.VERCEL_ENV;
  try {
    for (const environment of ['production','preview']) {
      process.env.VERCEL_ENV = environment;
      for (const page of ['planner','auth-confirmed']) {
        for (const lang of languages) {
          const result = await render(page,lang);
          assert.equal(result.status,200);
          const draft = environment==='preview';
          assert.equal(result.html.includes('data-preview-planner-language>'),draft);
          assert.equal(result.html.includes('<html lang="'+lang+'"'),draft);
          assert.equal(result.headers.has('X-Robots-Tag'),draft);
        }
      }
    }
  } finally {
    if(current===undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV=current;
  }
});

test('localized account text and document translations are available to their consumers', () => {
  const auth = window.ITBMOPlannerCopy;
  for (const lang of languages) {
    for (const key of ['create','signIn','passwordHint','callback_success','resetSent','guidedHeading']) assert.ok(auth.text(lang,key));
    assert.ok(auth.text(lang,'welcome',['Alex']).includes('Alex'));
    assert.ok(auth.text(lang,'promoTotal',['2.99']).includes('US$2.99'));
    assert.equal(locales.policyLink('refund',lang,{includeDraft:true}).href,'/refund-policy?lang='+lang);
    assert.equal(locales.policyLink('terms',lang,{includeDraft:true}).href,'/terms');
    for (const key of ['tagline','departure','day','roundtrip','auroraNote','footer','mailSubject','mailClosing']) assert.ok(documentCopy.text(lang,key));
  }
  assert.equal(auth.text('en','title'),undefined);
  assert.equal(documentCopy.text('pt','day'),documentCopy.text('pt-BR','day'));
});

test('checkout promotion errors and assistant entitlement are localized in the live Planner functions', async () => {
  const source=await readFile(new URL('../public/planner.js',import.meta.url),'utf8');
  const copy=source.slice(source.indexOf('function _commerceCopy_()'),source.indexOf('function applyCommerceI18n()'));
  const info=source.slice(source.indexOf('function _infoChatCopy_()'),source.indexOf('function setInfoChatEntitlement('));
  const read=(ui,legacy)=>runInNewContext(copy+info+'; [_commerceCopy_(),_infoChatCopy_()]',{
    plannerUILanguage:()=>ui,
    getLang:()=>legacy,
    plannerDraftCopy:(key,...args)=>window.ITBMOPlannerCopy.text(ui,key,args)
  });
  const [en]=read('en','en');
  const [es,esInfo]=read('es','es');
  assert.equal(es.promoErrors.PROMO_EXPIRED,'Este código ya venció.');
  assert.equal(esInfo.remaining(1),'1 consulta disponible');
  const codes=Object.keys(en.promoErrors);
  for(const lang of languages){
    const [checkout,assistant]=read(lang,'en');
    for (const code of codes) {
      assert.equal(checkout.promoErrors[code],window.ITBMOPlannerCopy.text(lang,code));
      assert.notEqual(checkout.promoErrors[code],en.promoErrors[code]);
    }
    assert.ok(assistant.remaining(1).startsWith('1 '));
    assert.ok(assistant.remaining(3).startsWith('3 '));
    assert.notEqual(assistant.locked,'Available after payment');
  }
});

test('preferences use the Planner language for a new trip and preserve restored choices', async () => {
  const source=await readFile(new URL('../public/travel-model-v2.js',import.meta.url),'utf8');
  const localWindow={defaultTripLanguage:()=> 'Français'};
  runInNewContext(source,{window:localWindow,document:{documentElement:{lang:'fr'}}});
  const travel=localWindow.ITBMOTravelV2;
  const host={querySelector:()=>null,querySelectorAll:()=>[]};
  travel.renderPreferences(host,[]);
  assert.equal(travel.preferencesPayload().itinerary_language,'Français');
  assert.match(host.innerHTML,/<option selected>Français<\/option>/);
  travel.state.itineraryLanguage='Italiano';
  travel.renderPreferences(host,[]);
  assert.equal(travel.preferencesPayload().itinerary_language,'Italiano');
  assert.match(host.innerHTML,/<option selected>Italiano<\/option>/);
  localWindow.defaultTripLanguage=()=> 'Português (Brasil)';
  travel.state.itineraryLanguage='';
  travel.renderPreferences(host,[]);
  assert.match(host.innerHTML,/<option selected>Português \(Brasil\)<\/option>/);
});
