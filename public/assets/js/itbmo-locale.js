(function (root) {
  'use strict';

  const catalog = Object.freeze({
    es:Object.freeze({ name:'Español', locale:'es-CR', live:true, priceMissing:'Consulta el precio en el Planner', offer:'Promoción · Regular ', discount:'% de descuento' }),
    en:Object.freeze({ name:'English', locale:'en-US', live:true, priceMissing:'Check the price in the Planner', offer:'Offer · Regular ', discount:'% off' }),
    de:Object.freeze({ name:'Deutsch', locale:'de-DE', live:false, priceMissing:'Preis im Planer ansehen', offer:'Angebot · Regulär ', discount:'% Rabatt' }),
    fr:Object.freeze({ name:'Français', locale:'fr-FR', live:false, priceMissing:'Consultez le prix dans le planificateur', offer:'Offre · Prix habituel ', discount:' % de réduction' }),
    'pt-BR':Object.freeze({ name:'Português (Brasil)', locale:'pt-BR', live:false, priceMissing:'Veja o preço no planejador', offer:'Oferta · Preço normal ', discount:'% de desconto' }),
    it:Object.freeze({ name:'Italiano', locale:'it-IT', live:false, priceMissing:'Consulta il prezzo nel planner', offer:'Offerta · Prezzo normale ', discount:'% di sconto' })
  });
  const currencyCode = /^[A-Z]{3}$/;
  const usdPrice = /^\d+\.\d{2}$/;
  const calendarDate = /^\d{4}-\d{2}-\d{2}$/;

  function language(value) {
    if(typeof value!=='string') return null;
    const tag=value.trim().replace(/_/g,'-').toLowerCase();
    if(!/^[a-z]{2}(?:-[a-z0-9]{2,8})*$/.test(tag))return null;
    const base=tag.split('-')[0];
    return base==='pt'?'pt-BR':Object.hasOwn(catalog,base)?base:null;
  }

  function publicLanguage(value,fallback='en') {
    const found=language(value), backup=language(fallback);
    return catalog[found]?.live?found:catalog[backup]?.live?backup:'en';
  }

  function formatNumber(value,lang,options) {
    const locale=catalog[language(lang)||'en'].locale;
    return Number.isFinite(value)?new Intl.NumberFormat(locale,options).format(value):'';
  }
  function formatCurrency(value,currency,lang) {
    return currencyCode.test(currency)?formatNumber(value,lang,{style:'currency',currency}):'';
  }
  function formatDate(value,lang) {
    if(typeof value!=='string'||!calendarDate.test(value))return '';
    const date=new Date(value+'T00:00:00Z');
    if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)return '';
    return new Intl.DateTimeFormat(catalog[language(lang)||'en'].locale,{dateStyle:'medium',timeZone:'UTC'}).format(date);
  }

  function checkoutOffer(input,lang,{allowFree=false}={}) {
    const {currency,base_price:base,regular_price:regular}=input||{};
    const text=catalog[publicLanguage(lang)];
    if(currency!=='USD'||typeof base!=='string'||!usdPrice.test(base)||!Number.isFinite(Number(base))||(!allowFree&&Number(base)<=0))return null;
    const current='US$'+base;
    if(typeof regular!=='string'||!usdPrice.test(regular)||!Number.isFinite(Number(regular))||Number(regular)<=Number(base)||Number(base)===0)return {current};
    const pct=Math.round((1-Number(base)/Number(regular))*100);
    return {current,regular:'US$'+regular,before:text.offer,after:' · '+pct+text.discount};
  }

  const api=Object.freeze({catalog,language,publicLanguage,formatNumber,formatCurrency,formatDate,checkoutOffer});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.ITBMOLocale=api;
})(globalThis);
