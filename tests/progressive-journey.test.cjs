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
