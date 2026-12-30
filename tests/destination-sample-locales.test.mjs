import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { localizeTravelPage } from '../api/_lib/pricing-locales.mjs';

const templates = Object.fromEntries(await Promise.all([
  ['destinations','destinations'], ['sample','sample-itinerary'], ['how','how-it-works']
].map(async ([key,file]) => [key, await readFile(new URL('../public/'+file+'.html', import.meta.url),'utf8')])));

const languages = {
  de: ['Die Welt ist groß.', 'Kyoto und Nara in zwei Tagen.', 'Schritt für Schritt.'],
  fr: ['Le monde est vaste.', 'Une journée à Reykjavík.', 'étape par étape.'],
  'pt-BR': ['O mundo é imenso.', 'Dois dias entre Barcelona e Girona.', 'passo a passo.'],
  it: ['Il mondo è grande.', 'Due giorni tra Lisbona e Sintra.', 'passo dopo passo.']
};

test('three public surfaces use localized tutorials and preserve destination and sample links in each additional language', async () => {
  for (const [lang, [destinationHeading, sampleHeading, howHeading]] of Object.entries(languages)) {
    const dest = localizeTravelPage(templates.destinations,lang,'destinations');
    assert.ok(dest.includes(destinationHeading));
    assert.ok(dest.includes(`/destinations/paris?lang=${lang}" hreflang="${lang}"`));
    assert.ok(dest.includes('/pricing?lang='+lang));

    const sample = localizeTravelPage(templates.sample,lang,'sample');
    assert.ok(sample.includes(sampleHeading));
    const documents = JSON.parse(sample.match(/id="sample-document">([^<]+)<\/script>/)[1]);
    const images = [...sample.matchAll(/src="(\/assets\/img\/sample-[^"]+\/page-\d+\.jpg)"/g)].map(match=>match[1]);
    const pages = lang==='fr' ? 2 : 4;
    assert.equal(images.length,pages);
    assert.deepEqual(documents.groups.flat(),Array.from({length:pages},(_,index)=>index));
    for (const image of images) {
      assert.ok(image.startsWith('/assets/img/sample-'+lang+'/'));
      assert.ok((await readFile(new URL('../public'+image,import.meta.url))).length>0);
    }
    assert.ok(documents.truth);
    const dictionary = JSON.parse(sample.match(/id="sample-copy">([^<]+)<\/script>/)[1]);
    assert.ok(dictionary['Day {current} of {total}'].includes('{total}'));

    const how = localizeTravelPage(templates.how,lang,'how');
    assert.ok(how.includes(howHeading));
    assert.ok(how.includes('data-tutorial-gallery data-language="'+lang+'"'));
    assert.ok(!how.includes('data-src="/videos/tutorial-01-en'));
    const assets = [...how.matchAll(/data-(?:src|poster|captions)="(\/videos\/tutorial-[^"]+)"/g)].map(match=>match[1]);
    assert.equal(assets.length,15);
    for (const path of assets) {
      assert.ok(path.includes('-'+lang+'.'));
      const file = await readFile(new URL('../public'+path, import.meta.url));
      assert.ok(file.length>0);
    }
    assert.doesNotMatch(how, /lang="en" class="tg-|currently available in English|>See pricing</);
    const copy = JSON.parse(how.match(/id="tutorial-player-copy">([^<]+)<\/script>/)[1]);
    assert.notEqual(copy['English guide'],'English guide');
    assert.ok(copy['Tutorial navigation']);
    assert.match(how, /data-tutorial="1"[^>]+data-duration="0:51"/);
    const routeDuration = lang === 'fr' ? '1:06' : '1:26';
    assert.match(how, new RegExp('data-tutorial="2"[^>]+data-duration="'+routeDuration+'"'));
    assert.match(how, /data-tutorial="3"[^>]+data-duration="1:39"/);
    assert.match(how, /data-tutorial="4"[^>]+data-duration="1:06"/);
    const workspaceDuration = lang === 'fr' ? '1:28' : '1:39';
    assert.match(how, new RegExp('data-tutorial="5"[^>]+data-duration="'+workspaceDuration+'"'));

    for (const rendered of [dest,sample,how]) {
      assert.ok(rendered.includes('<html lang="'+lang+'"'));
      assert.match(rendered, /name="robots" content="noindex,follow"/);
    }
  }
});

test('all ten destination details have a complete localized guide, FAQ and stable route in all four additional languages', async () => {
  const slugs=['paris','rome','santorini','iceland','istanbul','rio-de-janeiro','bariloche','egypt','tromso','patagonia'];
  const expected={de:['Häufig gestellte Fragen','Empfohlener Aufenthalt'],fr:['Questions fréquentes','Durée conseillée'],'pt-BR':['Perguntas frequentes','Estadia sugerida'],it:['Domande frequenti','Soggiorno consigliato']};
  for(const slug of slugs) {
    const template=await readFile(new URL(`../public/destination-${slug}.html`,import.meta.url),'utf8');
    const response=async(lang,environment,destination=slug)=>{
      process.env.VERCEL_ENV=environment;
      const {default:publicPage}=await import('../api/_lib/public-page.js?qa-env='+environment);
      const res={headers:{},setHeader(k,v){this.headers[k]=v},status(c){this.code=c;return this},send(b){this.body=b;return this},end(){return this}};
      return (await publicPage({method:'GET',query:{page:'destination-detail',destination,lang}},res),res);
    };
    for(const [lang,[faq,stay]] of Object.entries(expected)){
      const res=await response(lang,'preview');assert.equal(res.code,200);assert.equal(res.headers['X-Robots-Tag'],'noindex, follow');
      const html=res.body;assert.ok(html.includes(`lang="${lang}" data-preview-destination-detail-language`));assert.ok(html.includes(faq));assert.ok(html.includes(stay));
      assert.match(html,new RegExp(`/planner\\.html\\?lang=${lang}`));
      assert.ok(html.includes(`/destinations?lang=${lang}`));
      assert.equal((html.match(/<h3>/g)||[]).length,(template.match(/<h3>/g)||[]).length);
      assert.doesNotMatch(html, /How many days should I spend|The goal is not to accumulate places|Suggested stay ·|A common window is|ITBMO tip:/);
      const schema=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
      assert.equal(schema['@graph'][0].inLanguage,lang);
      assert.ok(schema['@graph'][2].mainEntity.every(q=>!q.name.includes('How many days should I')));
    }
    assert.equal((await response('de','production')).body,template);
    assert.equal((await response('de','preview','../terms-en')).code,404);
  }
});
