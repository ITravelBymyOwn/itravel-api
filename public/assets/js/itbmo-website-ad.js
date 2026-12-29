/* Shared, deterministic URL + embed contract. No requests, cookies or user identifiers. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ITBMOWebAd=api;})(typeof globalThis==='undefined'?this:globalThis,function(){
  'use strict';
  const formats=Object.freeze({rectangle:{width:300,height:250},leaderboard:{width:728,height:90},mobile:{width:320,height:100},responsive:{width:'100%',height:250}});
  const languages=['es','en','de','fr','pt-BR','it'];
  const validCode=code=>typeof code==='string'&&/^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(code);
  const validPlacement=value=>typeof value==='string'&&/^[a-z0-9][a-z0-9._-]{0,59}$/.test(value);
  const language=value=>value==='pt'||String(value).toLowerCase()==='pt-br'?'pt-BR':languages.includes(value)?value:'en';
  const validPartner=value=>typeof value==='string'&&/^[a-z0-9][a-z0-9._-]{0,59}$/.test(value);
  function audienceLanguage(value,preferences=[]){
    if(value!=='auto')return language(value);
    for(const entry of preferences){const base=String(entry).toLowerCase().split(/[-_]/)[0],match=base==='pt'?'pt-BR':base;if(languages.includes(match))return match;}
    return 'en';
  }
  const escapeAttr=value=>String(value).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  function buildLinks(origin,code,lang,placement,format,partner=false){
    if(!(partner?validPartner(code):validCode(code))||!validPlacement(placement)||!Object.hasOwn(formats,format))throw Error('invalid_ad_settings');
    const base=new URL(origin);if(!['http:','https:'].includes(base.protocol)||base.username||base.password)throw Error('invalid_origin');
    const locale=lang==='auto'?'auto':language(lang),dim=formats[format];
    const planner=new URL('/planner.html',base.origin);
    planner.search=new URLSearchParams(partner?{lang:locale,utm_source:code,utm_medium:'referral',utm_campaign:'partner_referral',utm_content:placement}:{lang:locale,promo:code,creator:code,utm_source:'website',utm_medium:'creator',utm_campaign:'creator_partnership',utm_content:placement});
    const ad=new URL('/creator-ad.html',base.origin);
    ad.search=new URLSearchParams({[partner?'partner':'creator']:code,lang:locale,placement,format});
    const direct=new URL(ad.href);direct.searchParams.set('view','link');
    const html='<iframe src="'+escapeAttr(ad.href)+'" title="ITBMO · '+escapeAttr(placement)+'" width="'+dim.width+'" height="'+dim.height+'" style="border:0;max-width:100%;display:block" loading="lazy" referrerpolicy="no-referrer" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"></iframe>';
    return {link:locale==='auto'?direct.href:planner.href,ad:ad.href,html,format,placement};
  }
  const links=(origin,code,lang,placement,format)=>buildLinks(origin,code,lang,placement,format,false);
  const partnerLinks=(origin,code,lang,placement,format)=>buildLinks(origin,code,lang,placement,format,true);
  // A deterministic, ready-to-forward installation kit. No communication is sent.
  const kitText={
    es:['ITBMO · Anuncio para tu web','Código de atribución','Ubicación','Vista previa','Enlace directo alternativo','Inserta este HTML en el bloque de código de tu web. No modifiques la dirección ni sus parámetros para conservar la atribución.','El anuncio se reproduce sin sonido. Tras insertar el HTML, comprueba la vista y el enlace.'],
    en:['ITBMO · Ad for your website','Attribution code','Placement','Preview','Alternative direct link','Paste this HTML into your website’s custom HTML block. Keep the URL and its parameters unchanged to preserve attribution.','The ad loops silently. After embedding, verify the preview and link.'],
    de:['ITBMO · Anzeige für deine Website','Zuordnungscode','Platzierung','Vorschau','Alternativer Direktlink','Füge dieses HTML in den HTML-Block deiner Website ein. Ändere die URL und ihre Parameter nicht, damit die Zuordnung erhalten bleibt.','Die Anzeige läuft ohne Ton in einer Schleife. Prüfe danach Darstellung und Link.'],
    fr:['ITBMO · Annonce pour ton site','Code d’attribution','Emplacement','Aperçu','Lien direct alternatif','Insère ce HTML dans le bloc HTML de ton site. Ne modifie pas l’URL ni ses paramètres afin de conserver l’attribution.','L’annonce se répète sans son. Après intégration, vérifie son affichage et le lien.'],
    'pt-BR':['ITBMO · Anúncio para seu site','Código de atribuição','Posição','Prévia','Link direto alternativo','Insira este HTML no bloco HTML do seu site. Não altere a URL nem seus parâmetros para preservar a atribuição.','O anúncio se repete sem som. Depois de inserir, verifique a exibição e o link.'],
    it:['ITBMO · Annuncio per il tuo sito','Codice di attribuzione','Posizione','Anteprima','Link diretto alternativo','Inserisci questo HTML nel blocco HTML del tuo sito. Non modificare l’URL o i suoi parametri per mantenere l’attribuzione.','L’annuncio si ripete senza audio. Dopo averlo inserito, verifica la visualizzazione e il link.']
  };
  function installationKit(origin,code,lang,placement,format,partner=false){
    const result=(partner?partnerLinks:links)(origin,code,lang,placement,format),w=kitText[language(lang)],dim=formats[format];
    return [w[0],w[1]+': '+code,w[2]+': '+placement+' · '+dim.width+' × '+dim.height,w[3]+': '+result.ad,w[4]+': '+result.link,'',w[5],result.html,'',w[6]].join('\n');
  }
  return Object.freeze({formats,languages,validCode,validPlacement,language,audienceLanguage,validPartner,links,partnerLinks,installationKit});
});
