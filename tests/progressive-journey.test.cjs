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
  const varied=engine.progressivePreferencePayload({progressiveJourney:{},stays:[first,{...second,routePreferences:{...second.routePreferences,pace:'intense',localTransport:'car'}}]},[{key:'barcelona',name:'Barcelona'}],defaults);
  assert.equal(varied.barcelona.saved,true);
  assert.equal(varied.barcelona.pace,'balanced');
  assert.equal(varied.barcelona.localTransport,'recommend');
});
test('translation coverage and no unsupported changes to legacy mode',()=>{
  for(const key of Object.keys(engine.progressiveCopy))for(const lang of engine.LANGS)assert.ok(engine.progressiveCopy[key][lang]);
  const source=fs.readFileSync(path.join(__dirname,'../public/planner.js'),'utf8');
  assert.match(source,/progressiveJourneyEnabled\(journeyMode,story,resumeUI\)/);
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

function overnightHarness(stays,profile={}){
 const vm=require('node:vm');const window={ITBMOSmartJourney:engine};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public/travel-model-v2.js'),'utf8'),{window});
 const story=profile.story||{progressiveJourney:{},stays}; const model={trip_story:story};
 const route=window.ITBMOTravelV2.compileForDestination({city:stays[0].place,days:2},model);
 const source=fs.readFileSync(path.join(__dirname,'../public/planner.js'),'utf8');
 const start=source.indexOf('function _v285EffectiveStoryDayTrips_('),end=source.indexOf('function _minutesToHuman_(',start);
 const minutes=v=>typeof v==='string'&&/^\d\d:\d\d$/.test(v)?Number(v.slice(0,2))*60+Number(v.slice(3)):null;
 const globals={_currentTravelModelV2_:()=>model,_routeV2ContextForCity_:()=>route,_routeV2PlacePreference_:place=>profile.placePreferences?.[place]||null,_normalizeLodgingInput_:()=>({normalized:null}),
  parseDMY:v=>new Date(v+'T00:00:00Z'),parsePlannerDate:v=>new Date(v+'T00:00:00Z'),_v3PhysicalKey_:v=>String(v||'').toLowerCase(),_tripStoryAddDays_:(v,n)=>new Date(Date.parse(v)+n*86400000).toISOString().slice(0,10),_tripStoryStayEnd_:st=>new Date(Date.parse(st.startDate)+(st.days-1)*86400000).toISOString().slice(0,10),
  getLang:()=>'es',plannerState:{itineraryLang:'es',...profile},qs:()=>null,_calendarDatesForStay_:()=>[],_hhmmToMinutes_:minutes,_arePoiAliases_:(a,b)=>a===b,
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
test('progressive mode selectors clear inherited disabled accessibility state and retain independent schedule choice',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../public/planner.js'),'utf8');
 assert.equal((source.match(/mode\.disabled=false;mode\.removeAttribute\('aria-disabled'\)/g)||[]).length,2);
 assert.match(source,/mode\.onchange=\(\)=>\{if\(!mode\.value\)delegate\.checked=true;update\(\);showStopover\(\);\}/);
 assert.match(source,/mode\.onchange=update;delegate\.onchange=update;check\.onchange/);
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

const bookedStay={id:'ice-booked',place:'Reykjavík',countryCode:'IS',startDate:'2027-06-15',days:3,firstDayReadyTime:'09:00',perDay:Array.from({length:3},()=>({start:'08:00',end:'20:00'})),dayTrips:[{id:'booked-gold',day:2,place:'Golden Circle',contractedTour:{details:'QA operator; hotel collection; requires ticket',start:'09:00',end:'17:00'}}]};
test('booked tour validates six-language actionable feedback and rejects invalid day, conflicting hours or changing cities',()=>{
 const dt=bookedStay.dayTrips[0],before=JSON.stringify(bookedStay);
 assert.equal(engine.bookedTourPlan(bookedStay,dt).state,'booked_window');
 assert.equal(engine.bookedTourPlan(bookedStay,dt,{transitionDay:true}).reason,'inter_stay_transition_day');
 const early={...dt,day:1,contractedTour:{...dt.contractedTour,start:'08:00'}};
 assert.equal(engine.bookedTourPlan(bookedStay,early).reason,'day_window_conflict');
 assert.equal(engine.bookedTourPlan(bookedStay,{...dt,day:4}).reason,'invalid_day');
 assert.equal(engine.bookedTourPlan({...bookedStay,purpose:'sleep_only'},dt).reason,'invalid_day');
 assert.equal(engine.bookedTourPlan(bookedStay,{...dt,contractedTour:{...dt.contractedTour,end:'08:00'}}).reason,'invalid_booking');
 for(const l of engine.LANGS) {
  const plan=engine.bookedTourPlan(bookedStay,dt),copy=engine.bookedTourRowCopy(plan,l);
  assert.match(copy.activity,/Golden Circle/);assert.match(copy.notes,/QA operator/);assert.ok(copy.durationLabel);
  assert.ok(engine.bookedTourReviewMessage('day_window_conflict',l));
 }
 assert.equal(JSON.stringify(bookedStay),before);
});
test('real compiler and compact contract reserve one booked activity with no synthetic excursion movements and preserve normal days',()=>{
 const {route,contract,source,vm,globals}=overnightHarness([bookedStay]);
 assert.equal(route.segments.length,0);
 const day=route.day_contexts[1];assert.equal(day.fixed_transfers.length,1);
 assert.equal(day.fixed_transfers[0].direction,'booked_tour');assert.equal(day.location_windows.length,1);
 assert.equal(day.location_windows[0].type,'fixed_transfer');assert.equal(day.overnight_base,'Reykjavík');
 assert.equal(route.day_contexts[0].location_windows[0].type,'plannable');
 assert.equal(route.day_contexts[2].location_windows[0].type,'plannable');
 assert.equal(contract.movement_ledger.length,1);assert.equal(contract.route_days[1].fixed_transfers[0].booked_tour.place,'Golden Circle');
 const start=source.indexOf('function _minutesToHuman_('),end=source.indexOf('function _v3SyntheticMaster_(',start);
 const enforce=vm.runInNewContext(source.slice(start,end)+';_v3EnforceHardRouteFacts_',globals);
 const overlap={day:2,start:'10:00',end:'11:00',activity:'Invented transport',kind:'transport',from:'Reykjavík',to:'Golden Circle'};
 const exact={day:2,start:'09:00',end:'17:00',activity:'Invented replacement',kind:'transport',from:'Reykjavík',to:'Reykjavík'};
 const rows=enforce([overlap,exact],contract);assert.equal(rows.length,1);
 const r=rows[0];assert.equal(r.kind,'activity');assert.match(r.activity,/Tour contratado.*Golden Circle/);assert.equal(r.start,'09:00');assert.equal(r.end,'17:00');assert.equal(r.transport,'');
 assert.equal(r.commerce_context.booked_tour,true);assert.equal(r.commerce_context.commercial_eligible,false);assert.equal(r.commerce_context.booking_need,'none');
 assert.equal(enforce(rows,contract).length,1);
 const mergeStart=source.indexOf('function _v70AdditivePhysicalMerge_('),mergeEnd=source.indexOf('function _v70ExactPhysicalUnitConservation_(',mergeStart);
 const merge=vm.runInNewContext(source.slice(mergeStart,mergeEnd)+';_v70AdditivePhysicalMerge_',{...globals,_v3EnforceHardRouteFacts_:enforce,_v3DedupeMergedStayRows_:x=>x});
 assert.equal(merge([],contract)[0].commerce_context.booked_tour,true);
});
test('booked circular tour preserves selected stops as operator confirmation notes, not invented visits or circuit planning units',()=>{
 const dt={id:'booked-reykjanes',day:2,place:'Reykjanes / Blue Lagoon',countryCode:'IS',corridorSelection:engine.corridorSelection(bookedStay,'reykjanes',['gunnuhver','kleifarvatn']),contractedTour:{details:'Fictitious QA operator',start:'09:00',end:'17:00'}};
 const {route,contract}=overnightHarness([{...bookedStay,dayTrips:[dt]}]);
 const t=route.day_contexts[1].fixed_transfers[0].booked_tour;assert.ok(t.selected_stops.includes('Gunnuhver'));assert.ok(t.selected_stops.includes('Kleifarvatn'));
 assert.equal(contract.trip_story_stays[0].dayTrips[0].corridor,null);
 assert.equal(engine.bookedTourRowCopy(t,'en').notes.includes('confirm with operator'),true);
 assert.equal(route.day_contexts[1].location_windows.some(w=>w.circuit),false);
});
test('resolver bypasses booked non-circular and circular tours and keeps user clock authority even with stale legs',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'../public/planner.js'),'utf8'),vm=require('node:vm');
 const booked=structuredClone(bookedStay);booked.dayTrips[0].routeResolution={legs:[{mode:'bus'}]};
 const story={progressiveJourney:{},stays:[booked]};
 const start=source.indexOf('async function _resolveTripStoryRoutesBeforeGeneration_('),end=source.indexOf('function applyTripStoryToCompatibility(',start);
 const helperStart=source.indexOf('function _tripStoryBookedTourPlan_('),helperEnd=source.indexOf('function _v3CanonicalUserFixedTransfers_(',helperStart);
 let resolverCalls=0, saved;
 const resolve=vm.runInNewContext(source.slice(helperStart,helperEnd)+source.slice(start,end)+';_resolveTripStoryRoutesBeforeGeneration_',{
  ITBMOSmartJourney:engine,_travelV2:()=>({state:{tripStory:story},setTripStory:x=>saved=x}),_v71CaptureTravelerClockAuthority_:()=>{},_v71FetchRouteResolver_:()=>{resolverCalls++;throw Error('must not fetch')},_v71MainTransitionDates_:()=>new Set(),_tripStoryAddDays_:(v,n)=>new Date(Date.parse(v)+n*86400000).toISOString().slice(0,10),applyTripStoryToCompatibility(){},renderTripStorySummary(){},plannerState:{},_currentTravelModelV2_:()=>({}),console:{info(){}}
 });
 const result=await resolve({allowReallocation:false});assert.equal(result.ok,true);assert.equal(resolverCalls,0);
 const dt=saved.stays[0].dayTrips[0];assert.equal(dt.routeResolution,null);assert.equal(dt.outbound.transportMode,'tour');assert.equal(dt.outbound.departureTime,'09:00');assert.equal(dt.return.arrivalTime,'17:00');assert.equal(dt.return.departureTime,'');
});
test('workspace blocks local guided alternatives and bound server ticket/tour/transport suggestions on the operator-owned day',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../public/trip-workspace.js'),'utf8'),vm=require('node:vm');
 const row={activity:'Tour contratado · Golden Circle',commerce_context:{booked_tour:true,commercial_eligible:false,semantic_type:'TOUR_EXPERIENCE'}};
 const first=source.slice(source.indexOf('function isTourAlternativeEligible('),source.indexOf('function isPhysicalTouristDestination('));
 const second=source.slice(source.indexOf('function needBelongsToBookedTour('),source.indexOf('function contextualNeedsForCity('));
 const f=vm.runInNewContext(first+second+';({isTourAlternativeEligible,needBelongsToBookedTour})',{workspaceRowsMatchingNeed:item=>item.entity_name==='Golden Circle'?[{row,day:2}]:[],workspaceRowsForCity:()=>[{row,day:2}],contextPresentationForNeed:item=>({day:item.day})});
 assert.equal(f.isTourAlternativeEligible(row),false);
 for(const type of ['ticket_required','reservation_recommended','guided_tour_optional','transport_arrangement','intercity_transport'])assert.equal(f.needBelongsToBookedTour({entity_name:'Golden Circle',need_type:type},'Reykjavík'),true);
 assert.equal(f.needBelongsToBookedTour({entity_name:'Unrelated transport',need_type:'transport_arrangement',day:2},'Reykjavík'),true);
 assert.equal(f.needBelongsToBookedTour({entity_name:'City overview',need_type:'guided_tour_optional'},'Reykjavík'),false);
});
test('a trip composed entirely of one booked excursion has no AI physical unit but still has its protected required day',()=>{
 const single={...bookedStay,days:1,dayTrips:[{...bookedStay.dayTrips[0],day:1}]};
 const {route,contract,source,vm,globals}=overnightHarness([single]);
 const start=source.indexOf('function _v3BuildPhysicalStayUnits_('),end=source.indexOf('function _v3StayContract_(',start);
 const build=vm.runInNewContext(source.slice(start,end)+';_v3BuildPhysicalStayUnits_',{
  ...globals,_v3IsFullTransitDay_:()=>false,_v285EffectiveStoryDayTrips_:x=>x.dayTrips||[],_v290EffectiveBaseWindow_:w=>w
 });
 assert.equal(route.day_contexts.length,1);assert.equal(build(contract).length,0);
 const requiredStart=source.indexOf('function _v291RequiredCalendarDays_('),requiredEnd=source.indexOf('function _v291Coverage_(',requiredStart);
 const required=vm.runInNewContext(source.slice(requiredStart,requiredEnd)+';_v291RequiredCalendarDays_',{
  _v3BuildPhysicalStayUnits_:build
 });
 assert.deepEqual(Array.from(required(contract,1)),[1]);
 assert.match(source,/if\(!units.length&&![\s\S]{0,130}t\.booked_tour/);
});
test('booked tour fixed-block gate detects missing commercial protection instead of silently publishing',()=>{
 const {contract,source,vm,globals}=overnightHarness([{...bookedStay,days:1,dayTrips:[{...bookedStay.dayTrips[0],day:1}]}]);
 const start=source.indexOf('function _v3MergedHardPhysicalAudit_('),end=source.indexOf('// V266 — Cross-stay',start);
 const audit=vm.runInNewContext(source.slice(start,end)+';_v3MergedHardPhysicalAudit_',{
  ...globals,_rowsByDayObject_:rows=>({1:rows}),_v291Coverage_:()=>({missing:[]}),_v3BuildPhysicalStayUnits_:()=>[],
  _v3MissingSelectedCorridorUnits_:()=>[],_v3PhysicalWindowCoverage_:()=>({missing:[]}),_v127NightOwnerDayLeakErrors_:()=>[]
 });
 const row={day:1,start:'09:00',end:'17:00',from:'Reykjavík',to:'Reykjavík',kind:'activity',commerce_context:{booked_tour:true,commercial_eligible:false}};
 assert.equal(audit([row],contract,1).errors.length,0);
 assert.ok(audit([{...row,commerce_context:{booked_tour:true,commercial_eligible:true}}],contract,1).errors.some(x=>x.code==='MISSING_USER_FIXED_TRANSFER'));
 assert.ok(audit([row,{...row,start:'11:00',end:'12:00',commerce_context:{}}],contract,1).errors.some(x=>x.code==='ACTIVITY_OVERLAPS_USER_FIXED_TRANSFER'));
});

// One combined acceptance fixture (not a provider or AI invocation): complex
// family trip, two cities in one day, overnight flight, transit-only stop,
// contracted tour, circular car excursion and repeated city with new lodging.
test('master route fixture preserves physical, booking and calendar authority in one complex trip',()=>{
 const days=(n,start='09:00',end='20:00')=>Array.from({length:n},()=>({start,end}));
 const stay=(id,place,countryCode,startDate,n,extra={})=>({id,place,countryCode,startDate,days:n,perDay:days(n),dayTrips:[],routePreferences:{lodgingChoice:'recommend',lodgingScope:'stay',pace:'relaxed',localTransport:'public'},...extra});
 const move=(departureDate,departureTime,arrivalDate,arrivalTime,transportMode)=>({departureDate,departureTime,arrivalDate,arrivalTime,transportMode,timeStatus:'user_fixed'});
 const a=stay('bcn-first','Barcelona','ES','2027-01-11',2,{perDay:[...days(1),{start:'09:00',end:'11:00'}],routePreferences:{lodgingChoice:'hotel',lodgingText:'QA Hotel A',lodgingScope:'stay',pace:'relaxed',localTransport:'public'},smartJourney:{cityId:city.id,attractionIds:['sagrada']}});
 const b=stay('mad','Madrid','ES','2027-01-12',2,{...move('2027-01-12','13:00','2027-01-12','16:00','train'),perDay:[{start:'17:00',end:'20:00'},{start:'09:00',end:'16:00'}]});
 const transit=stay('par-connection','Paris','FR','2027-01-14',1,{...move('2027-01-13','22:00','2027-01-14','01:00','plane'),transitOnly:true,perDay:[]});
 const ice=stay('ice','Reykjavík','IS','2027-01-14',6,{...move('2027-01-14','08:00','2027-01-14','12:00','plane'),perDay:[{start:'14:00',end:'18:00'},...days(5,'08:00','22:00')],firstDayReadyTime:'14:00'});
 ice.smartJourney={cityId:engine.getCity('Reykjavík','IS').id,attractionIds:['hallgrimskirkja','aurora']};
 ice.dayTrips=[{id:'booked-gold',day:2,place:'Golden Circle',contractedTour:{details:'Fictitious QA operator; hotel collection',start:'09:00',end:'17:00'}},{id:'free-circuit',day:4,place:'Reykjanes / Blue Lagoon',countryCode:'IS',corridorSelection:engine.corridorSelection(ice,'reykjanes',['gunnuhver','kleifarvatn']),outbound:{transportMode:'car',departureTime:'08:00'},return:{transportMode:'car',arrivalTime:'18:00'}}];
 const final=stay('bcn-return','Barcelona','ES','2027-01-20',2,{...move('2027-01-20','08:00','2027-01-20','14:00','plane'),perDay:[{start:'16:00',end:'20:00'},...days(1)],routePreferences:{...a.routePreferences,lodgingText:'QA Hotel B'}});
 a.routePreferences={...a.routePreferences,...engine.lodgingDraftUpdate(a,'hotel','QA Hotel A'),lodgingScope:'stay'};
 final.routePreferences={...final.routePreferences,...engine.lodgingDraftUpdate(final,'hotel','QA Hotel B'),lodgingScope:'stay'};
 const stays=[a,b,transit,ice,final],before=JSON.stringify(stays);
 const travelers=[{ageBand:'adult'},{ageBand:'adult'},{ageBand:'teen'},{ageBand:'child'}];
 const {route,contract,source,vm,globals}=overnightHarness(stays,{travelers:4,travelerProfiles:travelers});
 assert.equal(contract.travelers,4);assert.deepEqual(Array.from(contract.traveler_profiles),travelers);
 const day=date=>route.day_contexts.find(x=>x.date===date);
 assert.equal(route.day_contexts.length,11);
 assert.equal(new Set(route.day_contexts.map(x=>x.date)).size,11);
 assert.deepEqual(Array.from(day('2027-01-12').location_windows.filter(w=>w.type==='plannable').map(w=>w.ownerStayId)),['bcn-first','mad']);
 assert.equal(day('2027-01-12').overnight_base,'Madrid');
 assert.equal(day('2027-01-13').overnight_in_transit,true);
 assert.equal(day('2027-01-13').overnight_base,null);
 assert.equal(day('2027-01-13').fixed_transfers[0].arrival_date,'2027-01-14');
 assert.equal(day('2027-01-14').location_windows.some(w=>w.type==='plannable'&&w.location==='Paris'),false);
 assert.equal(day('2027-01-14').location_windows.find(w=>w.type==='plannable').start,'14:00');
 assert.equal(day('2027-01-14').overnight_base,'Reykjavík');
 assert.equal(day('2027-01-15').fixed_transfers[0].direction,'booked_tour');
 assert.equal(day('2027-01-15').location_windows.filter(w=>w.type==='plannable').length,0);
 const circuit=day('2027-01-17').location_windows.find(w=>w.circuit);
 assert.ok(circuit,'selected circuit must survive as a physical window');
 assert.equal(circuit.circuit.mode,'car');
 assert.equal(day('2027-01-17').overnight_base,'Reykjavík');
 assert.equal(day('2027-01-17').fixed_transfers.length,0);
 assert.equal(contract.trip_story_stays.find(x=>x.id==='bcn-first').lodging_preference.lodgingText,'QA Hotel A');
 assert.equal(contract.trip_story_stays.find(x=>x.id==='bcn-return').lodging_preference.lodgingText,'QA Hotel B');
 const start=source.indexOf('function _minutesToHuman_('),end=source.indexOf('function _v3SyntheticMaster_(',start);
 const enforce=vm.runInNewContext(source.slice(start,end)+';_v3EnforceHardRouteFacts_',globals);
 const badRows=[
   {day:3,start:'22:30',end:'23:30',from:'Madrid',to:'Madrid',activity:'Impossible night visit',kind:'activity'},
   {day:4,start:'03:00',end:'04:00',from:'Paris',to:'Paris',activity:'Impossible transit visit',kind:'activity'},
   {day:5,start:'10:00',end:'11:00',from:'Reykjavík',to:'Reykjavík',activity:'Impossible booked-tour overlap',kind:'activity'}
 ];
 // The generator first stamps each result against its physical unit. The
 // hard-fact inserter is not a standalone check for arbitrary unowned rows.
 const hs=source.indexOf('function _v285EffectiveStoryDayTrips_('),he=source.indexOf('function _v3CanonicalUserFixedTransfers_(',hs);
 const bs=source.indexOf('function _v290EffectiveBaseWindow_('),be=source.indexOf('function _v3StayContract_(',bs);
 const build=vm.runInNewContext(source.slice(hs,he)+source.slice(bs,be)+';_v3BuildPhysicalStayUnits_',{
   ...globals,_v3IsFullTransitDay_:()=>false
 });
 const units=build(contract);
 assert.equal(units.some(u=>u.parent_stay_id==='par-connection'),false);
 assert.equal(units.filter(u=>u.parent_stay_id==='bcn-first'||u.parent_stay_id==='bcn-return').length,2);
 assert.equal(units.filter(u=>u.circuit).length,1);
 const ss=source.indexOf('function _v3StampStayRows_('),se=source.indexOf('function _v3AnnotatePhysicalRows_(',ss);
 const stamp=vm.runInNewContext(source.slice(ss,se)+';_v3StampStayRows_',{
   ...globals,_v287NightTrace_:()=>{},_v295NightCommitmentMatch_:()=>false,_v81ProtectTicketedMealContinuity_:r=>r
 });
 const invalid=units.flatMap(u=>stamp(badRows,u));
 assert.equal(invalid.length,0);
 const rows=enforce(invalid,contract);
 // Generate controlled candidate rows for each permitted ordinary window
 // and a continuous self-drive circuit. This is a mock of the model output,
 // not evidence that an actual AI generation produces these same activities.
 const mk=(d,start,end,where,activity)=>({day:d,start,end,from:where,to:where,activity,kind:'activity'});
 const results=units.map(u=>{
   const candidate=u.circuit?[
     {day:7,start:'08:00',end:'09:00',from:'Reykjavík',to:'Gunnuhver',kind:'transport',transport:'Car'},
     mk(7,'09:00','09:40','Gunnuhver','Gunnuhver'),
     {day:7,start:'09:50',end:'10:30',from:'Gunnuhver',to:'Lake Kleifarvatn',kind:'transport',transport:'Car'},
     mk(7,'10:30','11:10','Lake Kleifarvatn','Lake Kleifarvatn'),
     {day:7,start:'11:20',end:'12:30',from:'Lake Kleifarvatn',to:'Reykjavík',kind:'transport',transport:'Car'}
   ]:u.windows.flatMap(w=>{
     const start=w.start||'09:00',end=w.end||'18:00';
     const limit=globals._hhmmToMinutes_(end),first=globals._hhmmToMinutes_(start);
     return limit-first>=45?[mk(w.day,start,globals._minutesToHHMM_(first+45),w.location,'QA candidate '+w.location+' '+w.day)]:[];
   });
   const stamped=stamp(candidate,u);
   assert.equal(stamped.length,candidate.length,u.id+' candidate rows fit their own windows');
   return {unit:u,rows:stamped};
 });
 const mergeStart=source.indexOf('function _v70AdditivePhysicalMerge_('),mergeEnd=source.indexOf('// V288:',mergeStart);
 const merge=vm.runInNewContext(source.slice(mergeStart,mergeEnd)+';({merge:_v70AdditivePhysicalMerge_,conserve:_v70ExactPhysicalUnitConservation_})',{
   ...globals,_v3EnforceHardRouteFacts_:enforce,_v3DedupeMergedStayRows_:x=>x
 });
 const merged=merge.merge(results,contract);
 assert.equal(merge.conserve(merged,results).length,0);
 assert.equal(new Set(merged.map(r=>r.day)).size,11);
 assert.equal(merged.filter(r=>r.commerce_context?.booked_tour).length,1);
 assert.equal(merged.filter(r=>r.commerce_context?.crosses_midnight).length,1);
 assert.equal(merged.filter(r=>r.kind!=='transport'&&r.physical_location==='Paris').length,0);
 assert.equal(merged.filter(r=>r.day===2&&r.kind!=='transport').length,2);
 assert.equal(merged.filter(r=>r.day===7&&r.kind==='transport').length,3);
 assert.equal(rows.some(r=>r.activity?.startsWith('Impossible')),false);
 const booked=rows.filter(r=>r.commerce_context?.booked_tour);
 assert.equal(booked.length,1);assert.equal(booked[0].commerce_context.commercial_eligible,false);
 assert.equal(booked[0].start,'09:00');assert.equal(booked[0].end,'17:00');
 assert.equal(JSON.stringify(stays),before);
});

test('discovery is the default for new journeys, with explicit fallback and legacy draft preservation',()=>{
 const empty={stays:[{id:'empty',place:''}]};
 assert.equal(engine.progressiveJourneyEnabled(null,empty),true);
 assert.equal(engine.progressiveJourneyEnabled('0',empty),false);
 assert.equal(engine.progressiveJourneyEnabled('1',empty),false);
 assert.equal(engine.progressiveJourneyEnabled(null,{stays:[{place:'Rome'}]}),false);
 assert.equal(engine.progressiveJourneyEnabled(null,empty,{phase:'stay'}),false);
 assert.equal(engine.progressiveJourneyEnabled('2',{stays:[{place:'Rome'}]}),true);
 assert.equal(engine.progressiveJourneyEnabled(null,{stays:[{place:'Rome'}],progressiveJourney:{}}),true);
 assert.equal(engine.progressiveJourneyEnabled('1',{progressiveJourney:{}}),true);
 const source=fs.readFileSync(path.join(__dirname,'../public/planner.js'),'utf8');
 assert.match(source,/progressiveEnabled&&!travelerDraft.mode/);
 assert.match(source,/progressiveEnabled&&travelerDraft.mode/);
 assert.match(source,/data-mobility-choice/);
});

test('circuit window correction targets the actual selected day, not the generic stay; invalid day cannot become a selector',()=>{
 const vm=require('node:vm');const source=fs.readFileSync(path.join(__dirname,'../public/planner.js'),'utf8');
 const a=source.indexOf('function _v277IssueTarget_('),b=source.indexOf('function _tripStoryShowIssues_',a);
 const target=vm.runInNewContext(source.slice(a,b)+';_v277IssueTarget_');
 const issue={code:'DAYTRIP_CIRCUIT_REVIEW',reason:'day_window_conflict',stayIndex:2,day:5};
 assert.equal(target(issue).phase,'decision');assert.equal(target(issue).index,2);assert.equal(target(issue).selector,'[data-sj-day-start="5"]');
 for(const day of [0,31,'5',undefined])assert.equal(target({...issue,day}).selector,undefined);
 assert.equal(target({...issue,reason:'unsupported_mode_requires_review'}).selector,undefined);
 assert.match(source,/reason:plan\?\.reason/);assert.match(source,/if\(missingCircuitDays\.size\)\{hours\.open=true/);assert.match(source,/if\(disclosure\)disclosure\.open=true/);
});


test('repeated discovery visits send only their own selections and reservations to the actual strategy and generation contracts',async()=>{
 const make=(st,id,attraction,booking)=>({...st,id,smartJourney:{cityId:city.id,attractionIds:[attraction]},routePreferences:{
   ...engine.lodgingDraftUpdate(st,'hotel','QA Hotel '+id),lodgingScope:'stay',
   reservations:booking,avoid:'Avoid '+id,notes:'Note '+id,pace:id==='first'?'relaxed':'intense',localTransport:id==='first'?'public':'car'
 }});
 const first=make(nightA,'first','sagrada','QA reservation first 10:00');
 const last=make({...nightA,startDate:'2027-01-13',departureDate:'2027-01-12',departureTime:'22:00',arrivalDate:'2027-01-13',arrivalTime:'08:00',timeStatus:'user_fixed',transportMode:'plane'},'last','boqueria','QA reservation last 17:00');
 const middle={...nightB,place:'Paris',countryCode:'FR'};
 const stays=[first,middle,last];
 const seed=engine.routePreferenceSeed(stays,'Barcelona');
 assert.match(seed.mustDo,/Sagrada Família/);assert.match(seed.mustDo,/La Boqueria/);
 // A manual paid summary addition is retained; an explicit deleted line is
 // not resurrected. Keep the aggregate preference itself unchanged.
 const paid={...seed,mustDo:seed.mustDo+'\nQA city-wide addition',avoid:'Avoid first'};
 const {contract,source,vm,globals}=overnightHarness(stays,{placePreferences:{Barcelona:paid}});
 assert.equal(contract.place_preferences.Barcelona.mustDo,paid.mustDo);
 const a=contract.trip_story_stays.find(x=>x.id==='first').stay_preference;
 const b=contract.trip_story_stays.find(x=>x.id==='last').stay_preference;
 assert.match(a.mustDo,/Sagrada Família/);assert.doesNotMatch(a.mustDo,/La Boqueria/);
 assert.match(b.mustDo,/La Boqueria/);assert.doesNotMatch(b.mustDo,/Sagrada Família/);
 assert.match(a.mustDo,/QA city-wide addition/);assert.match(b.mustDo,/QA city-wide addition/);
 assert.equal(a.reservations,'QA reservation first 10:00');assert.equal(b.reservations,'QA reservation last 17:00');
 assert.equal(a.avoid,'Avoid first');assert.equal(b.avoid,'');
 assert.equal(a.notes,'Note first');assert.equal(b.notes,'Note last');
 assert.equal(a.pace,'relaxed');assert.equal(b.pace,'intense');assert.equal(a.localTransport,'public');assert.equal(b.localTransport,'car');
 const scoped=source.slice(source.indexOf('function _stayScopedLodging_('),source.indexOf('function _tieValidateBrowser_('));
 const physical=source.slice(source.indexOf('function _v3StayContract_('),source.indexOf('// An excursion can contain a lunch'));
 const generation=source.slice(source.indexOf('function _v288NightCommitments_('),source.indexOf('async function _v3AuditAndRepairPhysicalStay_('));
 const captures=[];
 const builders=vm.runInNewContext(scoped+physical+generation+';({_v3StayContract_,_tieStableRequest_,_v3GeneratePhysicalStay_})',{
   ...globals,_v3BuildPhysicalStayUnits_:()=>[],
   _v3Call_:async(prompt,task)=>{
     assert.equal(task,'generate');
     const c=JSON.parse(prompt.split('authoritative JSON:\n')[1].split('\n')[0]);captures.push(c);
     return JSON.stringify({rows:[{day:c.planning_windows[0].day,start:'10:00',end:'11:00',activity:c.place_preference.mustDo.split('\n')[0]}]});
   },parseJSON:JSON.parse,_v3ExtractPlanningUnitRows_:x=>x.rows,_v3StampStayRows_:(rows)=>rows
 });
 const unit=(id,day,physical='Barcelona')=>({id,parent_stay_id:id,physical_destination:physical,base_destination:'Barcelona',physical_key:physical.toLowerCase(),unit_type:physical==='Barcelona'?'BASE_STAY':'DAY_TRIP',days:[day],windows:[{day,date:'2027-01-1'+day,start:'09:00',end:'18:00'}]});
 const u1=unit('first',1),u2=unit('last',3);
 for(const [u,expected,notExpected] of [[u1,'Sagrada Família','La Boqueria'],[u2,'La Boqueria','Sagrada Família']]){
   const strategy=builders._tieStableRequest_(contract,u).traveler.place_preference;
   assert.ok(strategy.mustDo.includes(expected));assert.ok(!strategy.mustDo.includes(notExpected));
   assert.equal(strategy.pace,u.id==='first'?'relaxed':'intense');assert.equal(strategy.localTransport,u.id==='first'?'public':'car');
   const generated=await builders._v3GeneratePhysicalStay_(contract,u,3);
   assert.equal(generated[0].activity,expected);
 }
 assert.equal(captures.length,2);
 assert.equal(captures[0].place_preference.reservations,'QA reservation first 10:00');
 assert.equal(captures[1].place_preference.reservations,'QA reservation last 17:00');
 assert.equal(captures[0].place_preference.pace,'relaxed');assert.equal(captures[0].place_preference.localTransport,'public');
 assert.equal(captures[1].place_preference.pace,'intense');assert.equal(captures[1].place_preference.localTransport,'car');
 const excursion=builders._v3StayContract_(contract,unit('last',3,'Girona'));
 assert.equal(excursion.place_preference,null);
 assert.equal(excursion.base_mobility_context.notes,'Note last');
 assert.equal(excursion.base_mobility_context.pace,'intense');assert.equal(excursion.base_mobility_context.localTransport,'car');
 assert.equal(excursion.base_mobility_context.avoid,null);
 assert.equal(excursion.lodging_base,'QA Hotel last');
 assert.equal(paid.mustDo,seed.mustDo+'\nQA city-wide addition');
});

// Replay of the synthetic 31 Dec 2026 browser journey persisted in QA. IDs replaced.
// Tests the actual compiler and physical unit builder, not the paid model/provider.
test('persisted complex browser journey retains route ownership and protected windows',()=>{
const story={"ended":true,"start":{"date":"2027-02-09","origin":{"type":"city","label":"San José, Costa Rica"},"arrival":{"type":"city","label":"Paris"},"enabled":true,"timeStatus":"estimated","arrivalDate":"2027-02-10","arrivalTime":"","departureTime":"18:00","transportMode":"plane","bookingDetails":"","routeResolution":null,"scheduleDelegated":false},"stays":[{"id":"qa-stay-0","days":1,"place":"Paris","perDay":[{"day":1,"end":"14:00","start":""}],"country":"Francia","purpose":"transit","dayTrips":[],"startDate":"2027-02-10","timeStatus":"estimated","arrivalDate":"2027-02-10","arrivalTime":"","countryCode":"FR","transitOnly":true,"departureDate":"","departureTime":"","transportMode":"","flightStopover":true,"routeResolution":null,"transportStatus":"route_to_resolve","firstDayReadyTime":"","firstDaysSelected":true},{"id":"qa-stay-1","days":3,"place":"Barcelona","perDay":[{"day":1,"end":"","start":""},{"day":2,"end":"20:00","start":"08:00"},{"day":3,"end":"23:00","start":""}],"country":"España","purpose":"visit","dayTrips":[{"id":"qa-excursion-1-0","day":2,"place":"Girona","return":{"timeStatus":"estimated","arrivalTime":"","departureTime":"","transportMode":"train","routeResolution":null},"country":"España","outbound":{"timeStatus":"estimated","arrivalTime":"","departureTime":"","transportMode":"train","routeResolution":null},"countryCode":"ES","routeResolution":null,"corridorSelection":{"cityId":"ES-barcelona","stopIds":["onyar","call","girona-cathedral","arab-baths","medieval-walls"],"version":1,"excursionId":"girona","lockedStopIds":["girona-cathedral"]},"_itbmo_user_return_mode":"train","_itbmo_user_day_authority":true,"_itbmo_user_outbound_mode":"train","_itbmo_user_clock_authority":true,"_itbmo_user_return_arrival_time":"","_itbmo_user_outbound_arrival_time":"","_itbmo_user_return_departure_time":"","_itbmo_user_outbound_departure_time":""}],"startDate":"2027-02-10","timeStatus":"estimated","arrivalDate":"2027-02-10","arrivalTime":"","countryCode":"ES","transitOnly":false,"smartJourney":{"cityId":"ES-barcelona","attractionIds":["sagrada","park-guell"],"attractionNames":[{"id":"sagrada","name":"Sagrada Família"},{"id":"park-guell","name":"Park Güell"}]},"departureDate":"2027-02-10","departureTime":"14:00","transportMode":"plane","routeResolution":null,"transportStatus":"user_defined","routePreferences":{"identity":"ES:barcelona","lodgingText":"Eixample","lodgingScope":"stay","lodgingChoice":"area"},"transportBooking":"","firstDayReadyTime":"","firstDaysSelected":false,"discoveryExcursions":{},"_itbmo_user_arrival_date":"2027-02-10","_itbmo_user_arrival_time":"","_itbmo_user_departure_date":"2027-02-10","_itbmo_user_departure_time":"14:00"},{"id":"qa-stay-2","days":7,"place":"Reykjavík","perDay":[{"day":1,"end":"","start":"02:00"},{"day":2,"end":"","start":""},{"day":3,"end":"","start":""},{"day":4,"end":"","start":""},{"day":5,"end":"20:00","start":"08:00"},{"day":6,"end":"","start":""},{"day":7,"end":"05:00","start":""}],"country":"Islandia","purpose":"visit","dayTrips":[{"id":"qa-excursion-2-0","day":3,"place":"Golden Circle","return":{"timeStatus":"user_fixed","arrivalTime":"17:00","departureTime":"","transportMode":"tour","routeResolution":null},"country":"Islandia","outbound":{"timeStatus":"user_fixed","arrivalTime":"","departureTime":"09:00","transportMode":"tour","routeResolution":null},"countryCode":"IS","contractedTour":{"end":"17:00","start":"09:00","details":"QA ficticio: operador de prueba, punto de encuentro Harpa, no reserva real."},"routeResolution":null,"_itbmo_user_return_mode":"tour","_itbmo_user_day_authority":true,"_itbmo_user_outbound_mode":"tour","_itbmo_user_clock_authority":true,"_itbmo_user_return_arrival_time":"17:00","_itbmo_user_outbound_arrival_time":"","_itbmo_user_return_departure_time":"","_itbmo_user_outbound_departure_time":"09:00"},{"id":"qa-excursion-2-1","day":5,"place":"Reykjanes","return":{"timeStatus":"estimated","arrivalTime":"","departureTime":"","transportMode":"car","routeResolution":null},"country":"Islandia","outbound":{"timeStatus":"estimated","arrivalTime":"","departureTime":"","transportMode":"car","routeResolution":null},"countryCode":"IS","routeResolution":null,"corridorSelection":{"cityId":"IS-reykjavik","stopIds":["bridge-between-continents","gunnuhver","reykjanesviti","brimketill","seltun"],"version":1,"excursionId":"reykjanes","lockedStopIds":["gunnuhver"]},"_itbmo_user_return_mode":"car","_itbmo_user_day_authority":true,"_itbmo_user_outbound_mode":"car","_itbmo_user_clock_authority":true,"_itbmo_user_return_arrival_time":"","_itbmo_user_outbound_arrival_time":"","_itbmo_user_return_departure_time":"","_itbmo_user_outbound_departure_time":""}],"startDate":"2027-02-13","timeStatus":"user_fixed","arrivalDate":"2027-02-13","arrivalTime":"02:00","countryCode":"IS","transitOnly":false,"smartJourney":{"cityId":"IS-reykjavik","attractionIds":["hallgrimskirkja","aurora"],"attractionNames":[{"id":"hallgrimskirkja","name":"Hallgrímskirkja"},{"id":"aurora","name":"Aurora borealis"}]},"departureDate":"2027-02-12","departureTime":"23:00","transportMode":"plane","routeResolution":null,"transportStatus":"user_defined","routePreferences":{"identity":"IS:reykjavik","lodgingText":"Miðborg","lodgingScope":"stay","lodgingChoice":"area"},"transportBooking":"","firstDayReadyTime":"","firstDaysSelected":false,"_itbmo_user_arrival_date":"2027-02-13","_itbmo_user_arrival_time":"02:00","_itbmo_user_departure_date":"2027-02-12","_itbmo_user_departure_time":"23:00"},{"id":"qa-stay-3","days":1,"place":"Barcelona","perDay":[{"day":1,"end":"19:00","start":"10:00"}],"country":"España","purpose":"short_visit","dayTrips":[],"startDate":"2027-02-19","timeStatus":"user_fixed","arrivalDate":"2027-02-19","arrivalTime":"10:00","countryCode":"ES","transitOnly":false,"smartJourney":{"cityId":"ES-barcelona","attractionIds":["boqueria"],"attractionNames":[{"id":"boqueria","name":"La Boqueria"}]},"departureDate":"2027-02-19","departureTime":"05:00","transportMode":"plane","routeResolution":null,"transportStatus":"user_defined","routePreferences":{"lodgingScope":"stay"},"transportBooking":"","firstDayReadyTime":"","firstDaysSelected":false,"_itbmo_user_arrival_date":"2027-02-19","_itbmo_user_arrival_time":"10:00","_itbmo_user_departure_date":"2027-02-19","_itbmo_user_departure_time":"05:00","_itbmo_return_tourism_cutoff":{"date":"2027-02-19","mode":"plane","time":"19:00","prep_minutes":120,"access_minutes":60,"departure_time":"22:00"}}],"returnTrip":{"origin":{"type":"city","label":"Barcelona"},"arrival":{"type":"city","label":"San José, Costa Rica"},"enabled":true,"timeStatus":"confirmed","arrivalDate":"2027-02-20","arrivalTime":"08:00","departureDate":"2027-02-19","departureTime":"22:00","transportMode":"plane","bookingDetails":""},"schema_version":6,"progressiveJourney":{"primary":{"gender":"male","age_range":"35-44"},"language":"Español","mobility":"yes","globalNotes":"","mobilityNotes":"Ritmo moderado, pausas frecuentes, evitar escaleras prolongadas."}};
// Simulate the existing round-trip resolver's estimates; no live provider call.
const girona=story.stays[1].dayTrips[0];
Object.assign(girona.outbound,{departureTime:'08:00',arrivalTime:'09:45'});
Object.assign(girona.return,{departureTime:'17:20',arrivalTime:'19:00'});
const {route,contract,source,vm,globals}=overnightHarness(story.stays,{story,travelers:4,travelerProfiles:[{age_range:'35-44'},{age_range:'45-54'},{age_range:'13-17'},{age_range:'65+'}]});
const hs=source.indexOf('function _v285EffectiveStoryDayTrips_('),he=source.indexOf('function _v3CanonicalUserFixedTransfers_(',hs);
const bs=source.indexOf('function _v290EffectiveBaseWindow_('),be=source.indexOf('function _v3StayContract_(',bs);
const build=vm.runInNewContext(source.slice(hs,he)+source.slice(bs,be)+';_v3BuildPhysicalStayUnits_', {...globals,_v3IsFullTransitDay_:()=>false});
const units=build(contract);
assert.equal(units.some(u=>u.parent_stay_id==='qa-stay-0'),false);
assert.equal(units.some(u=>u.physical_destination==='Reykjavík'&&u.windows.some(w=>w.date==='2027-02-19')),false);
assert.equal(units.find(u=>u.physical_destination==='Reykjavík').windows.find(w=>w.date==='2027-02-13').start,'09:00');
assert.equal(units.filter(u=>u.circuit).length,1);
assert.equal(units.filter(u=>u.physical_destination==='Barcelona').length,2);
assert.equal(route.day_contexts.length,10);
assert.equal(story.start.departureTime,'18:00');
assert.equal(story.returnTrip.departureTime,'22:00');
assert.equal(story.returnTrip.arrivalDate,'2027-02-20');
assert.equal(contract.travelers,4);
const first=contract.trip_story_stays.find(x=>x.id==='qa-stay-1');
const last=contract.trip_story_stays.find(x=>x.id==='qa-stay-3');
assert.match(first.stay_preference.mustDo,/Sagrada Família/);
assert.match(first.stay_preference.mustDo,/Park Güell/);
assert.doesNotMatch(first.stay_preference.mustDo,/La Boqueria/);
assert.equal(last.stay_preference.mustDo,'La Boqueria');
assert.equal(first.lodging_preference.lodgingText,'Eixample');
assert.equal(story.stays[2].dayTrips[0].contractedTour.start,'09:00');
assert.equal(story.stays[2].dayTrips[0].contractedTour.end,'17:00');
const visit=units.find(u=>u.physical_destination==='Girona');
assert.equal(visit.circuit,undefined);
assert.equal(visit.inbound_boundary.mode,'train');
assert.equal(visit.outbound_boundary.mode,'train');
assert.equal(visit.day_trips[0].corridor.orderedStops.length,5);
assert.equal(units.find(u=>u.physical_destination==='Reykjanes').circuit.mode,'car');
assert.equal(route.day_contexts.find(x=>x.date==='2027-02-15').location_windows.filter(w=>w.type==='plannable').length,0);
assert.equal(route.day_contexts.find(x=>x.date==='2027-02-12').overnight_in_transit,true);
assert.equal(units.find(u=>u.parent_stay_id==='qa-stay-3').windows[0].end,'19:00');
});

test('saved history recovery is explicit, guarded, and localized in six languages',async()=>{
  const vm=require('node:vm');
  const source=fs.readFileSync(path.join(__dirname,'../public/planner.js'),'utf8');
  const funcs=source.slice(source.indexOf('function _journeyPendingCopy_'),source.indexOf('function _journeyCopy_'));
  const load=source.slice(source.indexOf('async function _journeyLoadHistory_'),source.indexOf('function _journeyRenderHistory_'));
  const resume=source.slice(source.indexOf('async function _journeyResumeSavedTrip_'),source.indexOf('async function _journeyOpenTrip_'));
  let language='es', token='account-A', status={paid:false,admin_bypass:false}, calls=[];
  const saved={id:'saved',status:'saved',destinations:[{city:'Barcelona'}],planner_input:{traveler_mode:'group',traveler_counts:{adults:2,young:1,children:1},primary_traveler:{age_range:'45-54'},companion_profiles:[{age_range:'13-17'}],travel_model_v2:{trip_story:{stays:[{id:'one'}]}}}};
  const generated={...saved,id:'generated',status:'generated'};
  const complete={...saved,id:'complete',itinerary_data:{completed_at:'2026-12-30'}};
  const ctx=vm.createContext({plannerUILanguage:()=>language,getStoredSessionToken:()=>token,
    tripApi:async()=>({trips:[saved,generated,saved,complete]}),journeyHistoryTrips:[],journeyHomeLatestTrip:null,
    paidGenerationRunning:false,generationResetInProgress:false,paymentApi:async()=>{calls.push('status');return status;},
    closeCheckoutModal:()=>{},closeImmersiveItinerary:()=>{},hidePreferencesStage:()=>{},activePromoReservation:{old:true},$checkoutPromoInput:null,setPromoMessage:()=>{},
    paymentGateSatisfiedTripId:'old-trip',paymentWarningAcceptedTripId:'old-trip',plannerState:{lang:'es',travelModelV2:{stale:true}},
    _travelV2:()=>null,_hydrateGenerationTrip_:trip=>{calls.push('hydrate:'+trip.id);return true;},resetTravelersUI:()=>{},$travelerMode:null,
    writeLegacyTravelerCounts:()=>{},renderTripStorySummary:()=>{},applyInfoChatStatus:()=>{},setPostPaymentTripConfigurationLocked:b=>calls.push('lock:'+b),
    hideJourneyReturnGate:()=>{},_latestPostPaymentProgress_:()=>null,showPreferencesStage:()=>calls.push('preferences'),openCheckoutModal:()=>calls.push('checkout')});
  vm.runInContext(funcs+load+resume,ctx);
  const history=await ctx._journeyLoadHistory_();
  assert.deepEqual(Array.from(history,t=>t.id),['saved','generated']);
  for(const lang of ['es','en','de','fr','pt-BR','it']){language=lang;assert.ok(ctx._journeyPendingCopy_('resume'));assert.ok(ctx._journeyPendingCopy_('error'));}
  assert.equal(ctx._journeyCanResumeSaved_(complete),false);
  assert.equal(ctx._journeyCanResumeSaved_({...saved,generation_count:1}),false);
  await ctx._journeyResumeSavedTrip_(saved,token);
  assert.deepEqual(calls,['status','hydrate:saved','lock:false','checkout']);
  assert.equal(ctx.activePromoReservation,null);assert.equal(ctx.paymentGateSatisfiedTripId,null);
  assert.equal(ctx.plannerState.travelers.children,1);assert.equal(ctx.plannerState.travelerProfiles.mode,'group');
  calls=[];status={paid:true,admin_bypass:true};
  await ctx._journeyResumeSavedTrip_(saved,token);
  assert.deepEqual(calls,['status','hydrate:saved','lock:true','preferences']);
  assert.equal(ctx.paymentGateSatisfiedTripId,'saved');
  calls=[];status={};
  await assert.rejects(ctx._journeyResumeSavedTrip_(saved,token),/PAYMENT_STATUS_UNAVAILABLE/);
  assert.deepEqual(calls,['status']);
});

test('typed and card destination visits share resolved transport and physical windows, with or without known details',async()=>{
 const vm=require('node:vm'),source=fs.readFileSync(path.join(__dirname,'../public/planner.js'),'utf8');
 const resolveSource=source.slice(source.indexOf('function _v282DayTripTimeline_('),source.indexOf('function applyTripStoryToCompatibility('));
 const modeSource=source.slice(source.indexOf('function _routeResolvedPrincipalMode_('),source.indexOf('/* =========================================================\n   ITBMO V71',source.indexOf('function _routeResolvedPrincipalMode_(')));
 for(const [id,place] of [['girona','Girona'],['montserrat','Montserrat']]){
  for(const known of [false,true]){
   const outcomes=[];
   for(const cards of [false,true]){
    const st={id:'base',place:'Barcelona',countryCode:'ES',startDate:'2027-03-01',days:3,perDay:[{},{start:'08:00',end:'20:00'},{}],dayTrips:[]};
    const item=engine.getCity(st.place,st.countryCode).excursions.find(x=>x.id===id);
    const dt={id:'visit',day:2,place,countryCode:'ES',outbound:{transportMode:known?'train':'recommend',departureTime:known?'08:00':''},return:{transportMode:known?'train':'recommend',departureTime:known?'17:00':''},_itbmo_user_outbound_mode:known?'train':'',_itbmo_user_return_mode:known?'train':'',_itbmo_user_outbound_departure_time:known?'08:00':'',_itbmo_user_return_departure_time:known?'17:00':''};
    if(cards)dt.corridorSelection=engine.corridorSelection(st,id,item.corridor.stops.filter(x=>x.priority==='core').map(x=>x.id));
    st.dayTrips=[dt];const story={progressiveJourney:{},stays:[st]};let input;
    const resolve=vm.runInNewContext(modeSource+resolveSource+';_resolveTripStoryRoutesBeforeGeneration_',{
      ITBMOSmartJourney:engine,_travelV2:()=>({state:{tripStory:story,preferences:{}}}),_v71CaptureTravelerClockAuthority_:()=>{},_v71MainTransitionDates_:()=>new Set(),
      _tripStoryAddDays_:(v,n)=>new Date(Date.parse(v)+n*86400000).toISOString().slice(0,10),_hhmmToMinutes_:v=>/^\d\d:\d\d$/.test(v)?Number(v.slice(0,2))*60+Number(v.slice(3)):null,
      _arePoiAliases_:(a,b)=>a===b,console:{info(){},warn(){},error(){}},plannerState:null,applyTripStoryToCompatibility(){},renderTripStorySummary(){},
      _v71FetchRouteResolver_:async movements=>{input=JSON.parse(JSON.stringify(movements));return {routes:[{movement_id:'daytrip:visit',primary_mode:'train',departure_time:'08:00',return_departure_time:'17:00',return_arrival_time:'19:00',legs:[{direction:'outbound',mode:'train',departure_time:'08:00',arrival_time:'09:45'},{direction:'return',mode:'train',departure_time:'17:00',arrival_time:'19:00'}]}]};}
    });
    assert.equal((await resolve({allowReallocation:false})).resolved,1);
    assert.equal(dt.outbound.transportMode,'train');assert.equal(dt.return.transportMode,'train');
    assert.equal(input[0].user_mode,known?'train':null);assert.equal(input[0].user_return_by,'20:00');
    assert.equal(input[0].user_outbound_departure_time,known?'08:00':null);
    const {route,contract}=overnightHarness([st],{story});
    const day=route.day_contexts[1];
    assert.equal(day.fixed_transfers.length,2);
    assert.equal(day.location_windows.some(w=>w.circuit),false);
    assert.equal(Boolean(contract.trip_story_stays[0].dayTrips[0].corridor),cards);
    outcomes.push(JSON.parse(JSON.stringify({input,transfers:day.fixed_transfers,windows:day.location_windows,ledger:contract.movement_ledger})));
   }
   assert.deepEqual(outcomes[0],outcomes[1]);
  }
 }
});

test('progressive Info Chat reads only scoped catalogue facts in six languages, with a manual fallback and no network calls',()=>{
 const bar={id:'bar',place:'Barcelona',countryCode:'ES',startDate:'2027-03-20',days:3};
 const unknown={...bar,place:'Uncatalogued QA place'};
 for(const lang of engine.LANGS){
  const before=JSON.stringify(bar);
  for(const topic of ['attractions','transport','season','lodging']){
   const known=engine.catalogInfo(bar,topic,lang);
   assert.equal(known.place,'Barcelona');assert.ok(known.answer||known.items.length);
   assert.ok(known.items.every(x=>x.name&&x.description&&x.source.startsWith('https://')));
   const absent=engine.catalogInfo(unknown,topic,lang);
   assert.equal(absent.place,unknown.place);assert.ok(absent.answer);assert.deepEqual(absent.items,[]);assert.equal(absent.source,null);
   assert.equal(engine.catalogInfo({...bar,transitOnly:true},topic,lang),null);
  }
  assert.equal(JSON.stringify(bar),before);
 }
 assert.equal(engine.catalogInfo(bar,'free_text', 'es'),null);
 assert.notEqual(engine.catalogInfo(unknown,'transport','es').answer,engine.catalogInfo(unknown,'transport','de').answer);
});
test('paid Info Chat shortcut reflects the existing entitlement; progressive checkout copy is localized and does not request recapture',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../public/planner.js'),'utf8'),vm=require('node:vm');
 const f=source.slice(source.indexOf('function syncGeneratedInfoChatTrigger('),source.indexOf('function setExportToolbarVisibility('));
 const c=source.slice(source.indexOf('function progressiveCheckoutCopy('),source.indexOf('function _commerceCopy_('));
 let locked=true;
 const trigger={classList:{contains:()=>locked},disabled:true,textContent:'Info Chat',title:'locked'},button={setAttribute(k,v){this[k]=v}};
 const api=vm.runInNewContext(f+c+';({syncGeneratedInfoChatTrigger,progressiveCheckoutCopy})',{qs:s=>s==='#info-chat-floating'?trigger:button,hasGeneratedItineraryRows:()=>true});
 api.syncGeneratedInfoChatTrigger(true);assert.equal(button.hidden,true);
 trigger.disabled=false;locked=false;trigger.textContent='Info Chat · 10';
 api.syncGeneratedInfoChatTrigger(false);assert.equal(button.hidden,true);
 api.syncGeneratedInfoChatTrigger(true);assert.equal(button.hidden,false);assert.equal(button.disabled,false);assert.equal(button.textContent,'Info Chat · 10');
 trigger.disabled=true;api.syncGeneratedInfoChatTrigger(true);assert.equal(button.disabled,true);
 const copies=engine.LANGS.map(l=>api.progressiveCheckoutCopy(l));assert.equal(new Set(copies.map(x=>x.checkoutSub)).size,6);
 assert.ok(copies.every(x=>x.inc2.includes('10')&&x.welcome&&x.action));
 const scope=source.slice(source.indexOf('function _infoAllowedCities_('),source.indexOf('function _infoCityListText_('));
 const cities=vm.runInNewContext(scope+';_infoAllowedCities_()', {ITBMOWorkspaceIdentity:require('../public/assets/js/itbmo-workspace-identity.js'),_canonicalTripStory_:()=>({progressiveJourney:{},stays:[{place:'Barcelona',dayTrips:[{place:'Girona'}]},{place:'Madrid'},{place:'Paris',transitOnly:true}]})});
 assert.deepEqual(Array.from(cities),['Barcelona','Girona','Madrid']);
});

test('homonymous destinations in different countries retain independent generic cards, preferences, lodging and country-qualified generation units',()=>{
 const make=(st,id,cc,country,poi,hotel,pace,transport)=>{
   const next={...st,id,place:'San José',countryCode:cc,country};
   return {...next,workingAttractions:{identity:cc+':san jose',names:[poi]},routePreferences:{...engine.lodgingDraftUpdate(next,'hotel',hotel),lodgingScope:'stay',pace,localTransport:transport}};
 };
 const cr=make(nightA,'cr','CR','Costa Rica','Manual craft market CR','Hotel CR','relaxed','public');
 const us=make(nightB,'us','US','United States','Manual botanical garden US','Hotel US','intense','car');
 const stays=[cr,us],story={progressiveJourney:{},stays};
 const vm=require('node:vm');const window={ITBMOSmartJourney:engine};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public/travel-model-v2.js'),'utf8'),{window});
 const places=window.ITBMOTravelV2.placesForPreferences([],{trip_story:story});
 assert.equal(places.length,2);assert.equal(places[0].key,'san jose|CR');assert.equal(places[1].key,'san jose|US');
 assert.match(places[0].label,/Costa Rica/);assert.match(places[1].label,/United States/);
 const prefs=engine.progressivePreferencePayload(story,places,defaults);
 assert.equal(prefs[places[0].key].saved,true);assert.equal(prefs[places[1].key].saved,true);
 assert.match(prefs[places[0].key].mustDo,/Manual craft market CR/);
 assert.equal(prefs[places[1].key].mustDo,'Manual botanical garden US');
 assert.notEqual(engine.genericPlaceCard(cr,'Any uncatalogued place').id,engine.genericPlaceCard(us,'Any uncatalogued place').id);
 const h=overnightHarness(stays,{story,placePreferences:{...prefs,'San José':{mustDo:'Wrong aggregate'}},preferencesV2:{global:{notes:''}},specialConditions:'Wrong aggregate global'});
 const {contract,source,globals}=h;
 assert.equal(contract.place_preferences['San José'],undefined);assert.equal(contract.special_conditions,null);
 const hs=source.indexOf('function _v285EffectiveStoryDayTrips_('),he=source.indexOf('function _v3CanonicalUserFixedTransfers_(',hs);
 const bs=source.indexOf('function _v290EffectiveBaseWindow_('),be=source.indexOf('function _v3StayContract_(',bs);
 const build=vm.runInNewContext(source.slice(hs,he)+source.slice(bs,be)+';_v3BuildPhysicalStayUnits_', {...globals,_v3IsFullTransitDay_:()=>false});
 const units=build(contract);assert.equal(units.length,2);assert.equal(units[0].country_code,'CR');assert.equal(units[1].country_code,'US');
 const scoped=source.slice(source.indexOf('function _stayScopedLodging_('),source.indexOf('function _tieValidateBrowser_('));
 const physical=source.slice(source.indexOf('function _v3StayContract_('),source.indexOf('// An excursion can contain a lunch'));
 const builders=vm.runInNewContext(scoped+physical+';({_v3StayContract_,_tieStableRequest_})',{...globals,_v3BuildPhysicalStayUnits_:()=>units});
 for(const [unit,poi,hotel,pace,transport] of [[units[0],'Manual craft market CR','Hotel CR','relaxed','public'],[units[1],'Manual botanical garden US','Hotel US','intense','car']]){
   const tie=builders._tieStableRequest_(contract,unit),gen=builders._v3StayContract_(contract,unit);
   assert.equal(tie.stay.country_code,unit.country_code);
   assert.equal(tie.traveler.place_preference.mustDo,poi);assert.equal(tie.lodging_authority.anchor,hotel);
   assert.equal(gen.country_code,unit.country_code);assert.equal(gen.place_preference.mustDo,poi);
   assert.equal(gen.lodging_base,hotel);assert.equal(gen.place_preference.pace,pace);assert.equal(gen.place_preference.localTransport,transport);
 }
});

test('a same-name excursion is not suppressed just because a different-country independent stay exists',()=>{
 const {source,vm,globals}=overnightHarness([nightA,nightB]);
 const fn=vm.runInNewContext(source.slice(source.indexOf('function _v285EffectiveStoryDayTrips_('),source.indexOf('function _tripStoryBookedTourPlan_('))+';_v285EffectiveStoryDayTrips_',globals);
 const dt={id:'excursion',place:'San José',countryCode:'CR',day:1};
 const from={...nightA,place:'Alajuela',countryCode:'CR',dayTrips:[dt]};
 const other={...nightB,place:'San José',countryCode:'US'};
 assert.equal(fn(from,[from,other]).length,1);
 assert.equal(fn(from,[from,{...other,countryCode:'CR'}]).length,0);
});

test('route resolver receives authoritative country codes for same-name endpoints without a paid request',async()=>{
 const story={progressiveJourney:{},stays:[{...nightA,place:'San José',countryCode:'CR'},{...nightB,place:'San José',countryCode:'US',arrivalTime:'',transportMode:'recommend'}]};
 const vm=require('node:vm'),source=fs.readFileSync(path.join(__dirname,'../public/planner.js'),'utf8');
 const start=source.indexOf('async function _resolveTripStoryRoutesBeforeGeneration_('),end=source.indexOf('function applyTripStoryToCompatibility(',start);
 let captured;
 const resolve=vm.runInNewContext(source.slice(start,end)+';_resolveTripStoryRoutesBeforeGeneration_',{
   ITBMOSmartJourney:engine,_travelV2:()=>({state:{tripStory:story}}),_v71CaptureTravelerClockAuthority_:()=>{},console:{info(){}},
   _v71FetchRouteResolver_:async movements=>{captured=JSON.parse(JSON.stringify(movements));throw Error('QA_CAPTURE_ONLY');}
 });
 await assert.rejects(resolve(),/QA_CAPTURE_ONLY/);
 assert.equal(captured[0].origin,captured[0].destination);
 assert.equal(captured[0].origin_country_code,'CR');assert.equal(captured[0].destination_country_code,'US');
});

test('paid Info Chat uses canonical progressive visit scope, not transit or stale legacy segments, across browser and server',()=>{
 const vm=require('node:vm'),identity=require('../public/assets/js/itbmo-workspace-identity.js');
 const api=fs.readFileSync(path.join(__dirname,'../api/chat.js'),'utf8'),client=fs.readFileSync(path.join(__dirname,'../public/planner.js'),'utf8');
 const server=vm.runInNewContext(api.slice(api.indexOf('function _infoTripCities_('),api.indexOf('async function _infoAnalyzeUserRequest_('))+';_infoTripCities_', {workspaceIdentity:identity});
 const fragment=client.slice(client.indexOf('function _infoAllowedCities_('),client.indexOf('function applyInfoChatLanguage('));
 const story={progressiveJourney:{},stays:[{place:'Paris',countryCode:'FR',transitOnly:true,dayTrips:[{place:'Fake side trip'}]},{place:'Barcelona',countryCode:'ES',dayTrips:[{place:'Girona',countryCode:'ES'}]},{place:'Reykjavík',countryCode:'IS'},{place:'Barcelona',countryCode:'ES'},{place:'San José',countryCode:'CR'},{place:'San José',countryCode:'US'},{place:'Rome',countryCode:'IT',purpose:'transit'}]};
 const model={trip_story:story,destinations:[{city:'Paris',route:{segments:[{origin:'Home airport',destination:'Rome'}]}}]};
 const input={destinations:[{city:'Paris'}],travel_model_v2:model,post_payment_progress:{travel_model_v2:{...model,trip_story:{...story,stays:[{place:'Tokyo',countryCode:'JP'}]}}}};
 const expected=['Barcelona (ES)','Girona (ES)','Reykjavík (IS)','San José (CR)','San José (US)'];
 assert.deepEqual(Array.from(server({planner_input:JSON.stringify(input),trip_name:'Paris · Tokyo'})),expected);
 assert.deepEqual(Array.from(server({planner_input:{post_payment_progress:{travel_model_v2:model}}})),expected);
 assert.deepEqual(Array.from(server({planner_input:{...input,travel_model_v2:{...model,trip_story:{progressiveJourney:{},stays:[{place:'Paris',countryCode:'FR',transitOnly:true}]}}}})),[]);
 assert.deepEqual(Array.from(server({planner_input:{destinations:[{city:'Paris'}],travel_model_v2:{destinations:[{city:'Rome',route:{segments:[{origin:'Paris',destination:'Rome'}]}}]}}})),['Paris','Rome']);
 for(const lang of ['es','en','de','fr','pt-BR','it']){
  const scope=vm.runInNewContext(fragment+';({allowed:_infoAllowedCities_(),display:_infoCityListText_(),serverDisplay:_infoCityListText_('+JSON.stringify(expected)+')})',{ITBMOWorkspaceIdentity:identity,_canonicalTripStory_:()=>story,plannerUILanguage:()=>lang});
  assert.deepEqual(Array.from(scope.allowed),['Barcelona','Girona','Reykjavík','San José (CR)','San José (US)']);
  assert.doesNotMatch(scope.display,/Paris|Rome|Tokyo|Fake side trip/);assert.match(scope.display,/San José \(/);assert.match(scope.serverDisplay,/Barcelona \(/);
 }
});

test('Info Chat rejects malformed or contradictory classifier responses and does not invoke model without authorized destinations',async()=>{
 const vm=require('node:vm'),api=fs.readFileSync(path.join(__dirname,'../api/chat.js'),'utf8');
 const start=api.indexOf('async function _infoAnalyzeUserRequest_('),end=api.indexOf('\n}',api.indexOf('const topicCount = parsed.topic_count;',start))+2;
 let calls=0,response={in_scope:true,topic_count:1,out_of_scope_locations:[]},prompt='';
 const fn=vm.runInNewContext(api.slice(start,end)+';_infoAnalyzeUserRequest_', {callStructured:async messages=>{calls++;prompt=messages[0].content;return response},cleanToJSON:x=>x});
 await assert.rejects(fn('Anything',[]),e=>e.code==='INFO_CHAT_SCOPE_CONTEXT_MISSING');assert.equal(calls,0);
 const accepted=await fn('Visit Barcelona',['Barcelona (ES)']);assert.equal(accepted.inScope,true);assert.match(prompt,/different country is not authorized/);
 response={in_scope:true,topic_count:1,out_of_scope_locations:['Paris']};assert.equal((await fn('Paris',['Barcelona (ES)'])).inScope,false);
 for(const malformed of [{topic_count:1,out_of_scope_locations:[]},{in_scope:'false',topic_count:1,out_of_scope_locations:[]},{in_scope:true,topic_count:'1',out_of_scope_locations:[]},{in_scope:true,topic_count:0,out_of_scope_locations:[]},{in_scope:true,topic_count:1}]){response=malformed;await assert.rejects(fn('test',['Barcelona (ES)']),e=>e.code==='INFO_CHAT_SCOPE_CHECK_FAILED');}
 assert.ok(api.indexOf('if(!remainingBefore)return res.status(429)')<api.indexOf('const analysis = await _infoAnalyzeUserRequest_(userText, allowedCities)'));
});

test('progressive excursion keeps mobility and schedule authority independent, including editing legacy fixed times',()=>{
 const vm=require('node:vm'),source=fs.readFileSync(path.join(__dirname,'../public/planner.js'),'utf8');
 const start=source.indexOf("const update=()=>{const isBooked=check.checked,known=isBooked||!delegate.checked;");
 const end=source.indexOf('const bookedStatus=',start);
 assert.ok(start>0&&end>start);
 const make=()=>({value:'',checked:false,hidden:false,disabled:false,setAttribute(){},addEventListener(){},closest(){return this},classList:{toggle(){}}});
 const mode=make(),delegate=make(),check=make(),field=make(),endField=make(),outbound=make(),ret=make(),modeLabel=make(),modeGroup=make(),booking=make(),details=make();details.querySelectorAll=()=>[outbound,ret,field,endField];
 const buttons=[{...make(),dataset:{mode:''}},{...make(),dataset:{mode:'train'}}];
 const dt={outbound:{timeStatus:'estimated'},return:{timeStatus:'estimated'}};
 vm.runInNewContext(source.slice(start,end),{check,delegate,mode,modeLabel,modeGroup,modeButtons:buttons,details,outboundLabel:{firstChild:{}},originalOutboundLabel:'start',booking,field,end:endField,outbound,ret,dt,guidedChoiceText:(...x)=>x[1],saveBuilderSession(){}});
 delegate.checked=true;mode.value='train';mode.onchange();
 assert.equal(delegate.checked,true);assert.equal(dt.outbound.transportMode,'train');assert.equal(dt.return.transportMode,'train');assert.equal(dt._itbmo_user_clock_authority,false);assert.equal(details.hidden,true);
 delegate.checked=false;delegate.onchange();outbound.value='08:00';ret.value='18:00';dt.outbound.departureTime='08:00';dt.return.departureTime='18:00';mode.value='bus';mode.onchange();
 assert.equal(delegate.checked,false);assert.equal(dt.outbound.departureTime,'08:00');assert.equal(dt.return.departureTime,'18:00');assert.equal(details.hidden,false);
 delegate.checked=true;delegate.onchange();assert.equal(dt.outbound.transportMode,'bus');assert.equal(dt.outbound.departureTime,'');assert.equal(dt.return.departureTime,'');assert.equal(dt.outbound.timeStatus,'estimated');
 assert.match(source,/delegate\.checked=!\(dt\._itbmo_user_clock_authority\?\?Boolean\(/);
 assert.match(source,/fields\.append\(placeLabel,dayLabel\)/);
});

test('all progressive transport cards use one canonical select and preserve its change semantics',()=>{
 const vm=require('node:vm'),source=fs.readFileSync(path.join(__dirname,'../public/planner.js'),'utf8');
 class El{
  constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attrs={};this.events={};this.value='';this.hidden=false;}
  setAttribute(k,v){this.attrs[k]=v;}
  append(...nodes){for(const node of nodes){if(node.parent)node.parent.children=node.parent.children.filter(x=>x!==node);node.parent=this;this.children.push(node);}}
  before(node){const parent=this.parent,index=parent.children.indexOf(this);parent.children.splice(index,0,node);node.parent=parent;}
  closest(tag){return this.tagName===tag?this:this.parent?.closest(tag);}
  addEventListener(type,fn){(this.events[type]??=[]).push(fn);}
  dispatchEvent(event){for(const fn of this.events[event.type]||[])fn(event);}
 }
 const api=vm.runInNewContext(source.slice(source.indexOf('function _tripStoryMountTransportChoices_('),source.indexOf('function _tripStoryTimeOptions_('))+';({modes:_tripStoryMountTransportChoices_,endpoints:_tripStoryMountEndpointCard_})',{document:{createElement:tag=>new El(tag)},Event:class{constructor(type){this.type=type}}});
 const root=new El('div'),label=new El('label'),mode=new El('select');root.append(label);label.append(mode);mode.options=[{value:'',textContent:'ITBMO'},{value:'train',textContent:'Zug'},{value:'plane',textContent:'Flug'}];
 let changes=0;mode.addEventListener('change',()=>changes++);
 const {group,buttons}=api.modes(mode,'Verkehrsmittel');
 assert.equal(label.hidden,true);assert.equal(root.children[0],group);assert.equal(group.attrs.role,'group');
 buttons[1].onclick();assert.equal(mode.value,'train');assert.equal(changes,1);assert.equal(buttons[1].attrs['aria-pressed'],'true');assert.equal(buttons[0].attrs['aria-pressed'],'false');
 buttons[2].onclick();assert.equal(mode.value,'plane');assert.equal(changes,2);assert.equal(buttons[2].attrs['aria-pressed'],'true');
 const a=new El('input'),b=new El('input'),al=new El('label'),bl=new El('label');root.append(al,bl);al.append(a);bl.append(b);a.value='Paris';b.value='Rome';
 const card=api.endpoints([a,b],'Retour','Modifier');assert.equal(card.open,false);assert.equal(card.children[0].children[0].textContent,'Paris → Rome');
 assert.equal(card.children[1].children[0],al);assert.equal(card.children[1].children[1],bl);
 b.value='Madrid';b.dispatchEvent({type:'input'});assert.equal(card.children[0].children[0].textContent,'Paris → Madrid');
 const unknown=new El('input'),unknownLabel=new El('label');root.append(unknownLabel);unknownLabel.append(unknown);const open=api.endpoints([unknown],'Origin','Edit');assert.equal(open.open,true);assert.equal(open.children[0].children[0].textContent,'Origin');
 assert.equal((source.match(/_tripStoryMountTransportChoices_\(mode,routeCopy\('Transporte','Transport'\)\)/g)||[]).length,4);
 assert.equal((source.match(/mode\.addEventListener\('change',\(\)=>\{if\(!mode\.value\)check\.checked=true;(update|refresh)\(\);\}\)/g)||[]).length,2);
});

test('uncatalogued unique visit survives missing or unfinished compatibility summary in strategy and generation for all six languages',async()=>{
 const place='QA Uncatalogued Destination',poi='QA waterfront crafts exhibition';
 const draft={...nightA,id:'unknown-visit',place,countryCode:'ES',workingAttractions:{identity:'ES:qa uncatalogued destination',names:[poi]},
   routePreferences:{...engine.lodgingDraftUpdate({...nightA,place},'address','QA lodging address 11'),lodgingScope:'stay',pace:'relaxed',localTransport:'public',planningMode:'delegate',reservations:'QA confirmed reservation 12:00',avoid:'Steep steps'}};
 assert.equal(engine.getCity(place,'ES'),null);
 assert.equal(engine.genericPlaceCard(draft,poi).verified,false);
 for(const lang of engine.LANGS){
  for(const pref of [undefined,{saved:false,mustDo:'',lodgingChoice:'recommend',pace:'balanced',localTransport:'recommend'}]){
   const {contract,source,vm,globals}=overnightHarness([draft],{itineraryLang:lang,placePreferences:pref?{[place]:pref}:{}});
   const scoped=source.slice(source.indexOf('function _stayScopedLodging_('),source.indexOf('function _tieValidateBrowser_('));
   const physical=source.slice(source.indexOf('function _v3StayContract_('),source.indexOf('// An excursion can contain a lunch'));
   const generation=source.slice(source.indexOf('function _v288NightCommitments_('),source.indexOf('async function _v3AuditAndRepairPhysicalStay_('));
   const captures=[];
   const builders=vm.runInNewContext(scoped+physical+generation+';({_v3StayContract_,_tieStableRequest_,_v3GeneratePhysicalStay_})',{
    ...globals,_v3BuildPhysicalStayUnits_:()=>[],
    _v3Call_:async(prompt,task)=>{assert.equal(task,'generate');const c=JSON.parse(prompt.split('authoritative JSON:\n')[1].split('\n')[0]);captures.push(c);return JSON.stringify({rows:[{day:1,start:'10:00',end:'11:00',activity:c.place_preference.mustDo}]});},
    parseJSON:JSON.parse,_v3ExtractPlanningUnitRows_:x=>x.rows,_v3StampStayRows_:rows=>rows
   });
   const unit={id:draft.id,parent_stay_id:draft.id,unit_type:'BASE_STAY',physical_destination:place,base_destination:place,physical_key:place.toLowerCase(),country_code:'ES',days:[1],windows:[{day:1,date:draft.startDate,start:'09:00',end:'16:00'}]};
   const tie=builders._tieStableRequest_(contract,unit);
   assert.equal(tie.traveler.place_preference.mustDo,poi);assert.equal(tie.lodging_authority.anchor,'QA lodging address 11');
   const rows=await builders._v3GeneratePhysicalStay_(contract,unit,1);
   assert.equal(rows[0].activity,poi);
   const c=captures[0];assert.equal(c.itinerary_language,lang);assert.equal(c.lodging_base,'QA lodging address 11');assert.equal(c.place_preference.pace,'relaxed');assert.equal(c.place_preference.localTransport,'public');
   assert.equal(c.place_preference.reservations,'QA confirmed reservation 12:00');assert.equal(c.place_preference.avoid,'Steep steps');assert.match(c.place_preference.notes,/fill remaining sightseeing/);
  }
 }
 const paid={saved:true,mustDo:'',lodgingChoice:'hotel',lodgingText:'QA edited lodging',pace:'balanced'};
 const {contract}=overnightHarness([draft],{placePreferences:{[place]:paid}});
 assert.equal(contract.place_preferences[place].mustDo,'');
 assert.equal(contract.place_preferences[place].lodgingText,'QA edited lodging');
 assert.equal(contract.trip_story_stays[0].stay_preference,undefined);
 assert.equal(contract.trip_story_stays[0].lodging_preference,undefined);
});
