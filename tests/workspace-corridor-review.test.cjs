const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../public/trip-workspace.js'),'utf8');
const slice=(a,b)=>source.slice(source.indexOf('function '+a+'('),source.indexOf('function '+b+'('));
const helpers=slice('parseDate','routeDate')+slice('corridorReviewEntries','refreshOverviewCorridorReview')+slice('recoveryDateLabel','cacheWorkspaceSnapshot');
const identity=require('../public/assets/js/itbmo-workspace-identity.js');
const ctx=vm.createContext({ITBMOWorkspaceIdentity:identity,normalizeWorkspaceEntity:x=>String(x||'').toLowerCase(),esc:x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')});
vm.runInContext(helpers,ctx);
const run=(fn,...args)=>ctx[fn](...args);
const report={requiresReview:true,selected:[{id:'a',name:'<Lake>',labels:{pt:'Lago'},state:'not_found_in_generated_rows'},{id:'b',name:'Placed',state:'placed'}],excludedVisited:[],ambiguous:[]};
const audit={corridor_coverage:[{day:3,unit_id:'u1',excursion_id:'reykjanes',report}]};
const checkpoint={itineraries:{Base:{baseDate:'15/06/2027',audit,byDay:{1:[{physical_location:'Site',stay_unit_id:'other'}],3:[{physical_location:'Site',stay_unit_id:'u1'},{physical_location:'Site',stay_unit_id:'u1'},{physical_location:'Other',stay_unit_id:'u1'},{physical_location:'Unrelated',stay_unit_id:'u2'}]}}}};
test('server recovery keeps the exact circuit unit and date, even with gaps and multiple physical places',()=>{
 const recovered=run('checkpointPhysicalWorkspace',checkpoint,null);
 const entries=recovered.itineraries.Site.audit.corridor_coverage;
 assert.equal(entries.length,1);assert.equal(entries[0].day,2);assert.equal(entries[0].source_day,3);assert.equal(entries[0].source_date,'17/06/2027');
 assert.equal(recovered.itineraries.Unrelated.audit,undefined);
 const overview=run('corridorReviewEntries',recovered);
 assert.equal(overview.length,1);assert.equal(overview[0].date,'17/06/2027');
});
test('review does not disappear when an older richer cache wins',()=>{
 const cached={trip_id:'qa',destinations:[{city:'Base'},{city:'Other'}],itineraries:{}};
 const recovery={trip_id:'qa',destinations:[{city:'Base'}],itineraries:checkpoint.itineraries};
 const result=run('chooseRicherWorkspace',cached,recovery,'qa');
 assert.equal(result.destinations.length,2);assert.equal(result.corridor_reviews.length,1);assert.equal(cached.corridor_reviews,undefined);
 assert.equal(run('chooseRicherWorkspace',{...cached,trip_id:'other'},recovery,'qa').trip_id,'qa');
});
test('six languages surface missing stops and escape names; confirmed visits are not listed',()=>{
 const review=run('corridorReviewEntries',{itineraries:checkpoint.itineraries});
 const titles=['Paradas pendientes de revisar','Stops to review','Zu prüfende Stopps','Étapes à revoir','Paradas a revisar','Tappe da rivedere'];
 ['es','en','de','fr','pt-BR','it'].forEach((lang,i)=>{const html=run('corridorReviewMarkup',review,lang);assert.ok(html.includes(titles[i]));assert.ok(!html.includes('<Lake>'));assert.ok(!html.includes('Placed'));assert.ok(html.includes(lang==='pt-BR'?'Lago':'&lt;Lake&gt;'));});
 assert.equal(run('corridorReviewMarkup',[],'en'),'');
 assert.equal(run('corridorReviewEntries',{itineraries:{Legacy:{byDay:{}}}}).length,0);
});
test('overview and day views call the same notice and snapshot preserves source date',()=>{
 assert.match(source,/refreshOverviewCorridorReview\(\);scrollTo/);
 assert.match(source,/corridorReviewMarkup\(audit,uiLang\)\+html/);
 assert.match(fs.readFileSync(require('node:path').join(__dirname,'../public/planner.js'),'utf8'),/source_day:entry\.day,source_date:date/);
});
test('dates for non-consecutive physical visits remain exact across recovery and old cache',()=>{
 const recovered=run('checkpointPhysicalWorkspace',checkpoint,null);
 const site=recovered.itineraries.Site;
 assert.equal(site.dateByDay[1],'15/06/2027');
 assert.equal(site.dateByDay[2],'17/06/2027');
 assert.equal(run('itineraryDateForDay',site,2).getDate(),17);
 assert.equal(run('itineraryDateForDay',site,3),null);
 assert.equal(run('itineraryDateForDay',{baseDate:'15/06/2027'},2).getDate(),16);
 const oldSite={...site};delete oldSite.dateByDay;
 const cached={trip_id:'qa',...recovered,itineraries:{...recovered.itineraries,Site:oldSite}};
 const repaired=run('chooseRicherWorkspace',cached,{...recovered,trip_id:'qa'},'qa');
 assert.equal(repaired.itineraries.Site.dateByDay[2],'17/06/2027');
 assert.equal(cached.itineraries.Site.dateByDay,undefined);
 const different={...oldSite,byDay:{...oldSite.byDay,2:[{activity:'different'},{activity:'different again'}]}};
 const unrelated=run('chooseRicherWorkspace',{...cached,itineraries:{...cached.itineraries,Site:different}},{...recovered,trip_id:'qa'},'qa');
 assert.equal(unrelated.itineraries.Site.dateByDay,undefined);
});
test('rental continuity uses actual dates and mapped missing days never invent dates',()=>{
 const routeDate=source.slice(source.indexOf('function routeDate('),source.indexOf('function fmt('));
 const dateFns=slice('workspaceDayDate','range');
 vm.runInContext(routeDate+dateFns,ctx);
 ctx.data={itineraries:{Site:{baseDate:'15/06/2027',dateByDay:{1:'15/06/2027',2:'17/06/2027',3:'18/06/2027'}}}};
 assert.equal(run('workspaceDayISO','Site',2),'2027-06-17');
 assert.equal(run('workspaceDayISO','Site',4),'');
 assert.equal(run('workspaceDaysContiguous','Site',[1,2]),false);
 assert.equal(run('workspaceDaysContiguous','Site',[2,3]),true);
 assert.equal(run('workspaceDaysContiguous','Site',[3,4]),false);
});
const story={stays:[{id:'cr',place:'San José',countryCode:'CR',country:'Costa Rica'},{id:'us',place:'San Jose',countryCode:'US',country:'United States'}]};
const rows=[{activity:'Costa Rica museum',physical_location:'San José',stay_unit_id:'cr-visit'},{activity:'California museum',physical_location:'San Jose',physical_country_code:'US'},{activity:'Unknown museum',physical_location:'San José'}];
const homonymCheckpoint={journey_story:story,itineraries:{Base:{baseDate:'15/06/2027',byDay:{1:[rows[0]],2:[rows[1]],3:[rows[2]]}}}};
test('homonymous places remain separate when recovering the paid itinerary; legacy uncertain rows remain visible but isolated',()=>{
 const recovered=run('checkpointPhysicalWorkspace',homonymCheckpoint,story);
 assert.equal(recovered.destinations.length,3);
 assert.equal(recovered.itineraries['San José (CR)'].byDay[1][0].activity,rows[0].activity);
 assert.equal(recovered.itineraries['San Jose (US)'].dateByDay[1],'16/06/2027');
 assert.equal(recovered.itineraries['San José (?)'].byDay[1][0].activity,rows[2].activity);
 const cache={trip_id:'qa',destinations:[{city:'San José'},{city:'Base'},{city:'Other'},{city:'Extra'}],itineraries:{'San José':{byDay:{1:rows}}}};
 assert.equal(run('chooseRicherWorkspace',cache,{...recovered,trip_id:'qa'},'qa').destinations.length,3);
 const single=identity.identity({stays:[{id:'fr',place:'Paris',countryCode:'FR'},{id:'fr2',place:'París',countryCode:'FR'}]});
 assert.equal(single.resolve('Paris').key,single.resolve('París').key);
 assert.notEqual(identity.normalize('東京'),identity.normalize('大阪'));
});
test('planner snapshot and recovery agree on country isolation',()=>{
 const planner=fs.readFileSync(require('node:path').join(__dirname,'../public/planner.js'),'utf8');
 const fragment=planner.slice(planner.indexOf('function _workspaceSnapshotViews_('),planner.indexOf('function openImmersiveItinerary('));
 const sandbox=vm.createContext({ITBMOWorkspaceIdentity:identity,_canonicalTripStory_:()=>story,_chronologicalExportDays_:()=>rows.map((row,i)=>({rows:[row],date:(15+i)+'/06/2027',sourceUnit:'Base'})),_authoritativePhysicalLocationForRow_:r=>({place:r.physical_location}),_v40VisibleTransportForRow_:()=>'',_v39VisibleDuration_:()=>'',_normalizePoiKey_:identity.normalize,_arePoiAliases_:(a,b)=>a===b,plannerState:{travelModelV2:{}},savedDestinations:[],itineraries:{},parseDMY:s=>new Date(2027,5,Number(s.split('/')[0]))});
 vm.runInContext(fragment,sandbox);
 const snapshot=sandbox._workspaceSnapshotViews_(),recovery=run('checkpointPhysicalWorkspace',homonymCheckpoint,story);
 assert.deepEqual(JSON.parse(JSON.stringify(snapshot.destinations)),JSON.parse(JSON.stringify(recovery.destinations)));
});
test('Context Intelligence selects only rows belonging to the requested country and rejects unknown homonyms',()=>{
 const api=fs.readFileSync(require('node:path').join(__dirname,'../api/context.js'),'utf8');
 const fragment=api.slice(api.indexOf('function rowPhysicalDestination('),api.indexOf('function systemPrompt('));
 const sandbox=vm.createContext({workspaceIdentity:identity,plain:v=>v&&typeof v==='object'?v:{},clean:(v,n)=>String(v||'').trim().slice(0,n),normalizeEntityKey:identity.normalize,cityNames:()=>[],isLowValueRow:()=>false,normalizeActivity:v=>v,detectTransportArrangement:()=>({}),isGenericTransferActivity:()=>false,accessEvidence:()=>({}),admissionSourceBlocked:()=>false,explicitTourHint:()=>false,MAX_CANDIDATES:120});
 vm.runInContext(fragment,sandbox);
 const candidates=city=>sandbox.buildCandidates({itinerary_data:homonymCheckpoint},city).candidates;
 assert.equal(candidates('San José (CR)').length,1);assert.equal(candidates('San José (CR)')[0].physical_country_code,'CR');
 assert.equal(candidates('San Jose (US)').length,1);assert.equal(candidates('San Jose (US)')[0].activity,rows[1].activity);
 assert.equal(candidates('San José').length,0);assert.equal(candidates('San José (?)').length,0);
});
test('transport stays attached to its actual origin country; no synthetic transit bypass',()=>{
 const fixture={stays:[
 {id:'cr',place:'San José',countryCode:'CR',startDate:'2027-06-15'},
 {id:'pa',place:'Panama City',countryCode:'PA',transitOnly:true,departureDate:'2027-06-16'},
 {id:'us',place:'San Jose',countryCode:'US',departureDate:'2027-06-17'},
 {id:'sf',place:'San Francisco',countryCode:'US',departureDate:'2027-06-18'}]};
 const cityRow={from:'San José',to:'Panama City',activity:'Transfer',physical_country_code:'CR',commerce_context:{semantic_type:'TRANSPORT',destination_country_code:'PA'}};
 const sandbox=vm.createContext({ITBMOWorkspaceIdentity:identity,data:{journey_story:fixture,source_destinations:[{city:'San José'},{city:'San Jose'},{city:'San Francisco'}],itineraries:{'San José (CR)':{byDay:{1:[cityRow]}}}},v236CommercialRoutePair:(a,b)=>a!==b,workspaceDayISO:()=> '2027-06-16',workspaceLabel:(_k,es)=>es,parseDate:()=>null,encodeWorkspaceResolvedRoute:r=>r.from+' → '+r.to,isRentalTransportNeed:()=>false,parseResolvedRouteSource:()=>null});
 vm.runInContext(slice('tripRoutes','normalizeWorkspaceEntity')+slice('transportNeedOrigin','auditContextCoverageForCity')+slice('workspaceRouteBelongs','contextualNeedsForCity'),sandbox);
 const routes=sandbox.tripRoutes();
 assert.equal(routes.length,3);
 assert.equal(routes[0].origin_workspace,'San José (CR)');
 assert.equal(routes[0].country_scope_required,true);
 assert.equal(routes[1].destination_workspace,'San Jose (US)');
 assert.equal(routes[2].origin_workspace,'San Jose (US)');
 assert.equal(sandbox.workspaceRouteBelongs(routes[0],'San Jose (US)'),false);
 assert.equal(sandbox.workspaceRouteBelongs(routes[2],'San Jose (US)'),true);
 assert.equal(sandbox.transportNeedBelongsToOriginWorkspace({need_type:'intercity_transport',origin:'San Jose',city:'San Jose (US)'},'San Jose (US)'),true);
 assert.equal(sandbox.transportNeedBelongsToOriginWorkspace({need_type:'intercity_transport',origin:'San Jose',city:'San Jose (CR)'},'San Jose (US)'),false);
});
test('country-qualified partner queries use a full country in each locale and unknown identities remain unresolved',()=>{
 const partner=fs.readFileSync(require('node:path').join(__dirname,'../api/_lib/partner-engine.js'),'utf8');
 const fragment=partner.slice(partner.indexOf('function searchQueryForNeed('),partner.indexOf('function canonicalMarketplaceEntity('));
 const sandbox=vm.createContext({workspaceIdentity:identity,clean:(v,n)=>String(v||'').trim().slice(0,n),supportedDirectLocale:l=>l});
 vm.runInContext(fragment,sandbox);
 for(const l of ['es','en','de','fr','it','pt']){
   const country=new Intl.DisplayNames([l],{type:'region'}).of('US');
   const q=sandbox.searchQueryForNeed({need_type:'guided_tour_optional',entity_name:'San Jose City Tour'},'San Jose (US)',l);
   assert.ok(q.includes(country),q);assert.ok(!q.includes('(US)'));
   assert.ok(sandbox.searchQueryForNeed({need_type:'ticket_required',entity_name:'Museum'},'San Jose (US)',l).includes(country));
 }
 assert.equal(identity.searchLabel('San Jose (?)','es'),'');
 assert.equal(identity.sameLabel('San José (CR)','San Jose (US)'),false);
});
test('Bookaway does not select the first homonymous country when evidence is missing',()=>{
 const partner=fs.readFileSync(require('node:path').join(__dirname,'../api/_lib/partner-engine.js'),'utf8');
 const fragment=partner.slice(partner.indexOf('function bookawayCountryForRoute('),partner.indexOf('function bookawayPhysicalMarket('));
 const sandbox=vm.createContext({workspaceIdentity:identity,normalizeKey:identity.normalize,destinationCountryCode:d=>d.country_code,bookawayCountrySlug:(code)=>code});
 vm.runInContext(fragment,sandbox);
 const destinations=[{city:'San José',country_code:'CR'},{city:'San Jose',country_code:'US'}];
 assert.equal(sandbox.bookawayCountryForRoute({origin:'San Jose',destination:'Other'}, {}, 'San Jose',destinations),'');
 assert.equal(sandbox.bookawayCountryForRoute({origin:'San Jose',destination:'Other',origin_country_code:'US'}, {}, 'San Jose',destinations),'US');
});
test('partner engine keeps scoped experiences and rental search, but does not publish country-unverified route links',async()=>{
 const partner=fs.readFileSync(require('node:path').join(__dirname,'../api/_lib/partner-engine.js'),'utf8');
 const fragment=partner.slice(partner.indexOf('async function resolveCityOffers('),partner.indexOf('export async function registerPartnerClick('));
 const calls=[];
 const notify=(provider,needs,routes=[])=>{calls.push({provider,needs,routes});return []};
 const sandbox=vm.createContext({workspaceIdentity:identity,resolveSession:async()=>({user_id:'qa'}),clean:(v,n)=>String(v||'').trim().slice(0,n),supportedDirectLocale:l=>l,normalizeLanguage:l=>l,console:{info(){},warn(){}},supabaseFetch:async()=>[{destinations:[],itinerary_data:{journey_story:story}}],parseResolvedRoutePayload:()=>null,destinationCountryCode:d=>d.country_code,
 resolveExperiencePartner:(provider,needs)=>notify(provider,needs),resolveOmioTransportOffers:(_t,_u,_c,_l,needs,routes)=>notify('omio',needs,routes),resolve12GoTransportOffers:(_c,_l,needs)=>notify('12go',needs),resolveBookawayTransportOffers:(_c,_l,needs)=>notify('bookaway',needs),resolveDiscoverCarsOffers:(_c,_l,needs)=>notify('discovercars',needs),partnerWorkspaceRouteNeeds:(needs,routes)=>[...needs,...routes],rankOffers:o=>o});
 vm.runInContext(fragment,sandbox);
 const experience={need_type:'ticket_required',entity_name:'Museum'},rental={need_type:'transport_arrangement',derived_by:'workspace_rental_plan'},transport={need_type:'intercity_transport',origin:'San Jose',destination:'Other',source_route:'San Jose → Other'};
 await sandbox.resolveCityOffers({city:'San Jose (US)',trip_id:'qa',needs:[experience,rental,transport],transport_routes:[transport]});
 assert.equal(calls.find(c=>c.provider==='viator').needs[0],experience);
 assert.ok(calls.find(c=>c.provider==='discovercars').needs.includes(rental));
 for(const name of ['omio','12go','bookaway'])assert.equal(calls.find(c=>c.provider===name).needs.length,0);
 calls.length=0;
 const ordinary={need_type:'intercity_transport',origin:'Paris',destination:'Lyon',source_route:'Paris → Lyon'};
 await sandbox.resolveCityOffers({city:'Paris',trip_id:'qa',needs:[ordinary,transport],transport_routes:[ordinary,transport]});
 assert.equal(calls.find(c=>c.provider==='omio').routes.length,1);
 assert.equal(calls.find(c=>c.provider==='omio').routes[0],ordinary);
});
test('round-trip resolution is projected to the row direction in browser and server without overwriting canonical data',()=>{
 const legs=[
 {origin:'Base',destination:'Base station',direction:'outbound',departure_time:'08:00',arrival_time:'08:30'},
 {origin:'Base station',destination:'Visit',direction:'outbound',commercial_origin:'Base',commercial_destination:'Visit',departure_time:'08:30',arrival_time:'09:10',commerce_eligible:true},
 {origin:'Visit',destination:'Base station',direction:'return',commercial_origin:'Visit',commercial_destination:'Base',departure_time:'18:30',arrival_time:'19:10',commerce_eligible:true},
 {origin:'Base station',destination:'Base',direction:'return',departure_time:'19:10',arrival_time:'19:40'}];
 const resolution={summary:'Whole round trip',legs};
 const row={from:'Visit',to:'Base',commerce_context:{transfer_id:'story-daytrip-1-return',route_resolution:resolution}};
 const ws=vm.createContext({ITBMOWorkspaceIdentity:identity});
 vm.runInContext(slice('encodeWorkspaceResolvedRoute','setText')+slice('parseResolvedRouteSource','mobilityLegNote'),ws);
 const result=ws.parseResolvedRouteSource(ws.encodeWorkspaceResolvedRoute(row));
 assert.equal(result.legs.length,2);assert.ok(result.legs.every(l=>l.direction==='return'));
 assert.equal(result.legs[0].departure_time,'18:30');assert.equal(result.summary,'');assert.equal(resolution.legs.length,4);
 const legacy='ITBMO_ROUTE_V1|'+encodeURIComponent(JSON.stringify({parent:{origin:'Visit',destination:'Base'},summary:'Both ways',legs:legs.map((l,i)=>({...l,index:i+1}))}));
 assert.equal(ws.parseResolvedRouteSource(legacy).legs[0].index,3);
 const server=fs.readFileSync(require('node:path').join(__dirname,'../api/context.js'),'utf8');
 const fragment=server.slice(server.indexOf('function encodedResolvedRoute('),server.indexOf('function sanitizeClassifications('));
 const backend=vm.createContext({workspaceIdentity:identity,plain:v=>v&&typeof v==='object'?v:{},clean:(v,n)=>String(v||'').trim().slice(0,n)});
 vm.runInContext(fragment,backend);
 assert.equal(ws.parseResolvedRouteSource(backend.encodedResolvedRoute({from:'Base',to:'Visit',route_resolution:resolution})).legs[0].direction,'outbound');
 const partner=fs.readFileSync(require('node:path').join(__dirname,'../api/_lib/partner-engine.js'),'utf8');
 vm.runInContext(partner.slice(partner.indexOf('function parseResolvedRoutePayload('),partner.indexOf('function omioCommercialEndpoint(')),backend);
 assert.equal(backend.parseResolvedRoutePayload(legacy).legs.length,2);
 assert.equal(identity.scopeRoute(resolution,{origin:'Other',destination:'Unknown'}).legs.length,0);
 assert.equal(identity.scopeRoute(resolution,{origin:'Base',destination:'Base'}).legs.length,4);
 assert.equal(identity.scopeRoute({legs:[{origin:'X',destination:'Y',direction:'main'}]},{origin:'X',destination:'Y'}).legs.length,1);
});
