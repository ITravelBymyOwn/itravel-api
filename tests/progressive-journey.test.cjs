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

function overnightHarness(stays){
 const vm=require('node:vm');const window={ITBMOSmartJourney:engine};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public/travel-model-v2.js'),'utf8'),{window});
 const story={progressiveJourney:{},stays}; const model={trip_story:story};
 const route=window.ITBMOTravelV2.compileForDestination({city:stays[0].place,days:2},model);
 const source=fs.readFileSync(path.join(__dirname,'../public/planner.js'),'utf8');
 const start=source.indexOf('function _v3CanonicalUserFixedTransfers_('),end=source.indexOf('function _minutesToHuman_(',start);
 const minutes=v=>typeof v==='string'&&/^\d\d:\d\d$/.test(v)?Number(v.slice(0,2))*60+Number(v.slice(3)):null;
 const globals={_currentTravelModelV2_:()=>model,_routeV2ContextForCity_:()=>route,_routeV2PlacePreference_:()=>null,_normalizeLodgingInput_:()=>({normalized:null}),
  parseDMY:v=>new Date(v+'T00:00:00Z'),parsePlannerDate:v=>new Date(v+'T00:00:00Z'),_v285EffectiveStoryDayTrips_:()=>[],
  getLang:()=>'es',plannerState:{itineraryLang:'es'},qs:()=>null,_calendarDatesForStay_:()=>[],_hhmmToMinutes_:minutes,_arePoiAliases_:(a,b)=>a===b,
  _minutesToHHMM_:v=>String(Math.floor(v/60)).padStart(2,'0')+':'+String(v%60).padStart(2,'0'),console:{warn(){},info(){}},ITBMOSmartJourney:engine,
  window:{},_plannerOutputLang_:()=>'es',_fixedTransferActivityLabel_:(a,b)=>a+' → '+b,_dedupeRows_:x=>x,_v114LogicalRowCompare_:(a,b)=>a.day-b.day||a.start.localeCompare(b.start),_isPureTransportRow_:r=>r.kind==='transport',
  _v266CanonicalTransport_:x=>x
 };
 const compact=vm.runInNewContext(source.slice(start,end)+';_v3CompactContract_',globals);
 return {route,contract:compact(stays[0].place,{days:route.day_contexts.length},[],stays[0].startDate,'',''),source,globals,vm};
}
const nightA={id:'a',place:'Barcelona',countryCode:'ES',startDate:'2027-01-11',days:1,perDay:[{start:'09:00',end:'16:00'}],dayTrips:[]};
const nightB={id:'b',place:'Panama City',countryCode:'PA',startDate:'2027-01-12',days:1,departureDate:'2027-01-11',departureTime:'21:00',arrivalDate:'2027-01-12',arrivalTime:'08:00',timeStatus:'user_fixed',transportMode:'plane',perDay:[{start:'11:00',end:'20:00'}],dayTrips:[]};

test('overnight main movement owns one departure event, protects origin morning and starts destination on actual arrival date',()=>{
 const {route,contract}=overnightHarness([nightA,nightB]);
 const [first,second]=route.day_contexts;
 assert.equal(first.overnight_in_transit,true);assert.equal(first.overnight_base,null);
 assert.equal(first.location_windows.filter(w=>w.type==='plannable').length,1);
 assert.equal(first.location_windows[0].ownerStayId,'a');assert.equal(first.location_windows[0].end,'16:00');
 assert.equal(first.fixed_transfers.length,1);assert.equal(first.fixed_transfers[0].arrival_date,'2027-01-12');
 assert.equal(second.fixed_transfers.length,0);assert.equal(second.overnight_base,'Panama City');assert.equal(second.location_windows[0].start,'11:00');
 assert.equal(second.location_windows[0].ownerStayId,'b');
 assert.equal(contract.route_days[0].overnight_base,null);assert.equal(contract.route_days[0].fixed_transfers.length,1);
 assert.equal(contract.route_days[0].fixed_transfers[0].crosses_midnight,true);assert.equal(contract.movement_ledger[0].arrival_date,'2027-01-12');
 assert.equal(contract.route_days[1].overnight_arrival.ready_time,'08:00');
 assert.equal(contract.route_days[1].location_windows[0].ownerStayId,'b');
});

test('overnight arrival followed by a same-day flight connection never exposes tourism at a transit-only stop',()=>{
 const b={...nightB,transitOnly:true,perDay:[]};
 const c={id:'c',place:'San José',countryCode:'CR',startDate:'2027-01-12',days:1,departureDate:'2027-01-12',departureTime:'13:00',arrivalDate:'2027-01-12',arrivalTime:'16:00',transportMode:'plane',timeStatus:'user_fixed',perDay:[{start:'17:00',end:'21:00'}],dayTrips:[]};
 const {route,contract}=overnightHarness([nightA,b,c]);const day=route.day_contexts[1];
 assert.equal(day.fixed_transfers.length,1);assert.equal(day.overnight_base,'San José');
 assert.equal(day.location_windows.filter(w=>w.type==='plannable').length,1);
 assert.equal(day.location_windows.at(-1).ownerStayId,'c');assert.equal(day.location_windows.at(-1).start,'17:00');
 assert.equal(contract.route_days[1].terminal_arrival_only,false);assert.equal(contract.route_days[1].overnight_base,'San José');
});

test('an intermediate calendar date wholly in transit cannot acquire a fabricated sightseeing or lodging window',()=>{
 const b={...nightB,arrivalDate:'2027-01-13',startDate:'2027-01-13'};
 const {route,contract}=overnightHarness([nightA,b]);
 assert.equal(route.day_contexts.length,3);assert.equal(route.day_contexts[1].overnight_in_transit,true);
 assert.equal(route.day_contexts[1].overnight_base,null);assert.equal(route.day_contexts[1].location_windows.length,0);
 assert.equal(contract.route_days[1].overnight_base,null);assert.equal(contract.route_days[2].overnight_arrival.ready_time,'08:00');
});

test('fixed overnight movement does not re-anchor prior morning or infer duration from local clocks',()=>{
 const {contract,source,vm,globals}=overnightHarness([nightA,nightB]);
 const start=source.indexOf('function _minutesToHuman_('),end=source.indexOf('function _v3SyntheticMaster_(',start);
 const enforce=vm.runInNewContext(source.slice(start,end)+';_v3EnforceHardRouteFacts_',globals);
 const rows=enforce([
  {day:1,start:'09:00',end:'10:00',from:'Barcelona',to:'Barcelona',activity:'Morning',kind:'activity'},
  {day:1,start:'21:30',end:'22:30',from:'Barcelona',to:'Barcelona',activity:'False night',kind:'activity'},
  {day:2,start:'06:00',end:'07:00',from:'Panama City',to:'Panama City',activity:'Premature tourism',kind:'activity'},
  {day:2,start:'07:00',end:'07:30',from:'Panama City',to:'Hotel Example',activity:'Premature taxi',kind:'transport'}
 ],contract);
 assert.equal(rows.length,2);assert.equal(rows[0].from,'Barcelona');
 const transfer=rows[1];assert.equal(transfer.day,1);assert.equal(transfer.end,'08:00');assert.equal(transfer.commerce_context.arrival_date,'2027-01-12');
 assert.equal(transfer.commerce_context.departure_date,'2027-01-11');assert.equal(transfer.commerce_context.crosses_midnight,true);
 assert.equal(transfer.transport,'Avión');assert.match(transfer.notes,/2027-01-12/);
 const durationStart=source.indexOf('function _v3FitDurationToInterval_('),durationEnd=source.indexOf('// V275',durationStart);
 const fit=vm.runInNewContext(source.slice(durationStart,durationEnd)+';_v3FitDurationToInterval_',globals);
 assert.equal(fit(transfer).transport,'Avión');
 const offsetStart=source.indexOf('function _v117DayOffset_('),offsetEnd=source.indexOf('function _v117VisibleClock_(',offsetStart);
 const offset=vm.runInNewContext(source.slice(offsetStart,offsetEnd)+';_v117DayOffset_',globals);
 assert.equal(offset(transfer,'end'),1);assert.equal(offset(transfer,'start'),0);
});

test('same-day terminal destination remains plannable and ownership survives the compact generation contract',()=>{
 const b={...nightB,place:'Madrid',countryCode:'ES',startDate:'2027-01-11',arrivalDate:'2027-01-11',departureTime:'13:00',arrivalTime:'16:00',transportMode:'train',perDay:[{start:'17:00',end:'21:00'}]};
 const {contract}=overnightHarness([nightA,b]);const day=contract.route_days[0];
 assert.equal(day.terminal_arrival_only,false);assert.equal(day.overnight_base,'Madrid');
 const windows=day.location_windows.filter(w=>w.type==='plannable');
 assert.equal(windows.length,2);assert.equal(windows[0].ownerStayId,'a');assert.equal(windows[1].ownerStayId,'b');
});
test('progressive mode selectors clear inherited disabled accessibility state and open manual fields when chosen',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../public/planner.js'),'utf8');
 assert.equal((source.match(/mode\.disabled=false;mode\.removeAttribute\('aria-disabled'\)/g)||[]).length,2);
 assert.match(source,/mode\.onchange=\(\)=>\{delegate\.checked=!mode\.value;update\(\);showStopover\(\);\}/);
 assert.match(source,/mode\.onchange=\(\)=>\{delegate\.checked=!mode\.value;update\(\);\};delegate\.onchange=update;check\.onchange/);
 assert.match(source,/outboundLabel\.firstChild\.textContent=isBooked\?guidedChoiceText\('Hora de inicio del tour'/);
});
test('transfer summary preserves selected modes when schedules are delegated, in all six languages',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../public/planner.js'),'utf8');
 const start=source.indexOf('function _tripStoryTransferSummary_('),end=source.indexOf('function _tripStoryTransportOptions_(',start);
 const summary=require('node:vm').runInNewContext(source.slice(start,end)+';_tripStoryTransferSummary_');
 const expected={es:'Tren',en:'Train',de:'Zug',fr:'Train',pt:'Comboio/trem',it:'Treno'};
 for(const lang of engine.LANGS){
  const delegated=summary({transportMode:'train',transportStatus:'route_to_resolve'},lang);
  const manual=summary({transportMode:'train',transportStatus:'user_defined',transportBooking:'SECRET'},lang);
  assert.ok(delegated.startsWith(expected[lang]+' · '));assert.ok(manual.startsWith(expected[lang]+' · '));
  assert.notEqual(delegated,manual);assert.match(delegated,/ITBMO/);assert.doesNotMatch(manual,/SECRET/);
  assert.match(summary({},lang),/ITBMO/);assert.equal(summary({transportMode:'train',scheduleDelegated:true},lang,'start'),delegated);
  assert.equal(summary({transportMode:'train',timeStatus:'confirmed'},lang,'return'),manual);
 }
 assert.match(source,/story\.start\.scheduleDelegated=!mode\.value\|\|check\.checked/);
 assert.match(source,/story\.returnTrip\.transportMode=mode\.value;persist\(\);renderStory\(\)/);
});

test('country headings use current UI locale instead of the language in which a stay was saved',()=>{
 const expected={es:'Islandia',en:'Iceland',de:'Island',fr:'Islande',pt:'Islândia',it:'Islanda'};
 for(const lang of engine.LANGS)assert.equal(engine.localizedCountryName('IS',lang,'Iceland'),expected[lang]);
 assert.equal(engine.localizedCountryName('invalid','es','Valor manual'),'Valor manual');
});
test('saved excursions match the exact corridor or same-country name, not unrelated stays',()=>{
 const ice=engine.getCity('Reykjavík','IS'),gold=ice.excursions.find(x=>x.name==='Golden Circle'),corr=ice.excursions.find(x=>x.corridor);
 const simple={id:'a',place:gold.name,day:2,countryCode:'IS'};
 const route={id:'b',place:corr.corridor.routeName,day:3,countryCode:'IS',corridorSelection:{cityId:ice.id,excursionId:corr.id}};
 const s={dayTrips:[simple,route]};
 assert.equal(engine.progressiveSavedExcursion(s,gold,ice),simple);
 assert.equal(engine.progressiveSavedExcursion(s,corr,ice),route);
 assert.equal(engine.progressiveSavedExcursion({dayTrips:[{...simple,countryCode:'FR'}]},gold,ice),null);
 assert.equal(engine.progressiveSavedExcursion({...s,transitOnly:true},gold,ice),null);
});
test('saved booked-tour cards expose date slot and fixed tour hours in six languages without exposing operator details',()=>{
 const labels={es:'Tour contratado',en:'Booked tour',de:'Gebuchte Tour',fr:'Excursion réservée',pt:'Excursão contratada',it:'Tour prenotato'};
 const dt={day:2,contractedTour:{details:'PRIVATE EXAMPLE',start:'09:00',end:'17:00'}};
 for(const lang of engine.LANGS){
  const summary=engine.progressiveExcursionSummary(dt,lang);
  assert.match(summary,/2/);assert.ok(summary.includes(labels[lang]));assert.match(summary,/09:00–17:00/);assert.doesNotMatch(summary,/PRIVATE/);
  assert.ok(!engine.progressiveExcursionSummary({...dt,contractedTour:{...dt.contractedTour,end:'08:00'}},lang).includes(labels[lang]));
 }
 const source=fs.readFileSync(path.join(__dirname,'../public/assets/js/itbmo-smart-journey.js'),'utf8');
 assert.match(source,/if\(savedTrip\)\{c\.dataset\.selected='true';c\.append\(make\('strong',progressiveExcursionSummary\(savedTrip,lang\)/);
 assert.match(source,/mountExcursions\(tours,\{stay,lang,early:true,progressive,/);
});

test('progressive city search and saved city shortcut localize display without mutating canonical country values',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../public/planner.js'),'utf8');
 assert.match(source,/const displayCountry=\(code,fallback\)=>progressiveEnabled\?\(window\.ITBMOSmartJourney\?\.localizedCountryName/);
 assert.match(source,/region\.textContent=displayCountry\(item\.countryCode,/);
 assert.match(source,/existing\.textContent=st\.place\+' · '\+displayCountry\(st\.countryCode,st\.country\)/);
 assert.match(source,/st\.country=c\.label;st\.countryCode=c\.code/);
});
