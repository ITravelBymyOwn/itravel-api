import locale from '../../public/assets/js/itbmo-locale.js';
import { localizeAbout, localizeDestinationDetail, localizeEnglishSample, localizeHome, localizePricing, localizeSupportPolicy, localizeTravelPage, previewPricingLanguage } from './pricing-locales.mjs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { commercePricing } from './promo-engine.js';

const policyPages = {
  'support-es': ['support', 'support-contact'],
  'support-en': ['support', 'support-contact-en'],
  'refund-es': ['refund', 'refund-policy-es'],
  'refund-en': ['refund', 'refund-policy'],
  'compliance-es': ['compliance', 'compliance-es'],
  'compliance-en': ['compliance', 'compliance'],
  'affiliates-es': ['affiliates', 'ads-affiliates'],
  'affiliates-en': ['affiliates', 'ads-affiliates-en'],
  'terms-es': ['terms', 'terms'],
  'terms-en': ['terms', 'terms-en'],
  'terms': ['terms','terms'],
  'privacy-es': ['privacy', 'privacy-cookies'],
  'privacy-en': ['privacy', 'privacy-cookies-en']
};
const destinationSlugs = new Set(['paris','rome','santorini','iceland','istanbul','rio-de-janeiro','bariloche','egypt','tromso','patagonia']);
const pages = {
  "destination-detail": () => null,
  "auth-confirmed": () => readFile(join(process.cwd(), "public/auth-confirmed.html"), "utf8"),
  planner: () => readFile(join(process.cwd(), "public/planner.html"), "utf8"),
  ...Object.fromEntries(Object.entries(policyPages).map(([key, [,file]]) =>
    [key, () => readFile(join(process.cwd(), 'public', file+'.html'), 'utf8')])),
  "how": () => readFile(join(process.cwd(), "public/how-it-works.html"), "utf8"),
  "destinations": () => readFile(join(process.cwd(), 'public/destinations.html'), 'utf8'),
  "sample": () => readFile(join(process.cwd(), 'public/sample-itinerary.html'), 'utf8'),
  "resources": () => readFile(join(process.cwd(), 'public/resources.html'), 'utf8'),
  "collaborate": () => readFile(join(process.cwd(), 'public/partner-with-itbmo.html'), 'utf8'),
  "about": () => readFile(join(process.cwd(), 'public/about-itbmo.html'), 'utf8'),
  "home": () => readFile(join(process.cwd(), 'public/preview-home.html'), 'utf8'),
  "home-en": () => readFile(join(process.cwd(), 'public/preview-home-en.html'), 'utf8'),
  "prices": () => readFile(join(process.cwd(), 'public/precios.html'), 'utf8'),
  "pricing": () => readFile(join(process.cwd(), 'public/pricing.html'), 'utf8'),
  "terms": () => readFile(join(process.cwd(), 'public/terms.html'), 'utf8'),
  "terms-en": () => readFile(join(process.cwd(), 'public/terms-en.html'), 'utf8')
};
// The reviewed six-language surface may be activated on main only with explicit launch configuration.
const sixLanguagesEnabled = process.env.VERCEL_ENV === 'preview' ||
  (process.env.VERCEL_ENV === 'production' && process.env.VERCEL_GIT_COMMIT_REF === 'main' && process.env.ITBMO_SIX_LANGUAGES_ENABLED === 'true');
const spanish = new Set(['home', 'prices', 'terms']);
const placeholder = /(<(?:strong|span) data-itbmo-price>)—(?=<\/)/g;

export function renderPublicPrice(template, offer, isSpanish, draftLanguage) {
  const lang=draftLanguage || (isSpanish?'es':'en');
  const price=locale.checkoutOffer(offer,lang,{includeDraft: Boolean(draftLanguage)});
  const rendered=!price?locale.catalog[lang].priceMissing:
    price.regular?price.current+' <small class="itbmo-price-promotion">'+price.before+
      '<del>'+price.regular+'</del>'+price.after+'</small>':price.current;
  return template.replace(placeholder,(_,tag)=>tag+rendered);
}

export default async function publicPage(req, res) {
  const page = req.query?.page;
  if (typeof page !== 'string' || !Object.hasOwn(pages, page)) return res.status(404).end();
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).end();
  }
  if(page==='destination-detail'){
    const slug=req.query?.destination;
    if(typeof slug!=='string'||!destinationSlugs.has(slug))return res.status(404).end();
    const template=await readFile(join(process.cwd(),'public',`destination-${slug}.html`),'utf8');
    const draft=sixLanguagesEnabled?previewPricingLanguage(req.query?.lang):null;
    res.setHeader('Content-Type','text/html; charset=utf-8');
    if(draft){res.setHeader('X-Robots-Tag','noindex, follow');res.setHeader('Cache-Control','no-store');}
    return req.method==='HEAD'?res.status(200).end():res.status(200).send(draft?localizeDestinationDetail(template,draft):template);
  }
  let template = await pages[page]();
  if (page === 'planner' || page === 'auth-confirmed') {
    const draft = sixLanguagesEnabled ? previewPricingLanguage(req.query?.lang) : null;
    if (draft) {
      template = template.replace(/<html lang="(?:en|es)">/, '<html lang="'+draft+'" data-preview-planner-language>');
      res.setHeader('X-Robots-Tag', 'noindex, follow');
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return req.method === 'HEAD' ? res.status(200).end() : res.status(200).send(template);
  }
  if (Object.hasOwn(policyPages, page)) {
    const lang = page.endsWith('-es') || page==='terms' ? 'es' : 'en';
    if (sixLanguagesEnabled) {
      const draft = lang === 'en' ? previewPricingLanguage(req.query?.lang) : null;
      template = localizeSupportPolicy(template, draft || lang, policyPages[page][0]);
      if (draft) res.setHeader('X-Robots-Tag', 'noindex, follow');
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    if(req.method==='HEAD')return res.status(200).end();
    if(policyPages[page][0]==='terms'){
      let offer;
      try{offer=await commercePricing();}catch(error){console.warn('Public pricing unavailable',error?.name);}
      const draft=lang==='en'&&sixLanguagesEnabled?previewPricingLanguage(req.query?.lang):null;
      template=renderPublicPrice(template,offer,lang==='es',draft);
    }
    return res.status(200).send(template);
  }
  if (['about','resources','collaborate','destinations','how'].includes(page)) {
    const draft = sixLanguagesEnabled ? previewPricingLanguage(req.query?.lang) : null;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    if (draft) res.setHeader('X-Robots-Tag', 'noindex, follow');
    if (req.method === 'HEAD') return res.status(200).end();
    return res.status(200).send(!draft ? template : page === 'about' ? localizeAbout(template,draft) : localizeTravelPage(template,draft,page));
  }
  const isPreviewPricing = sixLanguagesEnabled && ['prices','pricing'].includes(page);
  const isPreviewHome = sixLanguagesEnabled && ['home','home-en'].includes(page);
  const isPreviewSample = sixLanguagesEnabled && page === 'sample';
  const draft = (isPreviewPricing && page === 'pricing') || (isPreviewHome && page === 'home-en') || isPreviewSample
    ? previewPricingLanguage(req.query?.lang) : null;
  if (isPreviewHome) template = template.replace(/(itbmo-growth\.js\?v=)[\d.]+/, (_, prefix) => prefix+'310');
  if (isPreviewHome && draft) {
    template = localizeHome(template, draft);
    res.setHeader('X-Robots-Tag', 'noindex, follow');
  }
  if (isPreviewSample && draft) {
    const shell = await pages.destinations();
    const nav = shell.match(/<header class="g-header">[\s\S]*?<\/header>/)?.[0];
    if (nav) template = template.replace('<header class="g-header"></header>', nav);
    const mobile = shell.match(/<nav[^>]*data-mobile-nav[^>]*>[\s\S]*?<\/nav>/)?.[0];
    if (mobile) template = template.replace('</header>', '</header>'+mobile);
    const footer = shell.match(/<footer class="g-footer">[\s\S]*?<\/footer>/)?.[0];
    if (footer) template = template.replace(/<footer class="g-footer">[\s\S]*?<\/footer>/, footer);
    template = localizeTravelPage(template, draft, 'sample');
    res.setHeader('X-Robots-Tag', 'noindex, follow');
  }
  if (isPreviewSample && !draft) template = localizeEnglishSample(template);
  if (isPreviewPricing) template = localizePricing(template, draft || (page==='prices'?'es':'en'));
  let offer;
  try {
    offer = await commercePricing();
  } catch (error) {
    console.warn('Public pricing unavailable', error?.name);
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'HEAD') return res.status(200).end();
  return res.status(200).send(renderPublicPrice(template, offer, spanish.has(page), draft));
}
