const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const vm=require('node:vm');const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../public/assets/js/itbmo-foundation.js'),'utf8');
let seq=0;
function browser(shared=new Map(),url='https://preview.example/planner.html?utm_source=partner-a&utm_medium=referral&utm_campaign=partner_referral'){
 const localStorage={getItem:k=>shared.get(k)||null,setItem:(k,v)=>shared.set(k,v),removeItem:k=>shared.delete(k)};
 const tab=new Map(),sessionStorage={getItem:k=>tab.get(k)||null,setItem:(k,v)=>tab.set(k,v),removeItem:k=>tab.delete(k)};
 const calls=[];let respond=async()=>({status:201});
 const location=new URL(url);
 const document={head:{appendChild(){}},querySelectorAll:()=>[],querySelector:()=>null,createElement:()=>({}),readyState:'complete',documentElement:{lang:'en'},referrer:''};
 const window={addEventListener(){}};window.top=window;
 const history={state:null,replaceState(_s,_t,next){location.href=next;}};
 vm.runInNewContext(src,{location,history,document,window,localStorage,sessionStorage,URL,URLSearchParams,Date,Math,crypto:{randomUUID:()=>String(++seq)},setTimeout(){},fetch:async(url,opt)=>{calls.push({url,body:JSON.parse(opt.body)});return respond(url,opt)}});
 return {api:window.ITBMOFoundation,calls,tab,location,shared,setToken:t=>localStorage.setItem('itbmo_session_token',t),respond:fn=>respond=fn};
}
test('logout rotates browser identity, clears referral and remembered promotion, preserves unrelated URL options',()=>{
 const b=browser(undefined,'https://preview.example/planner.html?lang=de&utm_source=partner-a&utm_medium=referral&promo=CREATOR');
 const before=b.api.getAttribution();b.tab.set('itbmo_creator_link_v1','old');
 b.api.resetAttribution();
 const after=b.api.getAttribution();assert.notEqual(after.attribution_id,before.attribution_id);assert.notEqual(after.anonymous_id,before.anonymous_id);
 assert.equal(after.first_touch,null);assert.equal(after.last_touch,null);assert.equal(b.tab.has('itbmo_creator_link_v1'),false);
 assert.equal(b.location.search,'?lang=de');
 b.api.captureAttribution({source:'partner-b',medium:'referral'});assert.equal(b.api.getAttribution().first_touch.source,'partner-b');
});
test('other tab adopts shared new identity before events and does not restore old campaign',()=>{
 const a=browser(),b=browser(a.shared,'https://preview.example/planner.html');const old=b.api.getAttribution().attribution_id;
 a.api.resetAttribution();
 b.api.track('planner_open');assert.equal(b.calls[0].body.attribution_id,a.api.getAttribution().attribution_id);
 assert.notEqual(b.calls[0].body.attribution_id,old);assert.equal(b.calls[0].body.properties.first_touch_source,undefined);
});
test('ownership conflict does not copy old touch into a new account',async()=>{
 const b=browser();b.setToken('current');const old=b.api.getAttribution().attribution_id;
 b.respond(async()=>({status:409,json:async()=>({code:'ATTRIBUTION_OWNERSHIP_CONFLICT'})}));
 await b.api.syncAttribution();assert.notEqual(b.api.getAttribution().attribution_id,old);assert.equal(b.api.getAttribution().first_touch,null);
 await b.api.syncAttribution();assert.equal(b.calls.length,1);
});
test('late conflict cannot clear a different current session or newly rotated attribution',async()=>{
 const b=browser();b.setToken('old');let release;
 b.respond(()=>new Promise(r=>release=r));
 const pending=b.api.syncAttribution();
 b.api.resetAttribution();b.setToken('new');b.api.captureAttribution({source:'new-partner',medium:'referral'});
 release({status:409,json:async()=>({code:'ATTRIBUTION_OWNERSHIP_CONFLICT'})});await pending;
 assert.equal(b.api.getAttribution().first_touch.source,'new-partner');
});
