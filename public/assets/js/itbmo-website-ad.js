/* Shared, deterministic URL + embed contract. No requests, cookies or user identifiers. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ITBMOWebAd=api;})(typeof globalThis==='undefined'?this:globalThis,function(){
  'use strict';
  const formats=Object.freeze({rectangle:{width:300,height:250},leaderboard:{width:728,height:90},mobile:{width:320,height:100},responsive:{width:'100%',height:250}});
  const languages=['es','en','de','fr','pt-BR','it'];
  const validCode=code=>typeof code==='string'&&/^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(code);
  const validPlacement=value=>typeof value==='string'&&/^[a-z0-9][a-z0-9._-]{0,59}$/.test(value);
  const language=value=>value==='pt'||String(value).toLowerCase()==='pt-br'?'pt-BR':languages.includes(value)?value:'en';
  const escapeAttr=value=>String(value).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  function links(origin,code,lang,placement,format){
    if(!validCode(code)||!validPlacement(placement)||!Object.hasOwn(formats,format))throw Error('invalid_ad_settings');
    const base=new URL(origin);if(!['http:','https:'].includes(base.protocol)||base.username||base.password)throw Error('invalid_origin');
    const locale=language(lang),dim=formats[format];
    const planner=new URL('/planner.html',base.origin);
    planner.search=new URLSearchParams({lang:locale,promo:code,creator:code,utm_source:'website',utm_medium:'creator',utm_campaign:'creator_partnership',utm_content:placement});
    const ad=new URL('/creator-ad.html',base.origin);
    ad.search=new URLSearchParams({creator:code,lang:locale,placement,format});
    const html='<iframe src="'+escapeAttr(ad.href)+'" title="ITBMO · '+escapeAttr(placement)+'" width="'+dim.width+'" height="'+dim.height+'" style="border:0;max-width:100%;display:block" loading="lazy" referrerpolicy="no-referrer" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"></iframe>';
    return {link:planner.href,ad:ad.href,html,format,placement};
  }
  return Object.freeze({formats,languages,validCode,validPlacement,language,links});
});
