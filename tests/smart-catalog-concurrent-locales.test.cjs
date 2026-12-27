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
const langs=['es','en','de','fr','pt-BR','it'];
const add=['Agregar al recorrido','Add to route','Zur Route hinzufügen','Ajouter au parcours','Adicionar ao roteiro','Aggiungi al percorso'];
const search=['Buscar en fuentes públicas','Search public sources','Öffentliche Quellen durchsuchen','Rechercher dans les sources publiques','Pesquisar fontes públicas','Cerca nelle fonti pubbliche'];
const unknown=['No hay coincidencias verificables','No verifiable matches','keine überprüfbaren Treffer','Aucune correspondance vérifiable','Não há resultados verificáveis','nessuna corrispondenza verificabile'];
const reply=x=>({ok:true,json:async()=>x});
test('six concurrent locale flows continue editing while optional catalog research is delayed, fails or hits quota',async()=>{
 const originalFetch=global.fetch,originalDoc=global.document;
 global.document={createElement:t=>new El(t),createTextNode:t=>t};
 const inflight=[],calls=[];global.fetch=async(url,opt={})=>{
   const u=new URL(url,'https://fixture.invalid');calls.push({u,opt});
   if(u.searchParams.get('research')==='1')return new Promise(resolve=>inflight.push({resolve,body:JSON.parse(opt.body),city:u.searchParams.get('q'),country:u.searchParams.get('countryCode')}));
   return reply({ok:true,status:'missing',demandEnabled:true});
 };
 try{
  const fixtures=langs.map((lang,i)=>({lang,i,stay:{place:'Concurrent fixture '+Math.floor(i/2),countryCode:i%2?'CA':'GB'},host:new El('div')}));
  for(const f of fixtures)assert.equal(engine.mountWorkingAttractions(f.host,{stay:f.stay,lang:f.lang,onChange:x=>{f.stay.workingAttractions=x;}}),true);
  await tick();
  const jobs=fixtures.map(f=>{
    const nodes=all(f.host),manual=nodes.find(x=>x.tag==='button'&&x.textContent===add[f.i]),research=nodes.find(x=>x.tag==='button'&&x.textContent===search[f.i]),input=nodes.find(x=>x.tag==='input');
    assert.ok(manual&&research);assert.equal(nodes.find(x=>x.children.includes(research)).hidden,false);
    input.value='Public fixture '+f.i;const pending=research.onclick();
    input.value='My manual stop '+f.i;manual.onclick();
    assert.deepEqual(engine.routePreferenceSeed([f.stay],f.stay.place),{mustDo:'My manual stop '+f.i});
    assert.equal(manual.disabled,false);return {pending,research};
  });
  await tick();assert.equal(inflight.length,6);
  assert.deepEqual(inflight.map(x=>Object.keys(x.body).sort()),Array(6).fill(['place','publicSearch']));
  for(const [i,x] of inflight.entries()){
    if(i===2)x.resolve(reply({ok:false,status:'budget_wait',workingCards:[]}));
    else if(i===3)x.resolve({ok:false});
    else if(i===4)x.resolve({ok:true,json:async()=>{throw Error('invalid JSON');}});
    else x.resolve(reply({ok:false,status:'unavailable',workingCards:[]}));
  }
  await Promise.all(jobs.map(x=>x.pending));
  for(const f of fixtures){assert.equal(jobs[f.i].research.disabled,false);assert.ok(all(f.host).some(x=>String(x.textContent).includes(unknown[f.i])));assert.deepEqual(engine.routePreferenceSeed([f.stay],f.stay.place),{mustDo:'My manual stop '+f.i});}
  // Homonymous cities cannot merge preferences, even with concurrent pending work.
  for(let i=0;i<6;i+=2)assert.deepEqual(engine.routePreferenceSeed([fixtures[i].stay,fixtures[i+1].stay],fixtures[i].stay.place),{});
  const count=calls.length;assert.equal(engine.mountWorkingAttractions(new El('div'),{stay:{...fixtures[0].stay,transitOnly:true},lang:'es'}),false);assert.equal(calls.length,count);
 }finally{for(const x of inflight)x.resolve(reply({ok:false,status:'unavailable'}));global.fetch=originalFetch;global.document=originalDoc;}
});
test('a late response does not write into a destination changed by the traveler',async()=>{
 const originalFetch=global.fetch,originalDoc=global.document;global.document={createElement:t=>new El(t),createTextNode:t=>t};
 let release;global.fetch=async(url)=>url.includes('research=1')?new Promise(r=>{release=r;}):reply({ok:true,status:'missing',demandEnabled:true});
 const stay={place:'Old fixture city',countryCode:'GB'},host=new El('div'),changes=[];
 try{
  engine.mountWorkingAttractions(host,{stay,lang:'en',onChange:x=>changes.push(x)});await tick();
  const nodes=all(host),input=nodes.find(x=>x.tag==='input'),research=nodes.find(x=>x.tag==='button'&&x.textContent===search[1]);
  input.value='Old fixture';const pending=research.onclick();await tick();stay.place='New fixture city';
  release(reply({ok:true,status:'research_ready',workingCards:[{id:'Q111',name:'Old candidate',source:'https://www.wikidata.org/wiki/Q111',status:'provisional'}]}));await pending;
  assert.equal(changes.length,0);assert.ok(!all(host).some(x=>x.textContent==='Old candidate'));
  assert.deepEqual(engine.routePreferenceSeed([stay],stay.place),{});
 }finally{global.fetch=originalFetch;global.document=originalDoc;}
});
