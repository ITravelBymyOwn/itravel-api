(() => {
  const el = id => document.getElementById(id);
  const channels = {youtube:'YouTube',instagram:'Instagram',tiktok:'TikTok',blog:'Blog',other:'Otro'};
  const languages = {es:'Español',en:'Inglés',de:'Alemán',fr:'Francés','pt-BR':'Portugués de Brasil',it:'Italiano',other:'Otro'};
  const stages = {new:'Nuevo',reviewing:'En revisión',shortlisted:'Preseleccionado',archived:'Archivado'};
  const errors = {SIGN_IN:'Inicia sesión con tu cuenta administrativa.',FORBIDDEN:'Esta cuenta no tiene acceso administrativo.',
    UNAVAILABLE:'Creator Outreach está disponible en Preview.', STORAGE:'No se pudo consultar Creator Outreach.',
    INVALID:'Revisa los datos ingresados.',duplicate:'Ese enlace ya está registrado.',conflict:'Alguien actualizó este prospecto. Recarga la ficha.'};
  const size = 30;
  let offset = 0, requestVersion = 0;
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
  const intake=el('new'), filter=el('filters');
  field(intake,'Creador o marca','name',{required:true,minLength:2,maxLength:100});
  field(intake,'Canal','channel',{required:true},channels);
  field(intake,'Enlace público del perfil','source_url',{required:true,type:'url',maxLength:500});
  for (const form of [intake,filter]) {
    field(form,'País · código de dos letras','country',{maxLength:2,placeholder:'CR',pattern:'[A-Za-z]{2}'});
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
  filter.append(button('Aplicar filtros','submit'));

  function card(row) {
    const article=node('article');
    const link=node('a','Abrir perfil público');
    Object.assign(link,{href:row.source_url,target:'_blank',rel:'noopener noreferrer',className:'admin-inline-link'});
    article.append(node('h3',row.name),node('p',[channels[row.channel],row.country,languages[row.language],row.topic,
      row.audience == null ? null : new Intl.NumberFormat('es-CR').format(row.audience)+' de audiencia'].filter(Boolean).join(' · ')),
      node('p',stages[row.stage]+(row.next_on?' · Seguimiento '+row.next_on:'')),link);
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
          item.author,stages[item.stage],item.next_on,item.note].filter(Boolean).join(' · '))));
        message.textContent=data.rows.length===30?'Mostrando los 30 eventos más recientes.':'Historial actualizado.';
      } catch(error) {message.textContent=error.message;}
      finally {historyButton.disabled=false;}
    });
    article.append(details);
    return article;
  }
  async function load(message='') {
    const version=++requestVersion;
    el('list-status').textContent='Consultando…';
    try {
      const {rows}=await request('list',{...values(filter),offset});
      if (version!==requestVersion) return;
      el('workspace').hidden=false;
      el('session-status').hidden=true;
      el('login').hidden=true;
      el('list-status').textContent=message || (rows.length?'':'No hay prospectos para estos filtros.');
      el('rows').replaceChildren(...rows.slice(0,size).map(card));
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
      await request('add',values(intake));
      intake.reset();
      filter.reset();
      offset=0;
      el('save-status').textContent='Prospecto guardado.';
      await load();
    } catch(error) {el('save-status').textContent=error.message;}
    finally {save.disabled=false;}
  });
  void load();
})();