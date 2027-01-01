const test=require('node:test');
const assert=require('node:assert/strict');
const engine=require('../public/assets/js/itbmo-smart-journey.js');
const ice=engine.getCity('Reykjavík','IS'),bc=engine.getCity('Barcelona','ES');
const stay={id:'a',place:'Reykjavík',countryCode:'IS',startDate:'2027-01-11',days:4,firstDayReadyTime:'15:00',perDay:Array.from({length:4},()=>({start:'08:00',end:'20:00'})),dayTrips:[{day:2}]};
test('city lookup uses country, accents, and skips unknown cities',()=>{assert.equal(engine.getCity('REYKJAVIK','IS'),ice);assert.equal(engine.getCity('Barcelona','VE'),null);assert.equal(engine.getCity('Unknown','IS'),null)});
test('all catalog items have descriptions in all six languages and distinct identifiers',()=>{for(const city of engine.cities){const items=[...city.attractions,...city.excursions,...city.areas];assert.equal(new Set(items.map(x=>x.id)).size,items.length);for(const item of items)for(const l of engine.LANGS)assert.ok(item.description[l].length>10)}});
test('season is date-specific and whale winter remains conditional',()=>{const a=ice.attractions.find(x=>x.id==='aurora'),w=ice.attractions.find(x=>x.id==='whales');assert.equal(engine.season(a,'2027-07-01'),'unavailable');assert.equal(engine.season(a,'2027-01-01'),'conditional');assert.equal(engine.season(w,'2027-01-01'),'conditional');assert.equal(engine.season(a,''),'conditional')});
test('do not offer a reserved, short, or uncertain transfer window',()=>{const item=ice.excursions[0];assert.deepEqual(engine.eligibleDays(stay,item).map(x=>x.day),[3,4]);assert.deepEqual(engine.eligibleDays(stay,item,{nextStay:{startDate:'2027-01-14'}}).map(x=>x.day),[3]);assert.deepEqual(engine.eligibleDays(stay,item,{nextStay:{startDate:'2027-01-14',departureTime:'11:00'}}).map(x=>x.day),[3])});
test('transit, long range extension, out-of-season and unknown dates never allocate',()=>{assert.deepEqual(engine.eligibleDays({...stay,transitOnly:true},ice.excursions[0]),[]);assert.deepEqual(engine.eligibleDays(stay,ice.excursions.find(x=>x.extension)),[]);assert.deepEqual(engine.eligibleDays(stay,ice.excursions.find(x=>x.id==='landmannalaugar')),[]);assert.deepEqual(engine.eligibleDays({...stay,startDate:'2027-02-31'},ice.excursions[0]),[])});
test('catalog search is accent insensitive and localized',()=>{assert.equal(engine.visibleItems(bc.attractions,'2027-01-01','fr','basilique')[0].id,'sagrada');assert.equal(engine.visibleItems(bc.attractions,'2027-01-01','es','familia')[0].id,'sagrada');assert.ok(!engine.visibleItems(ice.attractions,'2027-07-01','en').some(x=>x.id==='aurora'))});
test('repeated city nodes remain independent and planner input is immutable',()=>{const before=JSON.stringify(stay),other={...stay,id:'b',startDate:'2027-01-20',dayTrips:[],firstDayReadyTime:'08:00'};assert.deepEqual(engine.eligibleDays(other,ice.excursions[0]).map(x=>x.day),[1,2,3,4]);engine.eligibleDays(stay,ice.excursions[0]);assert.equal(JSON.stringify(stay),before)});
test('provisional windows are opt-in and flagged, not presented as confirmed',()=>{const s={...stay,firstDayReadyTime:'',perDay:[],dayTrips:[]};assert.deepEqual(engine.eligibleDays(s,ice.excursions[0]),[]);const days=engine.eligibleDays(s,ice.excursions[0],{allowProvisional:true});assert.deepEqual(days.map(x=>x.day),[2,3,4]);assert.ok(days.every(x=>x.provisional))});

// Guided manual entry must obey the same one-excursion-per-day rule.
const fs=require('node:fs'), vm=require('node:vm');
const plannerSource=fs.readFileSync(require('node:path').join(__dirname,'../public/planner.js'),'utf8');
const helperSource=plannerSource.slice(plannerSource.indexOf('function _tripStoryAvailableDayTrips_('),plannerSource.indexOf('function _tripStoryDayTripStatus_('));
const available=vm.runInNewContext(helperSource+';_tripStoryAvailableDayTrips_');
test('manual and rescheduling day availability excludes other excursions but permits editing itself',()=>{
  const s={days:4,dayTrips:[{day:1},{day:'3'}]};
  assert.deepEqual(Array.from(available(s)),[2,4]);
  assert.deepEqual(Array.from(available(s,0)),[1,2,4]);
  assert.deepEqual(Array.from(available({...s,transitOnly:true})),[]);
  assert.deepEqual(Array.from(available({days:1,dayTrips:[{day:1}]})),[]);
  assert.deepEqual(s.dayTrips,[{day:1},{day:'3'}]);
  assert.match(plannerSource,/if\(!_tripStoryAvailableDayTrips_\(st,dayTripEditIndex\)\.includes\(Number\(dt.day\)\)\)/);
  assert.match(plannerSource,/if\(!_tripStoryAvailableDayTrips_\(st,i\)\.includes\(day\)\)/);
});

test('route selections are city-scoped and excluded when transit or out of season',()=>{
  const s={...stay,smartJourney:{cityId:ice.id,attractionIds:['aurora','hallgrimskirkja','fake']}};
  assert.deepEqual(engine.routeSelection(s).map(x=>x.id),['hallgrimskirkja','aurora']);
  assert.deepEqual(engine.routeSelection({...s,startDate:'2027-07-01'}).map(x=>x.id),['hallgrimskirkja']);
  assert.deepEqual(engine.routeSelection({...s,transitOnly:true}),[]);
  assert.deepEqual(engine.routeSelection({...s,place:'Barcelona',countryCode:'ES'}),[]);
  assert.ok(engine.stayAttractions({...s,startDate:'2027-08-31',days:2},ice,'en').some(x=>x.id==='aurora'));
});
test('chosen attractions seed the existing mustDo field without replacing existing or mixing countries',()=>{
  const s={...stay,smartJourney:{cityId:ice.id,attractionIds:['aurora','hallgrimskirkja']}};
  assert.equal(engine.routeMustDo([s],'Reykjavík',''),'Hallgrímskirkja\nAurora borealis');
  assert.equal(engine.routeMustDo([s],'Reykjavík','My confirmed preferences'),'My confirmed preferences');
  assert.equal(engine.routeMustDo([s,{...s,countryCode:'ES'}],'Reykjavík',''),'');
  assert.equal(engine.routeMustDo([s,{...s,transitOnly:true}],'Reykjavík',''),'Hallgrímskirkja\nAurora borealis');
});
test('capacity estimates exclude reserved excursion days and preserve inputs',()=>{
  const items=ice.attractions.filter(x=>x.id==='perlan');
  const short={...stay,days:1,dayTrips:[{day:1}]}; const before=JSON.stringify(short);
  assert.equal(engine.attractionCapacity(short,items).tight,true);
  assert.equal(engine.attractionCapacity(stay,items).tight,false);
  assert.equal(JSON.stringify(short),before);
});

test('Rovaniemi supports winter and summer without fake seasonal availability',()=>{
  const city=engine.getCity('Rovaniemi','FI');assert.ok(city);
  const winter=engine.visibleItems(city.attractions,'2027-01-05','es');
  const summer=engine.visibleItems(city.attractions,'2027-07-05','es');
  assert.ok(winter.some(x=>x.id==='aurora')&&winter.some(x=>x.id==='husky'));
  assert.ok(!summer.some(x=>['aurora','husky','reindeer'].includes(x.id)));
  assert.ok(summer.some(x=>x.id==='santa-village'));
});
test('photo manifest uses explicit legal metadata and never substitutes unrelated photos',()=>{
  assert.ok(Object.keys(engine.photoManifest).length>=9);
  for(const city of engine.cities)for(const item of [...city.attractions,...city.excursions,...city.areas]){
    const photo=engine.verifiedPhoto(city,item);
    if(photo){assert.ok(photo.author&&photo.subject&&photo.checkedOn);assert.match(photo.source,/commons\.wikimedia\.org\/wiki\/File:/);assert.match(photo.licenseUrl,/creativecommons\.org/);}
  }
  assert.equal(engine.verifiedPhoto(engine.getCity('Barcelona','ES'),{id:'nonexistent'}),null);
});

test('photo queue is exhaustive for missing photos and has stable unique keys',()=>{
const q=engine.catalogPhotoQueue();assert.ok(q.length>0);assert.equal(new Set(q.map(x=>x.cityId+'/'+x.itemId)).size,q.length);
const all=engine.cities.flatMap(c=>[...c.attractions,...c.excursions,...c.areas]);
assert.equal(q.length+Object.keys(engine.photoManifest).length,all.length);
assert.ok(q.every(x=>x.status==='pending'&&x.source.startsWith('https://')));
});
test('new source-backed cities are available in every locale',()=>{
 for(const [name,country] of [['Parigi','FR'],['Kioto','JP'],['Cuzco','PE']]){
  const c=engine.getCity(name,country);assert.ok(c);for(const a of c.attractions)for(const l of engine.LANGS)assert.ok(a.description[l]);
 }
});
test('remote catalog validation rejects missing language, country mismatch and unsafe source',()=>{
const base=structuredClone(engine.getCity('Paris','FR'));base.id='FR-testcity';base.aliases=['TestCity'];
const stay={countryCode:'FR',place:'TestCity'};
let bad=structuredClone(base);delete bad.attractions[0].description.de;assert.equal(engine.registerCity(bad,stay),null);
bad=structuredClone(base);bad.source='javascript:alert(1)';assert.equal(engine.registerCity(bad,stay),null);
assert.equal(engine.registerCity(base,{...stay,countryCode:'DE'}),null);assert.equal(engine.registerCity(base,stay).id,'FR-testcity');assert.equal(engine.getCity('TestCity','FR').id,'FR-testcity');engine.cities.pop();
});
test('smart catalog controls do not replay through legacy builder restore; checkbox saves full checkpoint',()=>{
assert.match(plannerSource,/filter\(el=>!el\.closest\('\.sj-panel'\)&&!/);
assert.match(plannerSource,/onChange:selection=>\{st\.smartJourney=selection;saveBuilderSession\(\);\}/);
assert.match(plannerSource,/filter\(el=>!el\.closest\('\.sj-panel'\)\)\.forEach/);
});
test('first manually reviewed remote city provides complete six-language descriptions and valid schema',()=>{
 const assert=require('node:assert/strict');
 const journey=require('../public/assets/js/itbmo-smart-journey.js');
 const city=require('../docs/smart-catalog-salzburg-reviewed.json');
 const registered=journey.registerCity(city,{place:'Salzburg',countryCode:'AT'});
 assert.equal(registered.id,'AT-salzburg');
 assert.equal(registered.attractions.length,8);
 assert.equal(registered.excursions.length,3);
 assert.equal(registered.areas.length,3);
 assert.equal(journey.catalogPhotoQueue().filter(x=>x.cityId==='AT-salzburg').length,14);
});
test('remote city selections survive reload before catalog hydration',()=>{
 const assert=require('node:assert/strict');
 const journey=require('../public/assets/js/itbmo-smart-journey.js');
 const saved={place:'RemoteQA',countryCode:'AT',smartJourney:{cityId:'AT-remoteqa',attractionIds:['a'],attractionNames:[{id:'a',name:'Saved museum'},{id:'b',name:'Not selected'}]}};
 assert.equal(journey.routeMustDo([saved],'RemoteQA',''),'Saved museum');
 assert.equal(journey.routeMustDo([saved],'RemoteQA','Manual preference'),'Manual preference');
 assert.equal(journey.routeMustDo([{...saved,transitOnly:true}],'RemoteQA',''),'');
});
test('remote catalog hydrates all three independently resumed panels and ignores detached screens',async()=>{
 const city=structuredClone(require('../docs/smart-catalog-salzburg-reviewed.json'));
 city.id='AT-resumedqa';city.aliases=['ResumedQA'];
 const stay={place:'ResumedQA',countryCode:'AT',days:4,startDate:'2027-01-19',dayTrips:[]};
 const origDoc=global.document,origFetch=global.fetch;
 class El {
   constructor(tag){this.tag=tag;this.children=[];this.isConnected=true;this.value='';this.textContent='';}
   append(...x){this.children.push(...x);}
   prepend(...x){this.children.unshift(...x);}
   replaceChildren(...x){this.children=x;}
   setAttribute(){}
   remove(){this.isConnected=false;}
 }
 let resolveFetch,calls=0;
 global.document={createElement:t=>new El(t),createTextNode:t=>t};
 global.fetch=()=>{calls++;return new Promise(r=>{resolveFetch=r;});};
 try{
   const route=new El('div'),trips=new El('div'),prefs=new El('div'),detached=new El('div');
   const common={stay,lang:'en'};
   assert.ok(engine.mountRoutePreferences(route,{...common,onChange(){}}));
   assert.ok(engine.mountExcursions(trips,{...common,onSelect(){}}));
   assert.ok(engine.mountPreferences(prefs,{...common,mustDo:new El('textarea'),lodgingText:new El('input'),lodgingChoice:new El('select')}));
   engine.mountExcursions(detached,{...common,onSelect(){}});
   detached.isConnected=false;
   await Promise.resolve(); // Optional fetch starts outside the synchronous builder path.
   assert.equal(calls,1);
   assert.match(route.children[0].textContent,/Looking for verified/);
   resolveFetch({ok:true,json:async()=>({ok:true,status:'published',city})});
   await new Promise(r=>setImmediate(r));
   assert.ok(route.children.some(x=>x.tag==='details'));
   assert.ok(trips.children.some(x=>x.tag==='section'));
   assert.ok(prefs.children.some(x=>x.tag==='section'));
   assert.equal(detached.children.length,1);
 }finally{global.document=origDoc;global.fetch=origFetch;}
});
test('pre-payment details survive JSON resume and seed paid preferences without tokens',()=>{
 const st={...stay,routePreferences:{identity:'IS:reykjavik',lodgingChoice:'hotel',lodgingText:'Hotel A',localTransport:'public',pace:'relaxed',mustDo:'Museum A',reservations:'Jan 12 10:00',avoid:'Steep hills',notes:'Children'},smartJourney:{cityId:ice.id,attractionIds:['hallgrimskirkja']}};
 const copy=JSON.parse(JSON.stringify(st)),before=JSON.stringify(copy);
 assert.deepEqual(engine.routePreferenceSeed([copy],'Reykjavík'),{mustDo:'Hallgrímskirkja\nMuseum A',reservations:'Jan 12 10:00',avoid:'Steep hills',notes:'Children',lodgingChoice:'hotel',lodgingText:'Hotel A',localTransport:'public',pace:'relaxed'});
 assert.equal(JSON.stringify(copy),before);
 assert.deepEqual(engine.routePreferenceSeed([{...copy,place:'Akureyri'}],'Akureyri'),{});
 assert.deepEqual(engine.routePreferenceSeed([{...copy,transitOnly:true}],'Reykjavík'),{});
 assert.deepEqual(engine.routePreferenceSeed([copy,{...copy,countryCode:'CA'}],'Reykjavík'),{});
 assert.match(plannerSource,/routePreferenceSeed\?\.\(engine.state.tripStory\?\.stays/);
 assert.match(plannerSource,/onChange:details=>\{st\.routePreferences=details;saveBuilderSession\(\);\}/);
});
test('repeated stays do not guess conflicting scalar details and manual destinations work',()=>{
 const st={place:'Unknown',countryCode:'AT',routePreferences:{identity:'AT:unknown',pace:'relaxed',lodgingChoice:'hotel',lodgingText:'A',mustDo:'Museum'}};
 const other={...st,routePreferences:{...st.routePreferences,pace:'intense',lodgingText:'B',mustDo:'Museum\nPark'}};
 assert.deepEqual(engine.routePreferenceSeed([st,other],'Unknown'),{mustDo:'Museum\nPark'});
 assert.equal(engine.routeDraft({...st,place:'Other'}).pace,undefined);
});

test('route seed replaces untouched defaults but never confirmed or explicit paid choices',()=>{
 const defaults={saved:false,localTransport:'recommend',pace:'balanced',lodgingChoice:'',lodgingText:''};
 const seed={localTransport:'public',pace:'relaxed',lodgingChoice:'area',lodgingText:'Center'};
 assert.deepEqual(engine.mergeRoutePreferenceSeed(defaults,defaults,seed),{saved:false,...seed});
 assert.deepEqual(engine.mergeRoutePreferenceSeed(defaults,{...defaults,saved:true},seed),{...defaults,saved:true});
 assert.equal(engine.mergeRoutePreferenceSeed(defaults,{...defaults,localTransport:'car'},seed).localTransport,'car');
});

test('actual engine lodging default recommend does not mask a selected pre-checkout lodging type',()=>{
 const defaults={saved:false,lodgingChoice:'',lodgingText:''};
 const seed={lodgingChoice:'area',lodgingText:'Eixample'};
 assert.deepEqual(engine.mergeRoutePreferenceSeed(defaults,{saved:false,lodgingChoice:'recommend'},seed),{saved:false,...seed});
 assert.equal(engine.mergeRoutePreferenceSeed(defaults,{saved:true,lodgingChoice:'recommend'},seed).lodgingChoice,'recommend');
});

test('physical stay contract inherits traveler mobility without importing base must-dos or reservations into excursions',()=>{
  const source=plannerSource.slice(plannerSource.indexOf('function _stayScopedLodging_('),plannerSource.indexOf('function _tieStableRequest_('))+plannerSource.slice(plannerSource.indexOf('function _v3StayContract_('),plannerSource.indexOf('// An excursion can contain a lunch'));
  const build=vm.runInNewContext('function _v3PhysicalKey_(s){return String(s||"").toLowerCase()};function _arePoiAliases_(a,b){return a===b};'+source+';_v3StayContract_');
  const base={pace:'relaxed',localTransport:'public',avoid:'Steep hills',notes:'Prefer short walks',lodgingChoice:'area',lodgingText:'Eixample',mustDo:'Sagrada Família',reservations:'Feb 11 14:00'};
  const excursion={pace:'balanced',mustDo:'Cathedral'};
  const contract={place_preferences:{Barcelona:base,Girona:excursion}};
  const unit={physical_destination:'Girona',physical_key:'girona',base_destination:'Barcelona',unit_type:'DAY_TRIP',days:[3],windows:[]};
  const out=build(contract,unit);
  assert.equal(out.place_preference.mustDo,'Cathedral');
  assert.equal(out.lodging_base,'Eixample');
  assert.equal(out.base_mobility_context.avoid,'Steep hills');
  assert.equal(out.base_mobility_context.pace,'relaxed');
  assert.equal(out.base_mobility_context.mustDo,undefined);
  assert.equal(out.base_mobility_context.reservations,undefined);
  assert.match(out.preference_execution_policy.confirmed_reservations,/at least 15 minutes/);
  assert.equal(build({place_preferences:{Barcelona:base}},unit).place_preference,null);
  const same=build(contract,{...unit,physical_destination:'Barcelona',physical_key:'barcelona',unit_type:'BASE_STAY'});
  assert.equal(same.place_preference.reservations,'Feb 11 14:00');
  assert.equal(same.base_mobility_context,null);
});

test('suggested excursions protect confirmed reservation dates in all six languages and ISO',()=>{
  const s={place:'Barcelona',countryCode:'ES',startDate:'2027-03-10',days:3,firstDayReadyTime:'08:00',perDay:Array.from({length:3},()=>({start:'08:00',end:'21:00'})),dayTrips:[]};
  const trip=bc.excursions.find(x=>x.id==='girona');
  for(const date of ['11 de marzo de 2027','March 11, 2027','11. März 2027','11 mars 2027','11 de março de 2027','11 marzo 2027','2027-03-11','11/03/2027','11.03.2027','Mar 11']){
    const input={...s,routePreferences:{identity:'ES:barcelona',reservations:'Sagrada Família '+date+' 14:00'}};
    assert.deepEqual([...engine.reservationDates(input)],['2027-03-11'],date);
    assert.deepEqual(engine.eligibleDays(input,trip).map(x=>x.day),[1,3],date);
  }
  const wrongYear={...s,routePreferences:{identity:'ES:barcelona',reservations:'11. März 2028 14:00'}};
  assert.equal(engine.reservationDates(wrongYear).size,0);
  assert.equal(engine.reservationDates({...s,routePreferences:{identity:'ES:other',reservations:'2027-03-11'}}).size,0);
  assert.equal(engine.reservationDates({...s,routePreferences:{identity:'ES:barcelona',reservations:'14:00'}}).size,0);
});

test('session revalidation does not broadcast sign-in or clear another active planner for the same account',()=>{
  const code=plannerSource.slice(plannerSource.indexOf('function _preserveSamePlannerUser_('),plannerSource.indexOf('async function restoreITBMOSession('));
  const same=vm.runInNewContext(code+';_preserveSamePlannerUser_');
  assert.equal(same({id:'qa'},{id:'qa'}),true);
  assert.equal(same({id:'qa'},{id:'other'}),false);
  assert.equal(same(null,{id:'qa'}),false);
  assert.match(plannerSource,/restoreITBMOSession\(\{broadcast=false,preserveActiveForSameUser=false\}/);
  assert.match(plannerSource,/restoreITBMOSession\(\{broadcast:false,preserveActiveForSameUser:true\}\)/);
  assert.match(plannerSource,/if\(preserveActiveForSameUser && _preserveSamePlannerUser_\(previousUser,currentUser\)\)return;/);
  assert.match(plannerSource,/if\(!\$checkoutModal \|\| !currentTripId\) return;/);
  const checkout=plannerSource.slice(plannerSource.indexOf('async function renderPayPalButtonsIfAvailable('),plannerSource.indexOf('createOrder: async()=>')+2800);
  assert.match(checkout,/const checkoutTripId=currentTripId/);
  assert.match(checkout,/trip_id:checkoutTripId/g);
  assert.match(checkout,/if\(currentTripId!==checkoutTripId\)throw new Error\('CHECKOUT_TRIP_CHANGED'\)/);
});

test('approved remote catalog photos are bound to the exact city and item; raw evidence stays hidden',()=>{
 const city={id:'IT-rome'},item={id:'colosseum'},photo={status:'ready',cityId:city.id,itemId:item.id,url:'https://upload.wikimedia.org/wikipedia/commons/thumb/x/example.jpg',source:'https://commons.wikimedia.org/wiki/File:Example.jpg',license:'CC BY-SA 4.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/',subject:'Colosseum',author:'Photographer',checkedOn:'2026-12-20'};
 assert.equal(engine.verifiedPhoto(city,{...item,photo}),photo);
 assert.equal(engine.verifiedPhoto(city,{...item,photo:{...photo,status:'quality_review'}}),null);
 assert.equal(engine.verifiedPhoto(city,{...item,photo:{...photo,cityId:'IT-florence'}}),null);
 assert.equal(engine.verifiedPhoto(city,{...item,photo:{...photo,licenseUrl:'https://creativecommons.org/licenses/by/4.0/'}}),null);
 assert.equal(engine.verifiedPhoto(city,{...item,photo:{...photo,url:'http://upload.wikimedia.org/example.jpg'}}),null);
});

test('all agreed taxonomy facets are accepted and multiple categories never duplicate a place',()=>{
 const city=structuredClone(engine.getCity('Paris','FR'));
 city.id='FR-taxonomytest';city.aliases=['TaxonomyTest'];
 city.attractions[0].categories=['heritage','art','imperdibles','science','craft','industrial','rural','eco','sport','archaeology','hidden','unique','family','shopping','urban','adventure'];
 const stay={countryCode:'FR',place:'TaxonomyTest',startDate:'2027-01-01',days:3};
 assert.ok(engine.registerCity(city,stay));
 for(const k of city.attractions[0].categories)assert.equal(engine.stayAttractions(stay,city,'es','',k).filter(x=>x.id===city.attractions[0].id).length,1);
 assert.ok(engine.categoryOptions(city.attractions,'attractions').includes('science'));
 assert.ok(!engine.categoryOptions(city.attractions,'attractions').includes('lodging'));
 assert.deepEqual(engine.itemCategories({category:'nature',categories:['nature'],months:[1]},'attractions'),['nature','seasonal']);
 engine.cities.pop();
});
test('taxonomy validation rejects duplicates, malformed arrays and unknown categories',()=>{
 const base=structuredClone(engine.getCity('Paris','FR'));base.id='FR-taxonomytest';base.aliases=['TaxonomyTest'];
 const stay={countryCode:'FR',place:'TaxonomyTest'};
 for(const categories of [['science','science'],['unknown'],'science',null]){
  const city=structuredClone(base);city.attractions[0].categories=categories;assert.equal(engine.registerCity(city,stay),null);
 }
 const city=structuredClone(base);city.attractions[0]=null;assert.equal(engine.registerCity(city,stay),null);
});

test('unknown durations are flagged rather than silently presented as known, and localized names are searchable',()=>{
 const city=structuredClone(engine.getCity('Paris','FR'));const item=city.attractions[0];item.minutes=null;item.labelByLanguage={de:'Einzigartiges Bauwerk'};
 const stay={countryCode:'FR',place:'Paris',startDate:'2027-01-01',days:3};
 assert.equal(engine.attractionCapacity(stay,[item]).unknownDurations,1);
 assert.equal(engine.stayAttractions(stay,city,'de','Einzigartiges Bauwerk').length,1);
});

test('catalog localization accepts future locale keys and regional fallback without changing existing language output',()=>{
 const journey=require('../public/assets/js/itbmo-smart-journey.js');
 assert.equal(journey.L({en:'Museum',ja:'博物館'},'ja'),'博物館');
 assert.equal(journey.L({en:'Museum',pt:'Museu'},'pt-BR'),'Museu');
 assert.equal(journey.L({en:'Museum','zh-hans':'博物馆'},'zh-Hans'),'博物馆');
 assert.equal(journey.L({en:'Museum'},'nl'),'Museum');
});

test('Reykjanes corridor exposes eight historical and extension candidates in preliminary order and all languages',()=>{
 const item=ice.excursions.find(x=>x.id==='reykjanes');
 assert.deepEqual(item.corridor.stops.map(x=>x.id),['gardskagi','bridge-between-continents','gunnuhver','reykjanesviti','brimketill','blue-lagoon','seltun','kleifarvatn']);
 for(const stop of item.corridor.stops){for(const lang of engine.LANGS)assert.ok(stop.labelByLanguage[lang]);assert.match(stop.source,/^https:/);}
 assert.equal(item.corridor.returnToBase,true);
});
test('all selections are persisted by stable ID and canonical order, with no silent dropping',()=>{
 const all=['blue-lagoon','brimketill','gunnuhver','reykjanesviti','bridge-between-continents','gardskagi','kleifarvatn','seltun'];
 const selection=engine.corridorSelection(stay,'reykjanes',all);
 assert.deepEqual(selection.stopIds,['gardskagi','bridge-between-continents','gunnuhver','reykjanesviti','brimketill','blue-lagoon','seltun','kleifarvatn']);
 const dt=JSON.parse(JSON.stringify({place:'Reykjanes / Blue Lagoon',countryCode:'IS',corridorSelection:selection}));
 const manifest=engine.corridorManifest(stay,dt);
 assert.equal(manifest.orderedStops.length,8);assert.equal(manifest.returnToBase,true);assert.equal(manifest.liveAccessConfirmed,false);assert.equal(manifest.automaticPlacementAllowed,false);assert.ok(manifest.serviceNeeds.includes('restrooms')&&manifest.serviceNeeds.includes('fuel'));
});
test('selection rejects missing, duplicate, foreign and out-of-scope stop IDs',()=>{
 for(const bad of [[],['gunnuhver','gunnuhver'],['unrelated']])assert.equal(engine.corridorSelection(stay,'reykjanes',bad),null);
 assert.equal(engine.corridorSelection({...stay,transitOnly:true},'reykjanes',['gunnuhver']),null);
 assert.equal(engine.corridorSelection({...stay,countryCode:'ES'},'reykjanes',['gunnuhver']),null);
 const selection=engine.corridorSelection(stay,'reykjanes',['gunnuhver']);
 assert.equal(engine.corridorManifest(stay,{place:'Unrelated',corridorSelection:selection}),null);
 assert.equal(engine.corridorManifest(stay,{place:'Reykjanes / Blue Lagoon',countryCode:'ES',corridorSelection:selection}),null);
});
test('selected subset stays in order and excluded stops are not reintroduced',()=>{
 const selection=engine.corridorSelection(stay,'reykjanes',['blue-lagoon','gunnuhver']);
 const m=engine.corridorManifest(stay,{place:'Reykjanes / Blue Lagoon',corridorSelection:selection});
 assert.deepEqual(m.orderedStops.map(x=>x.id),['gunnuhver','blue-lagoon']);
 assert.deepEqual(m.excludedStopIds,['gardskagi','bridge-between-continents','reykjanesviti','brimketill','seltun','kleifarvatn']);
 assert.equal(m.orderedStops[1].requiresReservation,true);
 assert.deepEqual(engine.corridorVisitEstimate(m.orderedStops),{min:150,max:225,travelIncluded:false,breaksIncluded:false});
});
function testManifest(){
 const item=ice.excursions.find(x=>x.id==='reykjanes');
 return engine.corridorManifest(stay,{place:item.name,corridorSelection:engine.corridorSelection(stay,item.id,item.corridor.stops.filter(x=>!['gardskagi','seltun','kleifarvatn'].includes(x.id)).map(x=>x.id))});
}
function syntheticLegs(m,minutes=20){
 const ids=['@base',...m.orderedStops.map(x=>x.id)],out={};
 for(const a of ids)for(const b of ids)if(a!==b)out[a+'>'+b]=minutes;
 return out;
}
test('budget adds every leg including base return, max dwell and breaks; no confirmed availability',()=>{
 const m=testManifest(),legMinutes=syntheticLegs(m);
 const result=engine.corridorBudget(m,{availableMinutes:540,legMinutes,breakMinutes:60});
 assert.equal(result.estimatedMinutes,495);assert.equal(result.state,'estimated_budget_fits');assert.equal(result.automaticPlacementAllowed,false);assert.deepEqual(result.suggestedRemovals,[]);
});
test('budget suggests optional removals without changing selection and never assumes a reservation is unbooked',()=>{
 const m=testManifest(),legMinutes=syntheticLegs(m),before=JSON.stringify(m);
 const result=engine.corridorBudget(m,{availableMinutes:450,legMinutes,breakMinutes:60});
 assert.equal(result.state,'recommend_optional_removals');assert.deepEqual(result.suggestedRemovals,['brimketill']);assert.equal(result.selectedStopIds.length,5);assert.equal(JSON.stringify(m),before);
 const shorter=engine.corridorBudget(m,{availableMinutes:300,legMinutes,breakMinutes:60});
 assert.equal(shorter.state,'insufficient_budget_needs_review');assert.ok(!shorter.suggestedRemovals.includes('blue-lagoon'));
});
test('explicitly unbooked optional visit can be suggested for removal, confirmed one cannot',()=>{
 const m=testManifest(),legMinutes=syntheticLegs(m),availableMinutes=300;
 assert.deepEqual(engine.corridorBudget(m,{availableMinutes,legMinutes,breakMinutes:60,unbookedStopIds:['blue-lagoon']}).suggestedRemovals,['blue-lagoon']);
 const r=engine.corridorBudget(m,{availableMinutes,legMinutes,breakMinutes:60,unbookedStopIds:['blue-lagoon'],confirmedStopIds:['blue-lagoon','brimketill']});
 assert.deepEqual(r.suggestedRemovals,[]);assert.equal(r.state,'insufficient_budget_needs_review');
});
test('no estimated route budget without all legs including return',()=>{
 const m=testManifest(),legMinutes=syntheticLegs(m);delete legMinutes['blue-lagoon>@base'];
 assert.equal(engine.corridorBudget(m,{availableMinutes:540,legMinutes,breakMinutes:60}).state,'route_time_pending');
 assert.equal(engine.corridorBudget(m,{availableMinutes:540}).state,'route_time_pending');
});
test('optional removal cannot assume an unknown bypass leg',()=>{
 const m=testManifest(),legMinutes=syntheticLegs(m);delete legMinutes['reykjanesviti>blue-lagoon'];
 const r=engine.corridorBudget(m,{availableMinutes:450,legMinutes,breakMinutes:60});
 assert.equal(r.state,'insufficient_budget_needs_review');assert.deepEqual(r.suggestedRemovals,[]);
});
test('select all, clear, individual checkbox and persisted editing behave in DOM',()=>{
 class El {constructor(tag){this.tag=tag;this.children=[];this.value='';this.checked=false;}append(...x){this.children.push(...x);}prepend(...x){this.children.unshift(...x);}replaceChildren(...x){this.children=x;}setAttribute(){}}
 const old=global.document;global.document={createElement:t=>new El(t)};
 const walk=(el,tag)=>[...(el.tag===tag?[el]:[]),...el.children.flatMap(x=>typeof x==='object'?walk(x,tag):[])];
 try{
  const host=new El('div'),selection=engine.corridorSelection(stay,'reykjanes',['gunnuhver']),dt={place:'Reykjanes / Blue Lagoon',corridorSelection:selection};let result;
  assert.ok(engine.mountSavedCorridor(host,{stay,dt,lang:'es',onChange:x=>result=x}));assert.deepEqual(result.stopIds,['gunnuhver']);
  const buttons=walk(host,'button'),boxes=walk(host,'input');assert.equal(boxes.length,8);
  buttons[0].onclick();assert.equal(result.stopIds.length,8);
  boxes[2].checked=false;boxes[2].onchange();assert.ok(!result.stopIds.includes('gunnuhver'));
  buttons[1].onclick();assert.equal(result,null);
 }finally{global.document=old;}
});
test('planner saves corridor IDs and forwards canonical manifest into generation contract',()=>{
 assert.match(plannerSource,/onSelect:\(item,day,selection\)=>/);
 assert.match(plannerSource,/if\(selection\)dt\.corridorSelection=selection/);
 assert.match(plannerSource,/corridor:globalThis\.ITBMOSmartJourney\?\.corridorManifest\?\.\(st,dt\)\|\|null/);
 assert.match(plannerSource,/SELECTED DAY-TRIP CORRIDOR/);
 assert.match(plannerSource,/Do not silently add excluded stops/);
});

test('corridor day window uses actual traveler day boundaries, arrival and next transfer',()=>{
 const s={...stay,dayTrips:[]};
 assert.deepEqual(engine.corridorDayWindow(s,1),{date:'2027-01-11',start:900,end:1200,availableMinutes:300});
 assert.deepEqual(engine.corridorDayWindow(s,4,{nextStay:{departureDate:'2027-01-14',departureTime:'15:00'}}),{date:'2027-01-14',start:480,end:840,availableMinutes:360});
 assert.equal(engine.corridorDayWindow(s,4,{nextStay:{departureDate:'2027-01-14'}}),null);
 assert.equal(engine.corridorDayWindow({...s,perDay:[]},3),null);
 assert.equal(engine.corridorDayWindow(s,3,{dt:{_itbmo_user_outbound_departure_time:'11:00',_itbmo_user_return_arrival_time:'16:00'}}).availableMinutes,300);
});
test('preflight never claims route fit without travel data and warns on visit-only exhaustion',()=>{
 const m=engine.corridorManifest(stay,{place:'Reykjanes / Blue Lagoon',countryCode:'IS',corridorSelection:engine.corridorSelection(stay,'reykjanes',['gunnuhver','blue-lagoon'])});
 assert.equal(engine.corridorPreflight(m.orderedStops,null).state,'day_window_pending');
 assert.equal(engine.corridorPreflight(m.orderedStops,{availableMinutes:150}).state,'minimum_visits_exhaust_window');
 assert.equal(engine.corridorPreflight(m.orderedStops,{availableMinutes:200}).state,'visit_duration_tight');
 assert.deepEqual(engine.corridorPreflight(m.orderedStops,{availableMinutes:600}),{min:150,max:225,travelIncluded:false,breaksIncluded:false,automaticPlacementAllowed:false,availableMinutes:600,state:'route_time_pending'});
});
function timelineFixture(){
 const selected=['gunnuhver','blue-lagoon'];
 const manifest=engine.corridorManifest(stay,{place:'Reykjanes / Blue Lagoon',countryCode:'IS',corridorSelection:engine.corridorSelection(stay,'reykjanes',selected)});
 const date='2027-01-12';
 return {manifest,input:{window:{date,start:480,end:900},legMinutes:{'@base>gunnuhver':60,'gunnuhver>blue-lagoon':20,'blue-lagoon>@base':55},accessByStop:{gunnuhver:{date,windows:[{start:540,end:650}]},'blue-lagoon':{date,windows:[{start:650,end:850}]}},breakBefore:{gunnuhver:0,'blue-lagoon':15,'@return':15},confirmedBookings:{'blue-lagoon':{date,start:660,end:780}}}};
}
test('timeline includes verified-input travel, visits, breaks, waiting, booked slot and return',()=>{
 const {manifest,input}=timelineFixture(),before=JSON.stringify({manifest,input});
 const r=engine.corridorTimeline(manifest,input);
 assert.equal(r.state,'conditional_all_stops_fit');assert.equal(r.returnMinute,850);assert.equal(r.remainingMinutes,50);
 assert.deepEqual(r.visits.map(v=>[v.stopId,v.startMinute,v.endMinute,v.waitingMinutes]),[['gunnuhver',540,585,0],['blue-lagoon',660,780,40]]);
 assert.equal(r.automaticPlacementAllowed,false);assert.equal(r.liveAccessConfirmed,false);assert.equal(JSON.stringify({manifest,input}),before);
});
test('timeline tries shorter visits before declaring conflict without changing booked appointment',()=>{
 const {manifest,input}=timelineFixture();
 input.confirmedBookings['blue-lagoon'].start=605;input.confirmedBookings['blue-lagoon'].end=725;
 input.accessByStop['blue-lagoon'].windows=[{start:600,end:850}];
 input.breakBefore['blue-lagoon']=0;
 const r=engine.corridorTimeline(manifest,input);assert.equal(r.state,'conditional_all_stops_fit'); // 585 + 20 = 605
 input.confirmedBookings['blue-lagoon'].start=595;input.confirmedBookings['blue-lagoon'].end=715;
 input.accessByStop['blue-lagoon'].windows=[{start:590,end:850}];
 const shorter=engine.corridorTimeline(manifest,input);assert.equal(shorter.state,'conditional_all_stops_fit_shorter_visits');assert.equal(shorter.visits[0].endMinute,570);assert.equal(shorter.visits[1].startMinute,595);
});
test('timeline fails closed for missing travel, missing breaks, dates and booking',()=>{
 for(const [mutate,reason] of [[i=>delete i.legMinutes['blue-lagoon>@base'],'missing_leg'],[i=>delete i.breakBefore['@return'],'missing_break_plan'],[i=>i.accessByStop.gunnuhver.date='2027-01-13','missing_date_access'],[i=>delete i.confirmedBookings['blue-lagoon'],'reservation_pending']]){
  const {manifest,input}=timelineFixture();mutate(input);assert.equal(engine.corridorTimeline(manifest,input).reason,reason);
 }
});
test('timeline never moves a fixed reservation or ignores closures or late return',()=>{
 const {manifest,input}=timelineFixture();
 input.accessByStop.gunnuhver.windows=[];assert.equal(engine.corridorTimeline(manifest,input).state,'date_access_conflict');
 input.accessByStop.gunnuhver.windows=[{start:640,end:700}];assert.equal(engine.corridorTimeline(manifest,input).reason,'fixed_booking_conflict');
 input.accessByStop.gunnuhver.windows=[{start:540,end:650}];input.window.end=840;assert.equal(engine.corridorTimeline(manifest,input).reason,'return_after_day_end');
});

function optimizeFixture(){
 const selected=['gardskagi','bridge-between-continents','gunnuhver','reykjanesviti','brimketill','seltun','kleifarvatn'];
 const manifest=engine.corridorManifest(stay,{place:'Reykjanes / Blue Lagoon',countryCode:'IS',corridorSelection:engine.corridorSelection(stay,'reykjanes',selected)});
 const date='2027-01-12',ids=['@base',...selected],legMinutes={},accessByStop={},breakBefore={'@return':15};
 for(const a of ids)for(const b of ids)if(a!==b)legMinutes[a+'>'+b]=20;
 for(const id of selected){accessByStop[id]={date,windows:[{start:480,end:1200}]};breakBefore[id]=0;}
 return {manifest,input:{window:{date,start:480,end:800},legMinutes,accessByStop,breakBefore,confirmedBookings:{}}};
}
test('exact optimizer keeps every stop when shorter visits make the circuit feasible',()=>{
 const {manifest,input}=optimizeFixture();input.window.end=855;
 const r=engine.corridorOptimize(manifest,input);
 assert.equal(r.state,'conditional_all_stops_fit_shorter_visits');assert.deepEqual(r.suggestedRemovals,[]);
});
test('exact optimizer keeps maximum possible optional stops, protects core and user locks, leaves selection unchanged',()=>{
 const {manifest,input}=optimizeFixture(),before=JSON.stringify(manifest);
 const result=engine.corridorOptimize(manifest,input,{lockedStopIds:['kleifarvatn']});
 assert.equal(result.state,'recommend_optional_removals');assert.equal(result.requiresTravelerApproval,true);
 assert.ok(result.retainedStopIds.includes('kleifarvatn'));
 assert.ok(manifest.orderedStops.filter(x=>x.priority==='core').every(x=>result.retainedStopIds.includes(x.id)));
 assert.equal(JSON.stringify(manifest),before);
 // Exhaustive fixture oracle: no feasible subset with more retained stops.
 const optional=manifest.orderedStops.filter(x=>x.priority==='optional'&&x.id!=='kleifarvatn');
 let max=0;for(let mask=0;mask<2**optional.length;mask++){
  const kept=manifest.orderedStops.filter(x=>!optional.includes(x)||mask&(1<<optional.indexOf(x)));
  const t=engine.corridorTimeline({...manifest,orderedStops:kept},input);
  if(t.state.startsWith('conditional_all_stops_fit'))max=Math.max(max,kept.length);
 }
 assert.equal(result.retainedStopIds.length,max);
});
test('optimizer does not guess bypass legs and cannot discard core to force a route',()=>{
 const {manifest,input}=optimizeFixture();
 delete input.legMinutes['@base>gunnuhver'];
 assert.equal(engine.corridorOptimize(manifest,input).reason,'incomplete_bypass_matrix');
 input.legMinutes['@base>gunnuhver']=20;input.window.end=540;
 assert.equal(engine.corridorOptimize(manifest,input).state,'no_feasible_protected_route');
});
test('optimizer can recommend omitting an optional closed stop only with complete remaining constraints',()=>{
 const {manifest,input}=optimizeFixture();input.accessByStop.gardskagi.windows=[];
 const r=engine.corridorOptimize(manifest,input);assert.equal(r.state,'recommend_optional_removals');assert.ok(r.suggestedRemovals.includes('gardskagi'));
 input.accessByStop.gunnuhver.windows=[];assert.equal(engine.corridorOptimize(manifest,input).state,'no_feasible_protected_route');
});

test('excursion search redraw preserves selected stops and selected day, including explicit clear',()=>{
 class El {constructor(tag){this.tag=tag;this.children=[];this.value='';this.checked=false;this.textContent='';}append(...x){this.children.push(...x);}prepend(...x){this.children.unshift(...x);}replaceChildren(...x){this.children=x;}setAttribute(){}}
 const old=global.document;global.document={createElement:t=>new El(t),createTextNode:t=>t};
 const walk=(el,tag)=>[...(el.tag===tag?[el]:[]),...el.children.flatMap(x=>x&&typeof x==='object'?walk(x,tag):[])];
 try{
  const host=new El('div');let selected;
  assert.ok(engine.mountExcursions(host,{stay:{...stay,dayTrips:[]},lang:'en',onSelect:(item,day,selection)=>{selected={item,day,selection}}}));
  const q=walk(host,'input').find(x=>x.type==='search');
  const get=()=>walk(host,'div').find(x=>x.className==='sj-card'&&walk(x,'strong').some(y=>y.textContent.includes('Reykjanes')));
  let card=get();assert.ok(card);
  walk(card,'button')[0].onclick();assert.equal(walk(card,'input').filter(x=>x.checked).length,8);
  const day=walk(card,'select')[0];day.value='4';day.onchange();
  q.value='not-a-real-excursion';q.oninput();assert.equal(get(),undefined);
  q.value='';q.oninput();card=get();assert.equal(walk(card,'input').filter(x=>x.checked).length,8);assert.equal(Number(walk(card,'select')[0].value),4);
  walk(card,'button').at(-1).onclick();assert.equal(selected.day,4);assert.equal(selected.selection.stopIds.length,8);
  walk(card,'button')[1].onclick();q.value='reykjanes';q.oninput();card=get();
  assert.equal(walk(card,'input').filter(x=>x.checked).length,0);assert.equal(walk(card,'button').at(-1).disabled,true);
 }finally{global.document=old;}
});
test('explicitly empty saved corridor remains editable without producing a valid manifest',()=>{
 class El {constructor(tag){this.tag=tag;this.children=[];this.value='';this.checked=false;}append(...x){this.children.push(...x);}prepend(...x){this.children.unshift(...x);}replaceChildren(...x){this.children=x;}setAttribute(){}}
 const old=global.document;global.document={createElement:t=>new El(t)};
 const walk=(el,tag)=>[...(el.tag===tag?[el]:[]),...el.children.flatMap(x=>x&&typeof x==='object'?walk(x,tag):[])];
 try{
  const dt={place:'Reykjanes / Blue Lagoon',countryCode:'IS',corridorSelection:{...engine.corridorSelection(stay,'reykjanes',['gunnuhver']),stopIds:[]}};
  const host=new El('div');let result='unset';assert.equal(engine.corridorManifest(stay,dt),null);
  assert.ok(engine.mountSavedCorridor(host,{stay,dt,lang:'es',onChange:x=>result=x}));assert.equal(result,null);
  walk(host,'button')[0].onclick();assert.equal(result.stopIds.length,8);
 }finally{global.document=old;}
});
test('optimizer rejects invalid or duplicate traveler locks even when all stops fit',()=>{
 const {manifest,input}=timelineFixture();
 for(const lockedStopIds of [['nonexistent'],['gunnuhver','gunnuhver'],null])assert.equal(engine.corridorOptimize(manifest,input,{lockedStopIds}).reason,'invalid_locked_stops');
});

test('guided main-stop selection adds recommendations without removing chosen optional visits; warnings follow time evidence',()=>{
 class El {constructor(tag){this.tag=tag;this.children=[];this.value='';this.checked=false;this.textContent='';}append(...x){this.children.push(...x);}prepend(...x){this.children.unshift(...x);}replaceChildren(...x){this.children=x;}setAttribute(k,v){this[k]=v;}}
 const old=global.document;global.document={createElement:t=>new El(t)};
 const walk=(el,tag)=>[...(el.tag===tag?[el]:[]),...el.children.flatMap(x=>x&&typeof x==='object'?walk(x,tag):[])];
 try{
  const s={...stay,perDay:stay.perDay.map(x=>({...x})),dayTrips:[]};
  const dt={day:3,place:'Reykjanes / Blue Lagoon',countryCode:'IS',corridorSelection:engine.corridorSelection(s,'reykjanes',['brimketill','blue-lagoon'])};
  const host=new El('div');let result,refresh;assert.ok(engine.mountSavedCorridor(host,{stay:s,dt,lang:'en',onChange:x=>result=x,onBudgetRefresh:f=>refresh=f}));
  const [all,none,recommended]=walk(host,'button');
  assert.match(recommended.textContent,/Add main stops/);
  recommended.onclick();assert.ok(result.stopIds.includes('brimketill'));assert.ok(result.stopIds.includes('blue-lagoon'));assert.ok(result.stopIds.includes('gunnuhver'));assert.equal(recommended.disabled,true);
  const paragraphs=walk(host,'p');const count=paragraphs.find(x=>x.textContent.startsWith('Stops selected')),budget=paragraphs.find(x=>x.textContent.startsWith('Day window'));
  assert.ok(count);assert.match(count.textContent,/5\/8/);assert.ok(budget);assert.doesNotMatch(budget.textContent,/Review these optional stops/);
  s.perDay[2]={start:'08:00',end:'10:00'};refresh();
  assert.match(budget.textContent,/Review these optional stops/);assert.match(budget.textContent,/Brimketill/);assert.doesNotMatch(budget.textContent,/Blue Lagoon/);
  assert.equal(result.stopIds.length,5);none.onclick();assert.match(count.textContent,/0\/8/);assert.match(budget.textContent,/Choose at least one/);assert.equal(result,null);
  assert.equal(none.disabled,true);assert.equal(all.disabled,false);assert.equal(recommended.disabled,false);
 }finally{global.document=old;}
});
test('excursion search finds individual stops and provides an empty-state hint',()=>{
 class El {constructor(tag){this.tag=tag;this.children=[];this.value='';this.checked=false;this.textContent='';}append(...x){this.children.push(...x);}prepend(...x){this.children.unshift(...x);}replaceChildren(...x){this.children=x;}setAttribute(){}}
 const old=global.document;global.document={createElement:t=>new El(t),createTextNode:t=>t};
 const walk=(el,tag)=>[...(el.tag===tag?[el]:[]),...el.children.flatMap(x=>x&&typeof x==='object'?walk(x,tag):[])];
 try{
  const host=new El('div');engine.mountExcursions(host,{stay,lang:'en',onSelect(){}});
  const q=walk(host,'input').find(x=>x.type==='search'),hint=walk(host,'p').find(x=>x.textContent.startsWith('No matching excursions'));
  assert.equal(hint.hidden,true);q.value='Gunnuhver';q.oninput();
  assert.ok(walk(host,'strong').some(x=>x.textContent.includes('Reykjanes')));assert.equal(hint.hidden,true);
  q.value='zz-unmatched-zz';q.oninput();assert.equal(hint.hidden,false);
 }finally{global.document=old;}
});

function evidenceFixture(){
 const {manifest,input}=timelineFixture(),options={window:input.window,mode:'car',baseAnchorId:'hotel:qa-1'};
 const req=engine.corridorEvidenceRequest(manifest,options);
 const now=Date.parse('2026-12-26T17:00:00Z');
 const legs=Object.fromEntries(Object.entries(input.legMinutes).map(([k,minutes])=>[k,{state:'source_supported',mode:'car',minutes,source:'https://example.test/qa-route'}]));
 const access=Object.fromEntries(Object.entries(input.accessByStop).map(([k,a])=>[k,{...a,state:'source_supported',source:'https://example.test/qa-access'}]));
 const evidence={version:1,requestKey:req.requestKey,observedAt:new Date(now-1000).toISOString(),validUntil:new Date(now+60000).toISOString(),legs,access,breakBefore:input.breakBefore,confirmedBookings:input.confirmedBookings};
 return {manifest,options,req,evidence,now};
}
test('evidence request enumerates exact ordered legs, return, bypasses, access and bookings',()=>{
 const {manifest,options,req}=evidenceFixture();assert.equal(req.state,'evidence_required');
 assert.deepEqual(req.requiredLegs,['@base>gunnuhver','gunnuhver>blue-lagoon','blue-lagoon>@base']);
 assert.deepEqual(req.alternativeLegs,['@base>blue-lagoon','gunnuhver>@base']);
 assert.deepEqual(req.bookingStopIds,['blue-lagoon']);
 assert.equal(engine.corridorEvidenceRequest(manifest,{...options,baseAnchorId:null}).state,'base_anchor_pending');
 assert.equal(engine.corridorEvidenceRequest(manifest,{...options,mode:'unknown'}).state,'transport_mode_pending');
});
test('translated route evidence is conditional and invalidated by changed scope, expiry or missing source',()=>{
 const {manifest,options,evidence,now}=evidenceFixture();
 const before=JSON.stringify({manifest,options,evidence});
 const r=engine.corridorEvaluateEvidence(manifest,options,evidence,{now});assert.equal(r.state,'conditional_all_stops_fit');assert.equal(r.timeline.returnMinute,850);assert.equal(r.automaticPlacementAllowed,false);assert.equal(r.liveAccessConfirmed,false);assert.equal(JSON.stringify({manifest,options,evidence}),before);
 for(const change of [{...options,baseAnchorId:'hotel:qa-2'},{...options,mode:'walk'},{...options,window:{...options.window,end:850}}])assert.equal(engine.corridorEvaluateEvidence(manifest,change,evidence,{now}).reason,'evidence_scope_mismatch');
 assert.equal(engine.corridorEvaluateEvidence(manifest,options,evidence,{now:now+60000}).reason,'evidence_stale');
 const bad=structuredClone(evidence);bad.legs['blue-lagoon>@base'].source='';delete bad.access.gunnuhver;delete bad.confirmedBookings['blue-lagoon'];
 assert.deepEqual(engine.corridorEvaluateEvidence(manifest,options,bad,{now}).missing,['leg:blue-lagoon>@base','access:gunnuhver','booking:blue-lagoon']);
});
test('accepted excursion dates remain immutable on transition day while legacy estimated dates may be suggested again',()=>{
 const src=plannerSource.slice(plannerSource.indexOf('function _v71MainTransitionDates_('),plannerSource.indexOf('async function _v71FetchRouteResolver_('));
 const addDays=(date,n)=>{const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
 const reassign=new Function('_tripStoryAddDays_','_v71DayTripHasTravelerClockAuthority_',src+'; return _v71ReassignIncompatibleEstimatedDayTrips_;')(addDays,()=>false);
 const base=()=>({stays:[{place:'Reykjavík',startDate:'2027-01-11',days:4,dayTrips:[{place:'Reykjanes / Blue Lagoon',day:3,outbound:{},return:{}}]},{place:'Akureyri',departureDate:'2027-01-13',arrivalDate:'2027-01-13'}]});
 for(const props of [{_itbmo_user_day_authority:true},{corridorSelection:{version:1,stopIds:['gunnuhver']}}]){
  const story=base(),dt=story.stays[0].dayTrips[0];Object.assign(dt,props);assert.deepEqual(reassign(story),[]);assert.equal(dt.day,3);assert.equal(dt.scheduleAdjustment.requiresTravelerApproval,true);assert.equal(dt.scheduleAdjustment.code,'DAYTRIP_SELECTED_DAY_REVIEW_REQUIRED');assert.equal(Object.keys(dt.scheduleAdjustment.noteByLanguage).length,6);
 }
 const legacy=base();assert.equal(reassign(legacy).length,1);assert.notEqual(legacy.stays[0].dayTrips[0].day,3);
 assert.match(plannerSource,/dt\.day=day;dt\._itbmo_user_day_authority=true/);
});

function reviewDom(){
 class El {constructor(tag){this.tag=tag;this.children=[];this.value='';this.checked=false;this.textContent='';}append(...x){this.children.push(...x);}prepend(...x){this.children.unshift(...x);}replaceChildren(...x){this.children=x;}setAttribute(){}}
 const old=global.document;global.document={createElement:t=>new El(t)};
 const walk=(el,tag)=>[...(el.tag===tag?[el]:[]),...el.children.flatMap(x=>x&&typeof x==='object'?walk(x,tag):[])];
 return {host:new El('div'),walk,restore:()=>global.document=old};
}
function reviewAlternativeFixture(){
 const {manifest,input}=optimizeFixture();input.accessByStop.gardskagi.windows=[];
 const options={window:input.window,mode:'car',baseAnchorId:'hotel:qa-1'},req=engine.corridorEvidenceRequest(manifest,options),now=Date.parse('2026-12-26T17:00:00Z');
 const evidence={version:1,requestKey:req.requestKey,observedAt:new Date(now-1000).toISOString(),validUntil:new Date(now+60000).toISOString(),legs:Object.fromEntries(Object.entries(input.legMinutes).map(([k,minutes])=>[k,{state:'source_supported',mode:'car',minutes,source:'https://example.test/qa-route'}])),access:Object.fromEntries(Object.entries(input.accessByStop).map(([k,a])=>[k,{...a,state:'source_supported',source:'https://example.test/qa-access'}])),breakBefore:input.breakBefore,confirmedBookings:input.confirmedBookings};
 return {manifest,options,evidence,now};
}
test('route review shows scoped itinerary in all languages and never auto-applies',async()=>{
 const {manifest,options,evidence,now}=evidenceFixture();
 for(const lang of engine.LANGS){
  const {host,walk,restore}=reviewDom();try{
   let calls=0,applied=0;
   engine.mountCorridorReview(host,{lang,getContext:()=>({manifest,options}),requestEvidence:async req=>{calls++;assert.equal(req.requestKey,evidence.requestKey);return evidence;},onApply:()=>applied++,now:()=>now});
   assert.equal(calls,0);await walk(host,'button')[0].onclick();assert.equal(calls,1);assert.equal(applied,0);
   assert.equal(walk(host,'button').length,1);assert.equal(walk(host,'li').length,2);assert.match(walk(host,'li')[0].textContent,/09:00–09:45/);assert.ok(walk(host,'p').some(x=>x.textContent.includes('14:10')));
  }finally{restore();}
 }
});
test('route review applies optional removals only by explicit click with fresh scope and locks',async()=>{
 const {manifest,options,evidence,now}=reviewAlternativeFixture();const {host,walk,restore}=reviewDom();
 try{
  let ctx={manifest,options},clock=now,applied=[];
  engine.mountCorridorReview(host,{lang:'en',getContext:()=>ctx,requestEvidence:async()=>evidence,onApply:ids=>applied.push(ids),now:()=>clock});
  const review=walk(host,'button')[0];await review.onclick();
  assert.equal(walk(host,'button').length,2);assert.equal(applied.length,0);assert.match(walk(host,'p')[0].textContent,/suggest skipping/);
  const old=walk(host,'button')[1];ctx={...ctx,lockedStopIds:['gardskagi']};old.onclick();assert.equal(applied.length,0);
  ctx={manifest,options};await review.onclick();clock=now+60000;walk(host,'button')[1].onclick();assert.equal(applied.length,0);
  clock=now;await review.onclick();walk(host,'button')[1].onclick();assert.equal(applied.length,1);assert.ok(applied[0].includes('gunnuhver'));assert.ok(!applied[0].includes('gardskagi'));old.onclick();assert.equal(applied.length,1);
 }finally{restore();}
});
test('route review ignores superseded async data, handles incomplete evidence and never calls provider without anchor',async()=>{
 const {manifest,options,evidence,now}=evidenceFixture(),{host,walk,restore}=reviewDom();
 try{
  let ctx={manifest,options:{...options,baseAnchorId:null}},calls=0,resolve;
  const clear=engine.mountCorridorReview(host,{lang:'en',getContext:()=>ctx,requestEvidence:()=>{calls++;return new Promise(r=>resolve=r)},onApply:()=>assert.fail(),now:()=>now});
  const review=walk(host,'button')[0];await review.onclick();assert.equal(calls,0);assert.match(walk(host,'p')[0].textContent,/missing/);
  ctx={manifest,options};const pending=review.onclick();assert.equal(calls,1);clear();resolve(evidence);await pending;assert.equal(walk(host,'li').length,0);
  const next=review.onclick();resolve(null);await next;assert.match(walk(host,'p')[0].textContent,/missing/);assert.equal(walk(host,'li').length,0);
 }finally{restore();}
});

test('saved corridor review changes checked stops only on explicit approval and keeps chosen day',async()=>{
 const {manifest,options,evidence,now}=reviewAlternativeFixture(),{host,walk,restore}=reviewDom();
 try{
  const s={...stay,perDay:stay.perDay.map((p,i)=>i===1?{start:'08:00',end:'13:20'}:p)};
  const dt={day:2,place:'Reykjanes / Blue Lagoon',countryCode:'IS',corridorSelection:engine.corridorSelection(s,'reykjanes',manifest.orderedStops.map(x=>x.id))};let result,refresh;
  assert.ok(engine.mountSavedCorridor(host,{stay:s,dt,lang:'en',onChange:x=>result=x,onBudgetRefresh:f=>refresh=f,routeReview:{getOptions:()=>({mode:options.mode,baseAnchorId:options.baseAnchorId}),requestEvidence:async req=>{assert.equal(req.requestKey,evidence.requestKey);return evidence;},now:()=>now}}));
  const review=walk(host,'button').find(x=>x.textContent==='Review route');assert.ok(review);
  const initial=[...result.stopIds];await review.onclick();assert.deepEqual(result.stopIds,initial);
  const old=walk(host,'button').find(x=>x.textContent==='Apply suggestion');assert.ok(old);refresh();old.onclick();assert.deepEqual(result.stopIds,initial);
  await review.onclick();walk(host,'button').find(x=>x.textContent==='Apply suggestion').onclick();
  assert.ok(result.stopIds.includes('gunnuhver'));assert.ok(!result.stopIds.includes('gardskagi'));assert.equal(dt.day,2);
  assert.equal(walk(host,'input').filter(x=>x.checked).length,result.stopIds.length);
 }finally{restore();}
});

function scenarioPlannerFixture(lang='en'){
 const start=plannerSource.indexOf('function _tripStoryScenarioText_('),end=plannerSource.indexOf('const _v218TripStoryValidateCore_',start);
 const day=(date,n)=>{const d=new Date(date+'T12:00:00Z');if(!Number.isFinite(d.getTime()))return '';d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
 return new Function('plannerUILanguage','routeCopy','routeMessage','_tripStoryTimeMinutes_','_tripStoryStayEnd_','_tripStoryAddDays_','_tripStoryDMY_',plannerSource.slice(start,end)+';return {_tripStoryDurationChangeCheck_,_tripStoryReturnNextDay_,_tripStoryScenarioIssues_,_tripStoryScenarioText_,_tripStoryValidate_};')(()=>lang,(_,en)=>en,(_,en)=>en,v=>{const [h,m]=v.split(':').map(Number);return h*60+m;},s=>day(s.startDate,s.days-1),day,x=>x);
}
const scenarioStay=(props={})=>({place:'Reykjavík',countryCode:'IS',startDate:'2027-01-11',days:3,dayTrips:[],perDay:[{start:'08:00',end:'20:00'}],...props});
const nightTrip=(props={})=>({day:2,place:'Northern lights',outbound:{departureTime:'18:00',arrivalTime:'19:00'},return:{departureTime:'23:00',arrivalTime:'01:00'},...props});
test('transit-only destination does not require sightseeing windows or permit excursions',()=>{
 const f=scenarioPlannerFixture(),transit=scenarioStay({days:1,transitOnly:true,perDay:[{start:'20:00',end:'08:00'}]});
 assert.deepEqual(f._tripStoryValidate_({stays:[transit],ended:true}),[]);
 transit.dayTrips=[nightTrip({day:1})];assert.ok(f._tripStoryValidate_({stays:[transit],ended:true}).some(x=>x.code==='DAYTRIP_TRANSIT_CONFLICT'));
 assert.equal(f._tripStoryDurationChangeCheck_(transit,true,1),'confirm_transit');
 assert.match(plannerSource,/guard==='confirm_transit'&&!window\.confirm/);
});
test('reducing stay cannot silently move or discard day trips; duplicate/range guards',()=>{
 const f=scenarioPlannerFixture(),st=scenarioStay({dayTrips:[nightTrip({day:3})]});
 assert.equal(f._tripStoryDurationChangeCheck_(st,false,2),'day_conflict');assert.equal(st.dayTrips[0].day,3);
 assert.equal(f._tripStoryDurationChangeCheck_(st,false,3),'ok');
 const invalid=scenarioStay({days:2,dayTrips:[nightTrip({day:3}),nightTrip({day:3})]});
 assert.ok(f._tripStoryScenarioIssues_(invalid).some(x=>x.code==='DAYTRIP_DAY_RANGE'));
 assert.ok(f._tripStoryScenarioIssues_(invalid).some(x=>x.code==='DAYTRIP_DUPLICATE_DAY'));
});
test('night return permitted only within existing evening rollover policy and conflicts are date-aware',()=>{
 const f=scenarioPlannerFixture(),dt=nightTrip(),st=scenarioStay({dayTrips:[dt]});
 assert.equal(f._tripStoryReturnNextDay_(dt.return),true);
 assert.equal(f._tripStoryReturnNextDay_({departureTime:'10:00',arrivalTime:'09:00'}),false);
 assert.equal(f._tripStoryReturnNextDay_({departureTime:'22:00',arrivalTime:'22:00'}),false);
 assert.ok(!f._tripStoryValidate_({stays:[st],ended:true}).some(x=>x.code==='DAYTRIP_RETURN'));
 st.dayTrips.push(nightTrip({day:3,outbound:{departureTime:'00:30',arrivalTime:'01:30'}}));
 assert.ok(f._tripStoryScenarioIssues_(st).some(x=>x.code==='DAYTRIP_RETURN_OVERLAP'));st.dayTrips.pop();
 const next=scenarioStay({place:'Akureyri',startDate:'2027-01-13',arrivalDate:'2027-01-13',departureDate:'2027-01-13',departureTime:'00:30',arrivalTime:'06:00'});
 assert.ok(f._tripStoryValidate_({stays:[st,next],ended:true}).some(x=>x.code==='DAYTRIP_TRANSFER_OVERLAP'));
 next.departureTime='03:00';assert.ok(!f._tripStoryValidate_({stays:[st,next],ended:true}).some(x=>x.code==='DAYTRIP_TRANSFER_OVERLAP'));
 for(const lang of ['es','en','de','fr','pt-BR','it'])assert.ok(scenarioPlannerFixture(lang)._tripStoryScenarioText_('transitDiscard').length>20);
});

test('same-day transit connection rejects leaving before arrival, allows chronological onward travel',()=>{
 const f=scenarioPlannerFixture();
 const st=scenarioStay({place:'Madrid',countryCode:'ES',days:1,transitOnly:true,arrivalDate:'2027-01-11',arrivalTime:'15:00'});
 const next=scenarioStay({place:'Barcelona',countryCode:'ES',startDate:'2027-01-11',arrivalDate:'2027-01-11',departureDate:'2027-01-11',departureTime:'14:00',arrivalTime:'18:00'});
 assert.ok(f._tripStoryValidate_({stays:[st,next],ended:true}).some(x=>x.code==='MOVE_CONNECTION_OVERLAP'));
 next.departureTime='15:00';assert.ok(f._tripStoryValidate_({stays:[st,next],ended:true}).some(x=>x.code==='MOVE_CONNECTION_OVERLAP'));
 next.departureTime='16:00';assert.ok(!f._tripStoryValidate_({stays:[st,next],ended:true}).some(x=>x.code==='MOVE_CONNECTION_OVERLAP'));
});

test('provisional choices survive serialization and seed the itinerary without a published city',()=>{
 const st={place:'Example town',countryCode:'GB',workingAttractions:{identity:'GB:example town',names:['Market','Museum','museum','\nHistoric street']}};
 const restored=JSON.parse(JSON.stringify(st));assert.deepEqual(engine.workingNames(restored),['Market','museum','Historic street']);
 assert.match(engine.routePreferenceSeed([restored],st.place).mustDo,/Market/);
 assert.equal(engine.routePreferenceSeed([{...restored,transitOnly:true}],st.place).mustDo,undefined);
 assert.deepEqual(engine.workingNames({...restored,countryCode:'US'}),[]);
 assert.deepEqual(engine.routePreferenceSeed([restored,{...restored,countryCode:'US'}],st.place),{});
});
test('provisional choices coexist with reviewed attraction selections and merge by normalized name',()=>{
 const item=ice.attractions[0],st={place:'Reykjavík',countryCode:'IS',days:2,smartJourney:{cityId:ice.id,attractionIds:[item.id]},workingAttractions:{identity:'IS:reykjavik',names:[item.name,'A new museum']}};
 const seed=engine.routePreferenceSeed([st],st.place);assert.equal(seed.mustDo.split('\n').filter(n=>n===item.name).length,1);assert.match(seed.mustDo,/A new museum/);
});
test('purpose labels and descriptions are localized; existing transit semantics remain intact',()=>{
 const start=plannerSource.indexOf('function _tripStoryPurpose_('),end=plannerSource.indexOf('function _tripStoryDaysOptions_(',start);
 for(const lang of ['es','en','de','fr','pt-BR','it']){
  const f=new Function('plannerUILanguage','_tripStoryEsc_',plannerSource.slice(start,end)+';return {_tripStoryPurpose_,_tripStoryPurposeMarkup_};')(()=>lang,x=>x);
  assert.equal(f._tripStoryPurpose_({transitOnly:true,purpose:'sleep_only',days:1}),'sleep_only');
  assert.equal(f._tripStoryPurpose_({days:3,purpose:'short_visit'}),'visit');
  const html=f._tripStoryPurposeMarkup_({days:1},true);assert.equal((html.match(/data-stay-purpose=/g)||[]).length,4);assert.equal((html.match(/<small /g)||[]).length,4);
 }
 assert.match(plannerSource,/input.dataset.stayPurpose=purpose/);
});
test('research cards expose only source-grounded identity and descriptive fields',async()=>{
 const {workingCatalogCards}=await import('../api/_lib/catalog-working-cards.mjs');
 const candidate={qid:'Q3',source:'https://www.wikidata.org/wiki/Q3',labels:{en:'Museum'},descriptions:{en:'Museum in town'},cardDraft:{categories:['museum'],hours:{value:'never expose'},photo:'private',planningDraft:{identity:{qid:'Q3',source:'https://www.wikidata.org/wiki/Q3',namespace:'wikidata',cityQid:'Q1',countryQid:'Q2',locationStatus:'source_supported'}}}};
 const payload={cityQid:'Q1',countryQid:'Q2',candidates:[candidate,candidate]};
 const cards=workingCatalogCards(payload);assert.equal(cards.length,1);assert.equal(cards[0].name,'Museum');assert.equal(cards[0].status,'provisional');assert.equal(cards[0].hours,undefined);assert.equal(cards[0].photo,undefined);
 assert.deepEqual(workingCatalogCards({...payload,countryQid:'Q9'}),[]);
 assert.deepEqual(workingCatalogCards({...payload,candidates:[{...candidate,source:'https://evil.example'}]}),[]);
});

test('a provisional name can render a published card after the city becomes available without removing the choice',()=>{const item=ice.attractions[0],stay={place:'Reykjavík',countryCode:'IS',workingAttractions:{identity:'IS:reykjavik',names:[item.name]}};assert.equal(engine.workingMatch(stay,item.name).item,item);assert.equal(engine.workingMatch({...stay,countryCode:'GB'},item.name),null);assert.equal(engine.workingMatch(stay,item.name,'Q999999999'),null);assert.deepEqual(engine.workingNames(stay),[item.name]);});

test('destination studio summarizes reviewed, manual and excursion selections without duplicates or mutation',()=>{
  const s={...stay,smartJourney:{cityId:ice.id,attractionIds:['hallgrimskirkja']},workingAttractions:{identity:'IS:reykjavik',names:['Hallgrímskirkja','Reykjavík Maritime Museum']},dayTrips:[{day:2,place:'Reykjanes / Blue Lagoon',corridorSelection:{stopIds:['gunnuhver','seltun']}}]};
  const before=JSON.stringify(s),summary=engine.studioSelections(s);
  assert.deepEqual(summary.places.map(x=>x.name),['Hallgrímskirkja','Reykjavík Maritime Museum']);
  assert.deepEqual(summary.trips,[{name:'Reykjanes / Blue Lagoon',day:2,stops:2}]);
  assert.equal(JSON.stringify(s),before);
  assert.match(plannerSource,/studioEngine\.mountJourneyStudio\(studioHost/);
  assert.match(plannerSource,/if\(selection&&!studioEngine\.corridorManifest\(st,dt\)\)return/);
});

test('studio day board preserves exact chosen dates and never invents assignments for city activities',()=>{
 const s={...stay,startDate:'2027-01-30',days:4,dayTrips:[{day:2,place:'Reykjanes / Blue Lagoon',corridorSelection:{stopIds:['gunnuhver','seltun']}},{day:4,place:'Golden Circle'}]};
 const before=JSON.stringify(s), days=engine.studioItineraryDays(s);
 assert.deepEqual(days.map(d=>d.date),['2027-01-30','2027-01-31','2027-02-01','2027-02-02']);
 assert.deepEqual(days.map(d=>d.trips.length),[0,1,0,1]);assert.equal(days[1].trips[0].stops,2);assert.equal(JSON.stringify(s),before);
 assert.deepEqual(engine.studioItineraryDays({...s,transitOnly:true}),[]);assert.deepEqual(engine.studioItineraryDays({...s,startDate:'2027-02-31'}),[]);
 assert.equal(engine.studioItineraryDays({...s,days:50}).length,30);
});
test('removing a duplicate reviewed and working selection removes both identities only for that stay',()=>{
 const s={...stay,smartJourney:{cityId:ice.id,attractionIds:['hallgrimskirkja','harpa'],attractionNames:[{id:'hallgrimskirkja',name:'Hallgrímskirkja'},{id:'harpa',name:'Harpa'}]},workingAttractions:{identity:'IS:reykjavik',names:['Hallgrímskirkja','New Museum'],sourceIds:{hallgrimskirkja:'Q123', 'new museum':'Q456'}}};
 const before=JSON.stringify(s),p=engine.removeStudioPlace(s,'Hallgrimskirkja');assert.deepEqual(p.smartJourney.attractionIds,['harpa']);assert.deepEqual(p.smartJourney.attractionNames,[{id:'harpa',name:'Harpa'}]);assert.deepEqual(p.workingAttractions.names,['New Museum']);assert.deepEqual(p.workingAttractions.sourceIds,{'new museum':'Q456'});assert.equal(JSON.stringify(s),before);
 assert.equal(engine.removeStudioPlace(s,'Not selected'),null);assert.equal(engine.removeStudioPlace({...s,transitOnly:true},'Harpa'),null);
 assert.deepEqual(engine.studioSelections({...s,...p}).places.map(x=>x.name),['Harpa','New Museum']);
});
test('studio removal handles unknown researched city with saved identity and manual selection',()=>{
 const s={place:'Example town',countryCode:'IS',smartJourney:{cityId:'IS-example-town',attractionIds:['a','b'],attractionNames:[{id:'a',name:'Museum'},{id:'b',name:'Park'}]},workingAttractions:{identity:'IS:example town',names:['Museum']}};
 const p=engine.removeStudioPlace(s,'Museum');assert.deepEqual(p.smartJourney.attractionIds,['b']);assert.equal(engine.studioSelections({...s,...p}).places[0].name,'Park');
});
test('studio layout, quick destination access and selected itinerary tools are enabled by default',()=>{
 assert.match(plannerSource,/const journeyMode=new URLSearchParams\(location.search\).get\('smartjourney'\)/);
 assert.match(plannerSource,/const studioEnabled=journeyMode!=='0'/);
 assert.match(plannerSource,/if\(studioEnabled\)window.ITBMOSmartJourney.installStudioWorkspace\(overlay\)/);
 assert.match(plannerSource,/studioEnabled&&!st.transitOnly&&st.startDate&&st.countryCode&&\['decision','review'\]\.includes\(phase\)\?'data-story-open':'data-story-edit'/);
 assert.match(plannerSource,/excursionControls:studioEnabled\?studioHost.querySelector\('\.gj-existing'\):null/);
 assert.match(plannerSource,/onRemovePlace:name=>\{/);
});

test('lodging studio chooses a catalog area in one action and preserves other active stay preferences',()=>{
 const s={...stay,routePreferences:{identity:'IS:reykjavik',localTransport:'car',pace:'relaxed',mustDo:'Museum'}};
 const before=JSON.stringify(s),area=ice.areas[0];const next=engine.lodgingDraftUpdate(s,'area',area.name);
 assert.equal(next.lodgingText,area.name);assert.equal(next.lodgingChoice,'area');assert.equal(next.localTransport,'car');assert.equal(next.mustDo,'Museum');assert.equal(next.pace,'relaxed');
 const updated={...s,routePreferences:next};assert.deepEqual(engine.lodgingSelection(updated),{kind:'area',anchor:area.name,ready:true});
 assert.equal(engine.routePreferenceSeed([updated],s.place).lodgingText,area.name);assert.equal(JSON.stringify(s),before);
 const restored=JSON.parse(JSON.stringify(updated));assert.deepEqual(engine.lodgingSelection(restored),engine.lodgingSelection(updated));
});
test('lodging remains optional, manual address and hotel require an anchor, recommendation clears old anchor',()=>{
 const s={place:'Unknown',countryCode:'AT',routePreferences:{identity:'AT:unknown',lodgingChoice:'hotel',lodgingText:'Hotel A',notes:'Quiet'}};
 assert.equal(engine.lodgingDraftUpdate(s,'hotel',' '),null);assert.equal(engine.lodgingDraftUpdate(s,'address',''),null);assert.equal(engine.lodgingDraftUpdate({...s,transitOnly:true},'area','Center'),null);
 const rec=engine.lodgingDraftUpdate(s,'recommend','stale hotel');assert.equal(rec.lodgingText,'');assert.equal(rec.notes,'Quiet');assert.deepEqual(engine.lodgingSelection({...s,routePreferences:rec}),{kind:'recommend',anchor:'',ready:true});
 const seed=engine.routePreferenceSeed([{...s,routePreferences:rec}],s.place);assert.equal(seed.lodgingChoice,'recommend');assert.equal(seed.lodgingText,undefined);
 const cleared=engine.lodgingDraftUpdate(s,'','');assert.equal(cleared.lodgingText,'');assert.equal(engine.lodgingSelection({...s,routePreferences:cleared}).ready,false);
 const fixed=engine.lodgingDraftUpdate(s,'address','123 Test Street');assert.equal(fixed.lodgingText,'123 Test Street');
 assert.deepEqual(engine.lodgingSelection({...s,place:'Other'}),{kind:'',anchor:'',ready:false});
});
test('lodging seed never combines different anchor kinds or overrides confirmed paid inputs',()=>{
 const s={place:'Example',countryCode:'AT',routePreferences:{identity:'AT:example',lodgingChoice:'hotel',lodgingText:'A'}};
 const other={...s,routePreferences:{identity:'AT:example',lodgingChoice:'area',lodgingText:'A'}};
 assert.equal(engine.routePreferenceSeed([s,other],'Example').lodgingText,undefined);assert.equal(engine.routePreferenceSeed([s,other],'Example').lodgingChoice,undefined);
 const bad={...s,routePreferences:{identity:'AT:example',lodgingChoice:'hotel',lodgingText:''}};assert.equal(engine.routePreferenceSeed([s,bad],'Example').lodgingChoice,undefined);
 const defaults={saved:false,lodgingChoice:'',lodgingText:''},seed={lodgingChoice:'area',lodgingText:'Center'};
 assert.deepEqual(engine.mergeRoutePreferenceSeed(defaults,{lodgingChoice:'hotel',lodgingText:'Hotel A'},seed),{...defaults,lodgingChoice:'hotel',lodgingText:'Hotel A'});
 assert.deepEqual(engine.mergeRoutePreferenceSeed(defaults,{}, {lodgingChoice:'area'}),defaults);
 assert.deepEqual(engine.mergeRoutePreferenceSeed(defaults,{lodgingChoice:'recommend'},seed),{...defaults,...seed});
});
test('chosen lodging anchor reaches existing physical stay generator contract',()=>{
 const s={...stay,routePreferences:engine.lodgingDraftUpdate(stay,'area','Miðborg')};
 const pref=engine.routePreferenceSeed([s],s.place);const source=plannerSource.slice(plannerSource.indexOf('function _stayScopedLodging_('),plannerSource.indexOf('function _tieStableRequest_('))+plannerSource.slice(plannerSource.indexOf('function _v3StayContract_('),plannerSource.indexOf('// An excursion can contain a lunch'));
 const build=vm.runInNewContext('function _v3PhysicalKey_(s){return String(s||"").toLowerCase()};function _arePoiAliases_(a,b){return a===b};'+source+';_v3StayContract_');
 const out=build({place_preferences:{[s.place]:pref}},{physical_destination:s.place,physical_key:s.place.toLowerCase(),base_destination:s.place,unit_type:'BASE_STAY',days:[1],windows:[]});
 assert.equal(out.lodging_base,'Miðborg');assert.equal(out.place_preference.lodgingChoice,'area');
});

test('lodging coordinates canonicalize user points and retain approximate map centers',()=>{
 const input=[
 ['41.9028, 12.4964','address','41.9028, 12.4964'],
 ['geo:41.9028,12.4964','address','41.9028, 12.4964'],
 ['https://www.google.com/maps/search/?api=1&query=41.9028%2C12.4964','address','41.9028, 12.4964'],
 ['https://www.google.com/maps/place/Hotel/@41.8,12.3,17z/data=!3d41.9028!4d12.4964','address','41.9028, 12.4964'],
 ['https://www.google.com/maps/@41.9028,12.4964,17z','area','41.9028, 12.4964'],
 ['https://www.openstreetmap.org/?mlat=41.9028&mlon=12.4964','address','41.9028, 12.4964'],
 ['https://maps.apple.com/?ll=41.9028,12.4964','area','41.9028, 12.4964']
 ];
 for(const [raw,kind,text] of input){const p=engine.lodgingDraftUpdate(stay,'coordinates',raw);assert.equal(p.lodgingChoice,kind);assert.equal(p.lodgingText,text);assert.equal(engine.lodgingCoordinateAnchor(text,kind).precision,kind==='area'?'approximate_area':'user_supplied_point');}
 assert.equal(engine.lodgingDraftUpdate(stay,'area','41.9028, 12.4964').lodgingChoice,'area');
 assert.equal(engine.lodgingDraftUpdate(stay,'address','Via Roma 12').lodgingText,'Via Roma 12');
});
test('unresolved links, routes, conflicting pins and invalid degrees cannot become lodging',()=>{
 for(const raw of ['91,12','41,181','https://maps.app.goo.gl/example','https://www.google.com/maps/dir/41,12/42,13','https://www.google.com.evil.example/maps/@41,12,17z','https://www.google.com/maps/place/a/data=!3d41!4d12!3d42!4d13','https://www.google.com/maps/place/NoPin'])assert.equal(engine.lodgingDraftUpdate(stay,'coordinates',raw),null,raw);
 assert.equal(engine.lodgingDraftUpdate(stay,'address','https://maps.app.goo.gl/example'),null);
});
test('coordinate seed reaches actual physical contract with explicit precision',()=>{
 const source=plannerSource.slice(plannerSource.indexOf('function _stayScopedLodging_('),plannerSource.indexOf('function _tieStableRequest_('))+plannerSource.slice(plannerSource.indexOf('function _v3StayContract_('),plannerSource.indexOf('// An excursion can contain a lunch'));
 const build=vm.runInNewContext('function _v3PhysicalKey_(s){return String(s||"").toLowerCase()};function _arePoiAliases_(a,b){return a===b};'+source+';_v3StayContract_', {ITBMOSmartJourney:engine});
 for(const kind of ['address','area']){const s={...stay,routePreferences:engine.lodgingDraftUpdate(stay,kind,'64.1466, -21.9426')};const pref=engine.routePreferenceSeed([s],s.place);const out=build({place_preferences:{[s.place]:pref}},{physical_destination:s.place,physical_key:s.place.toLowerCase(),base_destination:s.place,days:[1],windows:[]});assert.equal(out.lodging_base,'64.1466, -21.9426');assert.equal(out.lodging_location.latitude,64.1466);assert.equal(out.lodging_location.longitude,-21.9426);assert.equal(out.lodging_location.precision,kind==='area'?'approximate_area':'user_supplied_point');assert.equal(out.lodging_location.verified,false);}
});

test('repeated city captures independent confirmed lodging, not transit or another city',()=>{
 const first={...stay,id:'rome-1',place:'Rome',countryCode:'IT',startDate:'2027-01-01'},second={...first,id:'rome-2',startDate:'2027-01-10'};
 const a={...first,routePreferences:{...engine.lodgingDraftUpdate(first,'address','41.90, 12.49'),lodgingScope:'stay'}};
 const b={...second,routePreferences:{...engine.lodgingDraftUpdate(second,'area','Trastevere'),lodgingScope:'stay'}};
 assert.equal(engine.repeatedLodgingStays([a,b,{...b,transitOnly:true},{...b,place:'Paris'}],'Rome').length,2);
 assert.equal(engine.confirmedStayLodging(a).lodgingText,'41.9, 12.49');
 assert.equal(engine.confirmedStayLodging(b).lodgingText,'Trastevere');
 assert.equal(engine.confirmedStayLodging({...a,transitOnly:true}),null);
 assert.equal(engine.confirmedStayLodging({...a,place:'Paris'}),null);
 assert.equal(engine.confirmedStayLodging({...a,routePreferences:{...a.routePreferences,lodgingScope:undefined}}),null);
});
test('repeated stay and excursion inherit their own lodging by parent stay ID, not shared city preference',()=>{
 const scopedSource=plannerSource.slice(plannerSource.indexOf('function _stayScopedLodging_('),plannerSource.indexOf('function _tieStableRequest_('));
 const physicalSource=plannerSource.slice(plannerSource.indexOf('function _v3StayContract_('),plannerSource.indexOf('// An excursion can contain a lunch'));
 const tieSource=plannerSource.slice(plannerSource.indexOf('function _tieStableRequest_('),plannerSource.indexOf('function _tieValidateBrowser_('));
 const builders=vm.runInNewContext('function _v3PhysicalKey_(s){return String(s||"").toLowerCase()};function _arePoiAliases_(a,b){return a===b};function _v3BuildPhysicalStayUnits_(){return []};'+scopedSource+physicalSource+tieSource+';({_v3StayContract_,_tieStableRequest_})',{ITBMOSmartJourney:engine});
 const contract={itinerary_language:'es',place_preferences:{Rome:{lodgingChoice:'recommend',lodgingText:'',localTransport:'public'}},trip_story_stays:[{id:'one',place:'Rome',lodging_preference:{lodgingChoice:'address',lodgingText:'41.9, 12.49'}},{id:'two',place:'Rome',lodging_preference:{lodgingChoice:'area',lodgingText:'Trastevere'}},{id:'three',place:'Rome',lodging_preference:{lodgingChoice:'recommend',lodgingText:''}}]};
 const make=(id,parent=id,physical='Rome')=>({id,parent_stay_id:parent,base_destination:'Rome',physical_destination:physical,physical_key:physical.toLowerCase(),days:[1],windows:[],unit_type:physical==='Rome'?'BASE_STAY':'DAY_TRIP'});
 const one=builders._v3StayContract_(contract,make('one'));assert.equal(one.lodging_base,'41.9, 12.49');assert.equal(one.lodging_location.precision,'user_supplied_point');assert.equal(one.place_preference.lodgingChoice,'address');
 const two=builders._v3StayContract_(contract,make('two'));assert.equal(two.lodging_base,'Trastevere');
 const excursion=builders._v3StayContract_(contract,make('one-daytrip','one','Tivoli'));assert.equal(excursion.lodging_base,'41.9, 12.49');assert.equal(excursion.place_preference,null);
 assert.equal(builders._v3StayContract_(contract,{...make('three'),tie_structure:{base_strategy:{anchor:'Recommended district'}}}).lodging_base,'Recommended district');
 const req=builders._tieStableRequest_(contract,make('two'));assert.equal(req.lodging_authority.anchor,'Trastevere');assert.equal(req.traveler.place_preference.lodgingChoice,'area');
 assert.equal(builders._tieStableRequest_(contract,make('one')).lodging_authority.coordinates.latitude,41.9);
 assert.equal(builders._tieStableRequest_(contract,make('unknown')).lodging_authority.mode,'ITBMO_RECOMMEND');
});

test('personal priority round-trips in a corridor and protects optional stops without claiming a reservation',()=>{
 const selection=engine.corridorSelection(stay,'reykjanes',['kleifarvatn','gunnuhver','brimketill'],['kleifarvatn','brimketill']);
 assert.deepEqual(selection.lockedStopIds,['brimketill','kleifarvatn']);
 const dt=JSON.parse(JSON.stringify({place:'Reykjanes / Blue Lagoon',countryCode:'IS',corridorSelection:selection}));
 const m=engine.corridorManifest(stay,dt);
 assert.deepEqual(m.lockedStopIds,['brimketill','kleifarvatn']);
 assert.deepEqual(m.orderedStops.filter(s=>s.userLocked).map(s=>s.id),m.lockedStopIds);
 assert.equal(m.orderedStops.find(s=>s.id==='kleifarvatn').requiresReservation,false);
 assert.equal(m.reservationsConfirmed,false);
 assert.deepEqual(m.optionalReviewOrder,[]);
 for(const locks of [['seltun'],['brimketill','brimketill'],null])assert.equal(engine.corridorSelection(stay,'reykjanes',selection.stopIds,locks),null);
 assert.match(plannerSource,/personally locked stops \(lockedStopIds \/ userLocked\)/);
});
test('optimizer respects persisted personal priority even if not supplied separately',()=>{
 const {manifest,input}=optimizeFixture();
 const selected=manifest.orderedStops.map(x=>x.id);
 const selection=engine.corridorSelection(stay,'reykjanes',selected,['kleifarvatn']);
 const m=engine.corridorManifest(stay,{place:'Reykjanes / Blue Lagoon',corridorSelection:selection});
 const result=engine.corridorOptimize(m,input);
 assert.equal(result.state,'recommend_optional_removals');
 assert.ok(result.retainedStopIds.includes('kleifarvatn'));
 assert.ok(!result.suggestedRemovals.includes('kleifarvatn'));
 const all=engine.corridorManifest(stay,{place:'Reykjanes / Blue Lagoon',corridorSelection:engine.corridorSelection(stay,'reykjanes',selected,selected)});
 assert.equal(engine.corridorOptimize(all,input).state,'no_feasible_protected_route');
});
test('personal priority is actionable in all six languages, survives redraw, and clears only with explicit deselection',()=>{
 class El {constructor(tag){this.tag=tag;this.children=[];this.value='';this.checked=false;this.textContent='';}append(...x){this.children.push(...x);}prepend(...x){this.children.unshift(...x);}replaceChildren(...x){this.children=x;}setAttribute(k,v){this[k]=v;}}
 const old=global.document;global.document={createElement:t=>new El(t)};
 const walk=(el,tag)=>[...(el.tag===tag?[el]:[]),...el.children.flatMap(x=>x&&typeof x==='object'?walk(x,tag):[])];
 try{for(const lang of engine.LANGS){
  const dt={day:3,place:'Reykjanes / Blue Lagoon',countryCode:'IS',corridorSelection:engine.corridorSelection(stay,'reykjanes',['brimketill','gunnuhver'])};
  let result;const mount=()=>{const host=new El('div');assert.ok(engine.mountSavedCorridor(host,{stay,dt,lang,onChange:x=>result=x}));return host;};
  let host=mount(),lock=walk(host,'button').filter(x=>x.className==='sj-corridor__lock')[4];
  assert.ok(lock.textContent);assert.equal(lock.disabled,false);assert.equal(lock['aria-pressed'],'false');
  lock.onclick();assert.deepEqual(result.lockedStopIds,['brimketill']);assert.equal(lock['aria-pressed'],'true');
  dt.corridorSelection=JSON.parse(JSON.stringify(result));host=mount();lock=walk(host,'button').filter(x=>x.className==='sj-corridor__lock')[4];
  assert.equal(lock['aria-pressed'],'true');walk(host,'button')[2].onclick();assert.deepEqual(result.lockedStopIds,['brimketill']);
  const box=walk(host,'input')[4];box.checked=false;box.onchange();assert.equal(lock.disabled,true);assert.equal(result.lockedStopIds,undefined);assert.ok(!result.stopIds.includes('brimketill'));
 }}
 finally{global.document=old;}
});
test('visit budget exposes signed remaining capacity without claiming verified route time',()=>{
 const {manifest}=optimizeFixture();
 const b=engine.corridorVisitBudget(manifest.orderedStops,{availableMinutes:60});
 assert.ok(b.remainingAtMinimum<0);assert.ok(b.remainingAtMaximum<b.remainingAtMinimum);assert.equal(b.automaticPlacementAllowed,false);assert.equal(b.travelIncluded,false);
 const loose=engine.corridorVisitBudget(manifest.orderedStops,{availableMinutes:600});assert.ok(loose.remainingAtMaximum>0);
});

test('corridor placement ignores transfers, notes, generic circuit labels and wrong stop names',()=>{
 const m=engine.corridorManifest(stay,{place:'Reykjanes / Blue Lagoon',corridorSelection:engine.corridorSelection(stay,'reykjanes',['gunnuhver','kleifarvatn','brimketill'],['kleifarvatn'])});
 const experience=(activity,canonical_place=activity,extra={})=>({activity,commerce_context:{semantic_type:'FREE_SIGHT',canonical_place},...extra});
 const r=engine.corridorCoverage(m,[
  experience('Visit Gunnuhver'),
  experience('Fahrt zum See Kleifarvatn','Kleifarvatn',{kind:'transfer'}),
  experience('Scenic walk','Reykjanes',{notes:'Kleifarvatn'}),
  experience('Drive past Brimketill'),
  {activity:'Transfer to Blue Lagoon',commerce_context:{semantic_type:'TRANSPORT'}},
  experience('Visita a Seltún')
 ]);
 assert.deepEqual(r.selected.map(x=>[x.id,x.state,x.protected]),[['gunnuhver','placed',true],['brimketill','not_found_in_generated_rows',false],['kleifarvatn','not_found_in_generated_rows',true]]);
 assert.deepEqual(r.excludedVisited.map(x=>x.id),['seltun']);assert.equal(r.liveAccessConfirmed,false);
});
test('coverage recognizes translated titles and treats a combined title as ambiguous rather than proving multiple visits',()=>{
 const m=engine.corridorManifest(stay,{place:'Reykjanes / Blue Lagoon',corridorSelection:engine.corridorSelection(stay,'reykjanes',['bridge-between-continents','reykjanesviti','kleifarvatn'])});
 const row=name=>({activity:name,commerce_context:{semantic_type:'FREE_SIGHT',canonical_place:name}});
 for(const lang of engine.LANGS){
  const r=engine.corridorCoverage(m,m.orderedStops.map(x=>row(x.labels[lang])));
  assert.ok(r.selected.every(x=>x.state==='placed'));assert.equal(r.requiresReview,false);
 }
 const r=engine.corridorCoverage(m,[row('Reykjanes Lighthouse and Lake Kleifarvatn')]);
 assert.equal(r.ambiguous.length,1);assert.ok(r.selected.every(x=>x.state!=='placed'));
});
test('planner corridor gate isolates the exact stay and window and distinguishes protected, optional and excluded stops',()=>{
 const start=plannerSource.indexOf('function _v3SelectedCorridorCoverage_('),end=plannerSource.indexOf('function _v3MergedHardPhysicalAudit_(');
 const f=vm.runInNewContext(plannerSource.slice(start,end)+';({_v3SelectedCorridorCoverage_,_v3SelectedCorridorErrors_})',{ITBMOSmartJourney:engine,_v110SemanticRole_:r=>r.role||'experience'});
 const m=engine.corridorManifest(stay,{place:'Reykjanes / Blue Lagoon',corridorSelection:engine.corridorSelection(stay,'reykjanes',['gunnuhver','kleifarvatn','brimketill'],['kleifarvatn'])});
 const unit={id:'a',unit_type:'DAY_TRIP',days:[3],windows:[{window_id:'w3',day:3}],day_trips:[{corridor:m}]};
 const row=(activity,stay_unit_id='a',planning_window_id='w3')=>({activity,stay_unit_id,planning_window_id,day:3,commerce_context:{semantic_type:'FREE_SIGHT',canonical_place:activity}});
 const report=f._v3SelectedCorridorCoverage_([row('Gunnuhver'),row('Kleifarvatn','another'),row('Brimketill','a','other-window'),row('Blue Lagoon')],unit);
 const errors=f._v3SelectedCorridorErrors_(report);
 assert.deepEqual(Array.from(errors,x=>x.code),['MISSING_CORRIDOR_PROTECTED_STOP','MISSING_CORRIDOR_OPTIONAL_STOP','EXCLUDED_CORRIDOR_STOP']);
 assert.deepEqual(Array.from(errors[0].stops,x=>x.id),['kleifarvatn']);
 assert.match(plannerSource,/units\.forEach\(unit=>errors\.push\(\.\.\._v3SelectedCorridorErrors_/);
 assert.match(plannerSource,/corridor_coverage:\(generated\.units/);
 assert.equal(f._v3SelectedCorridorCoverage_([],{...unit,unit_type:'BASE_STAY'}).length,0);
});
test('a selected excursion must have its own dated physical unit before generation',()=>{
 const start=plannerSource.indexOf('function _v3MissingSelectedCorridorUnits_('),end=plannerSource.indexOf('function _v3MergedHardPhysicalAudit_(');
 const f=vm.runInNewContext(plannerSource.slice(start,end)+';_v3MissingSelectedCorridorUnits_', {_tripStoryAddDays_:(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10)});
 const dt={id:'exc',day:3,corridor:engine.corridorManifest(stay,{place:'Reykjanes / Blue Lagoon',corridorSelection:engine.corridorSelection(stay,'reykjanes',['gunnuhver'])})};
 const contract={trip_story_stays:[{id:'a',startDate:'2027-01-11',dayTrips:[dt]}],route_days:[{date:'2027-01-13',day:3}]};
 const unit={id:'excursion-unit',unit_type:'DAY_TRIP',circuit:{state:'planning_window'},parent_stay_id:'a',day_trips:[dt],windows:[{date:'2027-01-13'}]};
 assert.equal(f(contract,[unit]).length,0);
 for(const units of [[],[{...unit,parent_stay_id:'other'}],[{...unit,windows:[{date:'2027-01-14'}]}]])assert.equal(f(contract,units)[0].code,'CORRIDOR_UNIT_MISSING');
});
test('review notice labels optional omissions in all six languages without inventing logistics reasons',()=>{
 class El {constructor(tag){this.tag=tag;this.children=[];this.style={};this.textContent='';}append(...x){this.children.push(...x);}appendChild(x){this.children.push(x);}setAttribute(){}}
 const start=plannerSource.indexOf('function _v3CorridorReviewNotice_('),end=plannerSource.indexOf('function renderCityItinerary(');
 const f=vm.runInNewContext(plannerSource.slice(start,end)+';_v3CorridorReviewNotice_', {document:{createElement:t=>new El(t)}});
 const data={audit:{corridor_coverage:[{day:3,report:{requiresReview:true,selected:[{name:'Kleifarvatn',labels:{es:'Lago Kleifarvatn'},state:'not_found_in_generated_rows'}]}}]}};
 for(const lang of engine.LANGS){const notice=f(data,3,lang);assert.equal(notice.tag,'aside');assert.ok(notice.children[0].textContent);assert.match(notice.children[1].children[0].textContent,/Kleifarvatn/);}
 assert.equal(f(data,2,'en'),null);
});

test('circular planning ignores stale bus estimates and preserves explicit self-drive and bounded user clocks',()=>{
 const s={...stay,dayTrips:[]};
 const selection=engine.corridorSelection(s,'reykjanes',['gunnuhver','kleifarvatn']);
 const dt={id:'circuit-a',day:3,place:'Reykjanes / Blue Lagoon',corridorSelection:selection,routeResolution:{legs:[{mode:'bus'}]},outbound:{transportMode:'bus',departureTime:'09:00'},return:{transportMode:'bus',arrivalTime:'18:00'}};
 const original=JSON.stringify(dt);
 const plan=engine.corridorExecutionPlan(s,dt,{localTransport:'car'});
 assert.equal(plan.state,'planning_window');assert.equal(plan.mode,'car');assert.equal(plan.routeName,'Reykjanes');assert.equal(plan.start,'08:00');assert.equal(plan.end,'20:00');assert.equal(plan.routeTimesVerified,false);assert.equal(JSON.stringify(dt),original);
 const fixed=engine.corridorExecutionPlan(s,{...dt,_itbmo_user_outbound_mode:'car',_itbmo_user_outbound_departure_time:'09:00',_itbmo_user_return_arrival_time:'18:00'});
 assert.equal(fixed.start,'09:00');assert.equal(fixed.end,'18:00');assert.equal(fixed.startFixed,true);assert.equal(fixed.endFixed,true);
 assert.equal(engine.corridorExecutionPlan(s,{...dt,_itbmo_user_return_departure_time:'16:00'}).reason,'intermediate_transfer_clock_requires_review');
 assert.equal(engine.corridorExecutionPlan(s,dt,{transitionDay:true}).reason,'inter_stay_transition_day');
 assert.equal(engine.corridorExecutionPlan(s,dt,{localTransport:'public'}).reason,'unsupported_mode_requires_review');
 assert.equal(engine.corridorExecutionPlan(s,{...dt,_itbmo_user_return_arrival_time:'21:00'}).reason,'day_window_conflict');
 assert.ok(engine.corridorManifest(s,{...dt,place:'Reykjanes'}));
 for(const lang of engine.LANGS)assert.ok(engine.corridorReviewMessage('inter_stay_transition_day',lang));
});

test('actual route compiler assigns circular day one window and zero synthetic transfers; ordinary day trips stay unchanged',()=>{
 const source=fs.readFileSync(require('node:path').join(__dirname,'../public/travel-model-v2.js'),'utf8');
 const window={ITBMOSmartJourney:engine};vm.runInNewContext(source,{window});
 const s={...stay,dayTrips:[]};
 const dt={id:'circuit-a',day:3,place:'Reykjanes / Blue Lagoon',corridorSelection:engine.corridorSelection(s,'reykjanes',['gunnuhver','kleifarvatn']),routeResolution:{legs:[{mode:'bus'}]},outbound:{transportMode:'bus',departureTime:'09:00',arrivalTime:'10:00'},return:{transportMode:'bus',departureTime:'16:00',arrivalTime:'17:00'}};
 const ordinary={id:'ordinary',day:2,place:'Akranes',outbound:{transportMode:'bus',departureTime:'08:00',arrivalTime:'09:00',timeStatus:'estimated'},return:{transportMode:'bus',departureTime:'16:00',arrivalTime:'17:00',timeStatus:'estimated'}};
 const model={trip_story:{stays:[{...s,dayTrips:[dt,ordinary]}]},preferences:{places:{'reykjavík':{localTransport:'car'}}}};
 const compiled=window.ITBMOTravelV2.compileForDestination({city:s.place,days:s.days},model);
 const day=compiled.day_contexts[2],other=compiled.day_contexts[1];
 assert.equal(day.fixed_transfers.length,0);assert.equal(day.location_windows.length,1);assert.equal(day.location_windows[0].location,'Reykjanes');
 assert.equal(day.location_windows[0].circuit.mode,'car');assert.equal(day.location_windows[0].circuit.dayTripId,'circuit-a');assert.equal(day.overnight_base,s.place);
 assert.equal(other.fixed_transfers.length,2);assert.ok(other.fixed_transfers.every(x=>x.mode==='bus'));assert.equal(compiled.segments.length,1);
 // Feed the real compiler windows into the real physical unit selector.
 const start=plannerSource.indexOf('function _v3BuildPhysicalStayUnits_('),end=plannerSource.indexOf('function _v3StayContract_(');
 const build=vm.runInNewContext(plannerSource.slice(start,end)+';_v3BuildPhysicalStayUnits_',{
  console:{info(){},warn(){}},_v3PhysicalKey_:x=>String(x||'').toLowerCase(),_arePoiAliases_:(a,b)=>a===b,_v3IsFullTransitDay_:()=>false,
  _v285EffectiveStoryDayTrips_:x=>x.dayTrips||[],_v290EffectiveBaseWindow_:w=>w,_hhmmToMinutes_:v=>v?Number(v.split(':')[0])*60+Number(v.split(':')[1]):null,_v114LogicalRowCompare_:(a,b)=>a.day-b.day,
  _tripStoryAddDays_:(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10)
 });
 const contract={planning_unit:s.place,route_days:compiled.day_contexts,trip_story_stays:[{...s,dayTrips:[{...dt,corridor:engine.corridorManifest(s,dt)},ordinary]}]};
 const units=build(contract),circuit=units.find(x=>x.circuit);
 assert.ok(circuit);assert.equal(circuit.unit_type,'DAY_TRIP');assert.equal(circuit.physical_destination,'Reykjanes');assert.equal(circuit.inbound_boundary,null);assert.equal(circuit.outbound_boundary,null);assert.ok(circuit.allowed_physical_locations.includes(s.place));assert.ok(circuit.allowed_physical_locations.includes('Gunnuhver'));
 assert.ok(!units.find(x=>x.unit_type==='BASE_STAY').days.includes(3));
 assert.equal(units.find(x=>x.physical_destination==='Akranes').inbound_boundary.mode,'bus');
});
test('circular mobility rejects synthetic region endpoints, missing return and contradictory bus while preserving real self-drive',()=>{
 const start=plannerSource.indexOf('function _v3CircuitMobilityErrors_('),end=plannerSource.indexOf('function _v3MissingSelectedCorridorUnits_(');
 const audit=vm.runInNewContext(plannerSource.slice(start,end)+';_v3CircuitMobilityErrors_',{
  _v3PhysicalKey_:v=>String(v||'').toLowerCase(),_v3StayContract_:()=>({lodging_base:'Hotel Example'}),_isPureTransportRow_:r=>r.kind==='transport',_v114LogicalRowCompare_:(a,b)=>a.start.localeCompare(b.start)
 });
 const unit={id:'c1',days:[3],circuit:{state:'planning_window',mode:'car',base:'Reykjavík',routeName:'Reykjanes',start:'08:00',end:'20:00'},day_trips:[{corridor:{legacyRouteName:'Reykjanes / Blue Lagoon'}}]};
 const row=(start,end,from,to,transport,kind='transport')=>({day:3,stay_unit_id:'c1',start,end,from,to,transport,kind});
 const rows=[row('08:00','09:00','Hotel Example','Gunnuhver','Car'),row('09:00','09:30','Gunnuhver','Gunnuhver','', 'visit'),row('09:30','10:00','Gunnuhver','Kleifarvatn','Car'),row('10:00','10:30','Kleifarvatn','Kleifarvatn','','visit'),row('10:30','11:30','Kleifarvatn','Hotel Example','Car')];
 assert.equal(audit(rows,unit).length,0);
 assert.ok(audit(rows.slice(0,-1),unit).some(e=>e.reason==='missing_lodging_roundtrip'));
 assert.ok(audit(rows.map((x,i)=>i===0?{...x,transport:'Bus'}:x),unit).some(e=>e.reason==='self_drive_mode_mismatch'));
 assert.ok(audit(rows.map((x,i)=>i===0?{...x,to:'Reykjanes / Blue Lagoon'}:x),unit).some(e=>e.reason==='synthetic_region_endpoint'));
 assert.ok(audit(rows,{...unit,circuit:{...unit.circuit,endFixed:true}}).some(e=>e.reason==='fixed_circuit_clock'));
});

test('progressive discovery exposes source facts without requiring photo, hours or six translations and rejects known closure or non-visit evidence',async()=>{
 const {workingCatalogCards}=await import('../api/_lib/catalog-working-cards.mjs');
 const d={categories:['museum'],planningDraft:{identity:{qid:'Q3',source:'https://www.wikidata.org/wiki/Q3',namespace:'wikidata',cityQid:'Q1',countryQid:'Q2',locationStatus:'source_supported'}}};const candidate={qid:'Q3',source:'https://www.wikidata.org/wiki/Q3',labels:{en:'Museum'},descriptions:{},cardDraft:d};const payload={cityQid:'Q1',countryQid:'Q2',candidates:[candidate]};
 const [card]=workingCatalogCards(payload);assert.equal(card.name,'Museum');assert.equal(card.fieldStates.hours,'unverified');assert.deepEqual(card.descriptions,{});assert.equal(card.photo,undefined);
 for(const draft of [{...d,operationalEvidence:{availability:'closure_evidence_requires_review'}},{...d,planningDraft:{...d.planningDraft,exclusionReasons:['destroyed_structure']}},{...d,quality:{location:'country_conflict'}}])assert.equal(workingCatalogCards({...payload,candidates:[{...candidate,cardDraft:draft}]}).length,0);
 const source=fs.readFileSync(require('node:path').join(__dirname,'../public/assets/js/itbmo-smart-journey.js'),'utf8');assert.match(source,/panels.get\('places'\).append\(workingHost\)/);
});

test('a later conflicting duplicate vetoes a provisional QID in either order',async()=>{
 const {workingCatalogCards}=await import('../api/_lib/catalog-working-cards.mjs');
 const source='https://www.wikidata.org/wiki/Q8';
 const valid={qid:'Q8',source,labels:{en:'Museum'},cardDraft:{categories:['museum'],planningDraft:{identity:{qid:'Q8',source,namespace:'wikidata',cityQid:'Q1',countryQid:'Q2',locationStatus:'source_supported'}}}};
 const payload={cityQid:'Q1',countryQid:'Q2'};
 const closed=structuredClone(valid);closed.cardDraft.operationalEvidence={availability:'closure_evidence_requires_review'};
 const displaced=structuredClone(valid);displaced.cardDraft.planningDraft.identity.cityQid='Q99';
 for(const invalid of [closed,displaced])for(const candidates of [[valid,invalid],[invalid,valid]])assert.deepEqual(workingCatalogCards({...payload,candidates}),[]);
 assert.equal(workingCatalogCards({...payload,candidates:[valid,valid]}).length,1);
});

test('catalog refresh replaces withdrawn cards without deleting saved user choices',async()=>{
 const code=fs.readFileSync(require('node:path').join(__dirname,'../public/assets/js/itbmo-smart-journey.js'),'utf8');
 // Use an isolated copy with a narrowly scoped test hook; no production API changes.
 const hook=code.replace('return Object.freeze({mountJourneyStudio','return Object.freeze({requestCity,workingCatalog,mountJourneyStudio');
 let clock=0,response;
 const ctx={module:{exports:{}},Date:class extends Date{static now(){return clock;}},setTimeout,clearTimeout,AbortController,fetch:async()=>({ok:true,json:async()=>response})};
 vm.runInNewContext(hook,ctx);
 const api=ctx.module.exports,st={place:'RefreshTown',countryCode:'IT',workingAttractions:{identity:'IT:refreshtown',names:['Museum']}};
 const item={id:'Q8',name:'Museum',source:'https://www.wikidata.org/wiki/Q8',status:'provisional',labels:{en:'Museum'},categories:['museum']};
 response={ok:true,status:'review',workingCards:[item]};await api.requestCity(st);
 const key='IT|refreshtown';assert.equal(api.workingCatalog.get(key).length,1);
 clock+=61000;response={ok:true,status:'review',workingCards:[]};await api.requestCity(st);
 assert.equal(api.workingCatalog.get(key).length,0);
 assert.equal(api.workingNames(st)[0],'Museum');
 clock+=61000;response={ok:true,status:'review',workingCards:[item]};await api.requestCity(st);
 clock+=61000;response={ok:true,status:'queued'};await api.requestCity(st);assert.equal(api.workingCatalog.has(key),false);
});

test('provisional source location creates only fixed-host map links in all six languages',()=>{
 const code=fs.readFileSync(require('node:path').join(__dirname,'../public/assets/js/itbmo-smart-journey.js'),'utf8');
 const hook=code.replace('return Object.freeze({mountJourneyStudio','return Object.freeze({discoveryMapUrl,safeWorkingCards,mountJourneyStudio');
 const ctx={module:{exports:{}}};vm.runInNewContext(hook,ctx);
 const api=ctx.module.exports,point={lat:43.77071,lon:11.25505},c={id:'Q42',source:'https://www.wikidata.org/wiki/Q42',status:'provisional',name:'Church',fieldStates:{coordinate:'source_candidate'},coordinateReference:point};
 assert.match(api.safeWorkingCards([c],30)[0].mapUrl,/^https:\/\/www\.openstreetmap\.org\//);
 for(const bad of [{...c,fieldStates:{}},{...c,coordinateReference:{lat:91,lon:12}},{...c,coordinateReference:{lat:'41',lon:12}},{...c,coordinateReference:{lat:0,lon:0}}])assert.equal(api.discoveryMapUrl(bad),'');
 assert.match(code,/sourceMap:localized\('Ubicación de referencia','Reference location','Referenzstandort','Localisation indicative','Localização de referência','Posizione indicativa'\)/);
});

test('destination discovery offers real country-scoped cards and returns exact identity on selection',()=>{
 const old=global.document;
 class El {constructor(tag){this.tag=tag;this.children=[];this.textContent='';}append(...xs){this.children.push(...xs);}replaceChildren(...xs){this.children=xs;}setAttribute(){}}
 global.document={createElement:t=>new El(t),createTextNode:t=>t};
 const walk=(e,tag)=>[...(e.tag===tag?[e]:[]),...e.children.flatMap(x=>x&&typeof x==='object'?walk(x,tag):[])];
 try {
   const host=new El('div'),choices=[];
   assert.equal(engine.mountDestinationCards(host,{countryCode:'IS',lang:'es',onPick:x=>choices.push(x)}),true);
   assert.equal(walk(host,'button').length,1);assert.match(walk(walk(host,'button')[0],'strong')[0].textContent,/Reykjavík/);
   walk(host,'button')[0].onclick();assert.deepEqual(choices,[{place:'Reykjavík',countryCode:'IS'}]);
   assert.equal(engine.mountDestinationCards(host,{countryCode:'ZZ',lang:'es',onPick(){}}),false);
   assert.equal(host.children.length,0);
 }finally{global.document=old;}
});
test('arrival uses a single native date field; boundary-only cards stay separate from sightseeing',()=>{
 assert.match(plannerSource,/const dateField=.*<input type="date"/);
 assert.doesNotMatch(plannerSource,/class="gj-date__label"/);
 assert.match(plannerSource,/data-stay-destinations/);assert.match(plannerSource,/data-stay-preview/);
 assert.match(plannerSource,/data-return-home/);assert.match(plannerSource,/gj-boundary-endpoints/);
});

test('visual planner entry is anonymous, registration gates only validated checkout review',()=>{
 const launch=plannerSource.slice(plannerSource.lastIndexOf("qs('#build-guided-journey')?.addEventListener"));
 assert.match(launch,/openTripStoryBuilder\(\)/);assert.doesNotMatch(launch.slice(0,200),/openAccountDialog/);
 assert.match(plannerSource,/saveBuilderSession\(\);_rememberJourneyCheckoutAuth_\(\);minimize\(\)/);
 assert.match(plannerSource,/_resumeJourneyAfterCheckoutAuth_\(\)\) return/);
 assert.match(plannerSource,/if\(!currentUser\?\.is_registered\|\|currentUser.registration_pending\|\|!getStoredSessionToken\(\)\)/);
 assert.match(plannerSource,/stayStep=1;persist\(\);render\(\)/);
 assert.match(plannerSource,/toggle\(date,stayStep===2\);toggle\(purpose,stayStep===1\);toggle\(days,stayStep===3\)/);
});

test('Barcelona immediate discovery keeps city catalogue priority and source-backed tour stops',()=>{
 const bar={place:'Barcelona',countryCode:'ES',days:5,startDate:'2027-06-15',dayTrips:[]};
 const city=engine.getCity('Barcelona','ES');
 assert.deepEqual(engine.stayAttractions(bar,city,'es','','imperdibles').map(x=>x.id),['sagrada','park-guell','casa-batllo']);
 for(const id of ['montserrat','girona']){const item=city.excursions.find(x=>x.id===id);assert.ok(item.corridor.stops.some(s=>s.priority==='core'));assert.ok(item.corridor.stops.some(s=>s.priority==='optional'));assert.ok(item.corridor.stops.every(s=>s.categories.length&&s.source.startsWith('https://')));const selection=engine.corridorSelection(bar,id,item.corridor.stops.filter(s=>s.priority==='core').map(s=>s.id));assert.ok(selection);assert.ok(engine.corridorManifest(bar,{place:item.name,corridorSelection:selection}));}
 assert.match(plannerSource,/stayStep===1&&!st.transitOnly\)engine.mountDestinationDiscovery/);
 assert.match(plannerSource,/onExcursionDraft:\(id,draft\)=>/);
});

test('generic place cards survive no catalog, are scoped to the destination and never claim verification',()=>{
 const st={place:'Unlisted town',countryCode:'JP',workingAttractions:{identity:'JP:unlisted town',names:['Local craft workshop','夜市']}};
 const a=engine.genericPlaceCard(st,' Local  craft workshop ');
 assert.equal(a.name,'Local craft workshop');assert.equal(a.status,'pending');assert.equal(a.verified,false);
 assert.equal(a.id,engine.genericPlaceCard(st,'local craft workshop').id);
 assert.notEqual(a.id,engine.genericPlaceCard({...st,place:'Another town'},a.name).id);
 assert.equal(engine.genericPlaceCard({...st,transitOnly:true},a.name),null);
 assert.deepEqual(engine.studioSelections(JSON.parse(JSON.stringify(st))).places.map(x=>x.name),['Local craft workshop','夜市']);
 assert.match(engine.routePreferenceSeed([st],st.place).mustDo,/Local craft workshop/);
 assert.equal(engine.routePreferenceSeed([{...st,place:'Another town'}],'Another town').mustDo,undefined);
});

test('a saved selection withdrawn from a published city still becomes a planning request, never leaks into another destination',()=>{
 const st={place:'Barcelona',countryCode:'ES',days:2,smartJourney:{cityId:'ES-barcelona',attractionIds:['sagrada','retired'],attractionNames:[{id:'sagrada',name:'Sagrada Família'},{id:'retired',name:'Small gallery'}]}};
 assert.equal(engine.savedPlaceCards(st).find(x=>x.id==='retired').status,'pending');
 assert.match(engine.routePreferenceSeed([st],st.place).mustDo,/Small gallery/);
 assert.equal(engine.savedPlaceCards({...st,place:'Unknown other town'}).length,0);
 assert.equal(engine.savedPlaceCards({...st,countryCode:'FR'}).length,0);
 assert.equal(engine.savedPlaceCards({...st,transitOnly:true}).length,0);
 const updated=engine.removeStudioPlace(st,'Small gallery');
 assert.deepEqual(updated.smartJourney.attractionIds,['sagrada']);
});

test('circuit principal modes are validated in both directions while local access is allowed',()=>{
 const start=plannerSource.indexOf('function _v3CircuitMobilityErrors_('),end=plannerSource.indexOf('function _v3MissingSelectedCorridorUnits_(');
 const audit=vm.runInNewContext(plannerSource.slice(start,end)+';_v3CircuitMobilityErrors_',{
  ITBMOSmartJourney:engine,_v3StayContract_:()=>({lodging_base:'Hotel Example'}),_isPureTransportRow_:r=>r.kind==='transport',_v114LogicalRowCompare_:(a,b)=>a.start.localeCompare(b.start)
 });
 const manifest={state:'candidate_requires_date_and_route_validation',orderedStops:[{id:'gallery',name:'Art Gallery',labels:{en:'Art Gallery'},priority:'core'}],excludedStops:[]};
 const unit={id:'c',unit_type:'DAY_TRIP',days:[2],circuit:{state:'planning_window',mode:'train',base:'Home city',routeName:'Nearby city',start:'08:00',end:'20:00'},day_trips:[{corridor:manifest}]};
 const r=(start,end,from,to,transport,kind='transport')=>({day:2,stay_unit_id:'c',start,end,from,to,transport,kind,activity:kind==='visit'?'Art Gallery':from+' to '+to,commerce_context:{semantic_type:kind==='visit'?'FREE_SIGHT':'LOGISTICS'}});
 const rows=[r('08:00','08:20','Hotel Example','Home station','Walk'),r('08:20','09:00','Home station','Nearby station','Train'),r('09:00','09:20','Nearby station','Art Gallery','Walk'),r('09:20','11:00','Art Gallery','Art Gallery','','visit'),r('11:00','11:20','Art Gallery','Nearby station','Walk'),r('11:20','12:00','Nearby station','Home station','Train'),r('12:00','12:20','Home station','Hotel Example','Walk')];
 assert.equal(audit(rows,unit).length,0);
 assert.ok(audit(rows.map((x,i)=>i===5?{...x,transport:'Bus'}:x),unit).some(e=>e.reason==='selected_principal_mode_missing'));
 assert.ok(audit(rows.map((x,i)=>i===1?{...x,transport:'Taxi'}:x),unit).some(e=>e.reason==='selected_principal_mode_missing'));
});

test('exhausted physical unit diagnostics preserve actionable QA codes without personal text',()=>{
 const start=plannerSource.indexOf('function _v3FailureDetails_('),end=plannerSource.indexOf('const _v3AcceptedStayCache_',start);
 const details=vm.runInNewContext(plannerSource.slice(start,end)+';_v3FailureDetails_');
 const result=details({v3FailedStays:[{stay_unit_id:'unit-1',blocking_errors:[{code:'CIRCUIT_MOBILITY_CONFLICT',reason:'disconnected_movement_chain',day:2,row:4,activity:'Private reservation'}]}]});
 assert.equal(result[0].findings[0].reason,'disconnected_movement_chain');
 assert.doesNotMatch(JSON.stringify(result),/Private reservation/);
});

test('missing catalog triggers at most one capability-gated public discovery with no traveler text',async()=>{
 const code=fs.readFileSync(require('node:path').join(__dirname,'../public/assets/js/itbmo-smart-journey.js'),'utf8');
 const hook=code.replace('return Object.freeze({mountJourneyStudio','return Object.freeze({requestFallbackDiscovery,mountJourneyStudio');
 const calls=[];
 const ctx={module:{exports:{}},Date,setTimeout,clearTimeout,AbortController,fetch:async(url,opts)=>{calls.push({url,body:opts.body});return {ok:true,json:async()=>url.includes('research=1')?{ok:true,status:'research_ready',workingCards:[{id:'Q42',status:'provisional',name:'Local museum',source:'https://www.wikidata.org/wiki/Q42'}]}:{ok:true,demandEnabled:true}};}};
 vm.runInNewContext(hook,ctx);
 const api=ctx.module.exports,stay={place:'Unlisted city',countryCode:'JP',workingAttractions:{names:['private note']}};
 const [one,two]=await Promise.all([api.requestFallbackDiscovery(stay),api.requestFallbackDiscovery(stay)]);
 assert.equal(one[0].name,'Local museum');assert.equal(two[0].name,'Local museum');
 assert.equal(calls.filter(x=>x.url.includes('research=1')).length,1);
 assert.deepEqual(JSON.parse(calls.find(x=>x.body).body),{publicSearch:true,place:''});
 assert.doesNotMatch(JSON.stringify(calls),/private note/);
 await api.requestFallbackDiscovery({...stay,transitOnly:true});assert.equal(calls.length,2);
});

test('selected cards retain their destination identity through an outage or catalog re-keying, including non-Latin aliases',()=>{
 const st={place:'ザルツブルク',countryCode:'AT',days:3,startDate:'2027-03-20',purpose:'visit',dayTrips:[]};
 const city=structuredClone(require('../docs/smart-catalog-salzburg-reviewed.json'));
 const base=city.attractions[0];city.id='AT-qa-reindexed';city.aliases=[st.place];
 const saved={...st,smartJourney:{cityId:'AT-old-catalog-slug',identity:'AT:ザルツブルク'.normalize('NFD'),attractionIds:['old-id',base.id],attractionNames:[{id:'old-id',name:base.name},{id:base.id,name:'Traveler-selected small gallery'}]},workingAttractions:{identity:'AT:ザルツブルク'.normalize('NFD'),names:['Local craft workshop']},routePreferences:{identity:'AT:ザルツブルク'.normalize('NFD'),lodgingChoice:'recommend',planningMode:'delegate'}};
 assert.equal(engine.getCity(st.place,st.countryCode),null);
 for(const lang of engine.LANGS){
  const recovered=JSON.parse(JSON.stringify(saved));const cards=engine.savedPlaceCards(recovered);
  assert.deepEqual(cards.map(x=>x.name),[base.name,'Traveler-selected small gallery']);
  assert.ok(cards.every(x=>x.status==='pending'));
  const payload=engine.progressivePreferencePayload({progressiveJourney:{language:lang},stays:[recovered]},[{key:st.place,name:st.place,countryCode:'AT'}],()=>({}));
  assert.equal(payload[st.place].mustDo,[base.name,'Traveler-selected small gallery','Local craft workshop'].join('\n'));
  assert.match(payload[st.place].notes,/ITBMO may fill remaining sightseeing time/);
 }
 assert.deepEqual(engine.savedPlaceCards({...saved,place:'Different town'}),[]);
 assert.deepEqual(engine.savedPlaceCards({...saved,countryCode:'DE'}),[]);
 assert.deepEqual(engine.savedPlaceCards({...saved,transitOnly:true}),[]);
 assert.ok(engine.registerCity(city,st));
 const reindexed=engine.savedPlaceCards(saved);
 assert.deepEqual(reindexed.map(x=>[x.name,x.status]),[[base.name,'catalog'],['Traveler-selected small gallery','pending']]);
 assert.notEqual(reindexed[1].id,base.id);
 const removed=engine.removeStudioPlace(saved,base.name);
 assert.equal(removed.smartJourney.cityId,city.id);assert.equal(removed.smartJourney.identity,'AT:ザルツブルク'.normalize('NFD'));
 assert.deepEqual(engine.savedPlaceCards({...saved,...removed}).map(x=>x.name),['Traveler-selected small gallery']);
});

test('card UI emits a scope independent of the catalog slug before a reload',()=>{
 const {host,walk,restore}=reviewDom();
 const original=global.document.createTextNode;global.document.createTextNode=t=>t;
 try{
  const city=structuredClone(require('../docs/smart-catalog-salzburg-reviewed.json'));city.id='AT-qa-local-alias';city.aliases=['Local spelling QA'];
  const st={place:'Local spelling QA',countryCode:'AT',days:3,startDate:'2027-03-20',dayTrips:[]};assert.ok(engine.registerCity(city,st));
  let snapshot;engine.mountRoutePreferences(host,{stay:st,lang:'fr',onChange:x=>snapshot=x,progressive:true});
  const checkbox=walk(host,'input').find(x=>x.type==='checkbox');assert.ok(checkbox);checkbox.checked=true;checkbox.onchange();
  assert.equal(snapshot.identity,'AT:local spelling qa');assert.equal(snapshot.cityId,city.id);assert.equal(snapshot.attractionNames.length,1);
  assert.equal(engine.routePreferenceSeed([{...st,smartJourney:snapshot}],st.place).mustDo,snapshot.attractionNames[0].name);
 }finally{global.document.createTextNode=original;restore();}
});

test('manual place entry works through real card controls with catalog unavailable in all six languages',async()=>{
 const code=fs.readFileSync(require('node:path').join(__dirname,'../public/assets/js/itbmo-smart-journey.js'),'utf8');
 class El {constructor(tag){this.tag=tag;this.children=[];this.value='';this.textContent='';this.isConnected=true;this.attributes={};}append(...x){this.children.push(...x)}replaceChildren(...x){this.children=x}setAttribute(k,v){this.attributes[k]=v}addEventListener(){} }
 const walk=(el,tag)=>[...(el.tag===tag?[el]:[]),...el.children.flatMap(x=>x&&typeof x==='object'?walk(x,tag):[])];
 const network=[],ctx={module:{exports:{}},document:{createElement:t=>new El(t)},Date,setTimeout,clearTimeout,AbortController,fetch:async(url,opts)=>{network.push({url,body:opts.body});return {ok:false};}};
 vm.runInNewContext(code,ctx);const api=ctx.module.exports;
 for(const lang of api.LANGS){
  const st={place:'Unlisted QA town '+lang,countryCode:'JP',purpose:'visit',days:2,startDate:'2027-03-20',dayTrips:[]};
  const identity='JP:'+st.place.toLowerCase();st.routePreferences={identity,lodgingChoice:'recommend',planningMode:'delegate'};
  const host=new El('div');assert.ok(api.mountWorkingAttractions(host,{stay:st,lang,studio:true,onChange:x=>st.workingAttractions=x}));
  const input=walk(host,'input')[0];input.value='Local craft workshop';walk(host,'button')[0].onclick();
  const card=walk(host,'div').find(x=>x.attributes['data-place-id']);assert.ok(card);assert.equal(walk(card,'strong')[0].textContent,'Local craft workshop');
  const reopened=JSON.parse(JSON.stringify(st));const p=api.progressivePreferencePayload({progressiveJourney:{language:lang},stays:[reopened]},[{key:st.place,name:st.place,countryCode:'JP'}],()=>({}));assert.equal(p[st.place].mustDo,'Local craft workshop');assert.match(p[st.place].notes,/ITBMO may fill remaining sightseeing time/);
  walk(card,'button')[0].onclick();assert.equal(st.workingAttractions.names.length,0);
 }
 await new Promise(r=>setImmediate(r));assert.ok(network.length);assert.doesNotMatch(JSON.stringify(network),/Local craft workshop/);
});

test('stay navigation shows exactly one decision surface, preserves mounted controls, and exposes pending status in all six languages',()=>{
 const oldDocument=global.document;
 class Element{
   constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attributes={};this.hidden=false;this.textContent='';}
   append(...els){this.children.push(...els);}
   setAttribute(k,v){this.attributes[k]=v;}
   querySelector(selector){return this.children.find(x=>selector==='.'+x.className);}
 }
 global.document={createElement:tag=>new Element(tag)};
 try{
   for(const lang of engine.LANGS){
     const root=new Element('section'),panels=['places','trips','lodging','preferences'].map(key=>({key,label:Object.fromEntries(engine.LANGS.map(l=>[l,key+' '+l])),panel:new Element('div')}));
     const input=new Element('input');input.value='Manual library';panels[0].panel.append(input);
     const changes=[],navigation=engine.mountJourneyNavigation(root,lang,panels,'lodging',key=>changes.push(key));
     assert.deepEqual(panels.map(x=>x.panel.hidden),[true,true,false,true]);
     assert.equal(root.dataset.journeyPanel,'lodging');
     assert.equal(navigation.nav.children[2].attributes['aria-pressed'],'true');
     navigation.nav.children[0].onclick();
     assert.deepEqual(panels.map(x=>x.panel.hidden),[false,true,true,true]);
     assert.equal(panels[0].panel.children[0],input);assert.equal(input.value,'Manual library');
     navigation.status('trips','2');assert.equal(navigation.nav.children[1].children[1].textContent,'2');
     assert.equal(navigation.show('unavailable'),false);assert.equal(root.dataset.journeyPanel,'places');
     assert.deepEqual(changes,['lodging','places']);
   }
 }finally{if(oldDocument===undefined)delete global.document;else global.document=oldDocument;}
});

test('progressive discovery separates timing from catalogue and exposes validation in the appropriate visible panel',()=>{
 assert.match(plannerSource,/toggle\(logistics,progressiveEnabled\?stayStep===2:stayStep!==0\)/);
 assert.match(plannerSource,/if\(progressiveEnabled\)\{if\(stayStep===1\)\{stayStep=2;persist\(\);render\(\);return;/);
 assert.match(plannerSource,/if\(missingCircuitDays.size\)active.querySelector\('\[data-journey-tab="preferences"\]'\)\?\.click\(\)/);
 assert.match(plannerSource,/unresolved\?'trips':'lodging'/);
 assert.match(plannerSource,/select.hidden=true/);
 assert.match(plannerSource,/for\(let n=1;n<=30;n\+\+\)/);
});
