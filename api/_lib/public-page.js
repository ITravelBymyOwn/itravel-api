import locale from '../../public/assets/js/itbmo-locale.js';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { commercePricing } from './promo-engine.js';

const pages = {
  "home": () => readFile(join(process.cwd(), 'public/preview-home.html'), 'utf8'),
  "home-en": () => readFile(join(process.cwd(), 'public/preview-home-en.html'), 'utf8'),
  "prices": () => readFile(join(process.cwd(), 'public/precios.html'), 'utf8'),
  "pricing": () => readFile(join(process.cwd(), 'public/pricing.html'), 'utf8'),
  "terms": () => readFile(join(process.cwd(), 'public/terms.html'), 'utf8'),
  "terms-en": () => readFile(join(process.cwd(), 'public/terms-en.html'), 'utf8')
};
const spanish = new Set(['home', 'prices', 'terms']);
const placeholder = /(<(?:strong|span) data-itbmo-price>)—(?=<\/)/g;

export function renderPublicPrice(template, offer, isSpanish) {
  const lang=isSpanish?'es':'en';
  const price=locale.checkoutOffer(offer,lang);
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
  const template = await pages[page]();
  let offer;
  try {
    offer = await commercePricing();
  } catch (error) {
    console.warn('Public pricing unavailable', error?.name);
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'HEAD') return res.status(200).end();
  return res.status(200).send(renderPublicPrice(template, offer, spanish.has(page)));
}
