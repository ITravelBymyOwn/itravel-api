const test=require('node:test');
const assert=require('node:assert/strict');
const engine=require('../public/assets/js/itbmo-smart-journey.js');
class El {
 constructor(tag){this.tag=tag;this.children=[];this.isConnected=true;this.value='';this.textContent='';this.hidden=false;this.disabled=false;}
 append(...x){this.children.push(...x);}
 replaceChildren(...x){this.children=x;}
 setAttribute(){}
 addEventListener(){}
}
const all=e=>[e,...(e.children||[]).flatMap(x=>typeof x==='object'?all(x):[])];
const tick=()=>new Promise(r=>setImmediate(r));
test('manual card remains independent, explicit source search sends only public place, transit does not fetch',async()=>{
 const originalFetch=global.fetch,originalDoc=global.document;
 global.document={createElement:t=>new El(t),createTextNode:t=>t};
 const calls=[];global.fetch=async (url,init={})=>{calls.push({url,init});if(url.includes('research=1'))return {ok:true,json:async()=>({ok:true,status:'research_ready',workingCards:[{id:'Q123',name:'Fixture museum',labels:{en:'Fixture museum'},descriptions:{en:'Public fixture'},categories:['museum'],source:'https://www.wikidata.org/wiki/Q123',status:'provisional'}]})};return {ok:true,json:async()=>({ok:true,status:'missing',demandEnabled:true,workingCards:[]})};};
 try{
  const host=new El('div'),stay={place:'Fixture Town',countryCode:'GB'},saved=[];
  assert.equal(engine.mountWorkingAttractions(host,{stay,lang:'en',onChange:x=>saved.push(x)}),true);
  await tick();const input=all(host).find(x=>x.tag==='input'),search=all(host).find(x=>x.tag==='button'&&x.textContent==='Search public sources'),manual=all(host).find(x=>x.tag==='button'&&x!==search);
  assert.ok(search);assert.equal(calls.filter(x=>x.url.includes('research=1')).length,0);
  assert.equal(all(host).find(x=>x.children.includes(search)).hidden,false);
  input.value='Private fixture note';manual.onclick();assert.equal(saved[0].names[0],'Private fixture note');assert.equal(calls.filter(x=>x.url.includes('research=1')).length,0);
  input.value='Fixture museum';await search.onclick();const request=calls.find(x=>x.url.includes('research=1'));assert.deepEqual(JSON.parse(request.init.body),{publicSearch:true,place:'Fixture museum'});
  assert.equal(request.url.includes('Fixture%20museum'),false);assert.equal(all(host).some(x=>x.textContent==='Fixture museum'),true);
  const count=calls.length;assert.equal(engine.mountWorkingAttractions(new El('div'),{stay:{...stay,transitOnly:true},lang:'en'}),false);assert.equal(calls.length,count);
 }finally{global.fetch=originalFetch;global.document=originalDoc;}
});
test('disabled server keeps public search hidden without affecting manual option',async()=>{
 const originalFetch=global.fetch,originalDoc=global.document;global.document={createElement:t=>new El(t)};
 global.fetch=async()=>({ok:true,json:async()=>({demandEnabled:false})});
 try{const host=new El('div'),saved=[];engine.mountWorkingAttractions(host,{stay:{place:'Other Fixture Town',countryCode:'GB'},lang:'en',onChange:x=>saved.push(x)});await tick();const buttons=all(host).filter(x=>x.tag==='button');const search=buttons.find(x=>x.textContent==='Search public sources');assert.equal(all(host).find(x=>x.children.includes(search)).hidden,true);const input=all(host).find(x=>x.tag==='input');input.value='Manual place';buttons.find(x=>x!==search).onclick();assert.deepEqual(saved[0].names,['Manual place']);}finally{global.fetch=originalFetch;global.document=originalDoc;}
});

test('sync network failure, malformed JSON and missing catalog never block manual itinerary preferences',async()=>{
 const originalFetch=global.fetch,originalDoc=global.document;global.document={createElement:t=>new El(t),createTextNode:t=>t};
 try{
  for(const [index,fetcher] of [()=>{throw Error('offline');},async()=>({ok:true,json(){throw Error('corrupt');}}),async()=>({ok:false}),async()=>({ok:true,json:async()=>null})].entries()){
   global.fetch=fetcher;
   const stay={place:'Failure town '+index,countryCode:'GB'},host=new El('div');
   assert.equal(engine.mountWorkingAttractions(host,{stay,lang:'en',onChange:x=>{stay.workingAttractions=x;}}),true);
   const input=all(host).find(x=>x.tag==='input'),manual=all(host).find(x=>x.tag==='button'&&x.textContent!=='Search public sources');
   input.value='My manual stop';manual.onclick();await tick();
   assert.deepEqual(engine.routePreferenceSeed([stay],stay.place),{mustDo:'My manual stop'});
   assert.equal(manual.disabled,false);
  }
 }finally{global.fetch=originalFetch;global.document=originalDoc;}
});
test('a city payload marked review cannot be registered as published, only provisional identity is usable',async()=>{
 const originalFetch=global.fetch,originalDoc=global.document;global.document={createElement:t=>new El(t),createTextNode:t=>t};
 const stay={place:'Fixture review-only city',countryCode:'GB'},host=new El('div');
 const city=structuredClone(engine.getCity('Barcelona','ES'));city.id='GB-fixture-review-only-city';city.countryCode='GB';city.aliases=[stay.place];
 const candidate={id:'Q1234',name:'Partial museum',source:'https://www.wikidata.org/wiki/Q1234',status:'provisional',labels:{en:'Partial museum'},hours:'09:00',photo:'unapproved'};
 global.fetch=async()=>({ok:true,json:async()=>({ok:true,status:'review',city,workingCards:[candidate,{...candidate,id:'Q5',source:'https://www.wikidata.org/wiki/Q5',name:'Wrong status',status:'published'}],demandEnabled:false})});
 try{
  engine.mountWorkingAttractions(host,{stay,lang:'en',onChange:x=>{stay.workingAttractions=x;}});await tick();
  assert.equal(engine.getCity(stay.place,'GB'),null);assert.ok(all(host).some(x=>x.textContent==='Partial museum'));assert.ok(!all(host).some(x=>x.textContent==='Wrong status'));assert.ok(!all(host).some(x=>x.textContent==='09:00'));
  const partial=all(host).find(x=>x.children.some(y=>y.textContent==='Partial museum'));partial.children.find(x=>x.tag==='button').onclick();
  assert.deepEqual(engine.routePreferenceSeed([stay],stay.place),{mustDo:'Partial museum'});
 }finally{global.fetch=originalFetch;global.document=originalDoc;}
});
test('manual stop remains editable and enters generator preferences while explicit research is unresolved',async()=>{
 const originalFetch=global.fetch,originalDoc=global.document;global.document={createElement:t=>new El(t),createTextNode:t=>t};
 let release;const slow=new Promise(resolve=>{release=resolve;});
 global.fetch=async(url)=>url.includes('research=1')?slow:{ok:true,json:async()=>({ok:true,status:'missing',demandEnabled:true})};
 const stay={place:'Fixture pending town',countryCode:'GB'},host=new El('div');
 try{
  engine.mountWorkingAttractions(host,{stay,lang:'en',onChange:x=>{stay.workingAttractions=x;}});await tick();
  const search=all(host).find(x=>x.tag==='button'&&x.textContent==='Search public sources'),manual=all(host).find(x=>x.tag==='button'&&x!==search),input=all(host).find(x=>x.tag==='input');
  input.value='Museum search';const pending=search.onclick();assert.equal(search.disabled,true);
  input.value='My independent stop';manual.onclick();assert.deepEqual(engine.routePreferenceSeed([stay],stay.place),{mustDo:'My independent stop'});
  release({ok:true,json:async()=>({ok:false,status:'budget_wait',workingCards:[]})});await pending;
  assert.equal(search.disabled,false);assert.deepEqual(engine.routePreferenceSeed([stay],stay.place),{mustDo:'My independent stop'});
 }finally{global.fetch=originalFetch;global.document=originalDoc;}
});

test('deadline releases optional lookup even when transport ignores abort',async()=>{
 const originalFetch=global.fetch,originalDoc=global.document,originalTimer=global.setTimeout;
 global.document={createElement:t=>new El(t),createTextNode:t=>t};
 const signals=[];global.fetch=(_url,opt)=>{signals.push(opt.signal);return new Promise(()=>{});};
 global.setTimeout=(fn,ms,...args)=>originalTimer(fn,Math.min(ms,5),...args);
 try{
  const stay={place:'Fixture timeout town',countryCode:'GB'},host=new El('div');
  assert.equal(engine.mountWorkingAttractions(host,{stay,lang:'en',onChange:x=>{stay.workingAttractions=x;}}),true);
  await new Promise(resolve=>originalTimer(resolve,20));
  assert.ok(signals.length>=2&&signals.every(s=>s.aborted));
  const buttons=all(host).filter(x=>x.tag==='button'),search=buttons.find(x=>x.textContent==='Search public sources'),manual=buttons.find(x=>x!==search),input=all(host).find(x=>x.tag==='input');
  assert.equal(all(host).find(x=>x.children.includes(search)).hidden,true);
  input.value='Stop after timeout';manual.onclick();assert.deepEqual(engine.routePreferenceSeed([stay],stay.place),{mustDo:'Stop after timeout'});
 }finally{global.fetch=originalFetch;global.document=originalDoc;global.setTimeout=originalTimer;}
});
