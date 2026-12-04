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
