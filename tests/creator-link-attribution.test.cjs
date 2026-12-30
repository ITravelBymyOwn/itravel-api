const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const portal=read('public/assets/js/itbmo-creator-portal.js');
const script=read('public/assets/js/itbmo-creator-code.js');
const linkFunction=portal.slice(portal.indexOf('  function creatorLink('),portal.indexOf('  function copyButton('));
function makeLink(channel,lang='es',origin='https://preview.example.test'){
 const ctx=vm.createContext({URL,URLSearchParams,location:{origin},lang,locale:{publicLanguage:x=>x},t:(es,en)=>lang==='es'?es:en,document:{createElement:()=>({})}});
 vm.runInContext(linkFunction,ctx);
 return new URL(ctx.creatorLink('LAURA_2026',channel).href);
}
function visit(url,{storage=new Map(),existing='',disabledStorage=false}={}){
 const input={value:existing}; const events=[],touches=[]; let synced=0;
 const env={URLSearchParams,location:new URL(url),Date,
   sessionStorage:{getItem:k=>{if(disabledStorage)throw Error('disabled');return storage.get(k)||null},
     setItem:(k,v)=>{if(disabledStorage)throw Error('disabled');storage.set(k,v)},
     removeItem:k=>storage.delete(k)},
   window:{ITBMOFoundation:{track:(name,props)=>events.push({name,props}),captureAttribution:t=>touches.push(t),syncAttribution:()=>{synced++}}},
   document:{getElementById:id=>id==='checkout-promo-input'?input:null}};
 vm.runInNewContext(script,env);
 return {input:input.value,events,touches,synced,storage};
}
test('channel links retain the environment, language and commercial code while distinguishing traffic',()=>{
 for(const lang of ['es','en','de','fr','pt-BR','it'])for(const channel of ['creator','youtube','instagram','tiktok']){
  const url=makeLink(channel,lang);
  assert.equal(url.origin,'https://preview.example.test');assert.equal(url.pathname,'/planner.html');
  assert.equal(url.searchParams.get('lang'),lang);assert.equal(url.searchParams.get('promo'),'LAURA_2026');
  assert.equal(url.searchParams.get('creator'),'LAURA_2026');assert.equal(url.searchParams.get('utm_source'),channel);
  assert.equal(url.searchParams.get('utm_medium'),'creator');assert.equal(url.searchParams.get('utm_campaign'),'creator_partnership');
  const result=visit(url);
  assert.equal(result.input,'LAURA_2026');assert.equal(result.events.length,1);
  assert.equal(result.events[0].props.promotion_code,'LAURA_2026');
  assert.equal(result.events[0].props.channel,channel);assert.equal(result.events[0].props.campaign_key,'creator_partnership');
  assert.equal(result.touches[0].creator,'LAURA_2026');assert.equal(result.synced,1);
 }
 assert.equal(makeLink('unknown').searchParams.get('utm_source'),'creator');
 assert.equal(makeLink('youtube','es','https://itravelbymyown.com').origin,'https://itravelbymyown.com');
});
test('same-tab navigation keeps code but never counts a second landing or overwrites manual entry',()=>{
 const first=visit(makeLink('instagram'));
 const again=visit('https://preview.example.test/planner.html',{storage:first.storage});
 assert.equal(again.input,'LAURA_2026');assert.equal(again.events.length,0);assert.equal(again.synced,0);
 assert.equal(visit(makeLink('youtube'),{existing:'OTHER'}).input,'OTHER');
 assert.equal(visit(makeLink('youtube'),{disabledStorage:true}).input,'LAURA_2026');
});
test('explicit different promotion, malformed markers and expired sessions cannot restore a previous creator',()=>{
 const first=visit(makeLink('tiktok'));
 const different=visit('https://preview.example.test/planner.html?promo=OTHER',{storage:first.storage});
 assert.equal(different.input,'OTHER');assert.equal(visit('https://preview.example.test/planner.html',{storage:first.storage}).input,'');
 const malformed=visit('https://preview.example.test/planner.html?promo=ABC&creator=XYZ&utm_medium=creator&utm_campaign=creator_partnership');
 assert.equal(malformed.events.length,0);assert.equal(malformed.touches.length,0);
 const old=new Map([['itbmo_creator_link_v1',JSON.stringify({code:'LAURA_2026',expires:Date.now()-1})]]);
 assert.equal(visit('https://preview.example.test/planner.html',{storage:old}).input,'');
 assert.equal(visit('https://preview.example.test/planner.html?promo=%3Cbad%3E').input,'');
});
test('legacy links remain compatible and never trigger commercial redemption',()=>{
 const legacy=visit('https://preview.example.test/planner.html?promo=OLD_123');
 assert.equal(legacy.input,'OLD_123');assert.equal(legacy.events[0].props.promotion_code,'OLD_123');
 assert.doesNotMatch(script,/consume_free|promotionApi|\.click\(|fetch\(/);
});

test('noncommission referrals immediately capture and synchronize their attribution in every public language, without restoring a creator promo',()=>{
 for(const lang of ['es','en','de','fr','pt-BR','it']){
  const first=visit(makeLink('instagram',lang));
  const result=visit('https://preview.example.test/planner.html?lang='+lang+'&utm_source=qa-partner&utm_medium=referral&utm_campaign=partner_referral&utm_content=website',{storage:first.storage});
  assert.equal(result.input,'');assert.equal(result.storage.has('itbmo_creator_link_v1'),false);
  assert.equal(result.touches.length,1);assert.equal(result.touches[0].source,'qa-partner');
  assert.equal(result.touches[0].medium,'referral');assert.equal(result.touches[0].campaign,'partner_referral');
  assert.equal(result.touches[0].content,'website');assert.equal(result.touches[0].creator,undefined);
  assert.equal(result.synced,1);assert.equal(result.events.length,1);
  assert.equal(result.events[0].props.promotion_code,undefined);
 }
});
