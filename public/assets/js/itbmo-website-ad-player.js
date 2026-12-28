(() => {
  const helper=window.ITBMOWebAd,params=new URLSearchParams(location.search);
  const code=params.get('creator'),placement=params.get('placement'),lang=helper.language(params.get('lang'));
  const format=Object.hasOwn(helper.formats,params.get('format'))?params.get('format'):'rectangle';
  const translations={
    es:['Tu viaje. Tu estilo.','Crea tu itinerario personalizado.','Planifica tu viaje','Pausar animación','Reanudar animación'],
    en:['Your trip. Your style.','Create your own personalized itinerary.','Plan your trip','Pause animation','Resume animation'],
    de:['Deine Reise. Dein Stil.','Erstelle deine persönliche Reiseroute.','Reise planen','Animation pausieren','Animation fortsetzen'],
    fr:['Ton voyage. Ton style.','Crée ton itinéraire personnalisé.','Planifie ton voyage','Mettre en pause','Reprendre l’animation'],
    'pt-BR':['Sua viagem. Seu estilo.','Crie seu roteiro personalizado.','Planeje sua viagem','Pausar animação','Retomar animação'],
    it:['Il tuo viaggio. Il tuo stile.','Crea il tuo itinerario personalizzato.','Organizza il viaggio','Metti in pausa','Riprendi animazione']
  };
  const words=translations[lang],ad=document.querySelector('.ad'),cta=document.getElementById('cta'),pause=document.getElementById('pause');
  document.documentElement.lang=lang;
  ad.dataset.format=format;
  if(window.top===window.self)document.body?.classList?.add('standalone-preview');
  document.getElementById('headline').textContent=words[0];
  document.getElementById('subline').textContent=words[1];
  document.getElementById('cta-text').textContent=words[2];
  if(helper.validCode(code)&&helper.validPlacement(placement))cta.href=helper.links(location.origin,code,lang,placement,format).link;
  else cta.href='/planner.html?'+new URLSearchParams({lang});
  pause.hidden=false;pause.setAttribute('aria-label',words[3]);
  pause.addEventListener('click',()=>{const paused=ad.dataset.paused!=='true';ad.dataset.paused=String(paused);pause.setAttribute('aria-pressed',String(paused));pause.setAttribute('aria-label',words[paused?4:3]);pause.firstElementChild.textContent=paused?'▶':'Ⅱ';});
})();
