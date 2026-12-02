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
const decimal = /^\d+\.\d{2}$/;
const placeholder = /(<(?:strong|span) data-itbmo-price>)—(?=<\/)/g;

export function renderPublicPrice(template, offer, isSpanish) {
  const { currency, base_price: base, regular_price: regular } = offer ?? {};
  const valid = currency === 'USD' && typeof base === 'string' && decimal.test(base) && Number(base) > 0;
  let price = isSpanish ? 'Consulta el precio en el Planner' : 'Check the price in the Planner';
  if (valid) {
    price = 'US$' + base;
    if (typeof regular === 'string' && decimal.test(regular) && Number(regular) > Number(base)) {
      const discount = Math.round((1 - Number(base) / Number(regular)) * 100);
      price += ' <small class="itbmo-price-promotion">' + (isSpanish ? 'Promoción · Regular ' : 'Offer · Regular ') +
        '<del>US$' + regular + '</del> · ' + discount + (isSpanish ? '% de descuento' : '% off') + '</small>';
    }
  }
  return template.replace(placeholder, (_, tag) => tag + price);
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
