'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const evidence=require('../lib/smart-catalog-route-evidence.cjs');
const adapter=require('../lib/smart-catalog-route-matrix.cjs');
const pilot=require('../lib/data/smart-catalog-route-evidence-reykjanes.json');
const scope={countryCode:'IS',cityId:'IS-reykjavik',excursionId:'reykjanes',profile:'driving-car',pointIds:['@base','gunnuhver','seltun']};
test('DMS preserves hemispheres and rejects malformed coordinates',()=>{
 assert.equal(evidence.parseDms('N63 49 11.500','lat'),63.8198611);
 assert.equal(evidence.parseDms('W22 41 14.623','lon'),-22.6873953);
 for(const x of ['E63 49 11','N91 0 0','N90 0 1','N63 60 0','N63 49 60'])assert.equal(evidence.parseDms(x,'lat'),null);
 assert.equal(evidence.coordinates({format:'decimal',latitude:0,longitude:0}),null);
});
test('all eight selected stop coordinate references match the actual catalog, with source and no road or access claim',()=>{
 const engine=require('../public/assets/js/itbmo-smart-journey.js'),stay={place:'Reykjavík',countryCode:'IS'};
 const stopIds=engine.getCity(stay.place,stay.countryCode).excursions.find(x=>x.id==='reykjanes').corridor.stops.map(x=>x.id);
 const points=evidence.reykjanes.lookupPointEvidence({...scope,pointIds:['@base',...stopIds]});
 assert.equal(points.length,9);assert.ok(points.every(x=>x.coordinateReview==='verified'&&x.liveAccessConfirmed===false&&x.routingAnchorReview==='pending'));
 assert.ok(points.every(x=>x.lat>=63&&x.lat<=65&&x.lon<=-21&&x.lon>=-23));assert.equal(evidence.reykjanes.lookupRoutePoints(scope),null);
 assert.equal(adapter.validPoints(points),false);assert.equal(evidence.reykjanes.summary.publicationAuthorized,false);
});
test('scope is exact, ordered and no duplicate points or cross-country matches are accepted',()=>{
 assert.equal(evidence.reykjanes.lookupPointEvidence({...scope,countryCode:'ES'}),null);
 assert.equal(evidence.reykjanes.lookupPointEvidence({...scope,cityId:'IS-other'}),null);
 assert.equal(evidence.reykjanes.lookupPointEvidence({...scope,pointIds:['gunnuhver','gunnuhver']}),null);
 assert.deepEqual(evidence.reykjanes.lookupPointEvidence(scope).map(p=>p.id),scope.pointIds);
});
test('service candidates preserve capability, address precision, conflicts and closure',()=>{
 const records=evidence.reykjanes.serviceCandidates(scope);
 assert.equal(records.length,10);
 assert.equal(records.find(x=>x.id==='bryggjan-grindavik').availabilityState,'conflicting_hours');
 assert.equal(records.find(x=>x.id==='hja-hollu-grindavik').eligibleForDateCheck,false);
 assert.equal(records.find(x=>x.id==='n1-flugvellir').coordinateReference,null);
 assert.ok(records.every(x=>!x.verifiedOpen&&!x.verifiedOnRoute&&x.detourMinutes===null&&!x.automaticPlacementAllowed));
 assert.deepEqual(evidence.reykjanes.serviceCandidates(scope,['fuel']).map(x=>x.id),['n1-flugvellir','n1-hafnargata']);
});
test('explicit true road-access evidence is required for every requested point and mode',()=>{
 let data=structuredClone(pilot);
 for(const p of data.points){p.role='public_parking_access';p.routingAnchorReview='verified';p.routingAnchorSource='https://example.test/anchor';p.routingProfiles=['driving-car'];}
 const reg=evidence.buildRegistry(data);assert.ok(reg);
 const points=reg.lookupRoutePoints(scope);assert.ok(adapter.validPoints(points));
 assert.equal(reg.lookupRoutePoints({...scope,profile:'wheelchair'}),null);
 data.points[0].routingAnchorSource='http://invalid.test';assert.equal(evidence.buildRegistry(data),null);
});
test('untrusted malformed records do not become route evidence and lookup snapshots cannot mutate registry',()=>{
 const doc=structuredClone(pilot),reg=evidence.buildRegistry(doc);doc.points[0].coordinate.longitude=0;
 const pts=reg.lookupPointEvidence(scope);pts[0].coordinate.longitude=0;assert.equal(reg.lookupPointEvidence(scope)[0].lon,-21.941491);
 const bad=structuredClone(pilot);bad.services[0].locationRef='missing';assert.equal(evidence.buildRegistry(bad),null);
 const bad2=structuredClone(pilot);bad2.publicationAuthorized=true;assert.equal(evidence.buildRegistry(bad2),null);
});
