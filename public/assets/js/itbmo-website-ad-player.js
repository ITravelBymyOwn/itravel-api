(() => {
  const helper=window.ITBMOWebAd,params=new URLSearchParams(location.search);
  const code=params.get('creator'),partner=params.get('partner'),placement=params.get('placement'),lang=helper.audienceLanguage(params.get('lang'),typeof navigator==='undefined'?[]:navigator.languages?.length?navigator.languages:[navigator.language]);
  const format=Object.hasOwn(helper.formats,params.get('format'))?params.get('format'):'rectangle';
  const translations={
    es:['Tu viaje empieza aquí.','Un itinerario hecho a tu medida.','Planifica tu viaje','Pausar animación','Reanudar animación'],
    en:['Your dream trip starts here.','A personalized itinerary, made for you.','Plan your trip','Pause animation','Resume animation'],
    de:['Hier beginnt deine Traumreise.','Deine Reiseroute, ganz nach Maß.','Reise planen','Animation pausieren','Animation fortsetzen'],
    fr:['Ton voyage commence ici.','Un itinéraire à ton image.','Planifie ton voyage','Mettre en pause','Reprendre l’animation'],
    'pt-BR':['Sua viagem começa aqui.','Um roteiro feito para você.','Planeje sua viagem','Pausar animação','Retomar animação'],
    it:['Il tuo viaggio inizia qui.','Un itinerario su misura per te.','Organizza il viaggio','Metti in pausa','Riprendi animazione']
  };
  const steps={
    es:['Descubre destinos','Elige tus lugares','Crea tu ruta'],
    en:['Discover destinations','Choose your places','Build your route'],
    de:['Entdecke Reiseziele','Wähle deine Orte','Plane deine Route'],
    fr:['Découvre des destinations','Choisis tes lieux','Crée ton parcours'],
    'pt-BR':['Descubra destinos','Escolha seus lugares','Crie seu roteiro'],
    it:['Scopri destinazioni','Scegli i tuoi luoghi','Crea il tuo percorso']
  };
  ['step-discover','step-choose','step-route'].forEach((id,i)=>{const el=document.getElementById(id);if(el)el.textContent=steps[lang][i];});
  const words=translations[lang],ad=document.querySelector('.ad'),cta=document.getElementById('cta'),pause=document.getElementById('pause');
  document.documentElement.lang=lang;
  ad.dataset.format=format;
  if(window.top===window.self)document.body?.classList?.add('standalone-preview');
  document.getElementById('headline').textContent=words[0];
  document.getElementById('subline').textContent=words[1];
  document.getElementById('cta-text').textContent=words[2];
  if(helper.validPlacement(placement)&&!params.has('creator')&&helper.validPartner(partner))cta.href=helper.partnerLinks(location.origin,partner,lang,placement,format).link;
  else if(!params.has('partner')&&helper.validCode(code)&&helper.validPlacement(placement))cta.href=helper.links(location.origin,code,lang,placement,format).link;
  else cta.href='/planner.html?'+new URLSearchParams({lang});
  if(params.get('view')==='link'&&window.top===window.self&&helper.validPlacement(placement)&&((helper.validPartner(partner)&&!params.has('creator'))||(helper.validCode(code)&&!params.has('partner')))){location.replace(cta.href);return;}
  pause.hidden=false;pause.setAttribute('aria-label',words[3]);
  pause.addEventListener('click',()=>{const paused=ad.dataset.paused!=='true';ad.dataset.paused=String(paused);pause.setAttribute('aria-pressed',String(paused));pause.setAttribute('aria-label',words[paused?4:3]);pause.firstElementChild.textContent=paused?'▶':'Ⅱ';});
})();
