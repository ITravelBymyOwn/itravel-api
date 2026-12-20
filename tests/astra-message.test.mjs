import test from 'node:test';
import assert from 'node:assert/strict';
import {composeMessage,validateMessage,messageLocales,bestContact,messageValue} from '../api/_lib/astra-message-rules.mjs';
import {astraMessages,messageInput} from '../api/_lib/astra-message-store.mjs';
const plan='12345678-1234-1234-1234-123456789012',source='https://travel.example.org/',contact={kind:'contact_form',url:'https://travel.example.org/contact'};
const sample={es:['Sus guías ayudan a organizar viajes por libre.','Podríamos explorar un itinerario adaptable junto a sus rutas.'],en:['Your guides help readers plan independent trips.','We could explore an adaptable itinerary alongside your routes.'],de:['Ihre Reiseführer helfen bei der individuellen Reiseplanung.','Wir könnten ergänzend eine anpassbare Route anbieten.'],fr:['Vos guides aident à organiser des voyages indépendants.','Nous pourrions explorer un itinéraire adaptable en complément de vos circuits.'],'pt-BR':['Seus guias ajudam a planejar viagens independentes.','Poderíamos explorar um roteiro adaptável que complemente suas rotas.'],it:['Le vostre guide aiutano a organizzare viaggi indipendenti.','Potremmo esplorare un itinerario adattabile da affiancare ai vostri percorsi.']};
for(const locale of messageLocales)test('localized subject and message '+locale,()=>{
 const [observation,idea]=sample[locale],d=composeMessage(locale,{observation,idea});
 assert.ok(d.subject.includes('ITBMO'));assert.ok(d.body.includes(observation));assert.ok(d.body.includes(idea));assert.ok(d.body.includes('I Travel By My Own'));assert.equal(d.body.split('\n\n').length,6);
});
test('rejects unsupported locales, numbers, links, email, newline and terms',()=>{
 assert.equal(composeMessage('nl',{observation:sample.es[0],idea:sample.es[1]}),null);
 for(const idea of ['Ofrecemos una comisión del treinta por ciento.','Visita https://evil.test/contact','Escribe a name@example.com','Te ofrecemos 20 por venta','Primera línea\nSegunda'])assert.equal(validateMessage({observation:sample.es[0],idea}),null);
});
test('uses strongest cited channel; no invalid external contact input',()=>{
 assert.equal(bestContact([contact,{kind:'partnership',url:'https://travel.example.org/work'}]).kind,'partnership');
 assert.deepEqual(messageInput({plan_id:plan,index:0,locale:'de',contact_url:'https://other.test'},'astra_message_create'),{plan_id:plan,index:0,locale:'de'});
 assert.throws(()=>messageInput({plan_id:plan,index:20,locale:'de'},'astra_message_create'));
});
const triage=async()=>({status:'ok',ready:true,current:true,candidates:[{source_url:source,name:'not provided to AI',evidence_items:[{evidence:'Publica rutas por libre.'}],triage:{suggestion:'Explorar un itinerario adaptable.'}}]});
const contacts=async()=>({status:'ok',ready:true,current:true,candidates:[{index:0,source_url:source,state:'complete',results:[contact]}]});
const params={plan_id:plan,index:0,locale:'es'};
test('cached state, no AI to read',async()=>{
 const db=async()=>[{candidate_index:0,source_url:source,locale:'es',state:'complete'}];
 const r=await astraMessages('actor','astra_messages_read',params,{db,ai:()=>assert.fail(),triage,contacts});assert.equal(r.candidates[0].drafts.length,1);assert.equal(r.candidates[0].eligible,true);assert.equal(r.candidates[0].opportunity,undefined);
});
test('AI cannot invent contact details; receives only public evidence and editorial idea',async()=>{
 const db=async(path,init)=>!init?[]:path.startsWith('/rpc')?(assert.equal(JSON.parse(init.body).p_contact_url,contact.url),{status:'claimed'}):(assert.equal(JSON.parse(init.body).state,'complete'),[{state:'complete'}]);
 const ai=async(actor,action,data)=>{assert.deepEqual(data,{purpose:'campaign_message',locale:'es',evidence:['Publica rutas por libre.'],idea:'Explorar un itinerario adaptable.'});return {status:'ok',suggestion:{observation:sample.es[0],idea:sample.es[1]}};};
 assert.equal((await astraMessages('actor','astra_message_create',params,{db,ai,triage,contacts})).state,'complete');
});
test('no contact or duplicate claim blocks AI',async()=>{
 let opts={db:async(path)=>path.startsWith('/rpc')?{status:'already_processed'}:[],ai:()=>assert.fail(),triage,contacts};
 assert.equal((await astraMessages('actor','astra_message_create',params,opts)).status,'already_processed');
 opts={...opts,contacts:async()=>({status:'ok',ready:true,current:true,candidates:[{index:0,source_url:source,state:'pending',results:[]}]})};
 assert.equal((await astraMessages('actor','astra_message_create',params,opts)).status,'campaign_conflict');
});
test('provider error cannot be retried automatically; budget limit blocks',async()=>{
 for(const [status,state] of [['provider_error','uncertain'],['limit','blocked']]){
 const db=async(path,init)=>!init?[]:path.startsWith('/rpc')?{status:'claimed'}:[{state:JSON.parse(init.body).state}];
 const r=await astraMessages('actor','astra_message_create',params,{db,ai:async()=>({status}),triage,contacts});assert.equal(r.state,state);
 }
});
test('neutral localized CTAs and consistent US English',()=>{
 const es=composeMessage('es',{observation:sample.es[0],idea:sample.es[1]});
 const en=composeMessage('en',{observation:sample.en[0],idea:sample.en[1]});
 const de=composeMessage('de',{observation:sample.de[0],idea:sample.de[1]});
 assert.match(es.body,/¿Le interesaría conocer/);assert.match(en.body,/personalized itinerary/);assert.match(de.body,/Hätten Sie Interesse/);
});

const assertions={
 es:[/itinerario personalizado/,/reservas/,/horarios y traslados/,/sin suscripción/,/no recibir más mensajes/],
 en:[/personalized itinerary/,/bookings/,/schedules, and transfers/,/no subscription/,/not to receive further messages/],
 de:[/persönlichen Reiseplan/,/Buchungen/,/Zeiten und Transfers/,/kein Abo/,/keine weiteren Nachrichten/],
 fr:[/itinéraire personnalisé/,/réservations/,/horaires et déplacements/,/sans abonnement/,/ne souhaitez plus recevoir/],
 'pt-BR':[/roteiro personalizado/,/reservas/,/horários e deslocamentos/,/sem assinatura/,/não receber outras mensagens/],
 it:[/itinerario personalizzato/,/prenotazioni/,/orari e spostamenti/,/senza abbonamento/,/non ricevere altri messaggi/]
};
for(const locale of messageLocales)test('commercial value proposition and opt-out remain localized '+locale,()=>{
 const [observation,idea]=sample[locale], v=messageValue(locale), d=composeMessage(locale,{observation,idea});
 for(const rx of assertions[locale])assert.match(d.body,rx);
 assert.match(d.body,/Info Chat/);assert.ok(d.body.includes(v.intro));assert.ok(d.body.includes(v.cta));assert.ok(!d.body.includes(v.oldIntro));
 assert.equal(d.body.match(/https:\/\/www\.itravelbymyown\.com/g).length,1);
 assert.ok(d.body.length<1500);assert.ok(d.body.split('\n\n')[3]===idea);
 const longest=composeMessage(locale,{observation:'a'.repeat(260),idea:'b'.repeat(260)});assert.ok(longest.body.length<=2000);
});
test('value proposition accepts only supported locale keys',()=>{for(const x of ['nl','__proto__','constructor',null,undefined])assert.equal(messageValue(x),null);});

const passPhrase={es:/itinerario gratuito por semana/,en:/one free itinerary per week/,de:/kostenlosen Reiseplan pro Woche/,fr:/itinéraire gratuit par semaine/,'pt-BR':/roteiro gratuito por semana/,it:/itinerario gratuito a settimana/};
for(const language of messageLocales)test('conditional demonstration pass is localized '+language,()=>{
 const [observation,idea]=sample[language];
 assert.match(composeMessage(language,{observation,idea}).body,passPhrase[language]);
});
