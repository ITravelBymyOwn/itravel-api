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
    "de": Object.freeze({
  "close": "Schließen",
  "planner_title": "Reiseplaner",
  "destinations": "Reiseziele",
  "add_city": "+ Weiteres Reiseziel hinzufügen",
  "save_destinations": "Reiseziele speichern",
  "reset_planning": "Planung zurücksetzen",
  "special_title": "Vorlieben / Einschränkungen / Besondere Bedingungen",
  "travelers_title": "Reisende",
  "who_travel": "Mit wem reist du?",
  "mode_solo": "Allein",
  "mode_group": "Mit anderen",
  "gender": "Geschlecht",
  "age_range": "Altersgruppe",
  "female": "Weiblich",
  "male": "Männlich",
  "non_binary": "Nichtbinär",
  "another_identity": "Andere Identität",
  "na": "Keine Angabe",
  "baby": "Baby (0–2)",
  "preschool": "Vorschulkind (3–5)",
  "child": "Kind (6–12)",
  "teen": "Jugendliche (13–17)",
  "young_adult": "Junge Erwachsene (18–24)",
  "adult_25_34": "Erwachsene (25–34)",
  "adult_35_44": "Erwachsene (35–44)",
  "adult_45_54": "Erwachsene (45–54)",
  "adult_55_64": "Erwachsene (55–64)",
  "senior": "Senioren (65+)",
  "traveler_profiles": "Reisebegleitung",
  "add": "+ Hinzufügen",
  "remove": "− Entfernen",
  "traveler_1": "Reisende Person 1",
  "companion": "Begleitperson",
  "mvp_note": "*Diese Profile helfen, die Reiseroute an das Alter und die Bedürfnisse der Gruppe anzupassen.",
  "itinerary_title": "Reiseroute",
  "open_info_chat": "Reiseassistent öffnen",
  "start_planning": "Weiter: Planung starten →",
  "type_message": "Schreibe deine Nachricht …",
  "send": "Senden",
  "export_pdf": "PDF exportieren",
  "export_csv": "Bearbeitbare Excel-Datei exportieren",
  "export_receipt": "Zahlungsbeleg",
  "email": "Alle 3 Dateien per E-Mail senden",
  "choose_itinerary": "Diese Reiseroute wählen",
  "info_header": "Reiseassistent · ITBMO 🌍",
  "info_placeholder": "Frag mich, was du möchtest …",
  "loading_text": "✨ ITBMO erstellt deine vollständige Reiseroute … Das kann einige Minuten dauern. Schließe diesen Tab nicht: Du sparst Stunden an Planung.",
  "special_placeholder": "Beschreibe hier deine Vorlieben, Einschränkungen oder besonderen Bedingungen …"
}),
    "fr": Object.freeze({
  "close": "Fermer",
  "planner_title": "Planificateur",
  "destinations": "Destinations",
  "add_city": "+ Ajouter une destination",
  "save_destinations": "Enregistrer les destinations",
  "reset_planning": "Réinitialiser la planification",
  "special_title": "Préférences / Restrictions / Conditions particulières",
  "travelers_title": "Voyageurs",
  "who_travel": "Avec qui voyagez-vous ?",
  "mode_solo": "Seul(e)",
  "mode_group": "Avec d’autres personnes",
  "gender": "Genre",
  "age_range": "Tranche d’âge",
  "female": "Féminin",
  "male": "Masculin",
  "non_binary": "Non binaire",
  "another_identity": "Autre identité",
  "na": "Je préfère ne pas répondre",
  "baby": "Bébé (0–2)",
  "preschool": "Enfant préscolaire (3–5)",
  "child": "Enfant (6–12)",
  "teen": "Adolescent (13–17)",
  "young_adult": "Jeune adulte (18–24)",
  "adult_25_34": "Adulte (25–34)",
  "adult_35_44": "Adulte (35–44)",
  "adult_45_54": "Adulte (45–54)",
  "adult_55_64": "Adulte (55–64)",
  "senior": "Senior (65+)",
  "traveler_profiles": "Compagnons de voyage",
  "add": "+ Ajouter",
  "remove": "− Retirer",
  "traveler_1": "Voyageur 1",
  "companion": "Compagnon",
  "mvp_note": "*Ces profils permettent d’adapter l’itinéraire à l’âge et aux besoins du groupe.",
  "itinerary_title": "Itinéraire",
  "open_info_chat": "Ouvrir l’assistant de voyage",
  "start_planning": "Continuer : commencer la planification →",
  "type_message": "Écrivez votre message…",
  "send": "Envoyer",
  "export_pdf": "Exporter en PDF",
  "export_csv": "Exporter en Excel modifiable",
  "export_receipt": "Reçu de paiement",
  "email": "Envoyer les 3 fichiers par e-mail",
  "choose_itinerary": "Choisir cet itinéraire",
  "info_header": "Assistant de voyage · ITBMO 🌍",
  "info_placeholder": "Posez-moi vos questions…",
  "loading_text": "✨ ITBMO crée votre itinéraire complet… Cela peut prendre quelques minutes. Ne fermez pas cet onglet : vous économisez des heures de planification.",
  "special_placeholder": "Indiquez vos préférences, restrictions ou conditions particulières…"
}),
    "pt-BR": Object.freeze({
  "close": "Fechar",
  "planner_title": "Planejador",
  "destinations": "Destinos",
  "add_city": "+ Adicionar outro destino",
  "save_destinations": "Salvar destinos",
  "reset_planning": "Reiniciar planejamento",
  "special_title": "Preferências / Restrições / Condições especiais",
  "travelers_title": "Viajantes",
  "who_travel": "Com quem você viaja?",
  "mode_solo": "Viajo sozinho(a)",
  "mode_group": "Com outras pessoas",
  "gender": "Gênero",
  "age_range": "Faixa etária",
  "female": "Feminino",
  "male": "Masculino",
  "non_binary": "Não binário",
  "another_identity": "Outra identidade",
  "na": "Prefiro não informar",
  "baby": "Bebê (0–2)",
  "preschool": "Pré-escolar (3–5)",
  "child": "Criança (6–12)",
  "teen": "Adolescente (13–17)",
  "young_adult": "Jovem adulto (18–24)",
  "adult_25_34": "Adulto (25–34)",
  "adult_35_44": "Adulto (35–44)",
  "adult_45_54": "Adulto (45–54)",
  "adult_55_64": "Adulto (55–64)",
  "senior": "Idoso (65+)",
  "traveler_profiles": "Companheiros de viagem",
  "add": "+ Adicionar",
  "remove": "− Remover",
  "traveler_1": "Viajante 1",
  "companion": "Acompanhante",
  "mvp_note": "*Esses perfis ajudam a adaptar o roteiro às idades e necessidades do grupo.",
  "itinerary_title": "Roteiro",
  "open_info_chat": "Abrir assistente de viagem",
  "start_planning": "Continuar: iniciar planejamento →",
  "type_message": "Digite sua mensagem…",
  "send": "Enviar",
  "export_pdf": "Exportar PDF",
  "export_csv": "Exportar Excel editável",
  "export_receipt": "Comprovante de pagamento",
  "email": "Enviar os 3 arquivos por e-mail",
  "choose_itinerary": "Escolher este roteiro",
  "info_header": "Assistente de viagem · ITBMO 🌍",
  "info_placeholder": "Pergunte o que quiser…",
  "loading_text": "✨ A ITBMO está criando seu roteiro completo… Isso pode levar alguns minutos. Não feche esta aba: você está economizando horas de planejamento.",
  "special_placeholder": "Escreva aqui suas preferências, restrições ou condições especiais…"
}),
    "it": Object.freeze({
  "close": "Chiudi",
  "planner_title": "Pianificatore",
  "destinations": "Destinazioni",
  "add_city": "+ Aggiungi un’altra destinazione",
  "save_destinations": "Salva destinazioni",
  "reset_planning": "Reimposta pianificazione",
  "special_title": "Preferenze / Restrizioni / Condizioni speciali",
  "travelers_title": "Viaggiatori",
  "who_travel": "Con chi viaggi?",
  "mode_solo": "Da solo/a",
  "mode_group": "Con altre persone",
  "gender": "Genere",
  "age_range": "Fascia d’età",
  "female": "Femminile",
  "male": "Maschile",
  "non_binary": "Non binario",
  "another_identity": "Altra identità",
  "na": "Preferisco non rispondere",
  "baby": "Neonato (0–2)",
  "preschool": "Età prescolare (3–5)",
  "child": "Bambino (6–12)",
  "teen": "Adolescente (13–17)",
  "young_adult": "Giovane adulto (18–24)",
  "adult_25_34": "Adulto (25–34)",
  "adult_35_44": "Adulto (35–44)",
  "adult_45_54": "Adulto (45–54)",
  "adult_55_64": "Adulto (55–64)",
  "senior": "Senior (65+)",
  "traveler_profiles": "Compagni di viaggio",
  "add": "+ Aggiungi",
  "remove": "− Rimuovi",
  "traveler_1": "Viaggiatore 1",
  "companion": "Accompagnatore",
  "mvp_note": "*Questi profili servono ad adattare l’itinerario all’età e alle esigenze del gruppo.",
  "itinerary_title": "Itinerario",
  "open_info_chat": "Apri assistente di viaggio",
  "start_planning": "Continua: inizia la pianificazione →",
  "type_message": "Scrivi il tuo messaggio…",
  "send": "Invia",
  "export_pdf": "Esporta PDF",
  "export_csv": "Esporta Excel modificabile",
  "export_receipt": "Ricevuta di pagamento",
  "email": "Invia tutti e 3 i file via e-mail",
  "choose_itinerary": "Scegli questo itinerario",
  "info_header": "Assistente di viaggio · ITBMO 🌍",
  "info_placeholder": "Chiedimi quello che vuoi…",
  "loading_text": "✨ ITBMO sta creando il tuo itinerario completo… Potrebbero volerci alcuni minuti. Non chiudere questa scheda: stai risparmiando ore di pianificazione.",
  "special_placeholder": "Scrivi qui preferenze, restrizioni o condizioni speciali…"
}),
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
    "de": Object.freeze({"refund":"Erstattungen","privacy":"Datenschutz","terms":"Nutzungsbedingungen","compliance":"Compliance","support":"Support"}),
    "fr": Object.freeze({"refund":"Remboursements","privacy":"Confidentialité","terms":"Conditions","compliance":"Conformité","support":"Assistance"}),
    "pt-BR": Object.freeze({"refund":"Reembolsos","privacy":"Privacidade","terms":"Termos","compliance":"Conformidade","support":"Suporte"}),
    "it": Object.freeze({"refund":"Rimborsi","privacy":"Privacy","terms":"Condizioni","compliance":"Conformità","support":"Assistenza"}),
    es: Object.freeze({ refund: 'Reembolsos', privacy: 'Privacidad', terms: 'Términos', compliance: 'Cumplimiento', support: 'Soporte' }),
    en: Object.freeze({ refund: 'Refund Policy', privacy: 'Privacy', terms: 'Terms', compliance: 'Compliance', support: 'Support' })
  });

  function plannerText(key, lang, {includeDraft=false}={}) {
    const labels = planner[includeDraft ? (language(lang) || 'en') : publicLanguage(lang)];
    return Object.hasOwn(labels, key) ? labels[key] : '';
  }

  function policyLink(key, lang, {includeDraft=false}={}) {
    if (!Object.hasOwn(policies, key)) return null;
    const active = includeDraft ? (language(lang) || 'en') : publicLanguage(lang);
    const routeLanguage = Object.hasOwn(policies[key], active) ? active : 'en';
    const translated = includeDraft && active !== routeLanguage && ['refund','compliance','support','terms','privacy'].includes(key);
    const path = policies[key][routeLanguage];
    return { href: translated ? path+'?lang='+active : path, label: policyLabels[active][key] };
  }

  const api=Object.freeze({catalog,language,publicLanguage,formatNumber,formatCurrency,formatDate,checkoutOffer,plannerText,policyLink});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.ITBMOLocale=api;
})(globalThis);
