(() => {
  const languageKey = 'itbmo_site_language';
  const query = new URLSearchParams(location.search);
  const returnToAccounting = query.get('return') === 'accounting';
  const requestedLanguage = returnToAccounting ? 'es' : query.get('lang');
  let savedLanguage;
  try { savedLanguage = localStorage.getItem(languageKey); } catch {}
  const locale = window.ITBMOLocale;
  const lang = locale.language(requestedLanguage) || locale.language(savedLanguage) || 'es';
  const translate = english => window.ITBMOCreatorLocales.text(english, lang);
  const t = (es, english) => lang === 'es' ? es : translate(english);
  const el = id => document.getElementById(id);
  const money = new Intl.NumberFormat(locale.catalog[lang].locale, { style: 'currency', currency: 'USD' });
  const count = value => locale.formatNumber(Number(value || 0), lang);
  const percentage = value => locale.formatNumber(Number(value) / 100, lang, { style: 'percent', maximumFractionDigits: 2 });
  const usd = cents => money.format(Number(cents || 0) / 100);
  const date = value => new Intl.DateTimeFormat(locale.catalog[lang].locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value));
  const storageKey = 'itbmo_session_token';
  const linkedCode = query.get('colaborador');
  let token = localStorage.getItem(storageKey);
  window.addEventListener('storage', event => {
    if ((event.key === storageKey || event.key === null) && localStorage.getItem(storageKey) !== token) location.reload();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted && localStorage.getItem(storageKey) !== token) location.reload();
  });

  document.documentElement.lang = lang;
  document.title = t('I Travel By My Own · Colaboradores', 'I Travel By My Own · Creator portal');
  const picker = el('language');
  const pickerSummary = picker.querySelector('summary');
  pickerSummary.setAttribute('aria-label', t('Idioma', 'Language') + ' · ' + locale.catalog[lang].name);
  picker.querySelector('.g-language-panel').setAttribute('aria-label', t('Idioma', 'Language'));
  for (const button of picker.querySelectorAll('[data-site-lang]')) {
    const targetLanguage = button.dataset.siteLang;
    const active = targetLanguage === lang;
    if (active) {
      button.setAttribute('aria-current', 'true');
      el('language-code').textContent = button.querySelector('.g-language-code').textContent;
    }
    button.addEventListener('click', () => {
      try { localStorage.setItem(languageKey, targetLanguage); } catch {}
      if (active) {
        picker.open = false;
        pickerSummary.focus();
        return;
      }
      const url = new URL(location.href);
      url.searchParams.set('lang', targetLanguage);
      location.assign(url.href);
    });
  }
  document.addEventListener('pointerdown', event => {
    if (picker.open && !picker.contains(event.target)) picker.open = false;
  });
  picker.addEventListener('keydown', event => {
    if (event.key === 'Escape' && picker.open) {
      picker.open = false;
      pickerSummary.focus();
    }
  });
  const policyLanguage = lang;
  for (const [id, policy] of [['registration-terms', 'terms'], ['registration-privacy', 'privacy']]) {
    const link = el(id);
    link.href = locale.policyLink(policy, policyLanguage, {includeDraft:true}).href;
    link.hreflang = policyLanguage;
  }
  if (lang !== 'es') {
    el('title').firstChild.textContent = translate('Inspire their ');
    el('title').querySelector('span').textContent = translate('next trip.');
    const home = lang === 'en' ? '/english' : '/english?lang='+lang;
    el('home').href = home;
    el('home-button').href = home;
    el('home-button').textContent = translate('Home');
    el('intro').textContent = translate('Your audience gets a discount on their itinerary. You earn a commission when someone buys with your code.');
    el('register').textContent = translate('Create my ITBMO account');
    el('enroll-title').textContent = translate('Generate your creator code');
    el('enroll-offer').textContent = translate('Fill in these two details. We will email your ITBMO account once the team sets your discount and commission.');
    el('payout-help').textContent = translate('Use the PayPal email where you will receive commissions in the test environment.');
    el('enroll-name').textContent = translate('Display name');
    el('enroll-email').textContent = translate('PayPal Sandbox email');
    el('enroll').textContent = translate('Generate my code');
    el('access-title').textContent = translate('Creator portal');
    el('access-description').textContent = translate('Sign in with your Preview account to get your code and track your commissions.');
    el('access-preview').textContent = translate('Test access is waiting for the Preview user database to be connected.');
    el('skip-link').textContent = translate('Skip to content');
    el('steps').setAttribute('aria-label', translate('How it works'));
    el('step-code').textContent = translate('Get your code');
    el('step-code-description').textContent = translate('ITBMO generates it and lets you know when it is active.');
    el('step-share').textContent = translate('Share your link');
    el('step-share-description').textContent = translate('Share your link once the discount is active.');
    el('step-results').textContent = translate('Track your earnings');
    el('step-results-description').textContent = translate('See purchases, generated itineraries, and payouts in your dashboard.');
    el('dashboard').setAttribute('aria-label', translate('Account statement'));
    el('email-label').textContent = translate('Email');
    el('password-label').textContent = translate('Password');
    el('signin').textContent = translate('Sign in');
    el('resend-confirmation').textContent = translate('Resend confirmation email');
    for (const [id, label] of Object.entries({
      'registration-title': 'Create your ITBMO account',
      'registration-description': 'You can also use this Preview account to sign in to the Planner in this environment.',
      'registration-name': 'Name',
      'registration-email': 'Email',
      'registration-password': 'Password',
      'registration-password-rule': 'At least 8 characters, including uppercase, lowercase and a number.',
      'registration-password-confirmation': 'Confirm password',
      'registration-consent-label': 'I accept the Terms of Use and acknowledge the Privacy Policy.',
      'registration-terms': 'Terms of Use',
      'registration-privacy': 'Privacy Policy',
      'create-account': 'Create account',
      'back-to-login': 'Back to sign in'
    })) el(id).textContent = translate(label);
    if (policyLanguage !== lang) {
      for (const id of ['registration-terms', 'registration-privacy']) {
        el(id).append(' (EN)');
      }
    }
  }

  el('admin-planner-link').addEventListener('click', () => {
    try { sessionStorage.removeItem('itbmo_guest_session_token'); } catch {}
    try { sessionStorage.setItem('itbmo_planner_tab_established_v2', '1'); } catch {}
  });
  if (returnToAccounting) {
    el('language').hidden = true;
    el('entry').classList.add('creator-entry--accounting');
    el('entry').querySelector('.creator-intro').hidden = true;
    el('access-title').textContent = t('Acceso a Contabilidad', 'Accounting sign-in');
    el('access-description').textContent = t('Ingresa con tu cuenta de administrador de ITBMO.', 'Sign in with your ITBMO administrator account.');
  }

  const password = el('creator-password');
  const passwordToggle = el('password-toggle');

  function setPasswordVisibility(visible) {
    const label = visible
      ? t('Ocultar contraseña', 'Hide password')
      : t('Mostrar contraseña', 'Show password');
    password.type = visible ? 'text' : 'password';
    passwordToggle.setAttribute('aria-label', label);
    passwordToggle.title = label;
    el('password-toggle-slash').toggleAttribute('hidden', !visible);
  }

  setPasswordVisibility(false);
  passwordToggle.addEventListener('click', () => setPasswordVisibility(password.type === 'password'));

  async function request(action, data = {}) {
    const response = await fetch('/api/payment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...data, action, session_token: token })
    });
    return response.json();
  }

  function section(title) {
    const node = document.createElement('section');
    node.className = 'card';
    const heading = document.createElement('h2');
    heading.textContent = title;
    node.append(heading);
    el('dashboard').append(node);
    return node;
  }

  function table(container, labels, rows) {
    const wrap = document.createElement('div');
    wrap.className = 'wrap';
    const tableNode = document.createElement('table');
    const header = tableNode.createTHead().insertRow();
    for (const label of labels) {
      const cell = document.createElement('th');
      cell.scope = 'col';
      cell.textContent = label;
      header.append(cell);
    }
    const body = tableNode.createTBody();
    addTableRows(body, rows);
    if (!rows.length) {
      const cell = body.insertRow().insertCell();
      cell.colSpan = labels.length;
      cell.textContent = t('Aún no hay registros.', 'No records yet.');
    }
    wrap.append(tableNode);
    container.append(wrap);
    return body;
  }

  function addTableRows(body, rows) {
    for (const values of rows) {
      const row = body.insertRow();
      for (const value of values) {
        const cell = row.insertCell();
        if (value instanceof Node) cell.append(value);
        else cell.textContent = value;
      }
    }
  }

  function creatorLink(code, channel = 'creator') {
    const url = new URL('/planner.html', location.origin);
    const source = ['youtube','instagram','tiktok','creator'].includes(channel) ? channel : 'creator';
    url.search = new URLSearchParams({
      lang: locale.publicLanguage(lang), promo: code, creator: code,
      utm_source: source, utm_medium: 'creator', utm_campaign: 'creator_partnership'
    });
    const link = document.createElement('a');
    link.href = url;
    link.textContent = t('Abrir enlace', 'Open link');
    return link;
  }

  function copyButton(label, value, feedback) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'g-button g-button--ghost g-button--compact';
    button.textContent = label;
    button.addEventListener('click', async () => {
      const status = feedback || el('copy-status');
      try {
        await navigator.clipboard.writeText(typeof value==='function'?value():value);
        status.textContent = t('Copiado al portapapeles.', 'Copied to clipboard.');
      } catch {
        status.textContent = t('Selecciona y copia el texto del campo.', 'Select and copy the text from the field.');
      }
    });
    return button;
  }

  function sharePanel(code) {
    const panel = section(t('Comparte tu código', 'Share your code'));
    panel.classList.add('creator-share');
    for (const [label, value, action] of [
      [t('Código', 'Code'), code, t('Copiar código', 'Copy code')],
      [t('Enlace de compra', 'Purchase link'), creatorLink(code).href, t('Copiar enlace', 'Copy link')]
    ]) {
      const row = document.createElement('div');
      row.className = 'creator-share-row';
      const field = document.createElement('label');
      const input = document.createElement('input');
      input.readOnly = true;
      input.value = value;
      field.append(label, input);
      row.append(field, copyButton(action, value));
      panel.append(row);
    }
    // One commercial code; channel-specific links enable measurement without
    // changing the promotion, commission, language or environment.
    const channelLabel = {es:'Enlaces por canal',en:'Links by channel',de:'Links nach Kanal',fr:'Liens par canal','pt-BR':'Links por canal',it:'Link per canale'};
    const heading = document.createElement('h3');
    heading.textContent = channelLabel[lang] || channelLabel.en;
    panel.append(heading);
    for (const [channel, label] of [['youtube','YouTube'],['instagram','Instagram'],['tiktok','TikTok']]) {
      const row = document.createElement('div');
      row.className = 'creator-share-row';
      const field = document.createElement('label');
      const input = document.createElement('input');
      input.readOnly = true;
      input.value = creatorLink(code,channel).href;
      field.append(label,input);
      row.append(field,copyButton(t('Copiar enlace','Copy link'),input.value));
      panel.append(row);
    }
    const status = document.createElement('p');
    status.id = 'copy-status';
    status.setAttribute('role', 'status');
    panel.append(status,websiteAdPanel(code,false));
  }

  function websiteAdPanel(code,administrative=false,partnerMode=false) {
    const helper=window.ITBMOWebAd;
    const words={
      es:['Anuncio animado para web','Ubicación del anuncio','Ej. blog-portada','Formato','Idioma de la audiencia','Enlace directo','Enlace del anuncio','HTML para insertar en la web','Copiar','Usa un identificador distinto por ubicación, sin espacios. El código de audiencia conserva el convenio.','Usa letras minúsculas, números, punto, guion o guion bajo (máx. 60).','Vista previa','Rectángulo','Horizontal','Móvil','Adaptable'],
      en:['Animated website ad','Ad placement','e.g. blog-home','Format','Audience language','Direct link','Ad link','HTML to embed on your website','Copy','Use a different placement ID for each site or position. The audience code keeps your agreement.','Use lowercase letters, numbers, dot, dash or underscore (max. 60).','Preview','Rectangle','Leaderboard','Mobile','Responsive'],
      de:['Animierte Website-Anzeige','Anzeigenplatzierung','z. B. blog-start','Format','Sprache des Publikums','Direktlink','Anzeigenlink','HTML zum Einbetten auf deiner Website','Kopieren','Nutze eine eigene ID pro Website oder Position. Der Publikumscode behält deine Vereinbarung.','Kleinbuchstaben, Zahlen, Punkt, Bindestrich oder Unterstrich (max. 60).','Vorschau','Rechteck','Horizontal','Mobil','Responsiv'],
      fr:['Annonce animée pour site web','Emplacement publicitaire','Ex. blog-accueil','Format','Langue du public','Lien direct','Lien de l’annonce','HTML à intégrer sur votre site','Copier','Utilise un identifiant par site ou emplacement. Le code public conserve ton accord.','Minuscules, chiffres, point, tiret ou tiret bas (max. 60).','Aperçu','Rectangle','Horizontal','Mobile','Adaptable'],
      'pt-BR':['Anúncio animado para site','Posição do anúncio','Ex. blog-inicio','Formato','Idioma do público','Link direto','Link do anúncio','HTML para inserir no site','Copiar','Use um ID diferente por site ou posição. O código do público mantém seu acordo.','Use letras minúsculas, números, ponto, hífen ou sublinhado (máx. 60).','Prévia','Retângulo','Horizontal','Celular','Responsivo'],
      it:['Annuncio animato per sito web','Posizione annuncio','Es. blog-home','Formato','Lingua del pubblico','Link diretto','Link annuncio','HTML da inserire nel sito','Copia','Usa un ID diverso per sito o posizione. Il codice del pubblico mantiene il tuo accordo.','Minuscole, numeri, punto, trattino o underscore (max. 60).','Anteprima','Rettangolo','Orizzontale','Mobile','Adattabile']
    }[administrative?'es':lang] || [];
    const panel=document.createElement('details');panel.className='website-ad-panel';
    const title=document.createElement('summary');title.textContent=partnerMode?'Anuncio o enlace para alianza sin comisión':words[0];panel.append(title);
    if(!helper||(!partnerMode&&!helper.validCode(code)))return panel;
    const partnerInput=document.createElement('input');partnerInput.type='text';partnerInput.maxLength=60;partnerInput.value=partnerMode?code:'';partnerInput.placeholder='tourist.com';partnerInput.autocomplete='off';partnerInput.spellcheck=false;
    const help=document.createElement('p');help.textContent=partnerMode?'Atribución analítica, sin cupón, sin comisión y sin pase personal. Indica el dominio o identificador de la alianza.':words[9];panel.append(help);
    const placement=document.createElement('input');placement.type='text';placement.maxLength=60;placement.value='website';placement.placeholder=words[2];placement.autocomplete='off';placement.spellcheck=false;
    const format=document.createElement('select');
    [['rectangle',words[12]+' · 300 × 250'],['leaderboard',words[13]+' · 728 × 90'],['mobile',words[14]+' · 320 × 100'],['responsive',words[15]+' · 100% × 250']].forEach(([value,label])=>{const option=document.createElement('option');option.value=value;option.textContent=label;format.append(option)});
    const audience=document.createElement('select');
    for(const [value,name] of [['es','Español'],['en','English'],['de','Deutsch'],['fr','Français'],['pt-BR','Português'],['it','Italiano']]){const opt=document.createElement('option');opt.value=value;opt.textContent=name;audience.append(opt)}
    const automatic=document.createElement('option');automatic.value='auto';automatic.textContent=({es:'Automático (idioma del visitante)',en:'Automatic (visitor language)',de:'Automatisch (Sprache des Besuchers)',fr:'Automatique (langue du visiteur)','pt-BR':'Automático (idioma do visitante)',it:'Automatico (lingua del visitatore)'})[administrative?'es':lang]||'Automatic';audience.prepend(automatic);
    audience.value='auto';
    const settings=document.createElement('div');settings.className='website-ad-settings';
    for(const [label,control] of [...(partnerMode?[['Alianza / dominio',partnerInput]]:[]),[words[1],placement],[words[3],format],[words[4],audience]]){const field=document.createElement('label');field.append(label,control);settings.append(field)}
    panel.append(settings);
    const status=document.createElement('p');status.setAttribute('role','status');
    const kitLabel={es:'Paquete listo para compartir',en:'Ready-to-share installation kit',de:'Installationspaket zum Teilen',fr:'Kit d’intégration à partager','pt-BR':'Kit de instalação para compartilhar',it:'Kit di installazione da condividere'}[administrative?'es':lang]||'Ready-to-share installation kit';
    const makeResult=()=>{const id=partnerMode?partnerInput.value:code;return {...(partnerMode?helper.partnerLinks:helper.links)(location.origin,id,audience.value,placement.value,format.value),kit:helper.installationKit(location.origin,id,audience.value,placement.value,format.value,partnerMode)};};
    const outputs=[],preview=document.createElement('div');preview.className='website-ad-preview';
    let result=null,frame=null;
    for(const [label,property] of [[words[5],'link'],[words[6],'ad'],[words[7],'html'],[kitLabel,'kit']]){
      const row=document.createElement('div');row.className='creator-share-row';
      const field=document.createElement('label'),input=document.createElement(['html','kit'].includes(property)?'textarea':'input');input.readOnly=true;
      if(property==='html')input.rows=4;else if(property==='kit')input.rows=6;
      field.append(label,input);
      const button=copyButton(words[8],()=>result?.[property]||'',status);row.append(field,button);panel.append(row);outputs.push({input,button,property})
    }
    const previewLabel=document.createElement('h4');previewLabel.textContent=words[11];panel.append(status,previewLabel,preview);
    function refresh(){
      try{result=makeResult();status.textContent='';}
      catch(_){result=null;status.textContent=partnerMode?'Indica un identificador de alianza y ubicación válidos (minúsculas, números, punto, guion o guion bajo).':words[10];}
      for(const field of outputs){field.input.value=result?.[field.property]||'';field.button.disabled=!result;}
      if(!panel.open||!result){if(frame)frame.remove();frame=null;return;}
      if(!frame){frame=document.createElement('iframe');frame.title=words[11]+' · ITBMO';frame.loading='lazy';frame.setAttribute('sandbox','allow-scripts allow-popups allow-popups-to-escape-sandbox');frame.referrerPolicy='no-referrer';preview.append(frame);}
      const dimensions=helper.formats[format.value];
      frame.style.width=typeof dimensions.width==='number'?dimensions.width+'px':'100%';
      frame.style.height=dimensions.height+'px';if(frame.getAttribute('src')!==result.ad)frame.src=result.ad;
    }
    // Text edits are cheap and local; only load an ad for an explicitly opened panel.
    partnerInput.addEventListener('change',refresh);partnerInput.addEventListener('input',()=>{if(!helper.validPartner(partnerInput.value)){refresh();}else{result=null;for(const field of outputs){field.input.value='';field.button.disabled=true;}if(frame)frame.remove();frame=null;}});
    placement.addEventListener('change',refresh);placement.addEventListener('input',()=>{if(!helper.validPlacement(placement.value)||(partnerMode&&!helper.validPartner(partnerInput.value))){result=null;for(const field of outputs){field.input.value='';field.button.disabled=true;}status.textContent=words[10];if(frame)frame.remove();frame=null;}else {result=makeResult();for(const field of outputs){field.input.value=result[field.property];field.button.disabled=false;}status.textContent='';}});
    format.addEventListener('change',refresh);audience.addEventListener('change',refresh);panel.addEventListener('toggle',refresh);refresh();
    return panel;
  }

  el('admin').prepend(websiteAdPanel('',true,true));

  function creatorPassPanel(pass) {
    const labels = {
      es:['Tu pase de creador','Crea un itinerario gratuito para mostrarlo a tu audiencia. El código es personal, no acumulable y no genera comisión.','Disponibles esta semana','Próxima renovación','Copiar código personal','Abrir planner','Inactivo','Reservados','Usa tu código en el checkout con esta misma cuenta.'],
      en:['Your Creator Pass','Create a free itinerary to showcase to your audience. Your code is personal, does not roll over and earns no commission.','Available this week','Next renewal','Copy personal code','Open planner','Inactive','Reserved','Use your code at checkout with this same account.'],
      de:['Dein Creator-Pass','Erstelle eine kostenlose Reiseroute für dein Publikum. Dein Code ist persönlich, nicht übertragbar auf die nächste Woche und provisionsfrei.','Diese Woche verfügbar','Nächste Erneuerung','Persönlichen Code kopieren','Reiseplaner öffnen','Inaktiv','Reserviert','Verwende deinen Code beim Bezahlen mit diesem Konto.'],
      fr:['Ton pass créateur','Crée un itinéraire gratuit à présenter à ton public. Ton code est personnel, non cumulable et sans commission.','Disponibles cette semaine','Prochain renouvellement','Copier le code personnel','Ouvrir le planificateur','Inactif','Réservés','Utilise ton code lors du paiement avec ce même compte.'],
      'pt-BR':['Seu passe de criador','Crie um roteiro gratuito para mostrar ao seu público. Seu código é pessoal, não acumulável e não gera comissão.','Disponíveis nesta semana','Próxima renovação','Copiar código pessoal','Abrir planejador','Inativo','Reservados','Use seu código no checkout com esta mesma conta.'],
      it:['Il tuo pass creator','Crea un itinerario gratuito da mostrare al tuo pubblico. Il codice è personale, non cumulabile e non genera commissioni.','Disponibili questa settimana','Prossimo rinnovo','Copia codice personale','Apri il planner','Inattivo','Prenotati','Usa il codice al checkout con questo stesso account.']
    };
    const words = labels[lang] || labels.en;
    const panel = section(words[0]);
    panel.classList.add('creator-share');
    const description = document.createElement('p');
    description.textContent = words[1];
    const stat = document.createElement('div');
    stat.className = 'stats';
    const remaining = document.createElement('div'), amount = document.createElement('strong');
    amount.textContent = pass.active ? count(pass.available) + ' / ' + count(pass.limit) : words[6];
    remaining.append(words[2],amount);
    const reset = document.createElement('div'), dateLabel = document.createElement('strong');
    dateLabel.textContent = new Intl.DateTimeFormat(locale.catalog[lang].locale,{dateStyle:'medium',timeZone:'America/Costa_Rica'}).format(new Date(pass.next_reset));
    reset.append(words[3],dateLabel);
    const reserved = document.createElement('div'), reservedCount = document.createElement('strong');
    reservedCount.textContent = count(pass.reserved);
    reserved.append(words[7],reservedCount);
    stat.append(remaining,reset,reserved);
    panel.append(description,stat);
    if (!pass.active || !pass.code) return;
    const instructions = document.createElement('p'); instructions.textContent = words[8];
    const code = document.createElement('input'); code.readOnly = true; code.value = pass.code; code.setAttribute('aria-label',words[4]);
    const actions = document.createElement('div'); actions.className='admin-section-links';
    const feedback = document.createElement('p'); feedback.setAttribute('role','status');
    const copy = copyButton(words[4],pass.code,feedback);
    const open = document.createElement('a'); open.className='g-button g-button--ghost g-button--compact';
    open.textContent=words[5]; open.href='/planner.html?' + new URLSearchParams({lang:locale.publicLanguage(lang)});
    actions.append(copy,open); panel.append(instructions,code,actions,feedback);
  }

  function render(summary) {
    el('dashboard').replaceChildren();
    el('dashboard').hidden = false;
    const balance = section(summary.name);
    balance.classList.add('creator-balance');
    const stats = document.createElement('div');
    stats.className = 'stats';
    for (const [label, value] of [
      [t('Comisión acumulada', 'Total commission'), summary.total_commission_cents],
      [t('Pendiente de pago', 'Unpaid'), Math.max(0, Number(summary.total_commission_cents) - Number(summary.paid_cents))],
      [t('Pagado', 'Paid'), summary.paid_cents],
      [t('Disponible', 'Available'), summary.available_cents],
      [t('En período de espera', 'On hold'), summary.pending_cents]
    ]) {
      const item = document.createElement('div');
      const amount = document.createElement('strong');
      amount.textContent = usd(value);
      item.append(label, amount);
      stats.append(item);
    }
    const reload = document.createElement('button');
    reload.type = 'button';
    reload.className = 'g-button g-button--ghost g-button--compact';
    reload.textContent = t('Actualizar saldo', 'Refresh balance');
    reload.addEventListener('click', async () => {
      reload.disabled = true;
      try { await init(); }
      finally { reload.disabled = false; }
    });
    if (Number.isInteger(summary.pending_net_sales)) {
      const item=document.createElement('div'), amount=document.createElement('strong');
      amount.textContent=String(summary.pending_net_sales)+(summary.pending_net_more?'+':'');
      item.append(t('Ventas pendientes de conciliación','Sales awaiting reconciliation'),amount);
      stats.append(item);
    }
    balance.append(stats, reload);
    if (summary.creator_pass) creatorPassPanel(summary.creator_pass);
    const shareCode = summary.codes.find(code => code.active);
    if (shareCode) sharePanel(shareCode.code);
    else if (summary.codes.length) {
      const pending = section(t('Estado de tu código', 'Code status'));
      const detail = document.createElement('p');
      detail.textContent = summary.codes[0].code + ' · ' +
        t('Aún no disponible para compartir. Te avisaremos por correo cuando se active.', 'The code is not ready to share yet. We will email you when it is active.');
      pending.append(detail);
    }

    table(section(t('Códigos', 'Codes')), [
      t('Código', 'Code'), t('Descuento', 'Discount'), t('Estado', 'Status'),
      t('Visitas registradas', 'Tracked visits'), t('Compras', 'Purchases'), t('Itinerarios generados', 'Generated itineraries'), t('Enlace', 'Link')
    ], summary.codes.map(code => [
      code.code, Number(code.discount) > 0 ? (code.type === 'percentage' ? percentage(code.discount) : usd(Number(code.discount) * 100)) : '—',
      code.active ? t('Activo', 'Active') : t('Inactivo', 'Inactive'),
      count(code.visits), count(code.sales), count(code.generated), code.active ? creatorLink(code.code) : '—'
    ]));

    table(section(t('Últimas 100 ventas con comisión', 'Latest 100 commissionable sales')), [
      t('Fecha', 'Date'), t('Código', 'Code'), t('Venta', 'Sale'), t('Comisión', 'Commission'),
      t('Ajuste', 'Adjustment'), t('Elegible desde', 'Eligible from')
    ], summary.sales.map(sale => [
      date(sale.created_at), sale.code, usd(sale.sale_cents), usd(sale.commission_cents),
      usd(-sale.reversed_cents), sale.net_review_state==='refund_review' ? t('Reembolso en revisión','Refund under review') : date(sale.eligible_at)
    ]));

    const labels = {
      prepared: t('Preparado', 'Prepared'), submitting: t('Enviando', 'Submitting'),
      processing: t('Procesando', 'Processing'), paid: t('Pagado', 'Paid'),
      failed: t('Fallido', 'Failed'), returned: t('Devuelto', 'Returned'), review: t('En revisión', 'Under review')
    };
    const payments = section(t('Historial de pagos', 'Payment history'));
    const method = { bank: t('Transferencia', 'Bank transfer'), paypal: 'PayPal', other: t('Otro', 'Other') };
    const paymentCells = payout => [
      payout.payment_date ? date(payout.payment_date) : payout.period.slice(0, 7), payout.creator_code || '—',
      usd(payout.amount_cents), labels[payout.state], method[payout.method] || '—',
      payout.reference || payout.provider_batch_id || '—'
    ];
    const history = table(payments, [
      t('Fecha o período', 'Date or period'), t('Código', 'Code'), t('Importe', 'Amount'),
      t('Estado', 'Status'), t('Medio', 'Method'), t('Referencia', 'Reference')
    ], summary.payouts.map(paymentCells));
    let cursor = summary.payouts.at(-1);
    if (summary.payouts.length === 24 && cursor?.created_at && cursor.id) {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'g-button g-button--ghost g-button--compact';
      more.textContent = t('Ver pagos anteriores', 'Show earlier payments');
      const status = document.createElement('p');
      status.setAttribute('role', 'status');
      payments.append(more, status);
      more.addEventListener('click', async () => {
        more.disabled = true;
        status.textContent = '';
        try {
          const data = await request('creator_payment_history', { before: cursor.created_at, before_id: cursor.id });
          if (!data.ok) throw new Error();
          addTableRows(history, data.payments.map(paymentCells));
          cursor = data.payments.at(-1) || cursor;
          more.hidden = !data.more;
          if (!data.more) status.textContent = t('Fin del historial.', 'End of payment history.');
        } catch {
          status.textContent = t('No se pudo cargar el historial. Intenta de nuevo.', 'Could not load payment history. Try again.');
        } finally {
          more.disabled = false;
        }
      });
    }
  }

  const errors = {
    CREATOR_ENROLLMENT_UNAVAILABLE: t('Para generar tu código, necesitas una cuenta activa y verificada de ITBMO.', 'You need an active, verified ITBMO account to generate a code.'),
    REGISTERED_SESSION_REQUIRED: t('Inicia sesión con tu cuenta registrada de ITBMO.', 'Sign in with your registered ITBMO account.'),
    CREATOR_ACCESS_REQUIRED: t('Esta cuenta todavía no tiene acceso al programa.', 'This account does not have access to the program yet.'),
    CREATOR_PORTAL_UNAVAILABLE: t('El portal aún no está habilitado en este entorno.', 'The portal is not enabled in this environment yet.'),
    EMAIL_NOT_CONFIRMED: t('Verifica tu correo con el enlace que recibiste al registrarte en Preview.', 'Verify your email using the link you received when you signed up in Preview.'),
    SIGNUP_EMAIL_INVALID: t('Revisa el correo electrónico e intenta con una dirección válida.', 'Check your email address and try a valid address.'),
    SIGNUP_INVALID_FIELDS: t('Revisa el nombre, el correo y la longitud de la contraseña.', 'Check your name, email and password length.'),
    SIGNUP_TRY_LATER: t('El servicio de registro limitó los intentos. Espera unos minutos y vuelve a intentar.', 'The sign-up service is rate-limiting attempts. Wait a few minutes and try again.'),
    RESEND_RATE_LIMITED: t('Espera al menos un minuto antes de volver a solicitar el correo.', 'Wait at least one minute before requesting another email.'),
    CREATOR_OR_CODE_EXISTS: t('El colaborador o el código ya existe.', 'The creator or code already exists.'),
    VERIFIED_PROFILE_OR_MARGIN_REQUIRED: t('Verifica que la cuenta esté registrada y que la comisión sea menor que el precio con descuento.', 'Check that the account is verified and the commission is below the discounted price.'),
    CREATOR_CODE_NOT_FOUND: t('No se encontró el código del colaborador.', 'Creator code not found.'),
    ADMIN_ACCESS_REQUIRED: t('Esta cuenta no tiene acceso a convenios.', 'This account cannot manage agreements.'),
    INVALID_CREATOR_AGREEMENT: t('El descuento debe reducir el precio y el importe final debe superar la comisión. Revisa las unidades y los valores.', 'The discount must reduce the price and the final amount must exceed the commission. Check the units and values.'),
    CREATOR_AGREEMENT_UNAVAILABLE: t('Este código no está disponible para editar.', 'This code is unavailable for editing.')
  };
  const unavailable = t('No pudimos cargar el portal.', 'We could not load the portal.');

  async function init() {
    try {
      const data = await request('creator_summary');
      if (returnToAccounting && data.is_admin) {
        const destination = /^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(linkedCode || '')
          ? '/contabilidad?' + new URLSearchParams({ colaborador: linkedCode }) + '#pago-colaborador'
          : '/contabilidad';
        location.replace(destination);
        return;
      }
      if (data.is_admin && lang !== 'es') {
        const url = new URL(location.href);
        url.searchParams.set('lang', 'es');
        location.replace(url.href);
        return;
      }
      const preview = data.code === 'CREATOR_PORTAL_UNAVAILABLE';
      el('access-preview').hidden = !preview;
      el('notice').textContent = preview || data.code === 'REGISTERED_SESSION_REQUIRED' ? '' : data.ok
        ? t('Entorno de pruebas PayPal Sandbox', 'PayPal Sandbox test environment')
        : errors[data.code] || unavailable;
      el('language').hidden = returnToAccounting || Boolean(data.is_admin);
      el('admin-nav').hidden = !data.is_admin;
      const needsAccount = returnToAccounting && data.ok;
      el('access').hidden = !needsAccount && (data.ok || data.code === 'CREATOR_ACCESS_REQUIRED');
      el('login-fields').disabled = !needsAccount && data.code !== 'REGISTERED_SESSION_REQUIRED';
      el('register').hidden = returnToAccounting || data.code !== 'REGISTERED_SESSION_REQUIRED';
      el('enrollment').hidden = returnToAccounting || !data.ok || Boolean(data.summary) || Boolean(data.is_admin);
      el('entry').hidden = !needsAccount && data.ok && Boolean(data.summary || data.is_admin);
      el('steps').hidden = returnToAccounting || el('entry').hidden;
      el('dashboard').hidden = returnToAccounting || !data.summary;
      if (!el('dashboard').hidden) render(data.summary);
      el('admin').hidden = !data.is_admin;
      if (data.web_offer) renderWebOffer(data.web_offer);
      if (data.is_admin && !directoryLoaded) {
        if (openLinkedTask) directorySearch.value = taskLinkCode;
        else if(openLinkedAd) directorySearch.value=adLinkCode;
        void loadDirectory();
        void loadAgreementTasks();
        void loadNetReview();
        const section = document.getElementById(location.hash.slice(1));
        if (section && el('admin').contains(section)) section.scrollIntoView();
      }
      if (returnToAccounting && data.ok) {
        el('notice').textContent = t('Esta cuenta no tiene acceso a Contabilidad.', 'This account does not have access to Accounting.');
      }
    } catch {
      el('notice').textContent = unavailable;
    }
  }

  function openAccountForm(registering) {
    el('registration-form').hidden = !registering;
    el('login-form').hidden = registering;
    if (registering) el('registration-title').focus();
    else el('login-form').elements.email.focus();
  }

  el('register').addEventListener('click', () => openAccountForm(true));
  el('back-to-login').addEventListener('click', () => openAccountForm(false));

  async function userRequest(action, fields) {
    const response = await fetch('/api/user', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fields, action })
    });
    return { response, data: await response.json() };
  }

  const loginEmail = el('login-form').elements.email;
  const resendConfirmation = el('resend-confirmation');
  loginEmail.addEventListener('input', () => { resendConfirmation.hidden = true; });

  resendConfirmation.addEventListener('click', async () => {
    const status = el('login-status');
    resendConfirmation.disabled = true;
    try {
      const { response, data } = await userRequest('creator_resend_confirmation', {
        email: loginEmail.value.trim(), preferred_language: lang
      });
      status.textContent = response.ok && data.ok
        ? t('Si la cuenta está pendiente de verificación, recibirás un enlace nuevo. Revisa también el correo no deseado.', 'If the account is still pending verification, you will get a new link. Check your spam folder too.')
        : errors[data.code] || unavailable;
    } catch {
      status.textContent = unavailable;
    } finally {
      resendConfirmation.disabled = false;
    }
  });

  el('registration-form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const status = el('registration-status');
    const fields = Object.fromEntries(new FormData(form));
    if (!/[a-z]/.test(fields.password) || !/[A-Z]/.test(fields.password) || !/[0-9]/.test(fields.password)) {
      status.textContent = el('registration-password-rule').textContent;
      return;
    }
    if (fields.password !== fields.password_confirmation) {
      status.textContent = t('Las contraseñas deben coincidir.', 'The passwords must match.');
      return;
    }

    const submit = el('create-account');
    const back = el('back-to-login');
    const failed = t('No pudimos crear tu cuenta de Preview. Intenta de nuevo.', 'We could not create your Preview account. Please try again.');
    submit.disabled = back.disabled = true;
    status.textContent = t('Creando tu cuenta…', 'Creating your account…');
    try {
      const { consent, ...account } = fields;
      const { response, data } = await userRequest('creator_sign_up', {
        ...account, preferred_language: lang,
        terms_accepted: consent === 'on', privacy_accepted: consent === 'on'
      });
      const registered = response.ok && data.ok && data.confirmation_required;
      if (registered || response.status === 409) {
        if (registered) form.reset();
        status.textContent = '';
        loginEmail.value = account.email.trim();
        resendConfirmation.hidden = false;
        openAccountForm(false);
        el('login-status').textContent = registered
          ? t('Revisa tu correo y abre el enlace de confirmación. Después podrás iniciar sesión aquí.', 'Check your email and open the confirmation link. You can then sign in here.')
          : t('Este correo ya está en uso en Preview. Inicia sesión si ya lo verificaste o solicita un nuevo enlace.', 'This email is already in use in Preview. Sign in if you already verified it, or request a new link.');
      } else {
        status.textContent = errors[data.code] || failed;
      }
    } catch {
      status.textContent = failed;
    } finally {
      submit.disabled = back.disabled = false;
    }
  });

  el('login-form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const status = el('login-status');
    resendConfirmation.hidden = true;
    el('signin').disabled = true;
    status.textContent = t('Iniciando sesión…', 'Signing in…');
    try {
      const { response, data } = await userRequest('creator_sign_in', Object.fromEntries(new FormData(form)));
      if (response.ok && data.ok && data.session_token) {
        form.reset();
        setPasswordVisibility(false);
        status.textContent = '';
        token = data.session_token;
        sessionStorage.removeItem('itbmo_guest_session_token');
        localStorage.setItem(storageKey, token);
        await init();
      } else {
        resendConfirmation.hidden = data.code !== 'EMAIL_NOT_CONFIRMED';
        status.textContent = errors[data.code] || (response.status === 401
          ? t('Revisa tus credenciales. Si tu cuenta solo existe en el sitio público, crea y verifica una cuenta en Preview para esta prueba.', 'Check your credentials. If your account only exists on the public site, create and verify a Preview account for this test.')
          : unavailable);
      }
    } catch {
      status.textContent = unavailable;
    } finally {
      el('signin').disabled = false;
    }
  });

  const webOfferForm = el('web-offer-form');
  const webOfferStatus = el('web-offer-status');

  let basePriceCents;
  function renderWebOffer(offer) {
    basePriceCents = offer.base_price_cents;
    updateAgreementPreview();
    webOfferForm.elements.regular.value = (offer.regular_price_cents / 100).toFixed(2);
    webOfferForm.elements.promotion.value = offer.promotion_cents == null ? '' : (offer.promotion_cents / 100).toFixed(2);
    webOfferStatus.textContent = t('Precio vigente en checkout', 'Current checkout price') + ' ' + usd(offer.base_price_cents) +
      (offer.campaign_id ? ' · ' + t('La campaña activa tiene prioridad.', 'The active campaign takes precedence.') : '');
  }

  webOfferForm.addEventListener('submit', async event => {
    event.preventDefault();
    const save = el('save-web-offer');
    save.disabled = true;
    try {
      const result = await request('creator_web_offer', Object.fromEntries(new FormData(webOfferForm)));
      if (!result.ok) {
        webOfferStatus.textContent = result.code === 'INVALID_WEB_OFFER'
          ? t('El precio promocional debe ser mayor que cero y menor que el regular.', 'The promotional price must be above zero and below the regular price.')
          : errors[result.code] || unavailable;
        return;
      }
      renderWebOffer(result.offer);
      webOfferStatus.textContent = t('Guardado.', 'Saved.') + ' ' + webOfferStatus.textContent;
    } catch {
      webOfferStatus.textContent = unavailable;
    } finally {
      save.disabled = false;
    }
  });

  el('enroll-form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    el('enroll').disabled = true;
    try {
      const result = await request('creator_enroll', Object.fromEntries(new FormData(form)));
      if (result.ok) {
        form.reset();
        await init();
      } else {
        el('notice').textContent = errors[result.code] || unavailable;
      }
    } catch {
      el('notice').textContent = unavailable;
    } finally {
      el('enroll').disabled = false;
    }
  });

  const creatorForm = el('creator-form');
  const directory = el('directory-results');
  const directoryStatus = el('directory-status');
  const directorySearch = el('directory-search');
  const directoryMore = el('directory-more');
  const directoryRefresh = el('directory-refresh');
  let cursor = '';
  let directoryVersion = 0;
  let directoryLoaded = false;
  let searchTimer;

  const taskLinkCode = new URLSearchParams(location.search).get('convenio');
  let openLinkedTask = /^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(taskLinkCode || '');
  const adLinkCode=new URLSearchParams(location.search).get('anuncio');
  let openLinkedAd=!openLinkedTask&&/^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(adLinkCode||'');
  let loadingTasks = false;

  async function loadAgreementTasks() {
    if (el('admin').hidden || loadingTasks) return;
    loadingTasks = true;
    const message = el('agreement-task-status');
    try {
      const data = await request('creator_agreement_tasks');
      if (!data.ok) throw new Error();
      const rows = data.tasks.map(task => {
        const row = document.createElement('li');
        const link = document.createElement('a');
        link.href = '?lang=es&convenio=' + encodeURIComponent(task.code);
        link.textContent = 'Configurar ' + task.code;
        row.append(link, ' · Avisos enviados: ' + task.sent + '/' + task.recipients);
        if (task.sent < task.recipients) {
          const retry = document.createElement('button');
          retry.type = 'button';
          retry.className = 'g-button g-button--ghost g-button--compact';
          retry.textContent = 'Reintentar aviso';
          retry.addEventListener('click', async () => {
            retry.disabled = true;
            try {
              const result = await request('creator_agreement_retry', { code: task.code });
              if (!result.ok) throw new Error();
              await loadAgreementTasks();
              message.textContent = result.attempted
                ? 'Avisos enviados en este intento: ' + result.sent + '/' + result.attempted + '.'
                : 'No hay avisos disponibles para reintentar. Si hubo un intento reciente, espera un minuto.';
            } catch { message.textContent = 'No se pudo reintentar el aviso.'; }
            finally { retry.disabled = false; }
          });
          row.append(' ', retry);
        }
        return row;
      });
      el('agreement-task-list').replaceChildren(...rows);
      if (!rows.length) message.textContent = 'No hay convenios pendientes.';
      else message.textContent = '';
    } catch { message.textContent = 'No se pudieron consultar los convenios pendientes.'; }
    finally { loadingTasks = false; }
  }

  function directoryCard(row) {
    const card = document.createElement('article');
    const heading = document.createElement('h3');
    heading.textContent = row.name;
    const label = document.createElement('p');
    const state = row.status === 'draft' ? t('Pendiente de configurar', 'Pending configuration')
      : row.agreement?.active ? t('Activo en checkout', 'Active at checkout') : t('Inactivo', 'Inactive');
    label.className = 'admin-code-state';
    label.dataset.state = row.status;
    label.textContent = row.code + ' · ' + state;
    const totals = document.createElement('div');
    totals.className = 'stats';
    for (const [name, amount] of [
      [t('Acumulado', 'Total'), row.total_cents],
      [t('Pagado', 'Paid'), row.paid_cents],
      [t('Pendiente', 'Unpaid'), row.total_cents == null ? null : Math.max(0, row.total_cents - row.paid_cents)],
      [t('Disponible', 'Available'), row.available_cents == null ? null : Math.max(0, row.available_cents)]
    ]) {
      const item = document.createElement('div');
      const value = document.createElement('strong');
      value.textContent = amount == null ? '—' : usd(amount);
      item.append(name, value);
      totals.append(item);
    }
    const links = document.createElement('div');
    links.className = 'admin-section-links';
    const payment = document.createElement('a');
    payment.href = '/contabilidad?' + new URLSearchParams({ colaborador: row.code }) + '#pago-colaborador';
    payment.textContent = t('Registrar pago', 'Record payment');
    if (row.available_cents > 0 && !row.payout_review) links.append(payment);
    if (row.agreement && ['draft', 'active'].includes(row.status)) {
      const agreement = document.createElement('button');
      agreement.type = 'button';
      agreement.dataset.agreementCode = row.code;
      agreement.className = 'g-button g-button--ghost g-button--compact';
      agreement.textContent = row.status === 'draft' ? t('Configurar convenio', 'Configure agreement') : t('Editar convenio', 'Edit agreement');
      agreement.addEventListener('click', () => {
        if (el('save').disabled) return;
        const fields = creatorForm.elements;
        fields.code.value = row.code;
        fields.discount_mode.value = row.status === 'draft' ? 'percentage' : row.agreement.type;
        fields.discount.value = row.status === 'draft' ? '20' : row.agreement.discount;
        fields.commission_mode.value = row.commission_type || 'percentage';
        fields.commission.value = row.commission_value ?? '30';
        el('save').textContent = t('Publicar convenio', 'Publish agreement');
        el('code-help').hidden = true;
        el('admin-result').textContent = '';
        creatorForm.hidden = false;
        updateAgreementPreview();
        fields.discount.focus();
      });
      links.append(agreement);
    }
    card.append(heading, label);
    if (row.status !== 'draft') card.append(totals);
    if (row.payout_review) {
      const review=row.payout_review;
      const panel=document.createElement('div');panel.className='creator-share';
      const title=document.createElement('h4');title.textContent='Liquidación de comisiones · solo revisión';
      const readiness=document.createElement('p');readiness.textContent='Desembolsos deshabilitados en VELYRA Preview. La revisión no reserva fondos ni registra pagos. La autorización persistente y la habilitación de PayPal Payouts Live son requisitos separados.';
      const state=document.createElement('p');
      const labels={
        data_unavailable:'Datos no disponibles: revisar conciliación.',
        batch_in_progress:'Liquidación abierta: no preparar otro pago.',
        balance_review:'Saldo requiere revisión.',
        period_already_recorded:'Ya existe una liquidación para este mes.',
        no_available_balance:'Sin saldo conciliado disponible.',
        alternative_review:'Método alternativo por validar.',
        recipient_missing:'Falta configurar el destinatario PayPal.',
        below_minimum:'Saldo inferior al mínimo configurado.',
        review_candidate:'Candidato a revisión: aún no autorizado para pago.'
      };
      state.textContent=labels[review.status]||labels.data_unavailable;
      const stats=document.createElement('div');stats.className='stats';
      for(const [name,value] of [
        ['Saldo contable previo (QA)',review.payable_cents],['Retenido contable previo (QA)',review.pending_cents],
        ['Mínimo aprobado (QA)',review.minimum_cents],['Costo estimado PayPal',review.fee_estimate_cents],
        ['Fondos necesarios (estimación)',review.total_estimate_cents]
      ]){
        const item=document.createElement('div'),amount=document.createElement('strong');
        amount.textContent=value==null?'—':usd(value);item.append(name,amount);stats.append(item);
      }
      const cycle=document.createElement('p');
      cycle.textContent='Próximo día 15: '+(review.proposed_date?review.proposed_date.split('-').reverse().join('/'):'por definir')+' (Costa Rica). Saldo actual; todavía no congelado al corte.';
      const steps=document.createElement('ol');
      for(const message of ['Conciliar ventas, impuestos, cargos y reembolsos de PayPal y Creem.',
        'Validar destinatario, país y saldo suficiente en PayPal para el lote y sus tarifas.',
        'VELYRA prepara el lote; un administrador lo aprueba expresamente.',
        'Enviar por PayPal Payouts y confirmar cada desembolso antes de contabilizarlo como pagado.']){
        const li=document.createElement('li');li.textContent=message;steps.append(li);
      }
      const note=document.createElement('p');note.textContent='Política aprobada: '+review.retention_days+' días de retención mínima y tarifa ordinaria a cargo de ITBMO. Los importes contables anteriores no aplican aún el plazo de 15 días. Consulta la propuesta para ver el saldo ajustado. Solo consulta: no autoriza ni envía pagos. No incluye conversión de moneda.';
      const proposal=document.createElement('div');proposal.className='creator-share';
      const proposalTitle=document.createElement('h4');proposalTitle.textContent='Propuesta interna de liquidación';
      const proposalStatus=document.createElement('p');proposalStatus.setAttribute('role','status');proposalStatus.textContent='Consulta la elegibilidad y el historial de revisión sin mover fondos.';
      const controls=document.createElement('div');controls.className='admin-section-links';
      const button=(label,fn)=>{const btn=document.createElement('button');btn.type='button';btn.className='g-button g-button--ghost g-button--compact';btn.textContent=label;btn.addEventListener('click',fn);return btn;};
      const reasons={inactive:'Convenio no activo.',recipient_missing:'Falta destinatario PayPal válido en USD.',balance_review:'Saldo no verificable.',existing_payout:'Existe una liquidación en el mes o un lote abierto.',below_minimum:'No alcanza US$50.',retention_or_review:'Saldo insuficiente después de aplicar la retención, o una venta contabilizada requiere revisión.',eligible:'Candidato a propuesta interna.'};
      const designations={none:'Sin propuesta registrada.',prepared:'Propuesta preparada; falta revisión administrativa.',approved_qa:'Revisión QA aprobada; no autoriza pago.',discarded:'Propuesta descartada.',stale:'Propuesta histórica: cambió la información. No puede aprobarse.'};
      let busy=false;
      async function run(mode,draft=null,confirm=false){
        if(busy)return;busy=true;
        controls.querySelectorAll('button,input').forEach(x=>x.disabled=true);
        proposalStatus.textContent='Consultando…';
        try{
          const data=await request('creator_payout_review_qa',{code:row.code,mode,draft_id:draft,confirm});
          const r=data.review;
          if(!data.ok||!r){proposalStatus.textContent=reasons[r?.status]||'La revisión no está vigente o no pudo completarse. Actualiza antes de continuar.';controls.replaceChildren(button('Consultar propuesta',()=>run('inspect')));return;}
          proposalStatus.textContent=(reasons[r.eligibility]||'')+' '+(designations[r.state]||'')+(r.eligible_cents!=null?' Elegible tras retención: '+usd(r.eligible_cents)+'.':'')+(r.held_cents!=null?' Retenido / revisión: '+usd(r.held_cents)+'.':'')+(r.amount_cents!=null?' Importe: '+usd(r.amount_cents)+' · Fecha prevista: '+r.proposed_date.split('-').reverse().join('/'):'');
          controls.replaceChildren(button('Actualizar',()=>run('inspect')));
          if(r.eligibility==='eligible'&&['none','stale'].includes(r.state))controls.append(button('Preparar propuesta QA',()=>run('prepare')));
          if(r.state==='prepared'){
            const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';
            label.append(check,document.createTextNode(' Confirmo que revisé el importe y la fecha. Esta aprobación es solo de prueba.'));
            const approve=button('Aprobar revisión QA',()=>run('approve',r.draft_id,check.checked));
            const discard=button('Descartar propuesta',()=>run('discard',r.draft_id,check.checked));
            approve.disabled=discard.disabled=true;check.addEventListener('change',()=>{approve.disabled=discard.disabled=!check.checked;});
            controls.append(label,approve,discard);
          }
        }catch{proposalStatus.textContent='No se pudo confirmar el resultado. Consulta el estado antes de repetir.';controls.replaceChildren(button('Consultar propuesta',()=>run('inspect')));}
        finally{busy=false;}
      }
      controls.append(button('Consultar propuesta',()=>run('inspect')));
      proposal.append(proposalTitle,proposalStatus,controls);
      panel.append(title,readiness,state,stats,cycle,steps,note,proposal);card.append(panel);
    }
    if (row.creator_pass) {
      const pass = document.createElement('div');
      pass.className='creator-share';
      const label=document.createElement('label'), select=document.createElement('select');
      label.textContent='Creator Pass · itinerarios por semana';
      for(let i=0;i<=1;i++){const option=document.createElement('option');option.value=String(i);option.textContent=i===0?'Pausado':String(i);select.append(option);}
      select.value=String(row.creator_pass.limit);label.append(select);
      const status=document.createElement('p');status.setAttribute('role','status');
      const describe=p=>'Disponibles: '+p.available+' · Usados: '+p.used+' · Reservados: '+p.reserved;
      status.textContent=describe(row.creator_pass);
      const save=document.createElement('button');save.type='button';save.className='g-button g-button--ghost g-button--compact';save.textContent='Guardar cuota';
      save.addEventListener('click',async()=>{save.disabled=true;select.disabled=true;
        try {const data=await request('creator_pass_configure',{code:row.code,limit:Number(select.value)});
          if(!data.ok) throw new Error('save');
          status.textContent='Cuota guardada. '+describe(data.pass);
        } catch {status.textContent='No se pudo guardar. Vuelve a intentarlo.';}
        finally {save.disabled=false;select.disabled=false;}
      });
      pass.append(label,save,status);card.append(pass);
    }
    card.append(links);
    if(row.status==='active'&&row.agreement?.active){const adPanel=websiteAdPanel(row.code,true);adPanel.dataset.websiteAdCode=row.code;card.append(adPanel);}
    return card;
  }

  async function loadCreemFees(){
    const status=el('creem-fee-status'),list=el('creem-fee-list'),refresh=el('creem-fee-refresh');
    refresh.disabled=true;list.replaceChildren();status.textContent='Consultando ventas de prueba…';
    try{
      const data=await request('creator_payout_review_qa',{mode:'creem_list'});
      if(!data.ok)throw Error('list');
      status.textContent=data.review.rows.length?'':'No hay ventas atribuidas a colaboradores.';
      for(const row of data.review.rows){
        const card=document.createElement('div');card.className='creator-share';
        const title=document.createElement('strong');title.textContent='Venta '+row.id.slice(0,8)+' · '+usd(Math.round(Number(row.amount)*100));
        const details=document.createElement('p');details.textContent='Impuesto: '+(row.tax_cents==null?'Sin verificar':usd(Number(row.tax_cents)))+' · '+(row.evidence_count?'Evidencia QA registrada':'Sin evidencia registrada');
        card.append(title,details);list.append(card);
        if(row.status!=='paid'||row.provider_status!=='paid'||row.settlement!=='fee_pending')continue;
        const form=document.createElement('form'), fee=document.createElement('input'),reference=document.createElement('input'), result=document.createElement('p');
        fee.type='number';fee.min='0';fee.max=String(row.amount);fee.step='0.01';fee.required=true;
        reference.required=true;reference.minLength=5;reference.maxLength=160;
        const label=(text,input)=>{const n=document.createElement('label');n.textContent=text;n.append(input);return n;};
        const preview=document.createElement('button');preview.type='submit';preview.className='g-button g-button--ghost g-button--compact';preview.textContent='Calcular comisión';
        const record=document.createElement('button');record.type='button';record.className=preview.className;record.textContent='Registrar evidencia QA';record.hidden=true;
        result.setAttribute('role','status');let payload=null;
        const invalidate=()=>{payload=null;record.hidden=true;result.textContent='';};
        fee.addEventListener('input',invalidate);reference.addEventListener('input',invalidate);
        form.append(label('Cargo efectivo (USD)',fee),label('Referencia del estado del proveedor',reference),preview,record,result);card.append(form);
        const run=async(mode,p)=>{preview.disabled=record.disabled=fee.disabled=reference.disabled=true;
          try{const d=await request('creator_payout_review_qa',{mode,...p,confirm:mode==='creem_record'});
            if(!d.ok)throw Error('review');
            const r=d.review;result.textContent='Base neta: '+usd(r.base_cents)+' · Comisión: '+usd(r.commission_cents)+(r.state==='recorded_qa'?' · Evidencia QA registrada; sin asiento contable.':' · Solo cálculo.');
            payload=r.state==='preview'?p:null;record.hidden=!payload;
          }catch{result.textContent='No se pudo verificar la venta o el cargo. Revisa el estado antes de continuar.';payload=null;record.hidden=true;}
          finally{preview.disabled=record.disabled=fee.disabled=reference.disabled=false;}
        };
        form.addEventListener('submit',e=>{e.preventDefault();if(!form.reportValidity())return;void run('creem_preview',{payment_id:row.id,fee_cents:Math.round(Number(fee.value)*100),statement_reference:reference.value.trim()});});
        record.addEventListener('click',()=>{if(payload&&window.confirm('¿Registrar esta evidencia exclusivamente en QA? No se registrará ninguna comisión contable.'))void run('creem_record',payload);});
      }
    }catch{status.textContent='No se pudo consultar la evidencia Creem.';}
    finally{refresh.disabled=false;}
  }
  el('creem-fee-refresh')?.addEventListener('click',loadCreemFees);
  let batchBusy=false,batchLoaded=false;
  async function loadBatch(mode='batch_inspect',id=null,confirm=false){
    if(batchBusy)return;batchBusy=true;
    const controls=el('batch-controls'),status=el('batch-status'),totals=el('batch-totals'),rows=el('batch-rows');
    const button=(text,fn)=>{const b=document.createElement('button');b.type='button';b.className='g-button g-button--ghost g-button--compact';b.textContent=text;b.addEventListener('click',fn);return b;};
    controls.querySelectorAll('button,input').forEach(x=>x.disabled=true);
    status.textContent='Consultando propuesta mensual…';
    const labels={none:'Sin lote preparado.',prepared:'Lote preparado para revisión.',approved_qa:'Lote aprobado en QA. No autoriza un pago.',discarded:'Lote descartado.',stale:'La propuesta dejó de estar vigente. Prepara una nueva.'};
    const reasons={eligible:'Elegible',below_minimum:'Acumular hasta US$50',recipient_missing:'Validar método y destinatario',balance_review:'Revisar saldo',existing_payout:'Ya existe una liquidación',retention_or_review:'Retención o revisión pendiente',inactive:'Inactivo'};
    try{
      const data=await request('creator_payout_review_qa',{mode,batch_id:id,confirm});
      controls.replaceChildren(button('Actualizar liquidación',()=>loadBatch()));totals.replaceChildren();rows.replaceChildren();
      if(!data.ok){status.textContent=data.review?.status==='no_eligible'?'No hay saldos elegibles para preparar.':data.review?.status==='limit_review'?'Hay más de 100 colaboradores activos. Revisión por lotes necesaria.':'No se pudo confirmar la propuesta. Actualiza antes de continuar.';return;}
      const r=data.review;status.textContent=(labels[r.state]||'Revisar estado')+' Próximo corte previsto: '+r.proposed_date.split('-').reverse().join('/')+' (Costa Rica).';
      for(const [label,value] of [['Candidatos',r.candidates],['Comisiones',r.amount_cents==null?'—':usd(r.amount_cents)],['Tarifas estimadas',r.fee_estimate_cents==null?'—':usd(r.fee_estimate_cents)],['Fondos estimados',r.amount_cents==null?'—':usd(r.amount_cents+r.fee_estimate_cents)]]){
        const item=document.createElement('div'),strong=document.createElement('strong');strong.textContent=String(value);item.append(label,strong);totals.append(item);
      }
      for(const row of r.rows||[]){
        const p=document.createElement('p');p.textContent=row.code+' · '+(reasons[row.eligibility]||'Revisar')+' · Elegible: '+(row.eligible_cents==null?'—':usd(row.eligible_cents))+' · Retenido: '+(row.held_cents==null?'—':usd(row.held_cents));rows.append(p);
      }
      if(r.candidates>0&&['none','stale'].includes(r.state))controls.append(button('Preparar lote QA',()=>loadBatch('batch_prepare')));
      if(r.state==='prepared'){
        const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';label.append(check,document.createTextNode(' Confirmo la revisión del lote, sin autorizar desembolsos.'));
        const approve=button('Aprobar lote QA',()=>loadBatch('batch_approve',r.batch_id,check.checked));
        const discard=button('Descartar lote',()=>loadBatch('batch_discard',r.batch_id,check.checked));
        approve.disabled=discard.disabled=true;check.addEventListener('change',()=>{approve.disabled=discard.disabled=!check.checked;});controls.append(label,approve,discard);
      }
    }catch{status.textContent='No se pudo confirmar la liquidación; actualiza antes de continuar.';controls.replaceChildren(button('Actualizar liquidación',()=>loadBatch()));}
    finally{batchBusy=false;}
  }

  async function loadDirectory(append = false) {
    const version = ++directoryVersion;
    if (!append) {
      cursor = '';
      directory.replaceChildren();
      directoryMore.hidden = true;
    }
    directoryMore.disabled = directoryRefresh.disabled = true;
    directoryStatus.textContent = t('Consultando colaboradores…', 'Loading creators…');
    try {
      const data = await request('creator_directory', { after: cursor, search: directorySearch.value });
      if (version !== directoryVersion) return;
      if (!data.ok) throw new Error(errors[data.code] || unavailable);
      directoryLoaded = true;
      if(data.payout_batch_qa===true){el('liquidaciones').hidden=false;el('batch-jump').hidden=false;el('creem-fee-review').hidden=false;if(!batchLoaded){batchLoaded=true;void loadBatch();void loadCreemFees();}}
      directory.append(...data.creators.map(directoryCard));
      if (openLinkedTask) {
        openLinkedTask = false;
        const button = Array.from(directory.querySelectorAll('[data-agreement-code]'))
          .find(item => item.dataset.agreementCode === taskLinkCode);
        button?.click();
      }
      if(openLinkedAd){openLinkedAd=false;const ad=Array.from(directory.querySelectorAll('[data-website-ad-code]')).find(item=>item.dataset.websiteAdCode===adLinkCode);if(ad){ad.open=true;ad.scrollIntoView({block:'center'});}}
      cursor = data.creators.at(-1)?.code || cursor;
      directoryMore.hidden = !data.more;
      directoryStatus.textContent = directory.children.length ? '' :
        t('No hay colaboradores para mostrar.', 'There are no creators to display.');
    } catch (error) {
      if (version === directoryVersion) directoryStatus.textContent = error.message;
    } finally {
      if (version === directoryVersion) directoryMore.disabled = directoryRefresh.disabled = false;
    }
  }

  directorySearch.addEventListener('input', () => {
    ++directoryVersion;
    directoryMore.hidden = true;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { void loadDirectory(); }, 250);
  });
  directoryMore.addEventListener('click', () => { void loadDirectory(true); });
  directoryRefresh.addEventListener('click', () => { void loadDirectory(); });
  window.addEventListener('pageshow', event => {
    if (event.persisted && !el('admin').hidden) void loadDirectory();
  });

  function updateAgreementPreview() {
    const fields = creatorForm.elements;
    const discount = Math.round(Number(fields.discount.value) * 100);
    const commission = Math.round(Number(fields.commission.value) * 100);
    const final = basePriceCents - (fields.discount_mode.value === 'percentage'
      ? Math.round(basePriceCents * discount / 10000) : discount);
    const earnings = fields.commission_mode.value === 'percentage' ? Math.round(final * commission / 10000) : commission;
    const preview = el('agreement-preview');
    preview.hidden = !basePriceCents || !fields.discount.value || !fields.commission.value;
    if (preview.hidden) return;
    el('preview-base').textContent = usd(basePriceCents);
    el('preview-final').textContent = final > 0 ? usd(final) : '—';
    el('preview-commission').textContent = final > earnings ? usd(earnings) : '—';
  }

  const reviewLabels = {fiscal_pending:'Revisión fiscal pendiente',fee_pending:'Falta movimiento PayPal',
    review_ready:'Verificar evidencia',refund_review:'Reembolso: revisión requerida',fee_mismatch:'Movimiento no coincide',
    margin_review:'Margen insuficiente',capture_not_verified:'Captura no verificada',agreement_not_verified:'Convenio no verificado',
    conflict:'Conflicto de referencia',forbidden:'Acceso no autorizado',reconciled:'Conciliada',zero_resolved:'Sin comisión'};
  async function loadNetReview() {
    const list=el('net-review-list'), status=el('net-review-status');
    if (!list) return;
    status.textContent='Consultando ventas…';
    try {
      const response=await request('creator_net_queue');
      if (!response.ok) throw Error('queue');
      list.replaceChildren();
      status.textContent=response.sales.length ? (response.more?'Primeras 50 ventas pendientes.':'Ventas pendientes: '+response.sales.length) : 'No hay ventas pendientes de conciliación.';
      for (const sale of response.sales) {
        const card=document.createElement('article');card.className='card';
        const heading=document.createElement('h3');heading.textContent=sale.code+' · '+date(sale.paid_at);
        const detail=document.createElement('p');detail.textContent='Venta '+usd(Math.round(Number(sale.paid_amount)*100))+' · '+(reviewLabels[sale.review_state]||'Revisión requerida');
        const preview=document.createElement('button');preview.type='button';preview.className='g-button g-button--ghost g-button--compact';preview.textContent='Verificar y calcular';
        const result=document.createElement('p');result.setAttribute('role','status');
        const confirm=document.createElement('button');confirm.type='button';confirm.hidden=true;confirm.className='g-button g-button--primary g-button--compact';confirm.textContent='Confirmar conciliación';
        const run=async confirmed=>{
          preview.disabled=true;confirm.disabled=true;confirm.hidden=true;
          try {
            const data=await request('creator_net_reconcile',{payment_id:sale.payment_id,confirm:confirmed});
            const report=data.result||{}; const evidence=report.evidence;
            if (report.status==='preview' && evidence) {
              result.textContent='Venta '+usd(evidence.gross_cents)+' · IVA '+usd(evidence.tax_cents)+' · Cargo PayPal '+usd(evidence.fee_cents)+' · Base neta '+usd(evidence.base_cents)+' · Comisión '+usd(evidence.commission_cents)+' · Disponible desde '+date(evidence.eligible_at)+'.';
              confirm.hidden=false;
            } else {
              result.textContent=reviewLabels[report.status]||'No se pudo verificar la venta.';
              if (['reconciled','zero_resolved'].includes(report.status)) {await loadNetReview();void loadDirectory();}
            }
          } catch {result.textContent='No fue posible verificar la evidencia. Intenta nuevamente.';}
          finally {preview.disabled=false;confirm.disabled=false;}
        };
        preview.addEventListener('click',()=>run(false));confirm.addEventListener('click',()=>run(true));
        card.append(heading,detail,preview,result,confirm);list.append(card);
      }
    } catch {status.textContent='No fue posible obtener las ventas pendientes.';}
  }
  el('net-review-refresh')?.addEventListener('click',loadNetReview);

  const netForm = el('net-simulation-form');
  if (netForm) {
    const resultList = el('net-simulation-results');
    const status = el('net-simulation-status');
    const clear = () => { resultList.replaceChildren(); resultList.hidden = true; status.textContent = ''; };
    const moneyInput = value => {
      if (typeof value !== 'string' || !/^\d+(?:\.\d{1,2})?$/.test(value)) throw new Error('Importe inválido');
      const [whole, fraction=''] = value.split('.');
      return Number(whole) * 100 + Number(fraction.padEnd(2,'0'));
    };
    el('net-simulation-example').addEventListener('click', () => {
      const example = {regularPriceCents:'11.99',discountMode:'percentage',discountValue:'20',commissionMode:'percentage',
        commissionValue:'30',indirectTaxCents:'1.66',processingFeeCents:'0',morFeeCents:'0.98',generationCostCents:'0.30',
        otherVariableCostCents:'0',payoutCostCents:'0',monthlyVolume:'100',refundBps:'0',monthlyFixedCostCents:'45.60'};
      for (const [key,value] of Object.entries(example)) netForm.elements[key].value=value;
      clear(); status.textContent='Ejemplo hipotético, no son tarifas contratadas ni ventas reales.';
    });
    netForm.addEventListener('reset',clear);
    netForm.addEventListener('input',clear);
    netForm.addEventListener('submit',async event => {
      event.preventDefault();clear();
      const data=Object.fromEntries(new FormData(netForm));
      const controls=Array.from(netForm.elements).filter(item=>item.tagName!=='FIELDSET');
      controls.forEach(item=>item.disabled=true);
      status.textContent='Calculando en el servidor…';
      try {
        const scenario={currency:'USD',discountMode:data.discountMode,commissionMode:data.commissionMode,
          monthlyVolume:Number(data.monthlyVolume)};
        for(const key of ['regularPriceCents','indirectTaxCents','processingFeeCents','morFeeCents','generationCostCents',
          'otherVariableCostCents','payoutCostCents','monthlyFixedCostCents','refundBps'])scenario[key]=moneyInput(data[key]);
        scenario[data.discountMode==='percentage'?'discountBps':'discountCents']=moneyInput(data.discountValue);
        scenario[data.commissionMode==='percentage'?'commissionBps':'fixedCommissionCents']=moneyInput(data.commissionValue);
        const response=await request('creator_quote_net',{scenario});
        if(!response.ok)throw new Error('Escenario inválido');
        const q=response.quote;
        const labels=[['Importe pagado',usd(q.paidCents)],['Impuesto indirecto',usd(q.indirectTaxCents)],
          ['Cargos directos',usd(q.directFeeCents)],['Base comercial neta',usd(q.netCommercialBaseCents)],
          ['Comisión estimada',usd(q.commissionCents)],['Ingreso comercial restante',usd(q.remainingCommercialCents)],
          ['Contribución por venta',usd(q.unitContributionCents)],['Margen sobre el importe pagado',q.marginBps===null?'No aplica':(q.marginBps/100).toFixed(2)+'%'],
          ['Resultado mensual después de fijos',usd(q.monthlyAfterFixedCents)],['Proyección anual después de fijos',usd(q.annualAfterFixedCents)],
          ['Punto de equilibrio (ventas/mes)',q.breakEvenVolume===null?'No alcanzable':count(q.breakEvenVolume)]];
        for(const [label,value] of labels){const group=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;group.append(dt,dd);resultList.append(group);}
        resultList.hidden=false;
        status.textContent=(q.agreementViable?'Escenario con contribución positiva.':'Requiere revisión de rentabilidad; no aprobar automáticamente.')+' Simulación, no liquidable. '+q.assumption;
      }catch{status.textContent='No se pudo calcular. Revisa los importes, descuentos y comisión (máximo 40% cuando es porcentual).';}
      finally{controls.forEach(item=>item.disabled=false);}
    });
  }

  creatorForm.addEventListener('input', () => {
    el('save').textContent = t('Publicar convenio', 'Publish agreement');
    el('admin-result').textContent = '';
    updateAgreementPreview();
  });
  creatorForm.addEventListener('submit', async event => {
    event.preventDefault();
    const save = el('save');
    const controls = [...creatorForm.elements].filter(elm => elm.tagName !== 'FIELDSET');
    const status = el('admin-result');
    const fields = Object.fromEntries(new FormData(creatorForm));
    controls.forEach(control => { control.disabled = true; });
    status.textContent = t('Publicando convenio…', 'Publishing agreement…');
    try {
      const result = await request('creator_create', fields);
      status.textContent = result.ok
        ? t('Activo en checkout', 'Active at checkout') + ' · ' + result.code + ' · ' +
          t('Precio con código', 'Code price') + ' ' + usd(result.final_cents) + ' · ' +
          'Comisión máxima antes de impuestos y cargos ' + usd(result.commission_cents) + '. ' +
          (result.notification === 'sent'
            ? t('Correo enviado.', 'Email sent.')
            : t('Correo pendiente. Pulsa Reintentar correo para reenviarlo.', 'Email pending. Select Retry email to try again.'))
        : errors[result.code] || unavailable;
      if (result.ok) {
        save.textContent = result.notification === 'sent'
          ? t('Publicar convenio', 'Publish agreement') : t('Reintentar correo', 'Retry email');
        void loadDirectory();
        void loadAgreementTasks();
      }
    } catch {
      status.textContent = unavailable;
    } finally {
      controls.forEach(control => { control.disabled = false; });
    }
  });
  el('agreement-task-refresh').addEventListener('click', loadAgreementTasks);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void loadAgreementTasks();
  });
  setInterval(() => {
    if (!document.hidden) void loadAgreementTasks();
  }, 30000);
  void init();
})();
