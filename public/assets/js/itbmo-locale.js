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

  function checkoutOffer(input,lang,{allowFree=false,includeDraft=false}={}) {
    const {currency,base_price:base,regular_price:regular}=input||{};
    const text=catalog[includeDraft ? (language(lang) || 'en') : publicLanguage(lang)];
    if(currency!=='USD'||typeof base!=='string'||!usdPrice.test(base)||!Number.isFinite(Number(base))||(!allowFree&&Number(base)<=0))return null;
    const current='US$'+base;
    if(typeof regular!=='string'||!usdPrice.test(regular)||!Number.isFinite(Number(regular))||Number(regular)<=Number(base)||Number(base)===0)return {current};
    const pct=Math.round((1-Number(base)/Number(regular))*100);
    return {current,regular:'US$'+regular,before:text.offer,after:' · '+pct+text.discount};
  }

  const planner = Object.freeze({
    en: Object.freeze({
      close: "Close",
      planner_title: "Planner",
      destinations: "Destinations",
      add_city: "+ Add another destination",
      save_destinations: "Save destinations",
      reset_planning: "Reset planning",
      special_title: "Preferences / Restrictions / Special conditions",
      travelers_title: "Travelers",
      who_travel: "Who are you traveling with?",
      mode_solo: "Just me",
      mode_group: "With others",
      gender: "Gender",
      age_range: "Age range",
      female: "Female",
      male: "Male",
      non_binary: "Non-binary",
      another_identity: "Another identity",
      na: "Prefer not to say",
      baby: "Baby (0–2)",
      preschool: "Preschool (3–5)",
      child: "Child (6–12)",
      teen: "Teen (13–17)",
      young_adult: "Young adult (18–24)",
      adult_25_34: "Adult (25–34)",
      adult_35_44: "Adult (35–44)",
      adult_45_54: "Adult (45–54)",
      adult_55_64: "Adult (55–64)",
      senior: "Senior (65+)",
      traveler_profiles: "Travel companions",
      add: "+ Add",
      remove: "− Remove",
      traveler_1: "Traveler 1",
      companion: "Companion",
      mvp_note: "*These profiles are used to adapt the itinerary to the ages and needs of the group.",
      itinerary_title: "Itinerary",
      open_info_chat: "Open Travel Concierge",
      start_planning: "Continue: start planning →",
      type_message: "Type your message...",
      send: "Send",
      export_pdf: "Export PDF",
      export_csv: "Export editable Excel",
      export_receipt: "Payment receipt",
      email: "Email all 3 files",
      choose_itinerary: "Choose this itinerary",
      info_header: "Travel Concierge · ITBMO 🌍",
      info_placeholder: "Ask me anything...",
      loading_text: "✨ ITBMO is creating your full itinerary… This may take several minutes. Don’t close this tab: you’re saving hours of planning.",
      special_placeholder: "Write your preferences, restrictions or special conditions here…"
    }),
    es: Object.freeze({
      close: "Cerrar",
      planner_title: "Planificador",
      destinations: "Destinos",
      add_city: "+ Agregar otro destino",
      save_destinations: "Guardar recorrido",
      reset_planning: "Reiniciar planificación",
      special_title: "Preferencias / Restricciones / Condiciones especiales",
      travelers_title: "Viajeros",
      who_travel: "¿Con quién viajas?",
      mode_solo: "Viajo solamente yo",
      mode_group: "Viajo acompañado",
      gender: "Género",
      age_range: "Rango de edad",
      female: "Femenino",
      male: "Masculino",
      non_binary: "No binario",
      another_identity: "Otra identidad",
      na: "Prefiero no decirlo",
      baby: "Bebé (0–2)",
      preschool: "Preescolar (3–5)",
      child: "Niño (6–12)",
      teen: "Adolescente (13–17)",
      young_adult: "Joven adulto (18–24)",
      adult_25_34: "Adulto (25–34)",
      adult_35_44: "Adulto (35–44)",
      adult_45_54: "Adulto (45–54)",
      adult_55_64: "Adulto (55–64)",
      senior: "Mayor (65+)",
      traveler_profiles: "Acompañantes",
      add: "+ Agregar",
      remove: "− Quitar",
      traveler_1: "Viajero 1",
      companion: "Acompañante",
      mvp_note: "*Estos perfiles se usan para adaptar el itinerario a las edades y necesidades del grupo.",
      itinerary_title: "Itinerario",
      open_info_chat: "Abrir Asistente de viaje",
      start_planning: "Continuar: iniciar planificación →",
      type_message: "Escribe tu mensaje...",
      send: "Enviar",
      export_pdf: "Exportar PDF",
      export_csv: "Exportar Excel editable",
      export_receipt: "Comprobante de pago",
      email: "Enviar los 3 archivos por email",
      choose_itinerary: "Elijo este itinerario",
      info_header: "Asistente de viaje · ITBMO 🌍",
      info_placeholder: "Pregúntame lo que quieras…",
      loading_text: "✨ ITBMO está creando tu itinerario completo… Esto puede tardar varios minutos. No cierres esta pestaña: estás ahorrando horas de planificación.",
      special_placeholder: "Escribe aquí tus preferencias, restricciones o condiciones especiales…"
    })
  });
  const policies = Object.freeze({
    refund: Object.freeze({ es: '/reembolsos', en: '/refund-policy' }),
    privacy: Object.freeze({ es: '/privacidad-cookies', en: '/privacy-cookies' }),
    terms: Object.freeze({ es: '/terminos', en: '/terms' }),
    compliance: Object.freeze({ es: '/cumplimiento', en: '/compliance' }),
    support: Object.freeze({ es: '/soporte-contacto', en: '/support-contact' })
  });
  const policyLabels = Object.freeze({
    es: Object.freeze({ refund: 'Reembolsos', privacy: 'Privacidad', terms: 'Términos', compliance: 'Cumplimiento', support: 'Soporte' }),
    en: Object.freeze({ refund: 'Refund Policy', privacy: 'Privacy', terms: 'Terms', compliance: 'Compliance', support: 'Support' })
  });

  function plannerText(key, lang) {
    const labels = planner[publicLanguage(lang)];
    return Object.hasOwn(labels, key) ? labels[key] : '';
  }

  function policyLink(key, lang) {
    if (!Object.hasOwn(policies, key)) return null;
    const active = publicLanguage(lang);
    return { href: policies[key][active], label: policyLabels[active][key] };
  }

  const api=Object.freeze({catalog,language,publicLanguage,formatNumber,formatCurrency,formatDate,checkoutOffer,plannerText,policyLink});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.ITBMOLocale=api;
})(globalThis);
