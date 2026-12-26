'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const adapter=require('../lib/smart-catalog-route-matrix.cjs');
const points=[{id:'@base',lon:-21.9,lat:64.1},{id:'a',lon:-22.4,lat:63.9},{id:'b',lon:-22.5,lat:63.8}].map(p=>({...p,publicCatalogPoint:true,coordinateReview:'verified',routingAnchorReview:'verified',routingAnchorSource:'https://example.test/anchor',routingProfiles:['driving-car'],source:'https://example.test/fixture'}));
const payload=()=>({durations:[[0,61,180],[71,0,180],[190,240,0]],distances:[[0,600,1900],[650,0,2000],[1950,2100,0]],sources:points.map(()=>({snapped_distance:5})),destinations:points.map(()=>({snapped_distance:5}))});
test('matrix keeps asymmetric legs and rounds seconds upward, without claiming current traffic or date access',()=>{
 const r=adapter.normalizeMatrix(points,payload());assert.equal(r.state,'network_estimate');assert.equal(r.legMinutes['@base>a'],2);assert.equal(r.legMinutes['b>a'],4);assert.equal(r.legMeters['a>@base'],650);assert.equal(r.automaticPlacementAllowed,false);assert.equal(r.liveTrafficConfirmed,false);assert.equal(r.dateAccessConfirmed,false);assert.match(r.attribution,/OpenStreetMap/);
});
test('null legs are unknown, not zero; bad dimensions/snap/values fail closed',()=>{
 const p=payload();p.durations[0][1]=null;p.distances[0][1]=null;
 const r=adapter.normalizeMatrix(points,p);assert.equal(r.state,'partial_network_estimate');assert.equal(Object.hasOwn(r.legMinutes,'@base>a'),false);assert.deepEqual(r.missingLegs,['@base>a']);
 const a=payload();a.sources[1].snapped_distance=301;assert.equal(adapter.normalizeMatrix(points,a).reason,'unverified_or_distant_road_snap');
 const b=payload();b.durations[0][1]=-1;assert.equal(adapter.normalizeMatrix(points,b).reason,'invalid_matrix_values');
 const c=payload();c.distances.pop();assert.equal(adapter.normalizeMatrix(points,c).reason,'invalid_matrix_shape');
});
test('only reviewed public catalog points are accepted',()=>{
 assert.equal(adapter.validPoints(points),true);assert.equal(adapter.validPoints([{...points[0],publicCatalogPoint:false},points[1]]),false);assert.equal(adapter.validPoints([points[0],{...points[1],coordinateReview:'candidate'}]),false);assert.equal(adapter.validPoints([points[0],points[0]]),false);assert.equal(adapter.validPoints([points[0],{...points[1],source:'http://example.test'}]),false);
});
const env={VERCEL_ENV:'preview',ITBMO_ROUTE_MATRIX_ENABLED:'true',ITBMO_ORS_API_KEY:'synthetic-fixture-key'};
test('provider disabled by default and in production, no key or missing/denied quota means zero fetches',async()=>{
 let calls=0;const fetchImpl=async()=>{calls++;return {ok:true,json:async()=>payload()};};
 for(const [e,reserveQuota,reason] of [[{},async()=>true,'provider_disabled'],[{...env,VERCEL_ENV:'production'},async()=>true,'provider_disabled'],[{...env,ITBMO_ORS_API_KEY:''},async()=>true,'provider_key_missing'],[env,undefined,'quota_guard_missing'],[env,async()=>false,'quota_not_reserved'],[env,async()=>{throw Error('quota down');},'quota_not_reserved']]){
  assert.equal((await adapter.fetchMatrix({points,env:e,reserveQuota,fetchImpl})).reason,reason);
 }assert.equal(calls,0);
});
test('one authorized request uses fixed current HeiGIT endpoint, privacy-minimal body and no redirects',async()=>{
 let reserved=false,calls=0;
 const r=await adapter.fetchMatrix({points,env,reserveQuota:async v=>{assert.equal(v.pairs,9);reserved=true;return true;},fetchImpl:async(url,options)=>{
  assert.ok(reserved);calls++;assert.equal(url,'https://api.heigit.org/openrouteservice/v2/matrix/driving-car');assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,env.ITBMO_ORS_API_KEY);
  assert.deepEqual(JSON.parse(options.body),{locations:points.map(p=>[p.lon,p.lat]),metrics:['duration','distance'],units:'m'});
  return {ok:true,json:async()=>payload()};
 }});assert.equal(calls,1);assert.equal(r.state,'network_estimate');assert.ok(!JSON.stringify(r).includes(env.ITBMO_ORS_API_KEY));
});
test('quota rejection or upstream failure never retries, never invents ETA',async()=>{
 let calls=0;const r=await adapter.fetchMatrix({points,env,reserveQuota:async()=>true,fetchImpl:async()=>{calls++;return {ok:false,status:429};}});
 assert.equal(r.reason,'provider_rate_limited');assert.equal(calls,1);assert.equal(r.legMinutes,undefined);
});
test('composition checks date evidence and canonical IDs before provider quota, then hands a matrix to the optimizer',async()=>{
 const engine=require('../public/assets/js/itbmo-smart-journey.js');
 const stay={place:'Reykjavík',countryCode:'IS',startDate:'2027-01-11',days:2,perDay:[{start:'08:00',end:'20:00'},{start:'08:00',end:'20:00'}]};
 const dt={day:2,place:'Reykjanes / Blue Lagoon',countryCode:'IS',corridorSelection:engine.corridorSelection(stay,'reykjanes',['gunnuhver','reykjanesviti'])};
 const date='2027-01-12',ids=['@base','gunnuhver','reykjanesviti'],catalog=points.map((p,i)=>({...p,id:ids[i]}));
 const accessByStop=Object.fromEntries(ids.slice(1).map(id=>[id,{date,source:'https://example.test/fixture',windows:[{start:480,end:1200}]}]));
 let called=0;const options={stay,dt,env,lookupPoints:async()=>catalog,lookupConstraints:async()=>({date,reviewState:'reviewed',accessByStop,breakBefore:{gunnuhver:0,reykjanesviti:10,'@return':15},confirmedBookings:{}}),reserveQuota:async()=>true,fetchImpl:async()=>{called++;return {ok:true,json:async()=>payload()};}};
 assert.equal((await adapter.evaluateCorridor({...options,lookupConstraints:async()=>null})).reason,'date_constraints_pending');
 assert.equal((await adapter.evaluateCorridor({...options,lookupPoints:async()=>catalog.slice().reverse()})).reason,'unverified_catalog_coordinates');
 assert.equal(called,0);
 const result=await adapter.evaluateCorridor(options);assert.equal(called,1);assert.equal(result.state,'conditional_all_stops_fit');assert.deepEqual(result.selectedStopIds,ids.slice(1));assert.equal(result.automaticPlacementAllowed,false);assert.equal(result.dateAccessConfirmed,false);
});
