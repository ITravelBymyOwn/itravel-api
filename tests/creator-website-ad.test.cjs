const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');const helper=require('../public/assets/js/itbmo-website-ad.js');
const receiver=read('public/assets/js/itbmo-creator-code.js'),player=read('public/assets/js/itbmo-website-ad-player.js');
const origin='https://preview.example.test';
function simulateLanding(url){const events=[],touches=[],input={value:''};vm.runInNewContext(receiver,{URLSearchParams,Date,location:new URL(url),sessionStorage:{setItem(){},getItem(){return null},removeItem(){}},window:{ITBMOFoundation:{track:(name,props)=>events.push({name,props}),captureAttribution:t=>touches.push(t),syncAttribution(){}}},document:{getElementById:()=>input}});return {events,touches,input};}
test('website placements preserve code, locale, environment and format across both link types',()=>{
 for(const lang of helper.languages)for(const format of Object.keys(helper.formats)){
  const result=helper.links(origin,'BLOG_2026',lang,'travelblog.home',format),ad=new URL(result.ad),link=new URL(result.link);
  assert.equal(ad.origin,origin);assert.equal(link.origin,origin);assert.equal(ad.pathname,'/creator-ad.html');assert.equal(link.pathname,'/planner.html');
  assert.equal(ad.searchParams.get('creator'),'BLOG_2026');assert.equal(ad.searchParams.get('placement'),'travelblog.home');assert.equal(ad.searchParams.get('format'),format);
  assert.equal(ad.searchParams.get('lang'),lang);assert.equal(link.searchParams.get('lang'),lang);assert.equal(link.searchParams.get('promo'),'BLOG_2026');assert.equal(link.searchParams.get('utm_source'),'website');assert.equal(link.searchParams.get('utm_content'),'travelblog.home');
  assert.ok(result.html.includes('loading="lazy"'));assert.ok(result.html.includes('sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"'));assert.ok(result.html.includes('&amp;placement='));assert.ok(result.html.includes('height="'+helper.formats[format].height+'"'));
  const landing=simulateLanding(link);assert.equal(landing.input.value,'BLOG_2026');assert.equal(landing.events.length,1);assert.equal(landing.events[0].props.placement,'travelblog.home');assert.equal(landing.events[0].props.channel,'website');assert.equal(landing.touches[0].content,'travelblog.home');
 }
 assert.notEqual(helper.links(origin,'BLOG_2026','es','site.sidebar','rectangle').link,helper.links(origin,'BLOG_2026','es','site.home','rectangle').link);
 assert.notEqual(helper.links(origin,'BLOG_2026','es','site.home','rectangle').link,helper.links(origin,'OTHER_BLOG','es','site.home','rectangle').link);
 assert.equal(helper.language('pt'),'pt-BR');
});
test('malformed placements, invalid codes and unsafe origins are rejected',()=>{
 for(const bad of ['','<script>','x&promo=OTHER','https://foo','foo bar','X', 'x'.repeat(61)])assert.throws(()=>helper.links(origin,'BLOG_2026','es',bad,'rectangle'));
 for(const bad of ['','A','aBc','A<B',' x','A'.repeat(41)])assert.throws(()=>helper.links(origin,bad,'es','site','rectangle'));
 assert.throws(()=>helper.links('javascript:alert(1)','BLOG_2026','es','site','rectangle'));assert.throws(()=>helper.links(origin,'BLOG_2026','es','site','constructor'));
 const result=helper.links(origin,'BLOG_2026','es','site','rectangle');const u=new URL(result.link);u.searchParams.set('utm_content','<script>');assert.equal(simulateLanding(u).events.length,0);
});
function simulatePlayer(url){const attributes={},cta={},headline={},subline={},ctaText={},ad={dataset:{}},pause={hidden:true,firstElementChild:{},setAttribute(k,v){attributes[k]=v},addEventListener(_,fn){this.click=fn}};const doc={documentElement:{},querySelector:()=>ad,getElementById:id=>({cta,pause,headline,subline,'cta-text':ctaText})[id]};vm.runInNewContext(player,{URLSearchParams,location:new URL(url),window:{ITBMOWebAd:helper},document:doc,navigator:{languages:['de-DE','en-US']}});return{ad,cta,pause,attributes,doc,headline,subline,ctaText};}
test('banner CTA matches link, localized labels and reversible pause; invalid code fails closed to generic planner',()=>{
 for(const lang of helper.languages){let u=helper.links(origin,'BLOG_2026',lang,'site.home','rectangle');const page=simulatePlayer(u.ad);assert.equal(page.cta.href,u.link);assert.equal(page.doc.documentElement.lang,lang);assert.ok(page.headline.textContent.length);assert.equal(page.pause.hidden,false);page.pause.click();assert.equal(page.ad.dataset.paused,'true');assert.equal(page.attributes['aria-pressed'],'true');page.pause.click();assert.equal(page.ad.dataset.paused,'false');}
 assert.equal(simulatePlayer(origin+'/creator-ad.html?creator=bad&placement=x&lang=es').cta.href,'/planner.html?lang=es');
 assert.doesNotMatch(player,/fetch\(|localStorage|sessionStorage|setInterval|new Audio|\.click\(/);
 const css=read('public/assets/css/itbmo-website-ad.css');assert.match(css,/18s linear infinite/);assert.match(css,/prefers-reduced-motion:reduce/);assert.match(css,/animation-play-state:paused/);
 const html=read('public/creator-ad.html');assert.match(html,/target="_blank" rel="noopener noreferrer"/);assert.doesNotMatch(html,/<video|<audio|<iframe|autoplay/);
 const config=JSON.parse(read('vercel.json'));const rule=config.routes.find(x=>x.dest==='/public/creator-ad.html');assert.ok(rule.headers['Content-Security-Policy'].includes('frame-ancestors https: http:'));assert.ok(rule.headers['Content-Security-Policy'].includes("form-action 'none'"));
});
test('generator remains attached to active commercial codes, never the personal pass',()=>{
 const portal=read('public/assets/js/itbmo-creator-portal.js');assert.match(portal,/panel\.append\(status,websiteAdPanel\(code,false\)\)/);assert.match(portal,/row\.status==='active'&&row\.agreement\?\.active\){const adPanel=websiteAdPanel\(row\.code,true\)/);
 const outreach=read('public/assets/js/itbmo-outreach.js');assert.match(outreach,/anuncio:item.creator_code/);assert.match(portal,/data-website-ad-code/);
 const pass=portal.slice(portal.indexOf('function creatorPassPanel'),portal.indexOf('function creatorPassPanel')+3500);assert.doesNotMatch(pass,/websiteAdPanel/);
});

test('banner-specific image payload is bounded and individually versioned for caching',()=>{
 const files=['rome','santorini','skogafoss','logo'];const total=files.reduce((sum,name)=>sum+fs.statSync(path.join(__dirname,'../public/assets/img/creator-ad-v1',name+'.webp')).size,0);assert.ok(total<=160000,'Ad images '+total+' bytes');
 const conf=JSON.parse(read('vercel.json'));const rule=conf.routes.find(x=>x.src.includes('creator-ad-v1'));assert.match(rule.headers['Cache-Control'],/max-age=31536000, immutable/);
});

test('ready-to-forward website kit contains exact attribution, embed and audience locale without sending',()=>{
 for(const lang of helper.languages)for(const format of Object.keys(helper.formats)){
  const r=helper.links(origin,'BLOG_2026',lang,'site.home',format),kit=helper.installationKit(origin,'BLOG_2026',lang,'site.home',format);
  for(const s of [r.ad,r.link,r.html,'BLOG_2026','site.home'])assert.ok(kit.includes(s));
 }
 assert.equal(new Set(helper.languages.map(l=>helper.installationKit(origin,'BLOG_2026',l,'site.home','rectangle').split('\n')[0])).size,6);
 assert.throws(()=>helper.installationKit(origin,'BLOG_2026','es','<script>','rectangle'));
 assert.match(read('public/assets/js/itbmo-creator-portal.js'),/kit:helper\.installationKit/);
});

test('international automatic ads resolve browser preferences and keep commercial attribution distinct from free alliances',()=>{
 assert.equal(helper.audienceLanguage('auto',['tr-TR','fr-CA']),'fr');assert.equal(helper.audienceLanguage('auto',['pt-PT']),'pt-BR');assert.equal(helper.audienceLanguage('auto',['ja-JP']),'en');assert.equal(helper.audienceLanguage('it',['fr']),'it');
 for(const format of Object.keys(helper.formats)){const r=helper.partnerLinks(origin,'tourist.com','auto','site.home',format),u=new URL(r.link);assert.equal(u.searchParams.get('view'),'link');assert.equal(u.searchParams.get('lang'),'auto');const page=simulatePlayer(r.ad);const dest=new URL(page.cta.href);assert.equal(page.doc.documentElement.lang,'de');assert.equal(dest.searchParams.get('utm_source'),'tourist.com');assert.equal(dest.searchParams.get('utm_medium'),'referral');assert.equal(dest.searchParams.get('utm_campaign'),'partner_referral');assert.equal(dest.searchParams.get('utm_content'),'site.home');assert.equal(dest.searchParams.has('promo'),false);assert.equal(dest.searchParams.has('creator'),false);assert.equal(simulateLanding(dest).input.value,'');assert.ok(helper.installationKit(origin,'tourist.com','auto','site.home',format,true).includes(r.html));}
 const r=helper.links(origin,'BLOG_2026','auto','site.home','rectangle');const page=simulatePlayer(r.ad);assert.equal(new URL(page.cta.href).searchParams.get('promo'),'BLOG_2026');assert.equal(new URL(page.cta.href).searchParams.get('lang'),'de');assert.throws(()=>helper.partnerLinks(origin,'https://evil.example','auto','site.home','rectangle'));assert.match(receiver,/nonCommissionReferral/);
});
