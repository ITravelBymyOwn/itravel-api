import locale from '../../public/assets/js/itbmo-locale.js';
import { localizeAbout, localizePricing, localizeTravelPage, previewPricingLanguage } from './pricing-locales.mjs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { commercePricing } from './promo-engine.js';

const pages = {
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
  let template = await pages[page]();
  if (['about','resources','collaborate'].includes(page)) {
    const draft = process.env.VERCEL_ENV === 'preview' ? previewPricingLanguage(req.query?.lang) : null;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'HEAD') return res.status(200).end();
    return res.status(200).send(!draft ? template : page === 'about' ? localizeAbout(template,draft) : localizeTravelPage(template,draft,page));
  }
  const isPreviewPricing = process.env.VERCEL_ENV === 'preview' && ['prices','pricing'].includes(page);
  const draft = isPreviewPricing && page === 'pricing' ? previewPricingLanguage(req.query?.lang) : null;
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
