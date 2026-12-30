const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const engine=require('../public/assets/js/itbmo-smart-journey.js');
const city=engine.getCity('Barcelona','ES');
const stay={id:'barcelona-1',place:'Barcelona',countryCode:'ES',startDate:'2027-01-11',days:4,dayTrips:[]};
const base={...stay,routePreferences:engine.lodgingDraftUpdate(stay,'address','Carrer Example, 11')};
const defaults=()=>({saved:false,lodgingChoice:'',lodgingText:'',arrivalTransport:'recommend',localTransport:'recommend',pace:'balanced',interests:[],mustDo:'',avoid:'',reservations:'',notes:''});
test('lodging must be decided before continuation; transit has no lodging requirement',()=>{
  assert.equal(engine.progressiveStayReady(stay),false);
  assert.equal(engine.progressiveStayReady({...stay,transitOnly:true}),true);
  assert.equal(engine.progressiveStayReady({...stay,purpose:'short_visit'}),true);
  assert.equal(engine.progressiveStayReady({...stay,purpose:'short_visit',discoveryExcursions:{a:{interested:true}}}),false);
  assert.equal(engine.progressiveStayReady(base),true);
  assert.equal(engine.progressiveStayReady({...base,discoveryExcursions:{montserrat:{interested:true}}}),false);
  assert.equal(engine.progressiveStayReady({...stay,routePreferences:engine.lodgingDraftUpdate(stay,'recommend')}),true);
});
test('prepayment route selections become saved generator preferences without a second capture',()=>{
  const b={...base,transportMode:'train',departureDate:'2027-01-11',transportBooking:'Train 123; station A to station B',
    smartJourney:{cityId:city.id,attractionIds:['sagrada']},routePreferences:{...base.routePreferences,lodgingScope:'stay',localTransport:'public',pace:'relaxed',planningMode:'delegate',mustDo:'My extra place',avoid:'Long walks',reservations:'Museum 12:00',notes:'Quiet places'},
    dayTrips:[{place:'Montserrat',day:2,contractedTour:{details:'Operator; hotel pickup',start:'09:00',end:'16:00'}}]};
  const story={progressiveJourney:{},stays:[b,{place:'Panama City',transitOnly:true}]};
  const before=JSON.stringify(story);
  const p=engine.progressivePreferencePayload(story,[{key:'barcelona',name:'Barcelona',routeArrivalTransport:'train'}],defaults).barcelona;
  assert.equal(p.saved,true);assert.equal(p.lodgingText,'Carrer Example, 11');assert.equal(p.localTransport,'public');assert.equal(p.pace,'relaxed');assert.equal(p.arrivalTransport,'train');
  assert.match(p.mustDo,/Sagrada Fam[ií]lia/i);assert.match(p.mustDo,/My extra place/);assert.match(p.reservations,/Train 123/);assert.match(p.reservations,/2027-01-12.*09:00–16:00.*Operator/);assert.match(p.notes,/Quiet places/);assert.match(p.notes,/fill remaining sightseeing/);assert.equal(p.avoid,'Long walks');assert.equal(JSON.stringify(story),before);
});
test('return stopover with an independent lodging base and repeated-city housing stays separate',()=>{
  const second={...stay,id:'barcelona-2',startDate:'2027-01-25',routePreferences:{...engine.lodgingDraftUpdate(stay,'hotel','Other hotel'),lodgingScope:'stay'}};
  const first={...base,routePreferences:{...base.routePreferences,lodgingScope:'stay'}};
  const panama={id:'panama',place:'Panama City',countryCode:'PA',startDate:'2027-01-26',days:1,transitOnly:true};
  const result=engine.progressivePreferencePayload({progressiveJourney:{},stays:[first,second,panama]},[{key:'barcelona',name:'Barcelona'}],defaults);
  assert.equal(result.barcelona.lodgingChoice,'recommend');
  assert.equal(engine.confirmedStayLodging(first).lodgingText,'Carrer Example, 11');
  assert.equal(engine.confirmedStayLodging(second).lodgingText,'Other hotel');
  assert.equal(engine.progressivePreferencePayload({progressiveJourney:{},stays:[first,{...second,routePreferences:{...second.routePreferences,pace:'intense'}}]},[{key:'barcelona',name:'Barcelona'}],defaults),null);
});
test('translation coverage and no unsupported changes to legacy mode',()=>{
  for(const key of Object.keys(engine.progressiveCopy))for(const lang of engine.LANGS)assert.ok(engine.progressiveCopy[key][lang]);
  const source=fs.readFileSync(path.join(__dirname,'../public/planner.js'),'utf8');
  assert.match(source,/get\('smartjourney'\)==='2'/);
  assert.match(source,/if\(!progressiveEnabled\)st\.transportMode=''/);
  assert.match(source,/ITBMO_SELECTED_TRANSPORT_MODE_CONFLICT/);
  assert.match(source,/ITBMO_SELECTED_EXCURSION_MODE_CONFLICT/);
  assert.match(source,/Agregar una escala o stopover antes del regreso/);
  assert.match(source,/Do not infer physical ability or fatigue from gender/);
});
test('a same-day morning and afternoon stay compiles into separate physical windows on one itinerary date',()=>{
 const vm=require('node:vm');const window={ITBMOSmartJourney:engine};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public/travel-model-v2.js'),'utf8'),{window});
 const a={id:'a',place:'Barcelona',countryCode:'ES',startDate:'2027-01-11',days:1,perDay:[{start:'09:00',end:'11:00'}],dayTrips:[]};
 const b={id:'b',place:'Madrid',countryCode:'ES',startDate:'2027-01-11',days:1,departureDate:'2027-01-11',departureTime:'13:00',arrivalDate:'2027-01-11',arrivalTime:'16:00',transportMode:'train',timeStatus:'user_fixed',perDay:[{start:'17:00',end:'21:00'}],dayTrips:[]};
 const c=window.ITBMOTravelV2.compileForDestination({city:'Barcelona',days:1},{trip_story:{progressiveJourney:{},stays:[a,b]}});
 assert.equal(c.day_contexts.length,1);const d=c.day_contexts[0],windows=d.location_windows.filter(w=>w.type==='plannable');
 assert.equal(windows.length,2);assert.equal(windows[0].ownerStayId,'a');assert.equal(windows[0].start,'09:00');assert.equal(windows[0].end,'11:00');
 assert.equal(windows[1].ownerStayId,'b');assert.equal(windows[1].start,'17:00');assert.equal(windows[1].end,'21:00');assert.equal(d.fixed_transfers.length,1);assert.equal(d.overnight_base,'Madrid');
});
test('inserting an intermediate flight stop preserves destination identity, preferences and unrelated edges',()=>{
 const vm=require('node:vm');const source=fs.readFileSync(path.join(__dirname,'../public/planner.js'),'utf8');
 const start=source.indexOf('function _tripStoryInsertFlightStopover_('),end=source.indexOf('function _tripStoryMoveStay_(',start);
 const insert=vm.runInNewContext(source.slice(start,end)+';_tripStoryInsertFlightStopover_',{
  _tripStoryEnsureStay_:x=>({id:'stop',...x}),_tripStoryResetInboundMovement_:x=>{x.transportMode='';x.routeResolution=null;delete x.transportBooking;}
 });
 const a={id:'a',place:'Barcelona',startDate:'2027-01-11'},b={id:'b',place:'Rome',startDate:'2027-01-11',transportMode:'plane',departureTime:'13:00',arrivalTime:'17:00',routePreferences:{lodgingText:'Hotel B'},dayTrips:[{id:'tour'}],_itbmo_user_departure_time:'13:00'},c={id:'c',place:'Paris',transportMode:'train',departureTime:'15:00'};
 const story={stays:[a,b,c],ended:true};
 insert(story,1);assert.equal(story.stays.length,4);assert.equal(story.stays[1].flightStopover,true);assert.equal(story.stays[2],b);assert.equal(b.routePreferences.lodgingText,'Hotel B');assert.equal(b.dayTrips[0].id,'tour');assert.equal(b.departureTime,'');assert.equal(b._itbmo_user_departure_time,undefined);assert.equal(c.departureTime,'15:00');assert.equal(story.ended,false);
});
