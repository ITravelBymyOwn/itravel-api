(() => {
  const el = id => document.getElementById(id);
  const workflow=window.VelyraWorkflow;
  const channels = {youtube:'YouTube',instagram:'Instagram',tiktok:'TikTok',blog:'Blog',other:'Otro'};
  const languages = {es:'Español',en:'Inglés',de:'Alemán',fr:'Francés','pt-BR':'Portugués de Brasil',it:'Italiano',other:'Otro'};
  const stages = {new:'Nuevo',reviewing:'En revisión',shortlisted:'Preseleccionado',archived:'Archivado'};
  const errors = {SIGN_IN:'Inicia sesión con tu cuenta administrativa.',FORBIDDEN:'Esta cuenta no tiene acceso administrativo.',
    UNAVAILABLE:'Creator Outreach está disponible en Preview.', STORAGE:'No se pudo consultar Creator Outreach.',
    INVALID:'Revisa los datos ingresados.',duplicate:'Ese enlace ya pertenece a una ficha del directorio.',conflict:'Alguien actualizó este prospecto. Vuelve a aplicar los filtros.',profiles_limit:'Esta ficha ya tiene doce perfiles adicionales.',merge_group:'La ficha elegida ya está agrupada. Separa sus fichas antes de incorporarla.'};
  Object.assign(errors,{not_approved:'El correo requiere un borrador aprobado.',recipient_blocked:'El destinatario no está autorizado para pruebas.',
    campaign_blocked:'La campaña debe estar activa y el borrador debe pertenecer a la ficha principal.',already_dispatched:'Este borrador ya tiene un intento de envío.'});
  const size = 30;
  Object.assign(errors,{missing:'La ficha ya no está disponible. Actualiza la lista.'});
  const marketControls=[];
  const regionNames=new Intl.DisplayNames(['es'],{type:'region',fallback:'code'});
  let astraInitialized=false, marketCodes=[],payoutMarketGroups={},starterMarkets=[];
  const todaySnapshot={due:null,contact:null,pending:null,campaigns:null};
  let todayBusy=false;
  Object.assign(errors,{MARKET_BLOCKED:'Ese mercado no está habilitado para compradores de Creem.',ASTRA_COMMUNICATIONS_PAUSED:'Los envíos están pausados en VELYRA durante las pruebas.'});
  function payoutClass(code){return Object.keys(payoutMarketGroups).find(key=>payoutMarketGroups[key]?.includes(code))||'unverified';}
  const payoutLabels={documented:'PayPal documentado · verificar cuenta',conditional:'PayPal con condiciones · verificar ruta',unverified:'Método de cobro por confirmar',alternative_required:'Requiere alternativa a PayPal'};
  function payoutLabel(code){return code?payoutLabels[payoutClass(code)]:'País del perfil por confirmar';}
  function fillMarketSelect(select){
    const prior=select.value;
    select.replaceChildren(new Option(select.required?'Selecciona un mercado':'Sin especificar',''));
    const entries=marketCodes.map(code=>[code,marketLabel(code)]).sort((a,b)=>a[1].localeCompare(b[1],'es'));
    for(const key of ['documented','conditional','unverified','alternative_required']){
      const rows=entries.filter(([code])=>payoutClass(code)===key);if(!rows.length)continue;
      const group=node('optgroup');group.label=key==='documented'?'Prioritarios · PayPal documentado':payoutLabels[key];
      for(const [code,label] of rows)group.append(new Option(label,code));select.append(group);
    }
    if(marketCodes.includes(prior))select.value=prior;
  }
  function selectMarket(form,label,name,required=false){const select=field(form,label,name,{required},{});marketControls.push(select);if(marketCodes.length)fillMarketSelect(select);return select;}
  function showView(name,target,generalInbox=false){
    if(!el('astra-communications').hidden&&(inboxBusy||!canLeaveInbox()))return false;
    if(name==='communications'&&generalInbox){inboxPlan=null;inboxLocale.value='';inboxState='pending';inboxOffset=0;}
    for(const button of document.querySelectorAll('[data-astra-tab]')){const active=button.dataset.astraTab===name; if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');el('astra-'+button.dataset.astraTab).hidden=!active;}
    if(name==='communications'){void loadInbox();void loadContactQueue();}
    if(name==='today')void refreshToday();
    if(name==='results'){if(el('campaign-manager').open)void loadCampaigns();else el('campaign-manager').open=true;}
    if(target){const section=el(target);if(section){section.scrollIntoView({block:'start'});section.querySelector('input,select,button')?.focus({preventScroll:true});}}
    else el('workspace').scrollIntoView({block:'start'});
    return true;
  }
  for(const button of document.querySelectorAll('[data-astra-tab],[data-astra-go]'))button.addEventListener('click',()=>showView(button.dataset.astraTab||button.dataset.astraGo,button.dataset.astraTarget,button.dataset.astraTab==='communications'||button.dataset.astraInbox==='all'||button.dataset.astraGo==='communications'));
  function marketLabel(code){return typeof code==='string'&&/^[A-Z]{2}$/.test(code)?regionNames.of(code):'';}
  async function refreshCampaignNames(){const data=await request('campaign_list',{offset:0});el('astra-campaign-options').replaceChildren(...data.rows.slice(0,50).map(c=>new Option(c.name,c.name)));return data.rows;}
  function renderTodayRecommendation(){
    if(!workflow||!el('astra-next-button'))return;
    const action=workflow.todayAction(todaySnapshot);
    el('astra-next-title').textContent=action.title;el('astra-next-description').textContent=action.description;
    const control=el('astra-next-button');control.textContent=action.action;control.disabled=todayBusy&&action.key==='refresh';control.dataset.action=action.key;
  }
  if(el('astra-next-button'))el('astra-next-button').addEventListener('click',()=>{
    switch(el('astra-next-button').dataset.action){
      case 'due':el('outreach-followup-due').click();break;
      case 'contact':if(showView('communications',undefined,true)){queueDetails.open=true;queueDetails.scrollIntoView({block:'start'});}break;
      case 'inbox':showView('communications',undefined,true);break;
      case 'campaign':showView('results','campaign-manager');break;
      case 'create':showView('results','campaign-new');break;
      case 'refresh':void refreshToday();break;
    }
  });
  async function refreshToday(){
    if(todayBusy)return;todayBusy=true;renderTodayRecommendation();
    void loadContactQueue();
    const outcomes=await Promise.allSettled([request('list',{followup:'due',offset:0}),refreshCampaignNames(),request('astra_inbox_read',{state:'pending',offset:0})]);
    if(outcomes[0].status==='fulfilled'){
      const rows=outcomes[0].value.rows;todaySnapshot.due=rows.length;el('astra-due-count').textContent=rows.length>30?'30+':rows.length;el('astra-due-status').textContent='Pendientes para hoy o vencidos.';
    }else{todaySnapshot.due=null;el('astra-due-count').textContent='—';el('astra-due-status').textContent=outcomes[0].reason.message;}
    if(outcomes[1].status==='fulfilled'){
      const rows=outcomes[1].value;todaySnapshot.campaigns=rows.length>50&&!rows.some(c=>['draft','active'].includes(c.state))?null:rows;
      el('astra-campaign-count').textContent=rows.slice(0,50).filter(x=>x.state==='active').length;
      el('astra-campaign-count-status').textContent=rows.length>50?'Campañas activas entre las primeras 50.':'Campañas activas registradas.';
    }else{todaySnapshot.campaigns=null;el('astra-campaign-count').textContent='—';el('astra-campaign-count-status').textContent=outcomes[1].reason.message;}
    if(outcomes[2].status==='fulfilled'){todaySnapshot.pending=outcomes[2].value.count;el('astra-inbox-today').textContent=todaySnapshot.pending;}
    else{todaySnapshot.pending=null;el('astra-inbox-today').textContent='—';}
    todayBusy=false;renderTodayRecommendation();
  }
  async function initializeAstra(){
    if(astraInitialized)return;astraInitialized=true;void refreshToday();
    try{
      const data=await request('astra_markets');marketCodes=data.markets;
      payoutMarketGroups=data.payout?.groups||{};starterMarkets=data.payout?.starters||[];
      for(const select of marketControls)fillMarketSelect(select);
      const starter=el('astra-starter-market');
      starter.replaceChildren(new Option('Selecciona un mercado',''),...starterMarkets.map(({code,locale})=>new Option(marketLabel(code)+' · '+languages[locale]+(payoutClass(code)==='conditional'?' · verificar condiciones':''),code)));
      starter.disabled=!starterMarkets.length;
      el('astra-starter-go').disabled=!starter.value;
      el('astra-payout-summary').textContent=data.payout?
        (payoutMarketGroups.documented?.length||0)+' mercados con PayPal documentado; '+(payoutMarketGroups.conditional?.length||0)+' con condiciones o evidencia parcial. Ningún beneficiario está validado por esta lista.':'No se pudo confirmar la cobertura de cobro.';
      for(const label of document.querySelectorAll('[data-payout-country]'))label.textContent=payoutLabel(label.dataset.payoutCountry);
      el('astra-market-count').textContent=marketCodes.length;el('astra-market-status').textContent='Mercados de compradores · revisión '+data.version+'. Ucrania requiere validación territorial.';
    }catch(e){el('astra-market-status').textContent=e.message+' No se habilitarán búsquedas.';}
  }
  Object.assign(errors,{partner_missing:'No se encontró una cuenta de colaborador registrada con ese código.',
    conversion_exists:'La ficha o la cuenta de Colaboradores ya tiene un vínculo activo.',campaign_missing:'Crea primero la campaña en Gestionar campañas.'});
  let offset = 0, requestVersion = 0;
  let visibleRows=[], scoresAvailable=false, expandedId=null, priorityOrder=false;
  const followupLabels={overdue:'Vencido',today:'Hoy',upcoming:'Programado',unscheduled:'Sin fecha'};
  function node(tag,text) {
    const item = document.createElement(tag);
    if (text) item.textContent = text;
    return item;
  }
  function field(form,label,name,attrs={},options) {
    const container = node('label',label);
    const control = Object.assign(node(options ? 'select' : attrs.multiline ? 'textarea' : 'input'),{name,...attrs});
    if (options) {
      control.append(new Option('Seleccionar',''));
      for (const [value,title] of Object.entries(options)) control.append(new Option(title,value));
    }
    container.append(control);
    form.append(container);
    return control;
  }
  function button(label,type='button') {
    return Object.assign(node('button',label),{className:'g-button g-button--compact',type});
  }
  function values(form) { return Object.fromEntries(new FormData(form)); }
  async function request(action,fields={}) {
    const token = localStorage.getItem('itbmo_session_token') || sessionStorage.getItem('itbmo_session_token') || '';
    const response = await fetch('/api/outreach',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...fields,action,session_token:token})});
    const data = await response.json();
    if (!response.ok) {
      const error = new Error(errors[data.code] || 'No se pudo completar la operación.');
      error.code = data.code;
      throw error;
    }
    return data;
  }
  const inboxFilter=el('astra-inbox-filter'),inboxRows=el('astra-inbox-rows'),inboxStatus=el('astra-inbox-status');
  const inboxLocale=field(inboxFilter,'Idioma del mensaje','inbox_locale',{},Object.fromEntries(Object.entries(languages).filter(([k])=>k!=='other')));inboxLocale.options[0].textContent='Todos los idiomas';
  const inboxRefresh=button('Actualizar','submit');inboxFilter.append(inboxRefresh);
  const inboxLabels={pending:'Por revisar',approved:'Aprobados',rejected:'Descartados',historical:'Históricos',all:'Todos'};
  const stateLabels={pending:'Por revisar',approved:'Aprobado internamente',rejected:'Descartado'};
  const eventLabels={generated:'Propuesta de IA',edit:'Edición',approve:'Aprobación interna',reject:'Descarte',reopen:'Reapertura'};
  Object.assign(errors,{review_conflict:'El estado cambió o la revisión no se confirmó. Actualiza la bandeja.',campaign_conflict:'La campaña cambió, está pausada o cerrada. El mensaje se conserva sin acciones.',no_change:'No hay cambios para guardar.'});
  let inboxState='pending',inboxOffset=0,inboxPlan=null,inboxSeq=0,inboxBusy=false;
  const timeLabel=x=>x?new Date(x).toLocaleString('es-CR',{timeZone:'America/Costa_Rica'}):'';
  const dirtyInbox=()=>!!inboxRows.querySelector('[data-dirty="true"]');
  function canLeaveInbox(){return !dirtyInbox()||window.confirm('Hay cambios sin guardar en un borrador. ¿Descartarlos y continuar?');}
  function renderInboxStates(counts={}){
    const wrap=el('astra-inbox-states');wrap.replaceChildren();
    for(const [key,label] of Object.entries(inboxLabels)){
      const b=button(label+(key==='all'?'': ' · '+(counts[key]??'—')));
      b.setAttribute('aria-pressed',String(inboxState===key));b.disabled=inboxBusy;
      b.addEventListener('click',()=>{if(inboxBusy||!canLeaveInbox())return;inboxState=key;inboxOffset=0;void loadInbox();});wrap.append(b);
    }
  }
  function messageKey(row){return {plan_id:row.plan_id,index:row.candidate_index,locale:row.locale};}
  Object.assign(errors,{already_planned:'Ya existe una revisión programada para esta versión.',conflict:'Otro administrador modificó el registro. Actualiza e inténtalo de nuevo.'});
  const queueRows=el('astra-queue-rows'),queueStatus=el('astra-queue-status'),queueDetails=el('astra-contact-queue');
  let queueState='open',queueOffset=0,queueLoading=false,queueRefreshPending=null;
  const queueLabels={due:'Para revisar hoy / vencida',planned:'Programada',cancelled:'Cancelada',stale:'Invalidada por cambio de estrategia o mensaje'};
  const localDay=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Costa_Rica',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;};
  function contactTask(row){
    const box=node('article');box.className='astra-contact-task';
    const text=node('div');text.append(node('strong',row.prospect),node('p',row.campaign+' · '+languages[row.locale]+' · v'+row.version),node('p',row.subject));
    const state=node('div');state.append(node('strong',queueLabels[row.state]),node('p',row.due?'Revisión: '+row.due:row.note||''),openLink(contactKindLabels[row.contact_kind]||'Canal candidato',new URL(row.contact_url)));box.append(text,state);
    if(['due','planned','stale'].includes(row.state)){
      const form=node('form');form.hidden=true;
      const reason=field(form,'Motivo de cancelación','note',{required:true,minLength:5,maxLength:300});
      const submit=button('Confirmar cancelación','submit'),dismiss=button('Volver');form.append(submit,dismiss);
      const cancel=button('Cancelar tarea');cancel.addEventListener('click',()=>{form.hidden=false;cancel.hidden=true;reason.focus();});dismiss.addEventListener('click',()=>{form.hidden=true;cancel.hidden=false;});
      form.addEventListener('submit',async e=>{e.preventDefault();if(!form.reportValidity()||submit.disabled)return;submit.disabled=true;try{await request('astra_contact_cancel',{...messageKey(row),version:row.version,sequence:row.sequence,note:reason.value});for(const panel of inboxRows.querySelectorAll('[data-astra-schedule]'))if(panel.open&&panel.dataset.astraSchedule===scheduleId(row))panel.dispatchEvent(new Event('astra-refresh'));await loadContactQueue('Tarea cancelada. No hubo comunicación.');}catch(e){queueStatus.textContent=e.message;submit.disabled=false;}});
      box.append(cancel,form);
    }
    return box;
  }
  async function loadContactQueue(message=''){
    if(queueLoading){queueRefreshPending=message||queueRefreshPending||'';return;}queueLoading=true;queueStatus.textContent='Consultando agenda…';
    for(const id of ['astra-queue-open','astra-queue-all','astra-queue-refresh'])el(id).disabled=true;
    try{
      const data=await request('astra_contact_queue',{state:queueState,offset:queueOffset});
      if(data.count>0&&queueOffset>=data.count){queueOffset=Math.max(0,queueOffset-20);queueLoading=false;return loadContactQueue(message);}
      todaySnapshot.contact=data.due_count;renderTodayRecommendation();
      el('astra-contact-due').textContent=data.due_count+' por revisar hoy o vencidas';el('astra-contact-today').textContent=data.due_count+' tareas de contacto para hoy o vencidas';
      const mail=el('astra-mail-readiness');mail.replaceChildren(node('strong','Correo de afiliados · '+(data.mail.qa_transport_configured?'Configuración QA detectada':'Configuración QA pendiente')),node('p','Remitente: '+(data.mail.sender_configured?'configurado':'pendiente')+' · Respuesta: '+(data.mail.reply_configured?'configurada':'pendiente')+' · Recepción: '+(data.mail.inbound_configured?'token configurado':'pendiente')),node('p','Envío y recepción externa bloqueados. Configuración detectada no equivale a conexión verificada.'));
      queueStatus.textContent=(message?message+' ':'')+(data.count?data.count+' tarea(s).':'No hay tareas en esta vista.');
      queueRows.replaceChildren(...data.rows.map(contactTask));
      const pages=el('astra-queue-pages');pages.replaceChildren();
      for(const [label,ok,delta] of [['Anterior',queueOffset>0,-20],['Siguiente',queueOffset+20<data.count,20]])if(ok){const b=button(label);b.addEventListener('click',()=>{queueOffset+=delta;void loadContactQueue();});pages.append(b);}
    }catch(e){todaySnapshot.contact=null;renderTodayRecommendation();queueStatus.textContent=e.message;el('astra-contact-today').textContent='Agenda de contacto no disponible.';}finally{queueLoading=false;for(const id of ['astra-queue-open','astra-queue-all','astra-queue-refresh'])el(id).disabled=false;if(queueRefreshPending!==null){const next=queueRefreshPending;queueRefreshPending=null;void loadContactQueue(next);}}
  }
  for(const state of ['open','all'])el('astra-queue-'+state).addEventListener('click',()=>{queueState=state;queueOffset=0;for(const x of ['open','all'])el('astra-queue-'+x).setAttribute('aria-pressed',String(state===x));void loadContactQueue();});
  el('astra-queue-refresh').addEventListener('click',()=>void loadContactQueue());
  if(el('astra-gmail-check')){
    const states={not_configured:'Pendiente de autorización',configured:'Credenciales configuradas · sin verificar',verified:'Cuenta y remitente verificados',wrong_account:'Cuenta incorrecta',alias_unverified:'Remitente no verificado',scope_unverified:'Permiso no verificado',authorization_required:'Autorización vencida o revocada',provider_error:'Error de conexión'};
    const check=el('astra-gmail-check');
    async function gmailStatus(verify=false){
      check.disabled=true;el('astra-gmail-status').textContent=verify?'Verificando cuenta y alias…':'';
      try{const data=await request(verify?'astra_gmail_check':'astra_gmail_status');el('astra-gmail-state').textContent=states[data.status]||'Sin verificar';el('astra-gmail-status').textContent=data.status==='verified'?'Identidad de ITBMO verificada por Gmail. El contacto externo sigue deshabilitado.':verify?'No se leyó ningún mensaje ni se envió correo.':'';
      }catch(e){el('astra-gmail-status').textContent=e.message;}finally{check.disabled=false;}
    }
    const pilot=el('astra-gmail-pilot'),pilotStatus=el('astra-gmail-pilot-status');
    const pilotLabels={not_attempted:'Sin prueba registrada.',accepted:'Gmail aceptó la prueba. Comprueba el remitente y la recepción en el buzón corporativo.',reserved:'Intento registrado: revisar el buzón antes de continuar.',uncertain:'Resultado incierto: no repetir; revisar el buzón.',already_attempted:'Hay un intento registrado. Actualiza el estado.',storage_unavailable:'Registro no disponible.'};
    const receipt=el('astra-gmail-receipt'),receiptStatus=el('astra-gmail-receipt-status');
    let pilotBusy=false;
    async function pilotAction(send=false){
      if(!pilot||pilotBusy)return;
      if(send&&!window.confirm('Enviar un único correo de prueba desde affiliates@itravelbymyown.com a itravelbymyown@gmail.com. No se contactará a prospectos. ¿Continuar?'))return;
      pilotBusy=true;pilot.disabled=true;pilotStatus.textContent=send?'Preparando prueba interna…':'Consultando prueba interna…';
      try{
        const data=await request(send?'astra_gmail_pilot_send':'astra_gmail_pilot_status',send?{confirmed:true}:{});
        pilotStatus.textContent=pilotLabels[data.status]||states[data.status]||'Prueba no disponible.';
        if(receipt)receipt.disabled=data.status!=='accepted';
        pilot.disabled=data.status!=='not_attempted'&&!['not_configured','wrong_account','alias_unverified','scope_unverified','authorization_required','provider_error'].includes(data.status);
      }catch(e){pilotStatus.textContent=e.message;pilot.disabled=true;}finally{pilotBusy=false;}
    }
    pilot?.addEventListener('click',()=>void pilotAction(true));
    receipt?.addEventListener('click',async()=>{
      receipt.disabled=true;receiptStatus.textContent='Verificando únicamente el correo interno…';
      try{const data=await request('astra_gmail_pilot_verify_receipt');
        receiptStatus.textContent=({receipt_verified:'Recepción confirmada en bandeja de entrada; remitente, destino y respuesta correctos.',receipt_headers_verified:'Remitente, destino y respuesta correctos. Gmail no confirma bandeja de entrada; revisar manualmente.',receipt_headers_unverified:'No coinciden los encabezados esperados. Revisar manualmente.',receipt_not_available:'No se pudo confirmar la recepción. No se reenviará la prueba.'})[data.status]||states[data.status]||'Recepción no confirmada.';
      }catch(e){receiptStatus.textContent=e.message;}finally{receipt.disabled=false;}
    });
    check.addEventListener('click',()=>void gmailStatus(true));
    const mailSettings=el('astra-mail-settings')||queueDetails;mailSettings.addEventListener('toggle',()=>{if(mailSettings.open){void gmailStatus(false);void pilotAction(false);}});
  }
  const exclusionReasons={opt_out:'Solicitó no recibir mensajes',invalid_address:'Dirección inválida',admin_block:'Bloqueo preventivo'};
  const permissionReasons={explicit_request:'Solicitó recibir información',documented_permission:'Permiso explícito documentado'};
  Object.assign(errors,{already_recorded:'Esta versión ya tiene permiso registrado. Actualiza la tarjeta.',recipient_blocked:'Esta dirección está en la lista de exclusión.',not_approved:'El mensaje ya no tiene una aprobación vigente.'});
  function confirmation(form,labelText){
    const label=node('label',labelText);label.className='astra-check';const check=node('input');check.type='checkbox';check.required=true;label.prepend(check);form.append(label);return check;
  }
  if(el('astra-no-contact-form')){
    const form=node('form');form.className='astra-inbox-editor';
    const email=field(form,'Correo profesional','email',{type:'email',required:true,maxLength:254});
    const lookup=button('Consultar lista','submit');form.append(lookup);el('astra-no-contact-form').append(form);
    const status=el('astra-no-contact-status'),blockForm=node('form');blockForm.className='astra-inbox-editor';blockForm.hidden=true;
    const reason=field(blockForm,'Motivo de exclusión','reason',{required:true},exclusionReasons);
    const check=confirmation(blockForm,' Confirmo que debe quedar excluido de todas las campañas de VELYRA en Preview.');
    const block=button('Registrar no contactar','submit');blockForm.append(block);el('astra-no-contact-form').append(blockForm);
    let lookupEmail=null, busy=false;
    email.addEventListener('input',()=>{lookupEmail=null;blockForm.hidden=true;status.textContent='';});
    async function query(blocking){
      if(busy)return;const value=email.value.trim().toLowerCase();if(blocking&&value!==lookupEmail)return;
      busy=true;lookup.disabled=block.disabled=true;status.textContent='Consultando…';
      try{
        const data=await request(blocking?'astra_permission_block':'astra_permission_lookup',{email:value,...(blocking?{reason:reason.value,confirmed:check.checked}:{})});
        if(email.value.trim().toLowerCase()!==value)return;
        lookupEmail=value;
        status.textContent=data.blocked?'No contactar · '+exclusionReasons[data.reason]+'.':'No hay exclusión registrada. Esto no autoriza el contacto.';
        blockForm.hidden=data.blocked!==false;check.checked=false;reason.value='';
        if(blocking){for(const panel of inboxRows.querySelectorAll('[data-astra-permission],[data-astra-rehearsal]'))panel.dispatchEvent(new Event('astra-refresh'));}
      }catch(e){status.textContent=e.message;blockForm.hidden=true;}finally{busy=false;lookup.disabled=block.disabled=false;}
    }
    form.addEventListener('submit',e=>{e.preventDefault();if(form.reportValidity())void query(false);});
    blockForm.addEventListener('submit',e=>{e.preventDefault();if(blockForm.reportValidity())void query(true);});
  }
  function permissionPanel(row,onStatus=()=>{}){
    const details=node('details');details.dataset.astraPermission='true';details.append(node('summary','Verificar permiso de contacto'));
    const content=node('div');details.append(content);
    const key={...messageKey(row),version:row.version};
    let seq=0;
    async function render(){
      const n=++seq;onStatus(false);content.replaceChildren(node('p','Consultando permiso…'));
      try{
        const data=await request('astra_permission_read',key);if(n!==seq)return;
        onStatus(Object.prototype.hasOwnProperty.call(data,'permission'),data.permission);
        content.replaceChildren();
        if(data.permission){
          const p=data.permission;
          const badge=node('span',p.blocked?'No contactar':'Permiso registrado');badge.className='astra-draft-pill';badge.dataset.state=p.blocked?'rejected':'approved';
          content.append(badge,node('p',p.recipient+' · '+permissionReasons[p.kind]),node('p',p.evidence),node('p','Registrado: '+timeLabel(p.created_at)),node('p',p.blocked?'Excluido: '+exclusionReasons[p.block_reason]+'.':'Este registro no autoriza un envío. Envíos desactivados.'));
          return;
        }
        content.append(node('p','Sin permiso registrado. Una dirección pública o un medio de contacto publicado no demuestra consentimiento.'));
        const form=node('form');form.className='astra-inbox-editor';
        const email=field(form,'Correo profesional verificado','email',{type:'email',required:true,maxLength:254});
        const reason=field(form,'Cómo se obtuvo el permiso','reason',{required:true},permissionReasons);
        const evidence=field(form,'Referencia de la autorización (sin datos sensibles)','evidence',{required:true,minLength:10,maxLength:300});
        const check=confirmation(form,' Confirmo que verifiqué la dirección profesional y que existe autorización explícita para este contacto.');
        const save=button('Registrar permiso','submit');save.classList.add('astra-primary');const status=node('p');status.setAttribute('role','status');form.append(save,status);content.append(form);
        form.addEventListener('submit',async e=>{e.preventDefault();if(save.disabled||!form.reportValidity())return;save.disabled=true;try{await request('astra_permission_record',{...key,email:email.value,reason:reason.value,evidence:evidence.value,confirmed:check.checked});await render();}catch(err){status.textContent=err.message;save.disabled=false;}});
      }catch(e){if(n===seq){onStatus(false);content.replaceChildren(node('p',e.message));}}
    }
    details.addEventListener('toggle',()=>{if(details.open)void render();});details.addEventListener('astra-refresh',()=>{if(details.open)void render();else onStatus(false);});
    return details;
  }
  function dispatchRehearsalPanel(row){
    const details=node('details');details.dataset.astraRehearsal='true';details.append(node('summary','Ensayar despacho (sin envío)'));
    const content=node('div');details.append(content);
    const key={...messageKey(row),version:row.version};
    let seq=0,busy=false;
    async function render(){
      const n=++seq;content.replaceChildren(node('p','Comprobando requisitos…'));
      try{
        const data=await request('astra_dispatch_status',key);if(n!==seq)return;
        content.replaceChildren();
        const labels={permission_required:'Falta permiso de contacto.',recipient_blocked:'Dirección excluida: no contactar.',prior_dispatch:'Existe un despacho anterior. Revisa su historial antes de continuar.',simulated:'Ensayo registrado correctamente. Ningún correo fue enviado.',ready:'Texto aprobado y permiso registrado; no hay exclusiones ni despacho anterior registrado.'};
        content.append(node('p',labels[data.state]||'Estado no verificable.'));
        if(data.state==='simulated'){
          content.append(node('p','Fecha del ensayo: '+timeLabel(data.created_at)));
          const sendState=await request('astra_supervised_status',key);if(n!==seq)return;
          const names={disabled:'Envío externo pendiente de habilitación.',accepted:'Gmail aceptó el mensaje; entrega no confirmada.',uncertain:'Resultado incierto. No reenviar. Requiere revisión.',prior_dispatch:'Ya existe un contacto para esta dirección.',recipient_blocked:'Dirección excluida.',connection_unverified:'Conexión Gmail pendiente de verificación.',ready:'Preparado para un único envío supervisado.'};
          content.append(node('p',names[sendState.state]||'Envío no disponible.'));
          if(sendState.enabled===true&&sendState.state==='ready'){
            const form=node('form');form.className='astra-inbox-editor';
            const check=confirmation(form,' Confirmo el texto aprobado y su destinatario autorizado. Quiero enviar este único correo real.');
            const submit=button('Enviar mensaje autorizado','submit');submit.classList.add('astra-primary');
            const status=node('p');status.setAttribute('role','status');form.append(submit,status);content.append(form);
            form.addEventListener('submit',async e=>{e.preventDefault();if(busy||!form.reportValidity())return;busy=true;submit.disabled=true;try{await request('astra_supervised_send',{...key,confirmed:check.checked});await render();}catch(err){status.textContent='No se pudo confirmar el resultado. Actualiza antes de repetir.';submit.disabled=true;}finally{busy=false;}});
          }
          return;
        }
        if(data.state!=='ready')return;
        const form=node('form');form.className='astra-inbox-editor';
        const check=confirmation(form,' Confirmo que quiero probar los controles internos, sin enviar un correo.');
        const submit=button('Ejecutar ensayo','submit');submit.classList.add('astra-primary');
        const status=node('p');status.setAttribute('role','status');form.append(submit,status);content.append(form);
        form.addEventListener('submit',async e=>{e.preventDefault();if(busy||!form.reportValidity())return;busy=true;submit.disabled=true;try{await request('astra_dispatch_rehearse',{...key,confirmed:check.checked});await render();}catch(err){status.textContent=err.message;submit.disabled=false;}finally{busy=false;}});
      }catch(e){if(n===seq)content.replaceChildren(node('p',e.message));}
    }
    details.addEventListener('toggle',()=>{if(details.open)void render();});
    details.addEventListener('astra-refresh',()=>{if(details.open)void render();});
    return details;
  }
  function supervisedReplyPanel(row){
    const details=node('details');details.append(node('summary','Respuestas del hilo autorizado'));
    const content=node('div');details.append(content);const key={...messageKey(row),version:row.version};let busy=false;
    async function render(sync=false){
      if(busy)return;busy=true;content.replaceChildren(node('p','Consultando…'));
      try{
        const result=await request(sync?'astra_supervised_sync':'astra_supervised_replies',key);
        content.replaceChildren();
        const labels={disabled:'Recepción externa pendiente de habilitación.',no_dispatch:'Todavía no hay un despacho aceptado para esta versión.',review_required:'No fue posible verificar el hilo. Revisión manual requerida.',connection_unverified:'No se pudo verificar la cuenta Gmail.',ready:'Respuestas directas verificadas del hilo.'};
        content.append(node('p',labels[result.state]||'Estado no verificable.'));
        if(['ready','review_required','connection_unverified'].includes(result.state)){
          const refresh=button('Consultar respuestas en Gmail');refresh.addEventListener('click',()=>void render(true));content.append(refresh);
        }
        for(const r of result.rows||[]){
          const card=node('div');card.append(node('strong',timeLabel(r.received_at)),Object.assign(node('p',r.body),{className:'astra-history-text'}));content.append(card);
          if(r.analysis?.state==='complete'){
            const a=r.analysis.analysis;card.append(node('strong','Análisis orientativo de VELYRA'),node('p',a.summary),node('p',a.recommendation),node('p',a.next_step));
            if(a.intent==='unsubscribe')card.append(node('p','No contactar: registra la exclusión antes de continuar.'));
          }else if(r.analysis)card.append(node('p','Análisis no disponible. Revisión humana necesaria.'));
          else{
            const analyze=button('Analizar respuesta con IA');analyze.addEventListener('click',async()=>{if(!window.confirm('¿Analizar este texto con IA? No se enviará respuesta.'))return;analyze.disabled=true;try{await request('astra_supervised_analyze',{...key,reply_id:r.reply_id,confirmed:true});await render();}catch(e){card.append(node('p',e.message));}});card.append(analyze);
          }
        }
        if(result.state==='ready'&&!result.rows?.length)content.append(node('p','No hay respuestas directas verificadas.'));
      }catch(e){content.replaceChildren(node('p',e.message));}finally{busy=false;}
    }
    details.addEventListener('toggle',()=>{if(details.open)void render();});return details;
  }
  const scheduleId=row=>[row.plan_id,row.candidate_index,row.locale,row.version].join(':');
  function schedulePanel(row){
    const details=node('details');details.dataset.astraSchedule=scheduleId(row);details.append(node('summary','Programar revisión de contacto'));
    const content=node('div');details.append(content);
    const scheduleKey={...messageKey(row),version:row.version};
    async function render(){
      content.replaceChildren(node('p','Consultando estado de esta versión…'));
      try{
        const data=await request('astra_contact_status',scheduleKey);
        content.replaceChildren();
        if(data.event==='schedule'){content.append(node('p','Revisión programada para '+data.due+'. Puedes cancelarla desde la agenda.'));return;}
        content.append(node('p','Canal candidato: '+(contactKindLabels[row.contact_kind]||'Página pública')+'. Solo crea una tarea interna; no envía correo ni demuestra permiso de contacto.'));
        const form=node('form');form.className='astra-inbox-editor';
        const due=field(form,'Fecha de revisión (Costa Rica)','due',{type:'date',required:true,min:localDay(),value:localDay()});
        const check=node('input');check.type='checkbox';check.required=true;const label=node('label',' Entiendo que es solo una revisión interna, no un envío.');label.className='astra-check';label.prepend(check);
        const submit=button('Programar revisión','submit');submit.classList.add('astra-primary');const status=node('p');status.setAttribute('role','status');form.append(label,submit,status);
        form.addEventListener('submit',async e=>{e.preventDefault();if(!form.reportValidity()||submit.disabled)return;submit.disabled=true;try{await request('astra_contact_schedule',{...scheduleKey,sequence:data.sequence,due:due.value,confirmed:check.checked});await render();queueDetails.open=true;await loadContactQueue('Revisión programada. No se envió nada.');}catch(e){status.textContent=e.message;submit.disabled=false;}});
        content.append(form);
      }catch(e){content.replaceChildren(node('p',e.message));}
    }
    details.addEventListener('toggle',()=>{if(details.open)void render();});details.addEventListener('astra-refresh',()=>{if(details.open)void render();});
    return details;
  }
  if(el('astra-reply-lab')){
  const replyLab=el('astra-reply-lab'),replyCard=el('astra-reply-card'),replyStatus=el('astra-reply-status');
  const replySelect=field(el('astra-reply-controls'),'Caso de prueba','reply_case',{},Object.fromEntries(Object.entries(languages).filter(([k])=>k!=='other')));replySelect.options[0].remove();replySelect.value='es';
  const replyRefresh=button('Actualizar resultados');el('astra-reply-controls').append(replyRefresh);
  const replyIntent={interested:'Interés inicial',question:'Consulta',negotiation:'Negociación',declined:'Sin interés',unsubscribe:'No contactar',unclear:'No concluyente'};
  const replyStates={running:'Análisis en curso',blocked:'Análisis no iniciado; revisar presupuesto o configuración',uncertain:'Resultado incierto; no se reintenta automáticamente',complete:'Analizada'};
  let replyCases=[],replyBusy=false;
  function renderReply(){
    const c=replyCases.find(x=>x.id===replySelect.value);replyCard.replaceChildren();if(!c)return;
    const box=node('article');box.className='astra-reply-card';const result=c.analysis?.result;box.append(node('h3',c.title+' · '+languages[c.id]),node('p','Respuesta ficticia'),Object.assign(node('p',c.body),{className:'astra-reply-message'}));
    if(result){
      const pill=node('span',replyIntent[result.intent]||'Revisar');pill.className='astra-draft-pill';pill.dataset.state=result.intent==='unsubscribe'?'rejected':result.match?'approved':'pending';box.append(pill,node('h4','Resumen en español'),node('p',result.summary));
      if(result.objections.length){const list=node('ul');for(const item of result.objections)list.append(node('li',item));box.append(node('h4','Preguntas y objeciones'),list);}
      box.append(node('h4','Siguiente acción sugerida'),node('p',result.next_step),node('strong','Control interno: '+result.recommendation),node('p','Caso esperado: '+replyIntent[c.expected]+' · '+(result.match?'Coincide':'Requiere evaluación manual')),node('p','Resultado de simulación. No se ejecutó ninguna acción.'));
      if(result.requires_review)box.append(node('p','Revisión humana requerida antes de cualquier acción.'));
    }else{
      box.append(node('p',c.analysis?replyStates[c.analysis.state]||'Revisar estado':'Sin analizar'));
      if(!c.analysis||c.analysis.state==='blocked'){
        const analyze=button('Analizar con IA');analyze.classList.add('astra-primary');analyze.disabled=replyBusy;
        analyze.addEventListener('click',async()=>{if(replyBusy)return;replyBusy=true;analyze.disabled=true;replySelect.disabled=true;replyRefresh.disabled=true;replyStatus.textContent='Analizando ejemplo ficticio…';try{const r=await request('astra_reply_lab_analyze',{case_id:c.id,confirmed:true});replyStatus.textContent=r.state==='complete'?'Análisis guardado. No hubo comunicación.':replyStates[r.state]||'Revisa el estado del análisis.';}catch(e){replyStatus.textContent=e.message;}finally{replyBusy=false;replySelect.disabled=false;replyRefresh.disabled=false;await loadReplyLab(true);}});
        box.append(analyze,node('p','Utiliza el presupuesto de IA de Outreach. No se repite un análisis completado.'));
      }
    }
    replyCard.append(box);
  }
  async function loadReplyLab(keepMessage=false){
    if(replyBusy)return;replyBusy=true;replySelect.disabled=true;replyRefresh.disabled=true;if(!keepMessage)replyStatus.textContent='Consultando simulaciones…';
    try{const r=await request('astra_reply_lab_read');replyCases=r.cases;const count=replyCases.filter(x=>x.analysis?.state==='complete').length;el('astra-reply-progress').textContent=count+' de 6 analizadas';if(!keepMessage)replyStatus.textContent='Entorno ficticio · sin correo externo.';}catch(e){replyStatus.textContent=e.message;}finally{replyBusy=false;replySelect.disabled=false;replyRefresh.disabled=false;renderReply();}
  }
  replyLab.addEventListener('toggle',()=>{if(replyLab.open)void loadReplyLab();});replySelect.addEventListener('change',renderReply);replyRefresh.addEventListener('click',()=>void loadReplyLab());
  }
  function inboxCard(row){
    const card=node('article');card.className='astra-inbox-card';
    const head=node('div');head.className='astra-inbox-head';
    const title=node('div');title.append(node('h3',row.prospect),node('p',row.campaign+' · '+languages[row.locale]+' · '+marketLabel(row.market)));
    const pill=node('span',row.current?stateLabels[row.review_state]:'Histórico · '+stateLabels[row.review_state]);pill.className='astra-draft-pill';pill.dataset.state=row.current?row.review_state:'historical';
    head.append(title,pill);card.append(head);
    const links=node('div');links.className='admin-section-links';links.append(openLink('Fuente pública',new URL(row.source_url)),openLink(contactKindLabels[row.contact_kind]||'Canal candidato',new URL(row.contact_url)));card.append(links);
    const form=node('form');form.className='astra-inbox-editor';
    const subject=field(form,'Asunto','subject',{required:true,minLength:3,maxLength:160});
    const body=field(form,'Mensaje','body',{required:true,multiline:true,minLength:20,maxLength:2000,rows:8});
    subject.value=row.subject;body.value=row.body;
    const editable=row.current&&row.review_state==='pending';subject.readOnly=body.readOnly=!editable;
    const actions=node('div');actions.className='admin-section-links';
    const status=node('p');status.className='astra-form-status';status.setAttribute('role','status');
    const save=button('Guardar cambios','submit');save.disabled=true;
    const enrich=button('Actualizar propuesta de valor');
    const approve=button('Aprobar borrador');approve.classList.add('astra-primary');
    const reject=button('Descartar');
    const reopen=button('Reabrir para revisión');
    const confirmed=node('input');confirmed.type='checkbox';
    const check=node('label',' Confirmo que revisé el texto, idioma y canal candidato');check.className='astra-check';check.prepend(confirmed);
    const noteWrap=node('div');noteWrap.hidden=true;noteWrap.className='astra-inbox-reason';
    const note=field(noteWrap,'Motivo','note',{multiline:true,minLength:5,maxLength:300,rows:2});
    const noteSubmit=button('Confirmar');const cancel=button('Cancelar');noteWrap.append(noteSubmit,cancel);
    let acting=false,mode=null;
    const changed=()=>subject.value.trim()!==row.subject||body.value.trim()!==row.body;
    function sync(){
      const dirty=changed();card.dataset.dirty=String(dirty);save.disabled=acting||!dirty||!editable;
      approve.disabled=acting||dirty||!confirmed.checked||!editable;reject.disabled=acting||dirty||!editable;reopen.disabled=acting||!row.current;confirmed.disabled=acting||dirty;
      enrich.disabled=acting||dirty||!editable;
      if(dirty)confirmed.checked=false;
    }
    for(const input of [subject,body])input.addEventListener('input',sync);confirmed.addEventListener('change',sync);
    enrich.addEventListener('click',async()=>{
      if(acting||inboxBusy||changed()||!editable)return;
      acting=true;sync();status.textContent='Consultando presentación de ITBMO…';
      try{
        const result=await request('astra_message_value',{locale:row.locale});const v=result.value;
        // Only update the exact original template. Never replace a personalized
        // or manually modified introduction or closing without a separate review.
        if(changed()||!v||typeof v.intro!=='string'||typeof v.cta!=='string')return;
        const paragraphs=body.value.split('\n\n');
        if(paragraphs.length!==5||!paragraphs[2].startsWith(v.oldIntro+' ')||paragraphs[3]!==v.oldCta||body.value.includes(v.intro)){
          status.textContent='Este mensaje ya está actualizado o tiene un formato personalizado. Conserva el texto y revisa manualmente si hace falta.';return;
        }
        const idea=paragraphs[2].slice(v.oldIntro.length+1);
        const updated=[paragraphs[0],paragraphs[1],v.intro,idea,v.cta,paragraphs[4]].join('\n\n');
        if(updated.length>2000){status.textContent='El texto actualizado supera el límite; edítalo manualmente.';return;}
        body.value=updated;status.textContent='Propuesta de valor actualizada en el editor. Revisa el contenido y guarda; no se ha enviado nada.';
      }catch(e){status.textContent=e.message;}finally{acting=false;sync();}
    });

    async function mutate(event,extras={}){
      if(acting||inboxBusy)return;
      if([...inboxRows.querySelectorAll('[data-dirty="true"]')].some(other=>other!==card)&&!window.confirm('Hay cambios sin guardar en otros mensajes. Al guardar este mensaje se perderán esos cambios. ¿Continuar?'))return;
      if(event!=='edit'&&changed()){status.textContent='Guarda los cambios antes de continuar.';return;}
      acting=true;inboxBusy=true;sync();noteSubmit.disabled=true;status.textContent='Guardando…';
      try{await request('astra_message_review',{...messageKey(row),version:row.version,event,...extras});
        card.dataset.dirty='false';inboxBusy=false;void loadContactQueue();await loadInbox(event==='approve'?'Aprobación interna guardada. No se envió ningún mensaje.':event==='edit'?'Cambios guardados.':event==='reject'?'Borrador descartado.':'Borrador reabierto.');
      }catch(e){status.textContent=e.message;inboxBusy=false;acting=false;noteSubmit.disabled=false;sync();}
    }
    form.addEventListener('submit',e=>{e.preventDefault();if(editable&&changed()&&form.reportValidity())void mutate('edit',{subject:subject.value,body:body.value});});
    approve.addEventListener('click',()=>{if(!approve.disabled)void mutate('approve',{confirmed:true});});
    function reason(event){mode=event;note.value='';noteWrap.hidden=false;note.focus();noteSubmit.textContent=event==='reject'?'Confirmar descarte':'Confirmar reapertura';}
    reject.addEventListener('click',()=>reason('reject'));reopen.addEventListener('click',()=>reason('reopen'));cancel.addEventListener('click',()=>{noteWrap.hidden=true;mode=null;});
    noteSubmit.addEventListener('click',()=>{if(mode&&note.value.trim().length>=5&&note.reportValidity())void mutate(mode,{note:note.value});else status.textContent='Escribe un motivo de al menos cinco caracteres.';});
    if(editable){actions.append(enrich,save,approve,reject);form.append(check);}else if(row.current){actions.append(reopen);if(row.review_state==='approved'){const copy=button('Copiar texto aprobado');copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(row.subject+'\n\n'+row.body);status.textContent='Texto copiado. No se ha enviado ningún mensaje.';}catch{body.focus();body.select();status.textContent='Selecciona y copia el texto; el asunto aparece arriba.';}});actions.append(copy);}}
    form.append(actions,noteWrap,status);card.append(form);sync();
    const history=node('details');history.append(node('summary','Historial de versiones · versión '+row.version));const historyBody=node('div');history.append(historyBody);
    history.addEventListener('toggle',async()=>{if(!history.open)return;historyBody.replaceChildren(node('p','Consultando historial…'));try{
      const data=await request('astra_message_history',messageKey(row));historyBody.replaceChildren();
      for(const item of [...data.rows,data.original]){const entry=node('details');entry.append(node('summary','v'+item.version+' · '+eventLabels[item.event]+' · '+timeLabel(item.created_at)),node('p','Autor: '+(item.actor_name||'Administrador')+(item.note?' · Motivo: '+item.note:'')),node('strong',item.subject),Object.assign(node('p',item.body),{className:'astra-history-text'}));historyBody.append(entry);}
      if(data.rows.length===30)historyBody.append(node('p','Últimas 30 revisiones y propuesta original.'));
    }catch(e){historyBody.replaceChildren(node('p',e.message));}});
    if(workflow?.communicationNext){
      const next=node('section');next.className='astra-communication-next';next.setAttribute('aria-label','Siguiente paso');
      const heading=node('strong'),description=node('p'),go=button('Consultar permiso');description.setAttribute('role','status');
      next.append(heading,description,go);
      let permissionDetails,scheduleDetails,rehearsalDetails,action;
      function renderStep(loaded=false,permission){
        action=workflow.communicationNext({current:row.current,reviewState:row.review_state,permissionLoaded:loaded,permission});
        next.dataset.state=action.key;heading.textContent=action.title;description.textContent=action.description;
        go.hidden=!action.action;go.textContent=action.action||'';
      }
      if(row.current&&row.review_state==='approved'){
        permissionDetails=permissionPanel(row,(loaded,permission)=>{renderStep(loaded,permission);rehearsalDetails?.dispatchEvent(new Event('astra-refresh'));});scheduleDetails=schedulePanel(row);rehearsalDetails=dispatchRehearsalPanel(row);
        go.addEventListener('click',()=>{
          const target=action.key==='internal_ready'?rehearsalDetails:permissionDetails;
          if(!target)return;
          if(target.open&&action.key==='check')target.dispatchEvent(new Event('astra-refresh'));
          else target.open=true;
          target.scrollIntoView({block:'nearest'});target.querySelector('summary')?.focus({preventScroll:true});
        });
        card.append(permissionDetails,rehearsalDetails,supervisedReplyPanel(row),scheduleDetails);
      }
      renderStep();card.insertBefore(next,form);
    }else if(row.current&&row.review_state==='approved')card.append(permissionPanel(row),dispatchRehearsalPanel(row),supervisedReplyPanel(row),schedulePanel(row));
    card.append(node('p','Actualizado: '+timeLabel(row.updated_at)+' · Versión '+row.version),history);
    return card;
  }
  async function loadInbox(message=''){
    if(inboxBusy)return;inboxLocale.dataset.previous=inboxLocale.value;const seq=++inboxSeq;inboxBusy=true;inboxRefresh.disabled=true;inboxLocale.disabled=true;renderInboxStates();inboxStatus.textContent='Consultando bandeja…';inboxRows.replaceChildren();el('astra-inbox-pages').replaceChildren();
    const context=el('astra-inbox-context');context.replaceChildren();context.hidden=!inboxPlan;
    if(inboxPlan){const clear=button('Ver todas las campañas');clear.addEventListener('click',()=>{if(inboxBusy||!canLeaveInbox())return;inboxPlan=null;inboxOffset=0;void loadInbox();});context.append(node('span','Filtrando por estrategia seleccionada. '),clear);}
    try{const data=await request('astra_inbox_read',{state:inboxState,locale:inboxLocale.value,offset:inboxOffset,plan_id:inboxPlan});if(seq!==inboxSeq)return;
      if(data.count>0&&inboxOffset>=data.count){inboxOffset=Math.max(0,inboxOffset-20);inboxBusy=false;return loadInbox(message);}
      inboxBusy=false;renderInboxStates(data.counts);inboxStatus.textContent=(message?message+' ':'')+(data.count?data.count+' mensaje(s) en esta vista.':'No hay mensajes en esta vista.');
      if(!inboxPlan&&!inboxLocale.value){todaySnapshot.pending=data.counts.pending;el('astra-inbox-today').textContent=data.counts.pending;renderTodayRecommendation();}
      for(const row of data.rows)inboxRows.append(inboxCard(row));
      if(!data.rows.length){const empty=node('div');empty.className='astra-inbox-empty';empty.append(node('h3','Bandeja al día'),node('p','Los borradores que genere VELYRA desde una campaña aparecerán aquí.'),button('Ir a campañas'));empty.lastChild.addEventListener('click',()=>showView('results'));inboxRows.append(empty);}
      const pages=el('astra-inbox-pages');for(const [label,ok,delta] of [['Anterior',inboxOffset>0,-20],['Siguiente',inboxOffset+20<data.count,20]])if(ok){const b=button(label);b.addEventListener('click',()=>{if(inboxBusy||!canLeaveInbox())return;inboxOffset+=delta;void loadInbox();});pages.append(b);}
    }catch(e){inboxStatus.textContent=e.message;}finally{if(seq===inboxSeq){inboxBusy=false;inboxRefresh.disabled=false;inboxLocale.disabled=false;for(const b of el('astra-inbox-states').querySelectorAll('button'))b.disabled=false;}}
  }
  inboxFilter.addEventListener('submit',e=>{e.preventDefault();if(inboxBusy||!canLeaveInbox())return;inboxOffset=0;void loadInbox();});
  inboxLocale.addEventListener('focus',()=>{inboxLocale.dataset.previous=inboxLocale.value;});
  inboxLocale.addEventListener('change',()=>{if(inboxBusy||!canLeaveInbox()){inboxLocale.value=inboxLocale.dataset.previous||'';return;}inboxLocale.dataset.previous=inboxLocale.value;inboxOffset=0;void loadInbox();});
  const intake=el('new'), filter=el('filters');
  const intakeName=field(intake,'Creador o marca','name',{required:true,minLength:2,maxLength:100});
  const intakeChannel=field(intake,'Canal','channel',{required:true},channels);
  const intakeSource=field(intake,'Enlace público del perfil','source_url',{required:true,type:'url',maxLength:500});
  for (const form of [intake,filter]) {
    selectMarket(form,'País declarado del perfil','country');
    field(form,'Idioma','language',{},languages);
  }
  field(intake,'Temática','topic',{maxLength:120});
  field(intake,'Audiencia declarada','audience',{type:'number',min:0,max:10000000000,step:1});
  field(intake,'Nota interna','note',{multiline:true,maxLength:600});
  intake.append(button('Guardar prospecto','submit'));
  field(filter,'Buscar por nombre, tema o enlace','search',{type:'search',maxLength:120});
  field(filter,'Canal','channel',{},channels);
  field(filter,'Estado','stage',{},stages);
  field(filter,'Audiencia mínima','minimum',{type:'number',min:0,max:10000000000,step:1});
  const order=field(filter,'Orden','order',{}, {recent:'Actividad reciente',affinity:'Mayor afinidad'});
  order.value='recent';
  order.options[1].defaultSelected=true;
  const followupFilter=field(filter,'Seguimiento','followup',{},{
    due:'Vencidos y de hoy',overdue:'Vencidos',today:'Para hoy',upcoming:'Programados',unscheduled:'Sin fecha'
  });
  const dueShortcut=el('outreach-followup-due');
  dueShortcut.addEventListener('click',()=>{
    showView('manage');
    filter.reset();
    followupFilter.value='due';
    offset=0;
    void load();
    followupFilter.focus();
  });
  field(filter,'Afinidad mínima sobre 12','min_affinity',{type:'number',min:0,max:12,step:1});
  const campaignFilter=field(filter,'Campaña de actividad','campaign',{maxLength:100});
  campaignFilter.setAttribute('list','astra-campaign-options');
  const advanced=node('details');advanced.className='astra-advanced';const advancedFields=node('div');advanced.append(node('summary','Filtros avanzados'),advancedFields);
  for(const name of ['country','language','minimum','order','min_affinity','campaign'])advancedFields.append(filter.elements.namedItem(name).closest('label'));
  filter.append(advanced);
  filter.append(button('Aplicar filtros','submit'));
  const priorityToggle=button('Ordenar esta página por prioridad VELYRA');
  priorityToggle.setAttribute('aria-pressed','false');
  priorityToggle.addEventListener('click',()=>{priorityOrder=!priorityOrder;priorityToggle.setAttribute('aria-pressed',String(priorityOrder));priorityToggle.textContent=priorityOrder?'Restaurar orden de búsqueda':'Ordenar esta página por prioridad VELYRA';reorderVisibleRows();});
  filter.append(priorityToggle);

  const discovery=el('discover');
  const keyword=field(discovery,'Tema o nombre','query',{type:'search',required:true,minLength:2,maxLength:80});
  const market=selectMarket(discovery,'Mercado de la audiencia','market',true);
  const language=field(discovery,'Idioma de interés','language',{required:true},Object.fromEntries(Object.entries(languages).filter(([k])=>k!=='other')));
  const sourceChannel=field(discovery,'Canal de búsqueda','channel',{required:true},{all:'Todos los canales',blog:'Blogs y sitios web',youtube:'YouTube',instagram:'Instagram',tiktok:'TikTok'});
  sourceChannel.value='all';sourceChannel.options[1].defaultSelected=true;
  const discoverButton=button('Descubrir con IA','submit');discoverButton.classList.add('astra-primary');
  const youtubeButton=button('Buscar en YouTube (API)','submit');
  const costNote=node('p','Cada búsqueda con IA usa como máximo una llamada web (aprox. US$0,01 más tokens). Los resultados son candidatos para revisar, no contactos autorizados.');
  costNote.className='astra-form-status';
  discovery.append(discoverButton,youtubeButton,costNote);
  const discoveryStatus=el('discover-status');
  const externalLinks=el('discover-links');
  const discoveryResults=el('discover-results');
  const researchActions=el('discover-research');
  const researchStatus=el('discover-research-status');
  const discoveryHistory=node('details');discoveryHistory.className='astra-membership';
  const historyStatus=node('p');historyStatus.setAttribute('role','status');
  const historyList=node('div');
  discoveryHistory.append(node('summary','Búsquedas recientes · sin nuevo consumo de IA'),historyStatus,historyList);
  discovery.after(discoveryHistory);
  let historySequence=0;
  async function loadDiscoveryHistory(){
    const seq=++historySequence;historyStatus.textContent='Cargando historial…';
    try{
      const data=await request('astra_discovery_history');
      if(seq!==historySequence)return;
      historyList.replaceChildren();
      historyStatus.textContent=data.runs.length?'Últimas 20 búsquedas guardadas. Los hallazgos requieren revisión.':'Todavía no hay búsquedas guardadas.';
      for(const run of data.runs){
        const card=node('article');card.className='astra-discovery-candidate';
        const time=new Date(run.created_at).toLocaleString('es-CR',{timeZone:'America/Costa_Rica',dateStyle:'short',timeStyle:'short'});
        const channelLabel=run.channel==='all'?'Todos los canales':channels[run.channel];
        const context=run.campaign&&run.campaign.state!=='closed'&&run.campaign.astra_market===run.market&&run.campaign.astra_locale===run.locale?run.campaign:null;
        const use=button('Recuperar resultados');
        card.append(node('h3',run.query),node('p',[marketLabel(run.market),languages[run.locale],channelLabel,time].join(' · ')),
          node('p',run.rows.length+' candidatos'+(run.campaign?' · '+run.campaign.name:'')),use);
        use.addEventListener('click',()=>{
          if(discoverButton.disabled||youtubeButton.disabled)return;
          if(!marketCodes.includes(run.market)){historyStatus.textContent='El mercado ya no está habilitado.';return;}
          keyword.value=run.query;market.value=run.market;language.value=run.locale;sourceChannel.value=run.channel;
          discoveryCampaign=context;updateDiscoveryCampaign();
          discoveryResults.replaceChildren();researchActions.replaceChildren();researchStatus.textContent='';
          externalLinks.replaceChildren(...publicSearchLinks([run.query,marketLabel(run.market)].join(' '),run.locale));
          discoveryStatus.textContent=run.rows.length+' candidatos recuperados · sin nuevo consumo de IA.'+(run.campaign_id&&!context?' La campaña anterior ya no coincide.':'');
          renderWebCandidates(run.rows,{market:run.market,language:run.locale,channel:run.channel,campaign:context});
          discoveryHistory.open=false;discoveryStatus.scrollIntoView({block:'nearest',behavior:'smooth'});
        });
        historyList.append(card);
      }
    }catch(error){if(seq===historySequence)historyStatus.textContent=error.message;}
  }
  discoveryHistory.addEventListener('toggle',()=>{if(discoveryHistory.open)void loadDiscoveryHistory();});

  function openLink(title,url) {
    return Object.assign(node('a',title),{href:url.href,target:'_blank',rel:'noopener noreferrer'});
  }
  const sourcesPanel=el('outreach-integrations');
  const sourceLabels={
    youtube:['YouTube Data API','Búsqueda de canales y publicaciones públicas.'],
    instagram:['Instagram / Meta','Descubrimiento web de perfiles públicos indexados. No consulta métricas de Meta.'],
    tiktok:['TikTok','Descubrimiento web de perfiles públicos indexados. No consulta métricas de TikTok.'],
    web:['Búsqueda web','Descubrimiento asistido por IA de sitios y perfiles públicos indexados, con citas.'],
    ai:['IA de Outreach','Afinidad, borradores y análisis de respuestas, con límite mensual.'],
    mail_send:['Brevo · Envío','Solo destinatarios autorizados de QA y borradores aprobados.'],
    mail_receive:['Brevo · Recepción','Recepción y registro de respuestas por webhook.']
  };
  sourcesPanel.addEventListener('toggle',async ()=>{
    if (!sourcesPanel.open) return;
    const status=el('outreach-integrations-status');
    const list=el('outreach-integrations-list');
    status.textContent='Consultando configuración…';
    list.replaceChildren();
    try {
      const {rows}=await request('integrations_status');
      const states={configured:'Configuración presente',missing:'Configuración pendiente',assisted:'Búsqueda asistida'};
      for (const {id,state} of rows) {
        if (!Object.hasOwn(sourceLabels,id)||!Object.hasOwn(states,state)) continue;
        const [label,description]=sourceLabels[id];
        list.append(node('dt',label),node('dd',states[state]+' · '+description));
      }
      status.textContent='La prueba de cada proveedor se realiza por separado.';
    } catch(error) {
      status.textContent=error.message;
    }
  });

  function renderYouTubeDetails(card,details) {
    if (!details) return;
    const number=new Intl.NumberFormat('es-CR');
    const facts=node('dl');
    const subscribers=details.subscribers_hidden?'Ocultos por el canal':
      details.subscribers!=null?number.format(BigInt(details.subscribers))+' (aprox.)':'Sin dato público';
    for (const [label,value] of [
      ['Suscriptores',subscribers],
      ['Videos públicos',details.videos!=null?number.format(BigInt(details.videos)):'Sin dato público'],
      ['País indicado en el canal',details.country],
      ['Idioma indicado en el canal',details.language]
    ]) {
      if (value) facts.append(node('dt',label),node('dd',value));
    }
    card.append(node('p','Datos públicos de YouTube'),facts);
    if (details.description) card.append(node('p',details.description));
  }

  const researchCriteria={
    topic_fit:'Viajes autogestionados',audience_fit:'Afinidad de audiencia',
    content_quality:'Claridad del contenido',integration_fit:'Posible integración con ITBMO'
  };

  function researchPriority(suggestion) {
    return suggestion?.topic_fit>=2 && suggestion?.integration_fit>=2;
  }

  function renderResearch(panel,data) {
    panel.replaceChildren();
    if (!data.videos?.length) {
      panel.append(node('p',data.status==='quota'||data.uploads_status==='quota'
        ? 'Se alcanzó el límite de consultas de YouTube.'
        : 'No hay publicaciones disponibles en esta consulta. Puedes abrir el canal y revisarlo.'));
      return;
    }
    const links=node('ul');
    for (const video of data.videos) {
      const item=node('li');
      const videoUrl=new URL('https://www.youtube.com/watch');
      videoUrl.searchParams.set('v',video.id);
      item.append(openLink(video.title,videoUrl));
      if (video.date) item.append(' · '+video.date);
      links.append(item);
    }
    panel.append(node('p','Publicaciones recientes de YouTube'),links);
  }

  function independentSources(evidence) {
    const panel=node('details');
    const inputs=node('div');
    inputs.className='admin-deal-fields';
    const name=field(inputs,'Nombre público o marca','web-name',{minLength:2,maxLength:100,required:true});
    const context=field(inputs,'Mercado o tema (opcional)','web-context',{maxLength:100});
    const search=button('Buscar fuentes web');
    const status=node('p');
    status.setAttribute('role','status');
    const result=node('div');
    panel.append(node('summary','Buscar evidencia independiente'),inputs,
      node('p','Una consulta web cuesta aproximadamente USD 0,01 más tokens de Outreach. Abre las fuentes y confirma que correspondan al creador antes de usar la evidencia.'),
      search,status,result);

    for (const input of [name,context]) input.addEventListener('input',()=>{
      status.textContent='';
      result.replaceChildren();
    });
    search.addEventListener('click',async ()=>{
      if (search.disabled||!name.reportValidity()) return;
      const query=name.value.trim();
      if (query.length<2) {
        status.textContent='Escribe el nombre público o la marca.';
        return;
      }
      search.disabled=true;
      name.readOnly=true;
      context.readOnly=true;
      status.textContent='Buscando el sitio del creador y fuentes públicas…';
      result.replaceChildren();
      try {
        const data=await request('research_web',{name:query,context:context.value.trim()});
        if (data.status!=='ok') {
          const messages={
            no_sources:'No encontramos una fuente independiente con citas comprobables. El perfil sigue por revisar.',
            limit:'Se alcanzó el presupuesto de IA de Outreach.',
            not_configured:'La IA de Outreach requiere configuración.'
          };
          status.textContent=messages[data.status]||'La búsqueda web no está disponible en este momento.';
          return;
        }
        const links=node('ul');
        for (const source of data.sources) {
          const item=node('li');
          item.append(openLink(source.title,new URL(source.url)));
          links.append(item);
        }
        const use=button('Usar evidencia tras revisar las fuentes');
        use.addEventListener('click',()=>{
          const url=new URL(data.sources[0].url);
          const reference='\nFuente: '+(url.href.length<=230?url.href:url.origin);
          const proposed=data.summary.slice(0,600-reference.length)+reference;
          const current=evidence.value.trim();
          const combined=current?current+'\n\n'+proposed:proposed;
          if (combined.length>600) {
            status.textContent='La ficha ya contiene evidencia. Selecciona los hallazgos que quieras agregar en el campo de evidencia.';
            return;
          }
          evidence.value=combined;
          evidence.dispatchEvent(new Event('input'));
          use.disabled=true;
          status.textContent='Evidencia agregada. Puedes revisarla y luego evaluar la afinidad.';
          evidence.focus();
        });
        result.append(node('p',data.summary),links,use);
        status.textContent='Fuentes candidatas. Confirma que correspondan al mismo creador.';
      } catch(error) {
        status.textContent=error.message;
      } finally {
        search.disabled=false;
        name.readOnly=false;
        context.readOnly=false;
        if (budgetPanel.open) void loadAiBudget();
      }
    });
    return panel;
  }

  function discoveryResearch(entries) {
    const run=button('Investigar publicaciones de todos los canales');
    const rank=button('Priorizar con evidencia aportada');
    const stop=button('Detener después de este canal');
    stop.hidden=true;
    researchStatus.textContent='Consulta hasta cinco publicaciones por canal. Para priorizar, añade evidencia de una fuente independiente en la ficha del resultado.';
    researchActions.replaceChildren(run,rank,stop);
    let busy=false;
    let stopped=false;

    function displayOrder() {
      const ordered=[...entries].sort((a,b)=>Number(b.priority)-Number(a.priority));
      for (const entry of ordered) discoveryResults.append(entry.card);
    }

    function showResearchSummary(outcome='') {
      const prioritized=entries.filter(entry=>entry.priority).length;
      researchStatus.textContent=[outcome,prioritized+' con prioridad sugerida · '+
        (entries.length-prioritized)+' por revisar. Todos los canales siguen disponibles.'].filter(Boolean).join(' ');
    }

    async function research(entry) {
      entry.panel.replaceChildren(node('p','Consultando publicaciones de YouTube…'));
      const data=await request('research_youtube',{channel_id:entry.channelId});
      entry.researched=data.status==='ok' && data.uploads_status==='ok';
      renderResearch(entry.panel,data);
      return data.status==='quota'||data.uploads_status==='quota'?'Se alcanzó el límite de YouTube.':'';
    }

    async function prioritize(entry) {
      entry.assessment.replaceChildren(node('p','Evaluando la evidencia aportada…'));
      const evidence=entry.evidence.value.trim();
      const data=await request('ai_suggest',{purpose:'affinity',evidence});
      if (data.status!=='ok'||!data.suggestion) {
        entry.assessment.replaceChildren(node('p',data.status==='limit'
          ? 'Se alcanzó el presupuesto de IA de Outreach.'
          : 'La evaluación asistida no está disponible. El perfil queda para revisión.'));
        return ['limit','not_configured'].includes(data.status)?'La IA no está disponible para continuar.':'';
      }
      const checks=node('dl');
      for (const [key,label] of Object.entries(researchCriteria)) {
        const value=data.suggestion[key];
        checks.append(node('dt',label),node('dd',value==null?'Sin evidencia suficiente':value+'/3'));
      }
      entry.priority=researchPriority(data.suggestion);
      entry.assessed=evidence;
      entry.label.textContent=entry.priority?'Prioridad sugerida · requiere revisión':'Por revisar';
      entry.assessment.replaceChildren(checks,node('p',data.suggestion.rationale));
      return '';
    }

    async function execute(queue,operation) {
      if (busy||!queue.length) return;
      busy=true;
      stopped=false;
      stop.hidden=queue.length<2;
      discoverButton.disabled=true;
      run.disabled=true;
      rank.disabled=true;
      for (const entry of entries) {
        entry.research.disabled=true;
        entry.evaluate.disabled=true;
        entry.evidence.readOnly=true;
      }
      let outcome='';
      try {
        for (const [index,entry] of queue.entries()) {
          researchStatus.textContent=(operation===research?'Investigando ':'Evaluando ')+(index+1)+' de '+queue.length+'…';
          try {
            outcome=await operation(entry);
          } catch(error) {
            const panel=operation===research?entry.panel:entry.assessment;
            panel.replaceChildren(node('p',error.message));
          }
          if (outcome||stopped) break;
        }
        if (operation===prioritize) displayOrder();
        showResearchSummary(outcome||(stopped?'Proceso detenido.':''));
      } finally {
        busy=false;
        discoverButton.disabled=false;
        run.disabled=false;
        rank.disabled=false;
        stop.hidden=true;
        for (const entry of entries) {
          entry.research.disabled=false;
          entry.evaluate.disabled=false;
          entry.evidence.readOnly=false;
        }
        if (operation===prioritize&&budgetPanel.open) void loadAiBudget();
      }
    }

    run.addEventListener('click',()=>{
      const queue=entries.filter(entry=>!entry.researched);
      if (queue.length) void execute(queue,research);
      else researchStatus.textContent='Ya se consultaron las publicaciones. Puedes actualizar un canal de forma individual.';
    });
    function ready(entry) {
      return entry.evidence.value.trim().length>=10;
    }
    rank.addEventListener('click',()=>{
      const queue=entries.filter(entry=>ready(entry)&&entry.evidence.value.trim()!==entry.assessed);
      if (queue.length) void execute(queue,prioritize);
      else researchStatus.textContent='Agrega evidencia independiente nueva en al menos un canal.';
    });
    stop.addEventListener('click',()=>{stopped=true;});
    for (const entry of entries) {
      entry.research.addEventListener('click',()=>void execute([entry],research));
      entry.evaluate.addEventListener('click',()=>{
        if (!ready(entry)) {
          entry.evidence.reportValidity();
          return;
        }
        void execute([entry],prioritize);
      });
      entry.evidence.addEventListener('input',()=>{
        if (entry.assessed==null||entry.evidence.value.trim()===entry.assessed) return;
        entry.priority=false;
        entry.assessed=null;
        entry.label.textContent='Por revisar';
        entry.assessment.replaceChildren();
        showResearchSummary();
      });
    }
  }

  function publicSearchLinks(query,languageCode) {
    const youtube=new URL('https://www.youtube.com/results');
    youtube.searchParams.set('search_query',query);
    const links=[openLink('Buscar en YouTube',youtube)];
    for (const [title,prefix] of [['Buscar perfiles de Instagram','site:instagram.com'],['Buscar perfiles de TikTok','site:tiktok.com'],
      ['Buscar blogs de viajes','blog de viajes']]) {
      const web=new URL('https://www.google.com/search');
      web.searchParams.set('q',prefix+' '+query);
      if (languageCode && languageCode!=='other') web.searchParams.set('lr','lang_'+languageCode.split('-')[0]);
      links.push(openLink(title,web));
    }
    return links;
  }
  const triageLabels={explore_first:'Explorar primero',research_more:'Investigar más',review_fit:'Revisar encaje'};
  const triageRatings=['Incompatible','Débil','Plausible','Directo'];
  function triageInfo(candidate){
    const t=candidate.triage;if(!t)return null;
    const box=node('div');box.className='astra-triage-note';
    const rating=v=>v===null?'Sin evidencia':triageRatings[v]||'Sin evidencia';
    box.append(node('strong',triageLabels[t.priority]+' · Prioridad preliminar'),node('p','Encaje editorial: '+rating(t.editorial_fit)+' · Integración: '+rating(t.integration_fit)),node('p',t.reason),node('p','Oportunidad a verificar: '+t.suggestion),node('p','No es una evaluación verificada de audiencia ni una predicción de ventas.'));
    return box;
  }
  const contactKindLabels={partnership:'Colaboraciones comerciales',press:'Prensa / kit de medios',contact_form:'Formulario de contacto',contact_page:'Página de contacto general'};
  function campaignContactInfo(candidate,check){
    const box=node('div');box.className='astra-contact-note';
    if(!check){box.append(node('p','Canales aún no consultados.'));return box;}
    if(check.state==='profile_only'){box.append(node('strong','Perfil público identificado'),openLink('Abrir perfil para revisar sus canales oficiales',new URL(candidate.source_url)),node('p','No se ha comprobado que acepte mensajes ni colaboraciones.'));return box;}
    const label={pending:'Pendiente de investigar',blocked:'Pausado · presupuesto o configuración',running:'Investigación en curso',uncertain:'Resultado incierto · no repetir',no_sources:'Sin páginas comerciales citadas',complete:'Canales profesionales candidatos'}[check.state];
    box.append(node('strong',label||'Canales por revisar'));
    for(const item of check.results??[]){const line=node('p');line.append(openLink(contactKindLabels[item.kind]||'Página pública',new URL(item.url)));box.append(line);}
    if(check.state==='complete')box.append(node('p','Enlaces citados del mismo dominio. Verifica su finalidad y las reglas antes de contactar.'));
    return box;
  }
  function draftMessageInfo(row,locale,planId){
    const box=node('div');box.className='astra-message-note';
    const draft=row?.drafts?.find(d=>d.locale===locale);
    if(!draft){box.append(node('p',row?.eligible?'Listo para preparar borrador · '+languages[locale]:'Requiere priorización y un canal profesional citado.'));return box;}
    if(draft.state!=='complete'){box.append(node('p',draft.state==='blocked'?'Pausado por presupuesto o configuración.':'Resultado en curso o incierto · no repetir.'));return box;}
    const heading=node('strong','Propuesta original de IA · '+languages[draft.locale]);
    const subject=node('p','Asunto: '+draft.content.subject);
    const body=node('textarea');body.value=draft.content.body;body.readOnly=true;body.rows=9;body.setAttribute('aria-label','Texto del borrador '+languages[draft.locale]);
    const review=button('Revisar en Comunicaciones');
    review.addEventListener('click',()=>{if(planId){inboxPlan=planId;inboxLocale.value=draft.locale;inboxState='all';inboxOffset=0;}showView('communications');});
    box.append(heading,openLink('Canal candidato: '+(contactKindLabels[draft.contact_kind]||'Página pública'),new URL(draft.contact_url)),subject,body,review,node('p','Consulta la versión revisada y el estado actual en Comunicaciones.'));
    return box;
  }
  function renderWebCandidates(rows,context){
    const seen=new Set();
    for(const result of rows){
      if(seen.has(result.source_url))continue;seen.add(result.source_url);
      const card=node('article');card.className='astra-discovery-candidate';
      const label=node('p',(channels[result.channel]||'Otro')+' · Fuente pública · Por verificar');label.className='astra-campaign-meta';
      const url=new URL(result.source_url);
      const citation=openLink('Fuente: '+(result.source_title||url.hostname),url);citation.className='admin-inline-link';
      const use=button('Preparar ficha');use.classList.add('astra-primary');
      const actions=node('div');actions.className='admin-section-links';actions.append(citation,use);
      const contact=button('Buscar canal profesional');const contactPanel=node('div');const contactStatus=node('p');contactStatus.setAttribute('role','status');let contactSummary='';
      const savedCheck=context.checks?.find(c=>c.source_url===result.source_url);
      if(!context.checks)actions.append(contact);else contactPanel.append(campaignContactInfo(result,savedCheck));
      card.append(node('h3',result.name),label,node('p',result.evidence));const triage=triageInfo(result);if(triage)card.append(triage);card.append(actions,contactStatus,contactPanel);
      const review=node('p','Mercado e idioma de búsqueda no equivalen a audiencia verificada.');review.className='astra-discovery-note';card.append(review);
      contact.addEventListener('click',async()=>{
        if(contact.disabled)return;contact.disabled=true;contactStatus.textContent='Buscando página comercial pública…';contactPanel.replaceChildren();contactSummary='';
        try{
          const data=await request('astra_contact',{name:result.name,context:(url.hostname+' · '+marketLabel(context.market)).slice(0,100)});
          if(data.status!=='ok'){contactStatus.textContent=data.status==='no_sources'?'Sin canal comercial citado.':data.status==='limit'?'Presupuesto de IA agotado.':'No se pudo consultar el canal.';return;}
          contactPanel.append(node('p',data.summary.replace(/\*\*/g,'')));
          const refs=node('ul');for(const source of data.sources){const item=node('li');item.append(openLink(source.title,new URL(source.url)));refs.append(item);}contactPanel.append(refs);
          contactSummary=('Canal comercial por verificar: '+data.summary+' · '+data.sources[0].url).slice(0,350);
          contactStatus.textContent='Fuentes candidatas: verifica que pertenezcan a la marca. No autorizan el envío.';
        }catch(error){contactStatus.textContent=error.message;}finally{contact.disabled=false;if(budgetPanel.open)void loadAiBudget();}
      });
      if(context.messages){const messageRow=context.messages.find(c=>c.source_url===result.source_url);if(messageRow?.drafts?.length)card.append(draftMessageInfo(messageRow,context.messageLocale??context.language,context.planId));}
      if(savedCheck?.results?.length)contactSummary='Canal candidato de campaña: '+savedCheck.results[0].url;
      use.addEventListener('click',()=>{
        if(intakeSource.value&&intakeSource.value!==url.href&&!window.confirm('¿Reemplazar los datos de la ficha que estás editando?'))return;
        intake.reset();
        discoveryCampaign=context.campaign;updateDiscoveryCampaign();
        intakeChannel.value=result.channel;intakeName.value=result.name.slice(0,100);intakeSource.value=url.href;
        // No inferred country, language, or audience. A public citation is preserved in the source field.
        intake.elements.namedItem('note').value=('Hallazgo preliminar VELYRA · mercado objetivo '+marketLabel(context.market)+' · '+languages[context.language]+' · '+result.evidence+' · Revisar la fuente pública antes de evaluar. '+(result.triage?'Prioridad preliminar (no verificada): '+triageLabels[result.triage.priority]+' · '+result.triage.reason+'. ':'')+contactSummary).slice(0,600);
        el('intake').open=true;el('save-status').textContent='Revisa la fuente y confirma el perfil antes de guardar.';intakeName.focus();
      });
      discoveryResults.append(card);
    }
  }
  async function discoverWithAi(){
    const context={market:market.value,language:language.value,channel:sourceChannel.value,campaign:discoveryCampaign};
    const search=keyword.value.trim();
    if(!marketCodes.includes(context.market)||!context.language||search.length<2)return;
    discoverButton.disabled=youtubeButton.disabled=true;
    discoveryStatus.textContent='VELYRA está buscando fuentes públicas…';
    discoveryResults.replaceChildren();researchActions.replaceChildren();researchStatus.textContent='';
    externalLinks.replaceChildren(...publicSearchLinks([search,marketLabel(context.market)].join(' '),context.language));
    try{
      const data=await request('astra_discover_web',{query:search,market:context.market,language:context.language,channel:context.channel,campaign_id:context.campaign?.id??null});
      if(discoveryHistory.open)void loadDiscoveryHistory();
      if(data.status!=='ok'){
        discoveryStatus.textContent=data.status==='limit'?'Presupuesto de IA agotado.':data.status==='not_configured'?'La IA requiere configuración.':data.status==='no_sources'?'No hay candidatos con citas de perfil o sitio válidas en esta búsqueda. Prueba otro tema o canal.'+(data.history_saved?' Historial guardado.':' No se guardó el historial.'):'La búsqueda de IA no está disponible. Puedes usar los enlaces de búsqueda pública.';
        return;
      }
      discoveryStatus.textContent=data.rows.length+' posibles aliados · verifica el encaje antes de registrar. '+(data.history_saved?'Historial guardado.':'No se pudo guardar el historial; revisa los resultados ahora.');
      renderWebCandidates(data.rows,context);
    }catch(error){discoveryStatus.textContent=error.message;}finally{discoverButton.disabled=youtubeButton.disabled=false;if(budgetPanel.open)void loadAiBudget();}
  }
  discovery.addEventListener('submit',async event=>{
    event.preventDefault();
    if (discoverButton.disabled||youtubeButton.disabled) return;
    if(!marketCodes.includes(market.value)){discoveryStatus.textContent='Selecciona un mercado habilitado.';return;}
    if(event.submitter!==youtubeButton){void discoverWithAi();return;}
    const query=[keyword.value.trim(),marketLabel(market.value)].filter(Boolean).join(' ').slice(0,100);
    if (keyword.value.trim().length<2) {
      discoveryStatus.textContent='Escribe al menos dos caracteres del tema o nombre.';
      return;
    }
    const searchLanguage=language.value;
    discoverButton.disabled=youtubeButton.disabled=true;
    discoveryStatus.textContent='Consultando canales de YouTube…';
    externalLinks.replaceChildren(...publicSearchLinks(query,searchLanguage));
    discoveryResults.replaceChildren();
    researchActions.replaceChildren();
    researchStatus.textContent='';
    try {
      const data=await request('discover',{query,language:searchLanguage,market:market.value});
      if (data.status!=='ok') {
        discoveryStatus.textContent=data.status==='not_configured'
          ? 'Puedes usar las búsquedas públicas. La conexión directa de YouTube requiere configuración.'
          : data.status==='quota'
            ? 'Se alcanzó el límite de consultas de YouTube. Puedes usar las búsquedas públicas.'
            : 'YouTube no está disponible en este momento. Puedes usar las búsquedas públicas.';
        return;
      }
      discoveryStatus.textContent=data.rows.length
        ? 'Resultados de YouTube. Confirma el perfil, su país y su audiencia antes de registrarlo.'
        : 'YouTube no devolvió canales para esta búsqueda.';
      if (data.rows.length&&data.details_status!=='ok') discoveryStatus.textContent+=' Las métricas públicas no están disponibles en esta consulta.';
      const entries=[];
      for (const result of data.rows) {
        if(result.public_details?.country&&!marketCodes.includes(result.public_details.country))continue;
        const url=new URL(result.url);
        const card=node('article');
        const link=openLink('Abrir canal en YouTube',url);
        link.className='admin-inline-link';
        const use=button('Preparar ficha');
        use.addEventListener('click',()=>{
          if (intakeSource.value && intakeSource.value!==url.href &&
              !window.confirm('¿Reemplazar el canal y enlace de la ficha que estás editando?')) return;
          intake.reset();updateDiscoveryCampaign();
          intakeChannel.value='youtube';
          intakeName.value=result.title.slice(0,100);
          intakeSource.value=url.href;
          if(marketCodes.includes(result.public_details?.country))intake.elements.namedItem('country').value=result.public_details.country;
          if(result.public_details?.language&&Object.hasOwn(languages,result.public_details.language))intake.elements.namedItem('language').value=result.public_details.language;
          el('intake').open=true;
          el('save-status').textContent='Verifica el perfil y completa los datos antes de guardar.';
          intakeName.focus();
        });
        const actions=node('div');
        actions.className='admin-section-links';
        const research=button('Investigar canal');
        const label=node('p','Por revisar');
        const panel=node('div');
        const evaluation=node('details');
        const inputs=node('div');
        inputs.className='admin-deal-fields';
        const evidence=field(inputs,'Evidencia independiente','evidence',{
          multiline:true,required:true,minLength:10,maxLength:600
        });
        const evaluate=button('Evaluar afinidad');
        const assessment=node('div');
        evaluation.append(node('summary','Evaluar potencial'),
          node('p','Describe señales que provengan de su sitio, media kit o conversaciones con el creador. Incluye la fuente.'),
          inputs,independentSources(evidence),evaluate,assessment);
        actions.append(link,research,use);
        card.append(node('h3',result.title),label,actions);
        renderYouTubeDetails(card,result.public_details);
        card.append(panel,evaluation);
        discoveryResults.append(card);
        entries.push({card,research,label,panel,evidence,evaluate,assessment,
          channelId:url.pathname.split('/').at(-1),priority:false});
      }
      if (entries.length) discoveryResearch(entries);
      else if(data.rows.length) discoveryStatus.textContent='No se encontraron perfiles elegibles para revisión en estos resultados.';
    } catch(error) {discoveryStatus.textContent=error.message;}
    finally {discoverButton.disabled=youtubeButton.disabled=false;}
  });

  function profilesPanel(row) {
    const panel=node('details');
    const profiles=row.profiles||[];
    const summary=node('summary','Perfiles vinculados · '+profiles.length);
    const items=node('ul');
    const form=node('form');
    form.className='admin-deal-fields';
    const status=node('p');
    status.setAttribute('role','status');
    const actionFields={id:row.id,version:row.version};
    field(form,'Canal del perfil adicional','channel',{required:true},channels);
    field(form,'Enlace público del mismo creador','source_url',{required:true,type:'url',maxLength:500});
    const submit=button('Vincular perfil','submit');
    form.append(submit);
    let busy=false;
    async function change(action,fields) {
      if(busy)return;
      busy=true;
      submit.disabled=true;
      status.textContent='Guardando…';
      try {
        await request(action,{...fields,...actionFields});
        await load(action==='link'?'Perfil vinculado.':'Vínculo retirado.');
      } catch(error) {status.textContent=error.message;}
      finally {busy=false;submit.disabled=false;}
    }
    for (const profile of profiles) {
      const item=node('li');
      const link=openLink(channels[profile.channel],new URL(profile.source_url));
      link.className='admin-inline-link';
      const remove=button('Retirar vínculo');
      remove.setAttribute('aria-label','Retirar vínculo de '+channels[profile.channel]+' · '+profile.source_url);
      remove.addEventListener('click',()=>{
        if(!busy && window.confirm('¿Retirar este enlace de la ficha? El cambio quedará en el historial.')) {
          void change('unlink',{source_url:profile.source_url});
        }
      });
      item.append(link,document.createTextNode(' '),remove);
      items.append(item);
    }
    form.addEventListener('submit',event=>{event.preventDefault();void change('link',values(form));});
    panel.append(summary,items,form,status);
    return panel;
  }

  const aiMessages={not_configured:'La asistencia de IA requiere una clave y un límite mensual propios.',
    limit:'Se alcanzó el límite mensual de IA de Outreach.',provider_error:'La IA no devolvió una sugerencia utilizable.'};
  function replyAnalysisPanel() {
    const panel=node('details');
    const form=node('form');
    form.className='admin-deal-fields';
    const evidence=field(form,'Fragmento de la respuesta','evidence',{multiline:true,maxLength:1200,minLength:10});
    form.addEventListener('submit',event=>event.preventDefault());
    const intents={interested:'Interés',question:'Consulta',negotiation:'Negociación',declined:'Rechazo',
      unsubscribe:'Solicitud de no contacto',unclear:'Intención no concluyente'};
    const analysis=aiControl(form,'Analizar fragmento con IA',quiet=>{
      const value=evidence.value.trim();
      if (value.length>=10 && value.length<=1200) return {purpose:'reply',evidence:value};
      if (!quiet) evidence.reportValidity();
      return null;
    },(data,result)=>{
      const fields=node('dl');
      for (const [label,value] of [['Intención sugerida',intents[data.intent]],['Resumen',data.summary],['Próximo paso sugerido',data.next_step]]) {
        fields.append(node('dt',label),node('dd',value));
      }
      result.append(fields);
      if (data.objections.length) {
        const list=node('ul');
        for (const objection of data.objections) list.append(node('li',objection));
        result.append(node('p','Preguntas u objeciones'),list);
      }
    });
    panel.append(node('summary','Analizar respuesta'),node('p','Copia solo el fragmento necesario y omite los datos personales. La sugerencia se muestra para revisión.'),form,analysis);
    evidence.required=true;
    return panel;
  }

  function aiControl(form,caption,build,apply) {
    const area=node('div');
    const generate=button(caption);
    const result=node('div');
    const status=node('p');
    status.setAttribute('role','status');
    area.append(generate,status,result);
    form.addEventListener('input',()=>result.replaceChildren());
    generate.addEventListener('click',async ()=>{
      const fields=build();
      if (!fields) return;
      generate.disabled=true;
      result.replaceChildren();
      status.textContent='Preparando sugerencia…';
      try {
        const data=await request('ai_suggest',fields);
        if (data.status!=='ok') {status.textContent=aiMessages[data.status]||'No se pudo preparar la sugerencia.';return;}
        if (JSON.stringify(build(true))!==JSON.stringify(fields)) {
          status.textContent='Los datos cambiaron. Vuelve a revisar la ficha.';
          return;
        }
        status.textContent='Revisa la sugerencia antes de aplicarla.';
        apply(data.suggestion,result,status);
      } catch(error) {status.textContent=error.message;}
      finally {
        generate.disabled=false;
        if (budgetPanel.open) void loadAiBudget();
      }
    });
    return area;
  }
  const budgetPanel=el('outreach-budget');
  let budgetRequest=0;
  async function loadAiBudget() {
    const version=++budgetRequest;
    const status=el('outreach-budget-status');
    status.textContent='Consultando consumo…';
    try {
      const data=await request('ai_status');
      if (version!==budgetRequest) return;
      const number=new Intl.NumberFormat('es-CR');
      const n=value=>number.format(value);
      const period=data.period?.slice(0,7);
      if (!data.enabled) {
        status.textContent='IA desactivada. Falta configurar una clave o un límite mensual de Outreach.';
      } else if (Number.isInteger(data.consumed)) {
        status.textContent=`${period} · ${n(data.consumed)} tokens consumidos · ${n(data.reserved)} reservados · ${n(data.available)} disponibles · Límite mensual ${n(data.limit)}.`;
      } else {
        status.textContent=`${n(data.used)} de ${n(data.limit)} tokens contabilizados o reservados en ${period}.`;
      }
    } catch(error) {
      if (version===budgetRequest) status.textContent=error.message;
    }
  }
  budgetPanel.addEventListener('toggle',()=>{
    if (budgetPanel.open) void loadAiBudget();
  });

  function affinityPanel(row) {
    const panel=node('details');
    const existing=row.affinity;
    const form=node('form');
    form.className='admin-deal-fields';
    const status=node('p');
    status.setAttribute('role','status');
    const criteria={topic_fit:'Afinidad con viajes autogestionados',audience_fit:'Afinidad de audiencia con ITBMO',
      content_quality:'Calidad y claridad del contenido',integration_fit:'Posibilidad de integrar un itinerario'};
    const scale={'0':'0 · Sin encaje','1':'1 · Bajo','2':'2 · Medio','3':'3 · Alto'};
    const selectors={};
    for(const [key,label] of Object.entries(criteria)) {
      const select=field(form,label,key,{required:true},scale);
      if(existing) select.value=String(existing[key]);
      selectors[key]=select;
    }
    const evidence=field(form,'Evidencia o justificación','evidence',{multiline:true,required:true,minLength:10,maxLength:600,value:existing?.evidence||''});
    const save=button('Guardar evaluación','submit');
    form.append(save);
    const suggestion=aiControl(form,'Sugerir evaluación con IA',quiet=>{
      const value=evidence.value.trim();
      if(value.length>=10) return {purpose:'affinity',evidence:value};
      if(!quiet) status.textContent='Describe primero la evidencia pública que revisaste.';
      return null;
    },(data,result,message)=>{
      const valuesList=node('ul');
      for(const key of Object.keys(criteria)) valuesList.append(node('li',
        criteria[key]+' · '+(data[key]===null?'Sin evidencia suficiente':data[key]+'/3')));
      const apply=button('Usar puntuaciones sugeridas');
      apply.addEventListener('click',()=>{
        for(const key of Object.keys(criteria)) selectors[key].value=data[key]===null?'':String(data[key]);
        result.replaceChildren();
        message.textContent='Puntuaciones copiadas al formulario. Revisa la evaluación antes de guardarla.';
      });
      result.append(valuesList,node('p',data.rationale),apply);
    });
    panel.append(node('summary',existing?'Afinidad · '+existing.score+'/12':'Evaluar afinidad'),
      node('p','Revisa el perfil y califica cada criterio de 0 a 3. Si falta evidencia, deja la ficha sin evaluar.'),
      form,suggestion,status);
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(save.disabled) return;
      save.disabled=true;
      try {
        await request('assess',{...values(form),id:row.id,version:row.version});
        await load('Evaluación guardada.');
      } catch(error) {status.textContent=error.message;}
      finally {save.disabled=false;}
    });
    return panel;
  }

  const campaignForm=el('campaign-new');
  const campaignStates={draft:'Borrador',active:'Activa',paused:'Pausada',closed:'Cerrada'};
  const campaignStatus=el('campaign-status');
  let campaignOffset=0;
  let discoveryCampaign=null;
  Object.assign(errors,{research_in_progress:'Hay una investigación activa o incierta. Actualiza el estado.',already_processed:'Esta consulta ya fue procesada.',campaign_conflict:'La campaña cambió o ya no coincide con la búsqueda. Vuelve a seleccionarla.',campaign_closed:'La campaña está cerrada.',prospect_archived:'El prospecto está archivado. Reactívalo antes de vincularlo.',brief_required:'Completa la configuración de la campaña.',already_attributed:'El código ya está atribuido a otra campaña.',inactive_campaign:'Activa la campaña antes de atribuir ventas.'});
  const campaignLanguages=Object.fromEntries(Object.entries(languages).filter(([k])=>k!=='other'));
  field(campaignForm,'Nombre de la campaña','name',{required:true,minLength:2,maxLength:100});
  selectMarket(campaignForm,'Mercado de la audiencia','market',true);
  field(campaignForm,'Idioma de comunicación','language',{required:true},campaignLanguages);
  field(campaignForm,'Objetivo de la campaña','goal',{required:true,minLength:5,maxLength:240,multiline:true,placeholder:'Ej. Encontrar blogs que recomienden viajes por cuenta propia.'});
  el('astra-starter-market').addEventListener('change',()=>{el('astra-starter-go').disabled=!starterMarkets.some(x=>x.code===el('astra-starter-market').value);});
  el('astra-starter-go').addEventListener('click',()=>{
    const chosen=starterMarkets.find(x=>x.code===el('astra-starter-market').value);if(!chosen)return;
    const inputs=campaignForm.elements;
    if([inputs.name,inputs.market,inputs.language,inputs.goal].some(input=>input.value)&&!window.confirm('¿Reemplazar el borrador de campaña que estás editando?'))return;
    if(!showView('results','campaign-new'))return;
    inputs.name.value='Aliados de viajes · '+marketLabel(chosen.code);
    inputs.market.value=chosen.code;inputs.language.value=chosen.locale;
    inputs.goal.value='Identificar creadores de viajes por libre con audiencia en '+marketLabel(chosen.code)+', validar afinidad, fuentes públicas, canal de contacto y residencia/método de cobro antes de un convenio.';
    inputs.name.focus();
  });
  const createDraft=button('Crear borrador','submit');
  const createPlan=button('Crear borrador y generar estrategia','submit');
  createPlan.classList.add('astra-primary');
  const planStatus=node('p');planStatus.setAttribute('role','status');planStatus.className='astra-form-status';
  campaignForm.append(createDraft,createPlan,planStatus);
  const discoveryContext=node('div');discoveryContext.className='astra-campaign-context';discoveryContext.hidden=true;
  const contextLabel=node('span');const clearContext=button('Quitar campaña');
  discoveryContext.append(contextLabel,clearContext);discovery.before(discoveryContext);
  const intakeContext=node('div');intakeContext.className='astra-campaign-context';intakeContext.hidden=true;
  const linkIntake=Object.assign(node('input'),{type:'checkbox',checked:true});
  const intakeLabel=node('span');const intakeCaption=node('label');intakeCaption.append(linkIntake,intakeLabel);intakeContext.append(intakeCaption);
  intake.prepend(intakeContext);
  function updateDiscoveryCampaign(){
    discoveryContext.hidden=!discoveryCampaign;intakeContext.hidden=!discoveryCampaign;
    if(discoveryCampaign){contextLabel.textContent='Investigando para: '+discoveryCampaign.name;intakeLabel.textContent='Vincular prospecto a '+discoveryCampaign.name;linkIntake.checked=true;}
  }
  clearContext.addEventListener('click',()=>{discoveryCampaign=null;updateDiscoveryCampaign();});
  for(const control of [market,language])control.addEventListener('change',()=>{if(discoveryCampaign&&(market.value!==discoveryCampaign.astra_market||language.value!==discoveryCampaign.astra_locale)){discoveryCampaign=null;updateDiscoveryCampaign();}});
  function prospectCampaignPanel(row){
    const panel=node('details');panel.className='astra-membership';
    const state=node('p');state.setAttribute('role','status');const list=node('div');
    const form=node('form');form.className='admin-deal-fields';
    const search=field(form,'Buscar campaña por nombre','query',{maxLength:100,type:'search'});
    const find=button('Buscar campañas','submit');
    const picker=field(form,'Seleccionar campaña','campaign_id',{},{});
    const add=button('Vincular prospecto');add.classList.add('astra-primary');add.disabled=true;
    const more=button('Más campañas');more.hidden=true;
    form.append(find,add,more);let choiceOffset=0;let linkedOffset=0;let busy=false;
    function run(task){if(busy)return;busy=true;add.disabled=find.disabled=more.disabled=true;return Promise.resolve().then(task).catch(error=>{state.textContent=error.message;}).finally(()=>{busy=false;find.disabled=more.disabled=false;add.disabled=!picker.value||row.stage==='archived';});}
    async function choices(append=false){
      const data=await request('astra_membership_choices',{search:search.value,offset:choiceOffset});
      if(!append)picker.replaceChildren(new Option('Seleccionar campaña',''));
      for(const c of data.rows.slice(0,50))picker.append(new Option(c.name+' · '+campaignStates[c.state],c.id));
      more.hidden=data.rows.length<=50;
      if(!data.rows.length&&!append)state.textContent='No hay campañas configuradas con ese nombre.';
    }
    async function refresh(){
      const data=await request('astra_membership_prospect',{prospect_id:row.id,offset:linkedOffset});list.replaceChildren();
      if(!data.rows.length)list.append(node('p','No está vinculado a una campaña.'));
      for(const c of data.rows.slice(0,50)){
        const line=node('div');line.className='astra-membership-line';line.append(node('span',c.name+' · '+campaignStates[c.state]));
        const remove=button('Retirar');remove.disabled=c.state==='closed';
        remove.addEventListener('click',()=>{if(!window.confirm('¿Retirar de esta campaña? Se conserva el historial de contactos.'))return;void run(async()=>{await request('astra_membership_remove',{campaign_id:c.id,prospect_id:row.id});state.textContent='Vínculo retirado.';linkedOffset=0;await refresh();});});
        line.append(remove);list.append(line);
      }
      for(const [show,label,step] of [[linkedOffset>0,'Anterior',-50],[data.rows.length>50,'Siguiente',50]])if(show){const b=button(label);b.addEventListener('click',()=>void run(async()=>{linkedOffset+=step;await refresh();}));list.append(b);}
    }
    form.addEventListener('submit',event=>{event.preventDefault();void run(async()=>{choiceOffset=0;await choices();});});
    more.addEventListener('click',()=>void run(async()=>{choiceOffset+=50;await choices(true);}));
    picker.addEventListener('change',()=>{add.disabled=busy||!picker.value||row.stage==='archived';});
    add.addEventListener('click',()=>void run(async()=>{const data=await request('astra_membership_add',{campaign_id:picker.value,prospect_id:row.id});state.textContent=data.changed?'Prospecto vinculado.':'El prospecto ya está vinculado.';linkedOffset=0;await refresh();}));
    panel.addEventListener('toggle',()=>{if(panel.open)void run(async()=>{await refresh();choiceOffset=0;await choices();});});
    panel.append(node('summary','Campañas del prospecto'),state,list,form);return panel;
  }
  function campaignMembersPanel(campaign){
    const panel=node('details');panel.className='astra-membership';
    const title=node('summary','Prospectos vinculados'+(campaign.astra_members==null?'':' ('+campaign.astra_members+')'));
    const state=node('p');state.setAttribute('role','status');const list=node('div');
    let pageOffset=0;let busy=false;
    async function refresh(){
      if(busy)return;busy=true;state.textContent='Consultando prospectos…';
      try{
        const data=await request('astra_membership_members',{campaign_id:campaign.id,offset:pageOffset});
        if(!data.rows.length&&pageOffset>0){pageOffset=0;busy=false;return refresh();}
        title.textContent='Prospectos vinculados ('+data.total+')';list.replaceChildren();state.textContent=data.total?'':'No hay prospectos vinculados directamente.';
        for(const member of data.rows.slice(0,30)){
          const line=node('div');line.className='astra-membership-line';
          const info=node('div');info.append(node('strong',member.name),node('p',[channels[member.channel],marketLabel(member.country),languages[member.language],stages[member.stage]].filter(Boolean).join(' · ')));
          const view=button('Buscar ficha');view.addEventListener('click',()=>{showView('manage');filter.reset();filter.elements.namedItem('search').value=member.name;offset=0;void load();});
          const remove=button('Retirar');remove.disabled=campaign.state==='closed';
          remove.addEventListener('click',async()=>{if(busy||!window.confirm('¿Retirar este prospecto de la campaña? No se elimina su ficha ni su historial.'))return;busy=true;remove.disabled=true;try{await request('astra_membership_remove',{campaign_id:campaign.id,prospect_id:member.id});busy=false;await refresh();}catch(error){state.textContent=error.message;}finally{busy=false;remove.disabled=false;}});
          line.append(info,view,remove);list.append(line);
        }
        for(const [show,label,step] of [[pageOffset>0,'Anterior',-30],[data.rows.length>30,'Siguiente',30]])if(show){const b=button(label);b.addEventListener('click',()=>{if(!busy){pageOffset+=step;void refresh();}});list.append(b);}
      }catch(error){state.textContent=error.message;}finally{busy=false;}
    }
    const find=button('Buscar para esta campaña');find.disabled=campaign.state==='closed'||!campaign.astra_market||!marketCodes.includes(campaign.astra_market);
    find.addEventListener('click',()=>{discoveryCampaign=campaign;updateDiscoveryCampaign();market.value=campaign.astra_market;language.value=campaign.astra_locale;keyword.value='';showView('discover');keyword.focus();});
    panel.addEventListener('toggle',()=>{if(panel.open)void refresh();});
    panel.append(title,node('p','Lista de trabajo independiente del historial de contactos y las ventas.'),state,find,list);return panel;
  }
  function planFailure(data){
    return data.status==='limit'?'Presupuesto de IA agotado.':data.status==='not_configured'?'La IA requiere configuración QA.':'No se pudo generar la estrategia.';
  }
  function campaignResearchPanel(record,campaign){
    const panel=node('details');panel.className='astra-membership';
    const status=node('p');status.setAttribute('role','status');const progress=node('div');const results=node('div');
    const run=button('Investigar campaña');run.classList.add('astra-primary');run.disabled=true;
    const refreshButton=button('Actualizar estado');
    const review=button('Revisar oportunidades');review.hidden=true;
    const prioritize=button('Priorizar oportunidades con IA');prioritize.classList.add('astra-primary');prioritize.disabled=true;
    const priorityStatus=node('p');priorityStatus.setAttribute('role','status');
    const contactStatus=node('p');contactStatus.setAttribute('role','status');
    const contactButton=button('Identificar canales de las próximas 3 oportunidades');contactButton.disabled=true;
    const messageStatus=node('p');messageStatus.setAttribute('role','status');
    const messageControls=node('div');messageControls.className='astra-message-controls';
    const messageLocale=field(messageControls,'Idioma del borrador','message_locale',{},Object.fromEntries(Object.entries(languages).filter(([k])=>k!=='other')));messageLocale.value=record.locale;messageLocale.options[0].disabled=true;
    const messageButton=button('Preparar hasta 3 borradores con IA');messageButton.classList.add('astra-primary');messageButton.disabled=true;messageControls.append(messageButton);
    let state=null,triageState=null,triageError='',contactState=null,contactError='',messageState=null,messageError='',busy=false;
    const next=node('section');next.className='astra-campaign-next';const nextTitle=node('strong','Consultando acciones disponibles…');const nextText=node('p');
    const nextButton=button('Ver siguiente acción');nextButton.classList.add('astra-primary');nextButton.disabled=true;
    next.append(nextTitle,nextText,nextButton);
    let nextControl=null,nextKey=null;
    nextButton.addEventListener('click',()=>{if(nextControl&&!nextControl.disabled&&!nextControl.hidden){if(['refresh','review','candidates'].includes(nextKey)){nextControl.click();return;}nextControl.scrollIntoView({block:'center'});nextControl.focus({preventScroll:true});}});



    const labels={pending:'Pendiente',running:'En curso · no repetir',complete:'Completada',no_sources:'Sin fuentes válidas',blocked:'Pausada por configuración o presupuesto',uncertain:'Requiere revisión · no repetir',invalid:'Consulta no válida'};
    function render(){
      progress.replaceChildren();results.replaceChildren();
      if(!state)return;
      const complete=state.queries.filter(q=>['complete','no_sources'].includes(q.state)).length;
      status.textContent=complete+' de '+state.queries.length+' búsquedas concluidas · '+state.candidates.length+' oportunidades únicas.';
      const ul=node('ul');
      for(const q of state.queries)ul.append(node('li',(q.query||'Consulta no válida')+' · '+labels[q.state]));
      progress.append(ul);
      const uncertain=state.queries.some(q=>['running','uncertain'].includes(q.state));
      run.disabled=busy||!state.current||uncertain||!state.queries.some(q=>['pending','blocked'].includes(q.state));
      run.textContent=complete?'Continuar investigación':'Investigar campaña';
      review.hidden=!state.candidates.length;
      const assessed=triageState?.candidates.filter(c=>c.triage).length??0;
      const pendingTriage=triageState?.batches.some(b=>['pending','blocked'].includes(b.state));
      const unclearTriage=triageState?.batches.some(b=>['running','uncertain'].includes(b.state));
      prioritize.disabled=busy||!triageState?.ready||!triageState.current||!pendingTriage||unclearTriage;
      priorityStatus.textContent=triageState?.ready?assessed+' de '+state.candidates.length+' oportunidades priorizadas. '+(unclearTriage?'Evaluación en curso o incierta; no se repetirá automáticamente.':'Sin audiencia verificada. Revisión humana pendiente.'):triageError||'Concluye primero las búsquedas para priorizar.';
      prioritize.textContent=assessed?'Continuar priorización':'Priorizar oportunidades con IA';
      const displayed=triageState?.candidates??state.candidates;
      const contactChecks=contactState?.candidates??[];
      const eligible=contactChecks.filter(c=>c.channel==='blog');
      const pending=eligible.filter(c=>['pending','blocked'].includes(c.state));
      contactButton.disabled=busy||!contactState?.ready||!contactState.current||!pending.length||eligible.some(c=>c.state==='running');
      contactStatus.textContent=contactState?.ready?eligible.filter(c=>['complete','no_sources'].includes(c.state)).length+' de '+eligible.length+' sitios investigados · '+eligible.filter(c=>c.state==='complete').length+' con canales candidatos. '+(contactChecks.length-eligible.length)+' perfiles sociales para revisión manual.':contactError||'Concluye las búsquedas para investigar canales.';

      const messageRows=messageState?.candidates??[],locale=messageLocale.value;
      const draftFor=row=>row?.drafts.find(d=>d.locale===locale);
      const readyMessages=messageRows.filter(row=>row.eligible&&(!draftFor(row)||draftFor(row).state==='blocked'));
      const runningMessage=messageRows.some(row=>row.drafts.some(d=>d.state==='running'));
      messageButton.disabled=busy||!locale||!messageState?.ready||!messageState.current||!readyMessages.length||runningMessage;
      messageLocale.disabled=busy;
      messageStatus.textContent=messageState?.ready?messageRows.filter(row=>draftFor(row)?.state==='complete').length+' borradores guardados en '+languages[locale]+' · '+readyMessages.length+' oportunidades listas para redactar. Sin envíos.':messageError||'Investiga y prioriza oportunidades para preparar mensajes.';
      if(workflow){
        const recommendation=workflow.campaignNext({current:state.current,busy,uncertain:uncertain||unclearTriage||eligible.some(c=>['running','uncertain'].includes(c.state))||messageRows.some(c=>c.drafts.some(d=>d.locale===locale&&['running','uncertain'].includes(d.state))),search:!run.disabled,triage:!prioritize.disabled,contact:!contactButton.disabled,draft:!messageButton.disabled,hasDraft:messageRows.some(c=>draftFor(c)?.state==='complete'),hasCandidates:state.candidates.length>0});
        nextTitle.textContent=recommendation.title;nextText.textContent=recommendation.description;nextKey=recommendation.key;
        if(recommendation.key==='refresh'){
          const affected=[uncertain?'búsquedas':null,unclearTriage?'priorización':null,eligible.some(c=>['running','uncertain'].includes(c.state))?'canales':null,messageRows.some(c=>c.drafts.some(d=>d.locale===locale&&['running','uncertain'].includes(d.state)))?'borradores':null].filter(Boolean);
          if(affected.length)nextText.textContent+=' Revisar: '+affected.join(', ')+'.';
        }
        nextControl={search:run,triage:prioritize,contact:contactButton,draft:messageButton,review:inbox,candidates:review,refresh:refreshButton}[recommendation.key]||null;
        nextButton.disabled=!nextControl||nextControl.disabled||nextControl.hidden;
        // Focus the existing action instead of running a potentially billable request from the shortcut.
        nextButton.textContent=nextControl?({search:'Ver búsqueda',triage:'Ver priorización',contact:'Ver canales',draft:'Ver borradores',review:'Abrir bandeja',candidates:'Ver oportunidades',refresh:'Actualizar estado'}[nextKey]||'Ver acción'):'Sin acción disponible';
      }

      if(uncertain)results.append(node('p','Hay una búsqueda en curso o con resultado incierto. No se reintentará automáticamente para evitar duplicar cargos. Actualiza el estado.'));
      if(!state.current)results.append(node('p','La campaña o estrategia cambió. El historial se conserva, pero no se ejecutarán más consultas.'));
      for(const candidate of displayed){
        const card=node('article');card.className='astra-discovery-candidate';
        card.append(node('h4',candidate.name),node('p',(channels[candidate.channel]||'Otro')+' · '+candidate.evidence_items.length+' hallazgos · Audiencia por verificar'),node('p',candidate.evidence));const triage=triageInfo(candidate);if(triage)card.append(triage);
        const check=contactChecks.find(c=>c.source_url===candidate.source_url);
        card.append(campaignContactInfo(candidate,check));
        if(check&&['pending','blocked'].includes(check.state)&&contactState?.ready){
          const one=button('Investigar canal de '+candidate.name);one.disabled=busy||!contactState.current||eligible.some(c=>c.state==='running');
          one.addEventListener('click',()=>void runContacts([check]));card.append(one);
        }
        const messageRow=messageRows.find(c=>c.source_url===candidate.source_url);
        if(messageRow?.eligible||messageRow?.drafts?.length){
          card.append(draftMessageInfo(messageRow,locale,record.id));
          if(readyMessages.includes(messageRow)){
            const generate=button('Preparar borrador para '+candidate.name);generate.disabled=busy||!messageState.current||runningMessage;
            generate.addEventListener('click',()=>void runMessages([messageRow],locale));card.append(generate);
          }
        }
        const refs=node('ul');for(const e of candidate.evidence_items){const li=node('li');li.append(openLink(e.source_title||e.source_url,new URL(e.source_url)),node('p',e.query));refs.append(li);}card.append(refs,node('p','Siguiente paso: comprobar la fuente, encaje y audiencia antes de registrar.'));results.append(card);
      }
    }
    async function refresh(){
      state=await request('astra_research_read',{plan_id:record.id});
      triageState=null;triageError='';contactState=null;contactError='';messageState=null;messageError='';
      if(state.queries.length&&state.queries.every(q=>['complete','no_sources'].includes(q.state))){try{triageState=await request('astra_triage_read',{plan_id:record.id});}catch(error){triageError='No se pudo consultar la priorización: '+error.message;}}
      if(state.queries.length&&state.queries.every(q=>['complete','no_sources'].includes(q.state))){try{contactState=await request('astra_channels_read',{plan_id:record.id});}catch(error){contactError='No se pudo consultar los canales: '+error.message;}}
      if(state.queries.length&&state.queries.every(q=>['complete','no_sources'].includes(q.state))){try{messageState=await request('astra_messages_read',{plan_id:record.id});}catch(error){messageError='No se pudieron consultar borradores: '+error.message;}}
      render();
    }
    async function read(){if(busy)return;busy=true;run.disabled=refreshButton.disabled=true;try{await refresh();}catch(error){status.textContent=error.message;}finally{busy=false;refreshButton.disabled=false;if(state)render();}}
    refreshButton.addEventListener('click',()=>void read());
    panel.addEventListener('toggle',()=>{if(panel.open)void read();});
    run.addEventListener('click',async()=>{
      if(busy||run.disabled||!state)return;
      const pending=state.queries.filter(q=>['pending','blocked'].includes(q.state));
      if(!window.confirm('VELYRA ejecutará hasta '+pending.length+' búsquedas web pendientes, una por una. Cada búsqueda consume IA (aprox. US$0,01 más tokens). No se enviarán mensajes. ¿Continuar?'))return;
      busy=true;run.disabled=refreshButton.disabled=true;
      let stop='';
      try{
        for(const q of pending){
          status.textContent='Investigando: '+q.query+'…';
          const data=await request('astra_research_step',{plan_id:record.id,step:q.step});
          await refresh();
          if(!['complete','no_sources'].includes(data.state)){stop=data.reason==='limit'?'Presupuesto agotado.':data.state==='blocked'?'Investigación pausada.':'Resultado incierto; no se reintentará.';break;}
          if(!state.current)break;
        }
      }catch(error){stop=error.message;try{await refresh();}catch{}}
      finally{busy=false;refreshButton.disabled=false;if(state)render();if(stop)status.textContent+=' '+stop;if(budgetPanel.open)void loadAiBudget();}
    });
    prioritize.addEventListener('click',async()=>{
      if(busy||prioritize.disabled||!triageState)return;
      const pending=triageState.batches.filter(b=>['pending','blocked'].includes(b.state));
      if(!window.confirm('VELYRA evaluará las oportunidades restantes en hasta '+pending.length+' consultas de IA, sin nuevas búsquedas web ni envíos. ¿Continuar?'))return;
      busy=true;prioritize.disabled=run.disabled=refreshButton.disabled=true;let stop='';
      try{for(const b of pending){
        priorityStatus.textContent='Evaluando grupo '+(b.batch+1)+'…';
        const data=await request('astra_triage_step',{plan_id:record.id,batch:b.batch});
        await refresh();
        if(data.state!=='complete'){stop=data.reason==='limit'?'Presupuesto agotado.':data.state==='blocked'?'Evaluación pausada.':'Resultado incierto; no se reintentará.';break;}
        if(!triageState?.current)break;
      }}catch(error){stop=error.message;try{await refresh();}catch{}}
      finally{busy=false;refreshButton.disabled=false;if(state)render();if(stop)priorityStatus.textContent+=' '+stop;if(budgetPanel.open)void loadAiBudget();}
    });
    async function runContacts(queue){
      if(busy||!contactState?.current||!queue.length)return;
      if(!window.confirm('VELYRA realizará '+queue.length+' búsqueda(s) web de páginas profesionales públicas, con consumo de IA. No enviará mensajes ni recopilará correos personales. ¿Continuar?'))return;
      busy=true;render();refreshButton.disabled=true;let stop='';
      try{for(const check of queue){
        contactStatus.textContent='Investigando canales de '+new URL(check.source_url).hostname+'…';
        const data=await request('astra_channels_check',{plan_id:record.id,index:check.index});await refresh();
        if(!['complete','no_sources'].includes(data.state)){stop=data.reason==='limit'?'Presupuesto agotado.':'Búsqueda detenida; no se repetirá automáticamente.';break;}
        if(!contactState?.current)break;
      }}catch(error){stop=error.message;try{await refresh();}catch{}}
      finally{busy=false;refreshButton.disabled=false;if(state)render();if(stop)contactStatus.textContent+=' '+stop;if(budgetPanel.open)void loadAiBudget();}
    }
    contactButton.addEventListener('click',()=>{
      if(contactButton.disabled)return;
      const list=triageState?.candidates??state.candidates;
      const pending=list.map(c=>contactState.candidates.find(x=>x.source_url===c.source_url)).filter(c=>c&&['pending','blocked'].includes(c.state)).slice(0,3);
      void runContacts(pending);
    });
    messageLocale.addEventListener('change',()=>{if(state)render();});
    async function runMessages(queue,locale){
      if(busy||!messageState?.current||!queue.length)return;
      if(!window.confirm('VELYRA preparará '+queue.length+' borrador(es) en '+languages[locale]+', con evidencia disponible y sin envíos. ¿Continuar?'))return;
      busy=true;render();refreshButton.disabled=true;let stop='';
      try{for(const candidate of queue){
        messageStatus.textContent='Preparando borrador para '+new URL(candidate.source_url).hostname+'…';
        const data=await request('astra_message_create',{plan_id:record.id,index:candidate.index,locale});await refresh();
        if(data.state!=='complete'){stop=data.reason==='limit'?'Presupuesto agotado.':'Borrador detenido; no se repetirá automáticamente.';break;}
        if(!messageState?.current)break;
      }}catch(error){stop=error.message;try{await refresh();}catch{}}
      finally{busy=false;refreshButton.disabled=false;if(state)render();if(stop)messageStatus.textContent+=' '+stop;if(budgetPanel.open)void loadAiBudget();}
    }
    messageButton.addEventListener('click',()=>{
      if(messageButton.disabled)return;
      const locale=messageLocale.value;
      const queue=(triageState?.candidates??state.candidates).map(c=>messageState.candidates.find(x=>x.source_url===c.source_url)).filter(r=>r?.eligible&&(!r.drafts.find(d=>d.locale===locale)||r.drafts.find(d=>d.locale===locale).state==='blocked')).slice(0,3);
      void runMessages(queue,locale);
    });
    review.addEventListener('click',()=>{
      if(busy||!state?.candidates.length)return;
      discoveryCampaign=state.current?campaign:null;updateDiscoveryCampaign();
      market.value=record.market;language.value=record.locale;sourceChannel.value='all';keyword.value='';
      discoveryResults.replaceChildren();researchActions.replaceChildren();researchStatus.textContent='';externalLinks.replaceChildren();
      discoveryStatus.textContent=state.candidates.length+' oportunidades de la campaña · sin consumo adicional de IA.';
      renderWebCandidates(triageState?.candidates??state.candidates,{market:record.market,language:record.locale,channel:'all',campaign:discoveryCampaign,checks:contactState?.candidates??[],messages:messageState?.candidates??[],messageLocale:messageLocale.value,planId:record.id});
      showView('discover');
    });
    const steps=node('div');steps.className='astra-research-steps';
    function phase(number,title,description,...content){const item=node('section');item.className='astra-phase';const heading=node('h4');const index=node('span',String(number));index.className='astra-step';heading.append(index,node('span',title));item.append(heading,node('p',description),...content);steps.append(item);}
    phase(1,'Encontrar oportunidades','VELYRA ejecuta las búsquedas de la estrategia y conserva los resultados.',status,run,refreshButton,progress);
    phase(2,'Priorizar prospectos','La IA estima la afinidad y explica su recomendación.',priorityStatus,prioritize,review);
    phase(3,'Identificar canales','Localiza canales profesionales; los perfiles sociales requieren revisión manual.',contactStatus,contactButton);
    phase(4,'Preparar mensajes','Genera borradores en el idioma seleccionado. No se envían.',messageControls,messageStatus);
    const inbox=button('Revisar mensajes de esta campaña');inbox.addEventListener('click',()=>{inboxPlan=record.id;inboxLocale.value='';inboxState='pending';inboxOffset=0;showView('communications');});
    phase(5,'Revisar y dar seguimiento','Comprueba el contenido y aprueba internamente los mensajes.',inbox);
    const allResults=node('details');allResults.className='astra-campaign-detail-results';allResults.append(node('summary','Explorar resultados y fuentes en detalle'),results);panel.append(node('summary','Acciones de la campaña'),next,steps,allResults);
    return panel;
  }
  function renderStrategy(record,current,campaign){
    const plan=record.strategy;
    const section=node('div');section.className='astra-plan-result';
    section.append(node('p',(current?'Estrategia del objetivo actual':'Histórica · versión guardada')+' · '+new Date(record.created_at).toLocaleString('es-CR')));
    if(!plan||!Array.isArray(plan.partner_types)||!Array.isArray(plan.queries))return section;
    section.append(node('h4','Propuesta de VELYRA'),node('p',plan.summary),node('p','Tipos de aliado: '+plan.partner_types.join(' · ')),node('p',plan.opportunity),node('p','Siguiente paso: '+plan.next_step));
    const list=node('ul');
    for(const query of plan.queries){
      const item=node('li');const use=button('Investigar: '+query);
      use.disabled=!current||!marketCodes.includes(record.market);
      use.addEventListener('click',()=>{discoveryCampaign=campaign;updateDiscoveryCampaign();keyword.value=query;market.value=record.market;language.value=record.locale;showView('discover');keyword.focus();});
      item.append(use);list.append(item);
    }
    const proposed=node('details');proposed.append(node('summary','Búsquedas propuestas por la IA'),list);section.append(proposed);
    if(current){const research=campaignResearchPanel(record,campaign);research.open=true;section.append(research);}
    return section;
  }
  function campaignBriefPanel(campaign){
    const panel=node('details');
    panel.append(node('summary','Configurar objetivo, mercado e idioma'));
    if(campaign.state==='closed'){panel.append(node('p','Campaña cerrada; no se puede editar.'));return panel;}
    const form=node('form');form.className='admin-deal-fields';
    const marketInput=selectMarket(form,'Mercado de la audiencia','market',true);
    const localeInput=field(form,'Idioma de comunicación','language',{required:true},campaignLanguages);
    const goalInput=field(form,'Objetivo','goal',{required:true,minLength:5,maxLength:240,multiline:true});
    marketInput.value=campaign.astra_market||'';localeInput.value=campaign.astra_locale||'';goalInput.value=campaign.goal||'';
    const save=button('Guardar configuración','submit');const status=node('p');status.setAttribute('role','status');
    form.append(save,status);
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(save.disabled)return;save.disabled=true;
      try{await request('astra_campaign_configure',{...values(form),id:campaign.id,version:campaign.version});await loadCampaigns(campaign.id);}
      catch(error){status.textContent=error.message;}finally{save.disabled=false;}
    });
    panel.append(node('p','Los cambios conservarán las estrategias anteriores en el historial.'),form);
    return panel;
  }
  function campaignStrategyPanel(campaign){
    const panel=node('details');panel.className='astra-strategy';
    const status=node('p');status.setAttribute('role','status');
    const results=node('div');const generate=button('Generar estrategia con IA');generate.classList.add('astra-primary');generate.disabled=true;
    let fresh=null;let busy=false;
    async function refresh(){
      if(busy)return;busy=true;generate.disabled=true;
      try{
        const data=await request('astra_campaign_read',{id:campaign.id});fresh=data.campaign;
        const current=data.rows.find(row=>row.brief_revision===fresh.brief_revision);
        results.replaceChildren();
        if(current)results.append(renderStrategy(current,true,campaign));
        else results.append(node('p','Todavía no hay una estrategia para este objetivo.'));
        const history=data.rows.filter(row=>row.id!==current?.id);
        if(history.length){const box=node('details');box.append(node('summary','Historial de estrategias ('+history.length+')'));for(const row of history)box.append(renderStrategy(row,false,campaign));results.append(box);}
        generate.textContent=current?'Generar otra estrategia con IA':'Generar estrategia con IA';generate.classList.toggle('astra-primary',!current);generate.classList.toggle('astra-secondary',!!current);
        status.textContent=fresh.state==='closed'?'Campaña cerrada.':!fresh.brief_revision?'Configura primero el mercado, idioma y objetivo.':'La IA propone búsquedas; no contacta a nadie.';
      }catch(error){fresh=null;status.textContent=error.message;}
      finally{busy=false;generate.disabled=!fresh?.brief_revision||fresh.state==='closed'||!marketCodes.includes(fresh.market);}
    }
    generate.addEventListener('click',async()=>{
      if(busy||generate.disabled||!fresh)return;busy=true;generate.disabled=true;status.textContent='VELYRA está preparando y guardando la estrategia…';
      try{
        const data=await request('astra_campaign_plan',{id:campaign.id,version:fresh.version});
        if(data.status==='ok'){await loadCampaigns(campaign.id);return;}
        status.textContent=planFailure(data);
      }catch(error){status.textContent=error.message;}finally{busy=false;generate.disabled=false;if(budgetPanel.open)void loadAiBudget();}
    });
    panel.addEventListener('toggle',()=>{if(panel.open)void refresh();});
    panel.append(node('summary','Estrategia y acciones de IA'),status,generate,results);
    return panel;
  }
  function attributionForm(campaign,{initialCode='',onAssigned}={}) {
    const form=node('form');
    form.className='admin-deal-fields';
    const code=field(form,'Código vinculado a un prospecto de esta campaña','code',{required:true,minLength:2,maxLength:60});
    code.value=initialCode;
    const check=button('Comprobar código','submit');
    const review=node('div');
    const status=node('p');
    status.setAttribute('role','status');
    const base={id:campaign.id};
    let assigning=false;
    code.addEventListener('input',()=>{
      review.replaceChildren();
      status.textContent='';
    });

    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if (check.disabled || assigning) return;
      const selected=code.value.trim().toUpperCase();
      review.replaceChildren();
      status.textContent='';
      check.disabled=true;
      try {
        const match=await request('finance_match',{...base,code:selected});
        if (code.value.trim().toUpperCase()!==selected) return;
        const confirm=button('Atribuir ventas futuras');
        confirm.addEventListener('click',async ()=>{
          if (assigning || code.value.trim().toUpperCase()!==selected) return;
          assigning=true;
          confirm.disabled=check.disabled=code.disabled=true;
          try {
            await request('finance_assign',{...base,code:match.code});
            review.replaceChildren();
            form.reset();
            status.textContent='Atribución guardada en '+campaign.name+'.';
            if (onAssigned) await onAssigned();
          } catch(error) {
            status.textContent=error.message;
          } finally {
            assigning=false;
            confirm.disabled=check.disabled=code.disabled=false;
          }
        });
        review.append(node('p',[match.name,match.code,campaign.name].join(' · ')),confirm);
      } catch(error) {
        status.textContent=error.message;
      } finally {
        check.disabled=false;
      }
    });
    form.append(check,review,status);
    return form;
  }

  function prospectAttribution(prospectId,creatorCode) {
    const panel=node('details');
    const status=node('p');
    status.setAttribute('role','status');
    const result=node('div');
    let loaded=false;
    panel.append(node('summary','Atribuir a una campaña'),status,result);
    panel.addEventListener('toggle',async ()=>{
      if (!panel.open || loaded) return;
      loaded=true;
      status.textContent='Consultando campañas del expediente…';
      try {
        const {rows:activities}=await request('activity_list',{id:prospectId});
        const names=new Set(activities.map(item=>item.campaign?.trim().toLowerCase()).filter(Boolean));
        if (!names.size) {
          status.textContent='Registra una actividad con la campaña correspondiente en Contacto y campañas.';
          return;
        }

        const choices=[];
        const pageSize=50;
        const maxPages=10;
        for (let page=0;page<maxPages && names.size;page++) {
          const {rows}=await request('campaign_list',{offset:page*pageSize});
          for (const campaign of rows.slice(0,pageSize)) {
            if (!names.delete(campaign.name.trim().toLowerCase())) continue;
            if (campaign.state==='active') choices.push(campaign);
          }
          if (rows.length<=pageSize) break;
        }
        if (!choices.length) {
          status.textContent='No hay campañas activas entre las actividades recientes. Revisa Gestionar campañas.';
          return;
        }

        const picker=field(result,'Campaña','campaign',{required:true},Object.fromEntries(choices.map(item=>[item.id,item.name])));
        const formSlot=node('div');
        result.append(formSlot);
        function openForm() {
          const selected=choices.find(item=>item.id===picker.value);
          formSlot.replaceChildren(...(selected?[attributionForm(selected,{initialCode:creatorCode})]:[]));
        }
        picker.addEventListener('change',openForm);
        if (choices.length===1) picker.value=choices[0].id;
        openForm();
        status.textContent='Elige una campaña activa vinculada a tus actividades recientes.';
      } catch(error) {
        status.textContent=error.message;
        loaded=false;
      }
    });
    return panel;
  }

  function campaignFinance(campaign) {
    const panel=node('details');
    const status=node('p');
    status.setAttribute('role','status');
    const report=node('div');
    const history=node('div');
    const record=node('form');
    record.className='admin-deal-fields';
    field(record,'Referencia del costo','reference',{required:true,minLength:3,maxLength:100});
    field(record,'Costo directo en USD','amount',{required:true,inputMode:'decimal',maxLength:10});
    field(record,'Respaldo del costo','evidence',{required:true,minLength:5,maxLength:500});
    const saveCost=button('Registrar costo','submit');
    record.append(saveCost);
    const base={id:campaign.id};
    const money=new Intl.NumberFormat('es-CR',{style:'currency',currency:'USD'});
    let busy=false;
    async function run(task) {
      if(busy) return;
      busy=true;
      try {await task();}
      catch(error) {status.textContent=error.message;}
      finally {busy=false;}
    }
    async function refresh() {
      const data=await request('finance_report',base);
      const v=data.summary;
      const summary=node('dl');
      const pending=Number(v.tax_pending)+Number(v.fee_pending)>0;
      const rows=[
        ['Ventas atribuidas',v.sales],['Bruto cobrado',money.format(v.gross)],['Devoluciones',money.format(v.refunds)],
        ['Comisiones netas',money.format(v.commission)],['IVA verificado',money.format(v.known_tax)],['Tarifas PayPal verificadas',money.format(v.known_fees)],
        ['Costos directos registrados',money.format(v.campaign_costs)],
        ['Margen con los costos registrados',v.margin==null?'Por conciliar':money.format(v.margin)]
      ];
      for(const [label,value] of rows) summary.append(node('dt',label),node('dd',String(value)));
      report.replaceChildren(summary);
      if(pending) report.append(node('p',v.tax_pending+' pagos por validar en IVA · '+v.fee_pending+' pagos por conciliar en PayPal.'));
      status.textContent='';
      const assignments=node('ul'), costs=node('ul');
      for(const item of data.assignments) {
        const line=node('li',[item.creator_code,item.display_name].filter(Boolean).join(' · ')+' · Desde '+new Date(item.starts_at).toLocaleString('es-CR',{timeZone:'America/Costa_Rica'}));
        if(item.ends_at) line.append(node('p','Hasta '+new Date(item.ends_at).toLocaleString('es-CR',{timeZone:'America/Costa_Rica'})));
        else {
          const end=button('Finalizar atribución');
          end.addEventListener('click',()=>void run(async()=>{
            if(!window.confirm('¿Finalizar la atribución desde este momento?'))return;
            await request('finance_end',{...base,assignment_id:item.id});
            await refresh();
          }));
          line.append(end);
        }
        assignments.append(line);
      }
      for(const item of data.costs) {
        const line=node('li',item.reference+' · '+money.format(item.amount_cents/100)+(item.canceled_at?' · Anulado':''));
        line.append(node('p',item.evidence));
        if(item.canceled_at) line.append(node('p',item.cancel_reason));
        else {
          const undo=node('details');
          const form=node('form');
          field(form,'Motivo de anulación','evidence',{required:true,minLength:5,maxLength:500});
          form.append(button('Confirmar anulación','submit'));
          form.addEventListener('submit',event=>{event.preventDefault();void run(async()=>{
            await request('finance_cost_cancel',{...base,...values(form),cost_id:item.id});
            await refresh();
          });});
          undo.append(node('summary','Anular costo'),form);
          line.append(undo);
        }
        costs.append(line);
      }
      history.replaceChildren(node('h4','Códigos atribuidos'),assignments,node('h4','Costos directos'),costs);
    }
    record.addEventListener('submit',event=>{
      event.preventDefault();
      void run(async()=>{await request('finance_cost_add',{...base,...values(record)});record.reset();await refresh();});
    });
    panel.addEventListener('toggle',()=>{if(panel.open)void run(refresh);});
    panel.append(node('summary','Ventas y margen'),node('p','Importes de pruebas en USD. Incluye ventas posteriores a la asignación del código. Registra aquí solo los costos directos de la campaña.'),status,report,attributionForm(campaign,{onAssigned:refresh}),record,history);
    return panel;
  }

  async function loadCampaigns(openId=null) {
    try {
      const {rows}=await request('campaign_list',{offset:campaignOffset});
      campaignStatus.textContent=rows.length?'':'Aún no hay campañas.';
      el('campaign-rows').replaceChildren(...rows.slice(0,50).map(campaign=>{
        const article=node('article');
        const form=node('form');
        form.className='admin-deal-fields';
        const state=field(form,'Estado','state',{required:true},campaignStates);
        state.value=campaign.state;
        const save=button('Guardar estado','submit');
        form.append(save);
        form.addEventListener('submit',async event=>{
          event.preventDefault();
          if(save.disabled) return;
          save.disabled=true;
          try {
            await request('campaign_update',{id:campaign.id,version:campaign.version,state:state.value});
            await loadCampaigns();
          } catch(error) {campaignStatus.textContent=error.message;}
          finally {save.disabled=false;}
        });
        const view=button('Ver actividad de prospectos');
        view.addEventListener('click',()=>{
          showView('manage');
          advanced.open=true;
          filter.reset();
          filter.elements.namedItem('campaign').value=campaign.name;
          offset=0;
          void load();
          filter.elements.namedItem('campaign').focus();
        });
        const stats=node('section');stats.className='astra-activity-bars';stats.append(node('h4','Actividad comercial registrada'),node('p','Los indicadores cuentan actividades por tipo y pueden no ser etapas sucesivas. No son tasas de conversión.'));
        const counts=workflow?workflow.campaignActivity(campaign):[];
        for(const item of counts){
          const line=node('div');line.className='astra-activity-line';
          const label=node('span',item.label),value=node('strong',item.count===null?'Sin dato':String(item.count));
          const track=node('div');track.className='astra-activity-track';track.setAttribute('aria-hidden','true');const fill=node('span');fill.style.width=(item.width??0)+'%';track.append(fill);
          line.append(label,value,track);stats.append(line);
        }
        article.dataset.campaignId=campaign.id;
        article.append(node('h3',campaign.name));
        const meta=node('p',campaign.astra_market?marketLabel(campaign.astra_market)+' · '+languages[campaign.astra_locale]:'Campaña anterior · completa el mercado y el idioma');meta.className='astra-campaign-meta';article.append(meta);
        if(campaign.goal) article.append(node('p',campaign.goal));
        const strategy=campaignStrategyPanel(campaign);
        article.classList.add('astra-campaign-card');
        const badge=node('span',campaignStates[campaign.state]||campaign.state);badge.className='astra-draft-pill';badge.dataset.state=campaign.state==='active'?'approved':campaign.state==='draft'?'pending':'historical';article.prepend(badge);
        const primary=button('Continuar con VELYRA');primary.classList.add('astra-primary');
        primary.addEventListener('click',()=>{strategy.open=true;strategy.scrollIntoView({block:'start'});});
        const settings=node('details');settings.append(node('summary','Configuración y estado'),campaignBriefPanel(campaign),form);
        const activity=node('details');activity.append(node('summary','Actividad y resultados'),stats,view,campaignFinance(campaign));
        const strip=node('div');strip.className='astra-campaign-strip';
        for(const item of counts.filter(x=>['contacted','replied','converted'].includes(x.key))){const cell=node('div');cell.append(node('strong',item.count===null?'—':String(item.count)),node('span',item.label));strip.append(cell);}
        article.append(strip,primary,strategy,campaignMembersPanel(campaign),activity,settings);
        if(campaign.id===openId)strategy.open=true;
        return article;
      }));
      const pages=el('campaign-pages');
      pages.replaceChildren();
      for(const [enabled,label,step] of [[campaignOffset>0,'Anterior',-50],[rows.length>50,'Siguiente',50]]) {
        if(!enabled) continue;
        const page=button(label);
        page.addEventListener('click',()=>{campaignOffset+=step;void loadCampaigns();});
        pages.append(page);
      }
    } catch(error) {campaignStatus.textContent=error.message;}
  }
  campaignForm.addEventListener('submit',async event=>{
    event.preventDefault();
    if(createDraft.disabled||createPlan.disabled)return;
    const withPlan=event.submitter===createPlan;
    createDraft.disabled=createPlan.disabled=true;planStatus.textContent='Guardando borrador…';
    let saved=null;
    try {
      saved=await request('campaign_add',values(campaignForm));
      campaignForm.reset();campaignOffset=0;
      planStatus.textContent='Borrador creado.';
      if(withPlan){
        planStatus.textContent='Borrador creado. VELYRA está generando la estrategia…';
        const data=await request('astra_campaign_plan',{id:saved.id,version:saved.version});
        planStatus.textContent=data.status==='ok'?'Borrador y estrategia guardados.': 'Borrador guardado. '+planFailure(data)+' Puedes reintentar desde la campaña.';
      }
    }catch(error){planStatus.textContent=(saved?'Borrador guardado. Reintenta la estrategia desde la campaña. ':'')+error.message;}
    finally{
      if(saved){await loadCampaigns(withPlan?saved.id:null);try{await refreshCampaignNames();}catch(error){campaignStatus.textContent=error.message;}}
      createDraft.disabled=createPlan.disabled=false;
      if(budgetPanel.open)void loadAiBudget();
    }
  });
  el('campaign-manager').addEventListener('toggle',()=>{if(el('campaign-manager').open) void loadCampaigns();});

  function collaboratorState(state) {
    if (state==='draft') return 'Convenio pendiente';
    if (state==='active') return 'Colaborador activo';
    return 'Revisar estado en Colaboradores';
  }

  function collaboratorAgreement(code,state) {
    const url=new URL('/creator-portal.html',location.origin);
    url.searchParams.set('lang','es');
    url.searchParams.set('convenio',code);
    url.hash='convenios';
    return openLink(state==='draft'?'Configurar convenio':'Ver convenio en Colaboradores',url);
  }

  function conversionPanel(row,expanded=false) {
    const panel=node('details');
    const status=node('p');
    status.setAttribute('role','status');
    const records=node('ul');
    const form=node('form');
    form.className='admin-deal-fields';
    form.hidden=true;
    const code=field(form,'Código existente de Colaboradores','code',{required:true,minLength:2,maxLength:60});
    const preview=button('Comprobar código','submit');
    const review=node('div');
    const base={id:row.id,version:row.version};
    form.append(preview);

    function clearReview() {
      review.replaceChildren();
      status.textContent='';
    }

    code.addEventListener('input',clearReview);
    async function update(action,fields) {
      try {
        await request(action,{...base,...fields});
        const message=action==='conversion_link'?'Colaborador vinculado.':'Vínculo retirado.';
        await load(message,row.id);
        if (el('campaign-manager').open) await loadCampaigns();
      } catch(error) {
        status.textContent=error.message;
      }
    }

    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if (preview.disabled) return;
      const selected=code.value.trim().toUpperCase();
      clearReview();
      preview.disabled=true;
      try {
        const result=await request('conversion_match',{id:row.id,code:selected});
        if (code.value.trim().toUpperCase()!==selected) return;
        const confirm=button('Confirmar vínculo');
        confirm.addEventListener('click',async ()=>{
          confirm.disabled=true;
          try {await update('conversion_link',{code:result.code});}
          finally {confirm.disabled=false;}
        });
        review.append(node('p',[result.partner_name,result.code,collaboratorState(result.partner_status)].join(' · ')),confirm);
      } catch(error) {
        status.textContent=error.message;
      } finally {
        preview.disabled=false;
      }
    });

    panel.addEventListener('toggle',async ()=>{
      if (!panel.open) return;
      try {
        const {rows}=await request('conversion_read',{id:row.id});
        form.hidden=rows.some(item=>!item.revoked_at);
        records.replaceChildren(...rows.map(item=>{
          const state=item.revoked_at?'Vínculo retirado':collaboratorState(item.partner_status);
          const record=node('li');
          record.append(node('p',[item.display_name,item.creator_code,state].join(' · ')));
          if (item.revoked_at) return record;
          const actions=node('div');
          actions.className='admin-section-links';
          const remove=button('Retirar vínculo');
          remove.addEventListener('click',async ()=>{
            if (remove.disabled||!window.confirm('¿Retirar el vínculo de Outreach?')) return;
            remove.disabled=true;
            try {await update('conversion_revoke',{conversion_id:item.id});}
            finally {remove.disabled=false;}
          });
          actions.append(collaboratorAgreement(item.creator_code,item.partner_status),remove);
          record.append(actions);
          if (item.partner_status==='active') {
            if(/^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(item.creator_code||'')){
              const adUrl=new URL('/creator-portal.html',location.origin);
              adUrl.search=new URLSearchParams({lang:'es',anuncio:item.creator_code});
              actions.append(openLink('Generar anuncio y enlaces web',adUrl));
            }
            record.append(prospectAttribution(row.id,item.creator_code));
          }
          return record;
        }));
      } catch(error) {
        status.textContent=error.message;
      }
    });
    panel.append(node('summary','Vincular con Colaboradores'),form,review,status,records);
    panel.open=expanded;
    return panel;
  }

  function mergePanel(row) {
    const panel=node('details');
    const message=node('p');
    message.setAttribute('role','status');
    const results=node('div');
    const review=node('div');
    const form=node('form');
    form.className='admin-deal-fields';
    const query=field(form,'Nombre o enlace de la ficha duplicada','search',{required:true,minLength:2,maxLength:120});
    const search=button('Buscar ficha','submit');
    const base={id:row.id,version:row.version};
    let busy=false;
    async function act(task) {
      if(busy) return;
      busy=true;
      try {await task();}
      catch(error) {message.textContent=error.message;}
      finally {busy=false;}
    }
    const grouped=node('ul');
    for(const item of row.merged_profiles||[]) {
      const entry=node('li');
      const split=button('Separar ficha');
      split.addEventListener('click',()=>void act(async()=>{
        if(!window.confirm('¿Restaurar esta ficha en el directorio?')) return;
        await request('separate',{...base,source_id:item.id});
        await load('Ficha restaurada.');
      }));
      entry.append(openLink(item.name,new URL(item.source_url)),document.createTextNode(' '),split);
      if(item.note) entry.append(node('p',item.note));
      grouped.append(entry);
    }
    form.append(search);
    query.addEventListener('input',()=>{results.replaceChildren();review.replaceChildren();});
    form.addEventListener('submit',event=>{
      event.preventDefault();
      void act(async()=>{
        const term=query.value.trim();
        review.replaceChildren();
        results.replaceChildren();
        const {rows}=await request('list',{search:term});
        if(term!==query.value.trim()) return;
        const candidates=rows.filter(item=>item.id!==row.id);
        message.textContent=candidates.length?'Selecciona la ficha que quieres incorporar.':'Sin coincidencias.';
        for(const hit of candidates) {
          const select=button(hit.name+' · '+new URL(hit.source_url).hostname);
          select.addEventListener('click',()=>void act(async()=>{
            const draft=await request('merge_preview',{...base,source_id:hit.id});
            const confirm=button('Confirmar fusión');
            confirm.addEventListener('click',()=>void act(async()=>{
              await request('merge',{...base,source_id:draft.source_id,source_version:draft.source_version});
              await load('Fichas reunidas.');
            }));
            const cancel=button('Cancelar');
            cancel.addEventListener('click',()=>review.replaceChildren());
            review.replaceChildren(node('p','Conservar '+draft.target_name+' e incorporar '+draft.source_name+'.'),
              openLink('Revisar enlace de la ficha a incorporar',new URL(draft.source_url)),node('p',draft.source_note),confirm,cancel);
          }));
          results.append(select);
        }
      });
    });
    panel.append(node('summary','Fusión de fichas'),grouped,form,message,results,review);
    return panel;
  }

  function mailPanel(item) {
    const panel=node('details');
    const status=node('p');
    status.setAttribute('role','status');
    const form=node('form');
    form.className='admin-deal-fields';
    form.hidden=true;
    field(form,'Correo autorizado de QA','recipient',{type:'email',required:true,maxLength:254});
    field(form,'Asunto','subject',{required:true,minLength:3,maxLength:160});
    const send=button('Enviar correo de prueba','submit');
    form.append(send);
    function show(data) {
      form.hidden=!data.enabled||!!data.state;
      status.textContent=({accepted:'Brevo aceptó el envío.',uncertain:'Sin confirmación de Brevo. Revisa el proveedor antes de volver a contactar.',
        pending:'Envío pendiente de confirmación.'})[data.state]|| (data.enabled?'':'Envío de prueba sin configurar.');
    }
    panel.addEventListener('toggle',async ()=>{
      if(!panel.open)return;
      try {show(await request('mail_status',{id:item.id}));}
      catch(error) {status.textContent=error.message;}
    });
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(send.disabled)return;
      const fields=values(form);
      if(!window.confirm('¿Enviar el borrador aprobado a '+fields.recipient+'?'))return;
      send.disabled=true;
      try {
        const data=await request('mail_send',{...fields,id:item.id,confirmed:true});
        show(data);
      } catch(error) {status.textContent=error.message;}
      finally {send.disabled=false;}
    });
    panel.append(node('summary','Correo aprobado en QA · envío pausado en VELYRA'),status,form);
    return panel;
  }

  function activityPanel(row) {
    const kinds={draft:'Borrador',sent:'Contacto realizado',reply:'Respuesta',negotiation:'Negociación',demo:'Demostración',invitation:'Invitación'};
    const media={email:'Correo',instagram:'Instagram',tiktok:'TikTok',youtube:'YouTube',other:'Otro'};
    const panel=node('details');
    const status=node('p');
    status.setAttribute('role','status');
    const log=node('div');
    const form=node('form');
    form.className='admin-deal-fields';
    field(form,'Campaña (opcional)','campaign',{maxLength:100}).setAttribute('list','astra-campaign-options');
    const kind=field(form,'Tipo de registro','kind',{required:true},kinds);
    kind.value='draft';
    const medium=field(form,'Canal de contacto','medium',{required:true},media);
    const locale=field(form,'Idioma del mensaje','locale',{required:true},languages);
    locale.value=row.language||'';
    const draftBody=field(form,'Mensaje o nota','body',{multiline:true,required:true,minLength:3,maxLength:4000});
    const save=button('Guardar actividad','submit');
    form.append(save);
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(save.disabled) return;
      save.disabled=true;
      try {
        await request('activity_add',{...values(form),id:row.id,version:row.version});
        await load('Actividad guardada.');
      } catch(error) {status.textContent=error.message;}
      finally {save.disabled=false;}
    });
    let loading=false;
    panel.addEventListener('toggle',async ()=>{
      if(!panel.open||loading) return;
      loading=true;
      try {
        const {rows}=await request('activity_list',{id:row.id});
        log.replaceChildren(...rows.map(item=>{
          const detail=node('details');
          detail.append(node('summary',[kinds[item.kind],item.campaign,item.prospect_name].filter(Boolean).join(' · ')),
            node('p',[new Date(item.logged_at).toLocaleString('es-CR',{timeZone:'America/Costa_Rica'}),media[item.medium],languages[item.locale]].join(' · ')),
            Object.assign(node('p',item.body),{style:'white-space: pre-wrap; overflow-wrap: anywhere'}));
          if (item.kind==='reply') detail.append(replyAnalysisPanel());
          if(item.kind==='draft' && item.approved_at) {
            detail.append(node('p','Borrador aprobado.'));
            if(item.medium==='email') detail.append(mailPanel(item));
          }
          if(item.kind==='draft' && !item.approved_at && item.editable) {
            const approve=button('Aprobar borrador');
            approve.addEventListener('click',async ()=>{
              if(approve.disabled||!window.confirm('¿Aprobar el texto para un eventual envío manual?')) return;
              approve.disabled=true;
              try {
                await request('approval',{id:row.id,version:row.version,draft_id:item.id});
                await load('Borrador aprobado.');
              } catch(error) {status.textContent=error.message;}
              finally {approve.disabled=false;}
            });
            detail.append(approve);
          }
          return detail;
        }));
        status.textContent=rows.length?'':'Aún no hay actividad registrada.';
      } catch(error) {status.textContent=error.message;}
      finally {loading=false;}
    });
    const suggestion=aiControl(form,'Preparar borrador con IA',quiet=>{
      const value=draftBody.value.trim();
      if(kind.value==='draft'&&medium.value&&locale.value&&locale.value!=='other'&&value.length>=10&&value.length<=1200) {
        return {purpose:'draft',medium:medium.value,locale:locale.value,evidence:value};
      }
      if(!quiet) status.textContent='Selecciona Borrador, canal e idioma, y escribe entre 10 y 1200 caracteres de contexto público en Mensaje o nota.';
      return null;
    },(data,result,message)=>{
      const copy=button('Usar texto en el borrador');
      copy.addEventListener('click',()=>{
        draftBody.value=data.draft;
        result.replaceChildren();
        message.textContent='Borrador cargado. Revisa y guarda cuando esté listo.';
        draftBody.focus();
      });
      result.append(Object.assign(node('p',data.draft),{style:'white-space: pre-wrap; overflow-wrap: anywhere'}),copy);
    });
    panel.append(node('summary','Contacto y campañas'),form,suggestion,status,log);
    return panel;
  }

  const astraCriteria={travel_fit:'Afinidad con viajes independientes · 25%',audience_quality:'Audiencia documentada · 20%',conversion_potential:'Potencial de integración comercial · 20%',content_quality:'Contenido original y útil · 15%',market_fit:'Mercado e idioma confirmados · 10%',reliability:'Confiabilidad profesional · 10%'};
  const astraRecommendations={research:'Investigar antes de priorizar',priority_review:'Prioridad para revisión',review:'Revisar oportunidad',low_fit_review:'Encaje limitado · revisar'};
  function astraEvaluationPanel(row){
    const panel=node('details');const summary=node('summary','Evaluación inteligente VELYRA');
    const status=node('p');status.setAttribute('role','status');
    const latest=node('div');latest.className='astra-evaluation';
    const history=node('details');history.append(node('summary','Historial de evaluaciones'));
    const list=node('div');history.append(list);
    const form=node('form');form.className='admin-deal-fields';
    const market=selectMarket(form,'Mercado objetivo de audiencia','market',true);
    const locale=field(form,'Idioma objetivo','locale',{required:true},Object.fromEntries(Object.entries(languages).filter(([key])=>key!=='other')));
    if(row.language&&row.language!=='other')locale.value=row.language;
    const evidence=field(form,'Evidencia verificada','evidence',{multiline:true,required:true,minLength:20,maxLength:2400,value:row.affinity?.evidence||'',placeholder:'¿Qué demuestra su sitio, media kit o guía? Añade hechos sobre audiencia, contenido y posibilidad de colaboración.'});
    const sources=field(form,'Fuentes independientes HTTPS (una por línea, hasta cinco)','sources',{multiline:true,required:true,maxLength:2500,placeholder:'https://sitio-del-aliado.com/media-kit'});
    const confirmation=node('label');
    confirmation.className='astra-check';
    const confirm=Object.assign(node('input'),{type:'checkbox',required:true});
    confirmation.append(confirm,node('span','Confirmo que revisé las fuentes y corresponden a este prospecto.'));
    for(const input of [evidence,sources,market,locale])input.addEventListener('input',()=>{confirm.checked=false;});
    const research=button('Investigar fuentes independientes');
    const run=button('Evaluar con IA y guardar','submit');form.append(research,confirmation,run);
    research.addEventListener('click',async()=>{
      if(busy)return;busy=true;research.disabled=run.disabled=true;status.textContent='Buscando fuentes independientes…';
      try{
        const data=await request('research_web',{name:row.name,context:[row.topic,market.value&&marketLabel(market.value),row.source_url].filter(Boolean).join(' · ').slice(0,100)});
        if(data.status!=='ok'){status.textContent=data.status==='limit'?'Presupuesto de IA agotado.':data.status==='not_configured'?'La IA requiere configuración QA.':'No se encontraron fuentes verificables.';return;}
        const addition=node('div');addition.className='astra-plan-result';addition.append(node('p',data.summary));
        const links=node('ul');for(const source of data.sources){const item=node('li');item.append(openLink(source.title,new URL(source.url)));links.append(item);}addition.append(links);
        const use=button('Usar como evidencia para revisar');use.addEventListener('click',()=>{
          const text=[evidence.value.trim(),data.summary].filter(Boolean).join('\n\n');
          const urls=[...new Set([...sources.value.split(/\r?\n/).map(v=>v.trim()).filter(Boolean),...data.sources.map(x=>x.url)])];
          if(text.length>2400||urls.length>5){status.textContent='Revisa el espacio de evidencia y el límite de cinco fuentes antes de añadir.';return;}
          evidence.value=text;sources.value=urls.join('\n');confirm.checked=false;addition.remove();status.textContent='Fuentes añadidas como candidatas. Ábrelas y confirma su identidad antes de evaluar.';
        });addition.append(use);form.querySelector('.astra-plan-result')?.remove();form.append(addition);status.textContent='Revisa los hallazgos antes de incorporarlos.';
      }catch(error){status.textContent=error.message;}finally{busy=false;research.disabled=run.disabled=false;if(budgetPanel.open)void loadAiBudget();}
    });
    panel.append(summary,node('p','Puntuación de 0–100 basada en seis criterios. La evidencia faltante no se convierte en cero; una evaluación con cobertura insuficiente no sirve para priorizar. Usa fuentes independientes, no métricas derivadas de redes sociales.'),status,latest,form,history);
    let loaded=false,busy=false;
    function renderEvaluation(container,item,currentVersion,allowReview){
      const title=node('strong',item.observed_score==null?'Sin puntuación suficiente':item.observed_score+'/100'+(item.comparable?'':' · provisional'));
      const header=node('div');header.className='astra-score-header';header.append(title,node('span','Cobertura: '+item.coverage+'%'));
      const bar=node('progress');bar.max=100;bar.value=item.coverage;bar.setAttribute('aria-label','Cobertura de evidencia');
      const stale=item.prospect_version!==currentVersion;
      container.append(header,bar,node('p',astraRecommendations[item.recommendation]||'Revisar evaluación'),node('p',[marketLabel(item.market),languages[item.locale],new Date(item.created_at).toLocaleString('es-CR',{timeZone:'America/Costa_Rica'}),stale?'Ficha modificada desde esta evaluación':item.reviewed_at?'Revisada por administrador':'Pendiente de revisión'].filter(Boolean).join(' · ')));
      const rows=node('dl');
      for(const [key,label] of Object.entries(astraCriteria)){const v=item.assessment[key];rows.append(node('dt',label),node('dd',(v.rating==null?'Sin evidencia':v.rating+'/3')+' · '+v.reason));}
      container.append(rows,node('p','Siguiente paso: '+item.assessment.next_step));
      const detail=node('details');detail.append(node('summary','Evidencia y fuentes'),node('p',item.evidence));const ul=node('ul');
      for(const source of item.sources){const li=node('li');li.append(openLink(source,new URL(source)));ul.append(li);}detail.append(ul);container.append(detail);
      if(allowReview&&!stale&&!item.reviewed_at){
        const review=button('Marcar como revisada');review.addEventListener('click',async()=>{
          review.disabled=true;try{await request('astra_evaluation_review',{id:row.id,version:currentVersion,evaluation_id:item.id});await refresh();status.textContent='Evaluación revisada. No se autorizó ningún contacto.';}catch(error){status.textContent=error.message;}finally{review.disabled=false;}
        });container.append(review);
      }
    }
    async function refresh(){
      const data=await request('astra_evaluation_read',{id:row.id});latest.replaceChildren();list.replaceChildren();row.astra_current_version=data.current_version;
      if(data.rows.length){renderEvaluation(latest,data.rows[0],data.current_version,true);for(const item of data.rows.slice(1)){const section=node('section');renderEvaluation(section,item,data.current_version,false);list.append(section);}row.astra_evaluation={...data.rows[0]};panel.closest('article')?.dispatchEvent(new Event('astra-evaluation-updated'));summary.textContent='Evaluación VELYRA · '+(data.rows[0].observed_score==null?'sin evidencia':data.rows[0].observed_score+'/100')+' · cobertura '+data.rows[0].coverage+'%';}
      else{row.astra_evaluation=null;panel.closest('article')?.dispatchEvent(new Event('astra-evaluation-updated'));latest.append(node('p','Aún no hay una evaluación VELYRA.'));}
      history.hidden=data.rows.length<2;
    }
    panel.addEventListener('toggle',async()=>{if(!panel.open||loaded)return;loaded=true;try{await refresh();}catch(error){status.textContent=error.message;loaded=false;}});
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(busy)return;
      const refs=sources.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
      if(refs.length<1||refs.length>5){status.textContent='Introduce de una a cinco fuentes independientes.';return;}
      busy=true;research.disabled=run.disabled=true;status.textContent='Evaluando evidencia y registrando el resultado…';
      try{
        const data=await request('astra_evaluate',{id:row.id,version:row.version,market:market.value,locale:locale.value,evidence:evidence.value,sources:refs,sources_confirmed:confirm.checked});
        if(data.status!=='ok'){status.textContent=data.status==='limit'?'Presupuesto de IA agotado.':data.status==='not_configured'?'La IA requiere configuración QA.':'No se pudo completar la evaluación.';return;}
        status.textContent='Evaluación guardada. Revisa las razones antes de marcarla como revisada.';await refresh();loaded=true;
      }catch(error){status.textContent=error.message;}finally{busy=false;research.disabled=run.disabled=false;if(budgetPanel.open)void loadAiBudget();}
    });
    return panel;
  }

  function contactDiscovery(row){
    const panel=node('details');const run=button('Identificar canales profesionales');const status=node('p');status.setAttribute('role','status');const result=node('div');
    panel.append(node('summary','Canales recomendados por IA'),node('p','Busca páginas públicas de prensa o colaboración. Revisa la identidad y las reglas del canal antes de contactar.'),run,status,result);
    run.addEventListener('click',async()=>{
      run.disabled=true;result.replaceChildren();status.textContent='Buscando canales profesionales públicos…';
      try{
        const data=await request('astra_contact',{name:row.name,context:[row.topic,row.country&&marketLabel(row.country),row.source_url].filter(Boolean).join(' · ').slice(0,100)});
        if(data.status!=='ok'){status.textContent=data.status==='no_sources'?'No se encontraron fuentes verificables.':data.status==='limit'?'Presupuesto de IA agotado.':data.status==='not_configured'?'La IA requiere configuración QA.':'La búsqueda no está disponible.';return;}
        result.append(node('p',data.summary));const links=node('ul');for(const source of data.sources){const item=node('li');item.append(openLink(source.title,new URL(source.url)));links.append(item);}result.append(links);
        status.textContent='Fuentes candidatas. No constituyen consentimiento ni autorización de contacto.';
      }catch(error){status.textContent=error.message;}finally{run.disabled=false;if(budgetPanel.open)void loadAiBudget();}
    });return panel;
  }

  function card(row,expandedConversionId) {
    const article=node('article');article.dataset.prospectId=row.id;
    const link=node('a','Abrir perfil público');
    Object.assign(link,{href:row.source_url,target:'_blank',rel:'noopener noreferrer',className:'admin-inline-link'});
    article.append(node('h3',row.name),node('p',[channels[row.channel],marketLabel(row.country),languages[row.language],row.topic,
      row.audience == null ? null : new Intl.NumberFormat('es-CR').format(row.audience)+' de audiencia'].filter(Boolean).join(' · ')),
      node('p',[stages[row.stage],followupLabels[row.followup_state],row.next_on].filter(Boolean).join(' · ')),link);
    const payoutNote=node('p',payoutLabel(row.country));payoutNote.dataset.payoutCountry=row.country||'';payoutNote.className='astra-form-status';article.append(payoutNote);
    const indicator=node('div');indicator.className='astra-prospect-overview';
    const scoreBox=node('div');scoreBox.className='astra-prospect-score';const coverageBox=node('div');coverageBox.className='astra-prospect-score';indicator.append(scoreBox,coverageBox);
    const nextTask=node('div');nextTask.className='astra-prospect-next';
    const nextCaption=node('span','Siguiente acción');nextCaption.className='astra-overline';const nextTitle=node('strong');const nextReason=node('p');nextTask.append(nextCaption,nextTitle,nextReason);
    article.append(indicator,nextTask);
    const details=node('details');
    const form=node('form');
    form.className='admin-deal-fields';
    const stage=field(form,'Estado','stage',{required:true},stages);
    stage.value=row.stage;
    field(form,'Próximo seguimiento','next_on',{type:'date',value:row.next_on||''});
    field(form,'Nota interna','note',{multiline:true,maxLength:600,value:row.note||''});
    const save=button('Guardar seguimiento','submit');
    form.append(save);
    const message=node('p');
    message.setAttribute('role','status');
    const history=node('ul');
    const historyButton=button('Consultar historial');
    details.append(node('summary','Seguimiento'),form,message,historyButton,history);
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      save.disabled=true;
      try {
        await request('follow',{...values(form),id:row.id,version:row.version});
        await load('Seguimiento guardado.');
      } catch(error) {message.textContent=error.message;}
      finally {save.disabled=false;}
    });
    historyButton.addEventListener('click',async ()=>{
      historyButton.disabled=true;
      try {
        const data=await request('history',{id:row.id});
        history.replaceChildren(...data.rows.map(item=>node('li',[new Date(item.created_at).toLocaleString('es-CR',{timeZone:'America/Costa_Rica'}),
          item.author,item.prospect_name, ...(['link','unlink','merge','separate'].includes(item.action)
            ? [({link:'Perfil vinculado',unlink:'Vínculo retirado',merge:'Ficha incorporada',separate:'Ficha separada'})[item.action],item.source_url]
            : ['activity_add','conversion_link','conversion_revoke','approval'].includes(item.action) ? [({activity_add:'Actividad de contacto registrada',conversion_link:'Cuenta de Colaboradores vinculada',conversion_revoke:'Vínculo con Colaboradores retirado',approval:'Borrador aprobado'})[item.action]]
            : item.action==='assess' ? ['Afinidad '+item.affinity_score+'/12',item.assessment_evidence]
            : [item.action==='add'?'Alta':null,stages[item.stage],item.next_on,item.note])].filter(Boolean).join(' · '))));
        message.textContent=data.rows.length===30?'Mostrando los 30 eventos más recientes.':'Historial actualizado.';
      } catch(error) {message.textContent=error.message;}
      finally {historyButton.disabled=false;}
    });
    const group=(caption,...children)=>{const section=node('details');section.className='astra-prospect-group';section.append(node('summary',caption),...children);return section;};
    const evaluation=group('Evaluar oportunidad',astraEvaluationPanel(row),affinityPanel(row),profilesPanel(row),mergePanel(row));
    const communication=group('Conversaciones y canales',contactDiscovery(row),activityPanel(row));
    const agreement=group('Convenio y activación',conversionPanel(row,row.id===expandedConversionId));
    agreement.open=row.id===expandedConversionId;
    const primary=button('Evaluar oportunidad');primary.classList.add('astra-primary');
    function refreshOverview(){
      const snapshot=row.astra_evaluation;const stale=!!snapshot&&(snapshot.prospect_version!==row.version||row.astra_current_version!=null&&row.astra_current_version!==row.version);
      const score=snapshot?.observed_score,coverage=snapshot?.coverage;
      scoreBox.replaceChildren(node('span','Afinidad observada'),node('strong',score==null?'—':String(score)+'/100'),node('small',!snapshot?scoresAvailable?'Sin evaluar':'No disponible':stale?'Histórica':snapshot.comparable?'Comparable':'Provisional'));
      coverageBox.replaceChildren(node('span','Cobertura de evidencia'),node('strong',coverage==null?'—':String(coverage)+'%'),node('small',!snapshot?'Sin evaluación':stale?'Histórica':snapshot.reviewed_at?'Revisada':'Por revisar'));
      const recommendation=workflow?.prospectAction(row,scoresAvailable)??{title:'Evaluar oportunidad',description:'Comprueba las fuentes.',target:'evaluate',key:'new'};
      nextTask.dataset.state=recommendation.key;nextTitle.textContent=recommendation.title;nextReason.textContent=recommendation.description;
      primary.textContent=recommendation.title;primary.dataset.target=recommendation.target;
    }
    primary.addEventListener('click',()=>{const target={evaluate:evaluation,contact:communication,followup:details}[primary.dataset.target]||evaluation;target.open=true;if(target!==details){const detail=target.querySelector('details');if(detail)detail.open=true;}target.scrollIntoView({block:'nearest'});});
    article.addEventListener('astra-evaluation-updated',refreshOverview);
    article.append(primary,prospectCampaignPanel(row),evaluation,communication,agreement,details);
    refreshOverview();
    return article;
  }
  function sortedVisibleRows(){
    const rows=[...visibleRows];
    if(priorityOrder)rows.sort((a,b)=>{
      const action=row=>workflow?.prospectAction(row,scoresAvailable)?.rank??90;
      const score=row=>{const v=row.astra_evaluation;return v&&v.prospect_version===row.version&&v.comparable&&v.observed_score!=null?v.observed_score:-1;};
      return action(a)-action(b)||score(b)-score(a);
    });
    return rows;
  }
  function renderVisibleRows(){el('rows').replaceChildren(...sortedVisibleRows().map(row=>card(row,expandedId)));}
  function reorderVisibleRows(){
    const root=el('rows');const cards=new Map([...root.children].map(item=>[item.dataset.prospectId,item]));
    for(const row of sortedVisibleRows()){const item=cards.get(row.id);if(item)root.append(item);}
  }
  async function load(message='',expandedConversionId) {
    const version=++requestVersion;
    el('list-status').textContent='Consultando…';
    try {
      const {rows,astra_scores_available}=await request('list',{...values(filter),offset});
      if (version!==requestVersion) return;
      if (!rows.length && offset>0) {
        offset-=size;
        return load(message,expandedConversionId);
      }
      el('workspace').hidden=false;
      void initializeAstra();
      el('session-status').hidden=true;
      el('login').hidden=true;
      el('list-status').textContent=message || (rows.length?'':(followupFilter.value?'No hay prospectos con ese estado de seguimiento.':'No hay prospectos para estos filtros.'));
      visibleRows=rows.slice(0,size);scoresAvailable=astra_scores_available===true;expandedId=expandedConversionId;priorityToggle.disabled=!scoresAvailable;renderVisibleRows();
      const pages=el('pages');
      pages.replaceChildren();
      for(const [available,caption,step] of [[offset>0,'Anterior',-size],[rows.length>size,'Siguiente',size]]) {
        if (!available) continue;
        const control=button(caption);
        control.addEventListener('click',()=>{offset+=step;void load();});
        pages.append(control);
      }
    } catch(error) {
      if (version!==requestVersion) return;
      el('list-status').textContent=error.message;
      el('session-status').textContent=error.message;
      el('session-status').hidden=false;
      if (['SIGN_IN','FORBIDDEN'].includes(error.code)) {
        el('workspace').hidden=true;
        el('rows').replaceChildren();
        el('login').hidden=false;
      }
    }
  }
  filter.addEventListener('submit',event=>{event.preventDefault();offset=0;void load();});
  intake.addEventListener('submit',async event=>{
    event.preventDefault();
    const save=intake.querySelector('button[type=submit]');
    save.disabled=true;
    try {
      const target=discoveryCampaign&&linkIntake.checked?discoveryCampaign:null;
      const saved=await request('add',values(intake));
      let message='Prospecto guardado.';
      if(target){try{await request('astra_membership_add',{campaign_id:target.id,prospect_id:saved.id});message='Prospecto guardado y vinculado a '+target.name+'.';}catch(error){message='Prospecto guardado. No se pudo vincular; hazlo desde su ficha. '+error.message;}}
      intake.reset();
      updateDiscoveryCampaign();
      filter.reset();
      offset=0;
      el('save-status').textContent=message;
      showView('manage');
      await load(message);
    } catch(error) {el('save-status').textContent=error.message;}
    finally {save.disabled=false;}
  });
  void load();
})();

