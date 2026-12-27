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
 const calls=[];global.fetch=async (url,init={})=>{calls.push({url,init});if(url.includes('research=1'))return {ok:true,json:async()=>({ok:true,status:'research_ready',workingCards:[{id:'Q123',name:'Fixture museum',labels:{en:'Fixture museum'},descriptions:{en:'Public fixture'},categories:['museum'],source:'https://www.wikidata.org/wiki/Q123',status:'provisional'}]})};return {ok:true,json:async()=>({demandEnabled:true,workingCards:[]})};};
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
