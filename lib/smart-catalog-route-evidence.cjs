'use strict';
// Reviewed observations, not live routing. This schema is destination-agnostic.
// Store one geographic identity independently from translated card descriptions.
const pilot=require('./data/smart-catalog-route-evidence-reykjanes.json');
const capabilities=new Set(['restrooms','fuel','parking','meal','ev_charging']);
const serviceStates=new Set(['date_check_required','conflicting_hours','closed_reported']);
const roles=new Set(['attraction_reference','venue_reference','public_transit_reference','public_road_access','public_parking_access']);
const profiles=new Set(['driving-car','foot-walking','cycling-regular','wheelchair']);
const idOk=s=>typeof s==='string'&&/^[a-z0-9-]{1,80}$/.test(s);
const sourceOk=s=>{try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port;}catch{return false;}};
const dateOk=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
function parseDms(value,axis){
 if(typeof value!=='string')return null;
 const m=value.match(/^([NSEW])\s*(\d{1,3})\s+(\d{1,2})\s+(\d{1,2}(?:\.\d+)?)$/);
 if(!m||!(axis==='lat'?['N','S']:['E','W']).includes(m[1]))return null;
 const max=axis==='lat'?90:180,d=Number(m[2]),min=Number(m[3]),sec=Number(m[4]);
 if(d>max||min>=60||sec>=60||(d===max&&(min||sec)))return null;
 return Number(((m[1]==='S'||m[1]==='W'?-1:1)*(d+min/60+sec/3600)).toFixed(7));
}
function coordinates(raw){
 if(!raw)return null;
 const lat=raw.format==='dms'?parseDms(raw.latitude,'lat'):raw.format==='decimal'?raw.latitude:null;
 const lon=raw.format==='dms'?parseDms(raw.longitude,'lon'):raw.format==='decimal'?raw.longitude:null;
 return Number.isFinite(lat)&&Math.abs(lat)<=90&&Number.isFinite(lon)&&Math.abs(lon)<=180&&!(lat===0&&lon===0)?{lat,lon}:null;
}
function validPoint(p){return p&&(p.id==='@base'||idOk(p.id))&&typeof p.name==='string'&&p.name.trim()&&sourceOk(p.source)&&dateOk(p.observedOn)&&roles.has(p.role)&&p.coordinateReview==='verified'&&['pending','verified'].includes(p.routingAnchorReview)&&coordinates(p.coordinate)&&
 (p.routingAnchorReview!=='verified'||(sourceOk(p.routingAnchorSource)&&Array.isArray(p.routingProfiles)&&p.routingProfiles.length>0&&p.routingProfiles.every(x=>profiles.has(x))&&['public_road_access','public_parking_access'].includes(p.role)));}
function buildRegistry(document){
 try{document=structuredClone(document);}catch{return null;}
 if(document?.version!==1||!/^[A-Z]{2}$/.test(document.countryCode)||typeof document.cityId!=='string'||!document.cityId.startsWith(document.countryCode+'-')||!idOk(document.excursionId)||document.publicationAuthorized!==false||!Array.isArray(document.points)||!document.points.length||document.points[0]?.id!=='@base'||!document.points.every(validPoint)||new Set(document.points.map(p=>p.id)).size!==document.points.length||!Array.isArray(document.services)||!Array.isArray(document.safetySources)||!document.safetySources.every(sourceOk))return null;
 const byId=new Map(document.points.map(p=>[p.id,p]));
 const serviceValid=s=>s&&idOk(s.id)&&typeof s.name==='string'&&s.name.trim()&&sourceOk(s.source)&&dateOk(s.observedOn)&&Array.isArray(s.capabilities)&&s.capabilities.length>0&&new Set(s.capabilities).size===s.capabilities.length&&s.capabilities.every(c=>capabilities.has(c))&&serviceStates.has(s.availabilityState)&&
 (s.locationPrecision==='area_reference'?byId.has(s.locationRef):s.locationPrecision==='address_only'?typeof s.address==='string'&&s.address.trim():s.locationPrecision==='venue_reference'?coordinates(s.coordinate)&&(!s.coordinateSource||sourceOk(s.coordinateSource)):false)&&
 (s.availabilityState!=='conflicting_hours'||s.conflict?.field==='opening_hours'&&Array.isArray(s.conflict.sources)&&s.conflict.sources.length>=2&&s.conflict.sources.every(sourceOk));
 if(!document.services.every(serviceValid)||new Set(document.services.map(s=>s.id)).size!==document.services.length)return null;
 const exactScope=scope=>scope?.countryCode===document.countryCode&&scope?.cityId===document.cityId&&scope?.excursionId===document.excursionId;
 function lookupPointEvidence(scope){
  if(!exactScope(scope)||!Array.isArray(scope.pointIds)||new Set(scope.pointIds).size!==scope.pointIds.length||!scope.pointIds.every(id=>byId.has(id)))return null;
  return scope.pointIds.map(id=>{const p=byId.get(id);return {...structuredClone(p),...coordinates(p.coordinate),publicCatalogPoint:true,liveAccessConfirmed:false,automaticPlacementAllowed:false};});
 }
 function lookupRoutePoints(scope){
  const found=lookupPointEvidence(scope);
  if(!found||!profiles.has(scope.profile)||found.some(p=>p.routingAnchorReview!=='verified'||!p.routingProfiles.includes(scope.profile)))return null;
  return found.map(p=>({id:p.id,lat:p.lat,lon:p.lon,source:p.source,publicCatalogPoint:true,coordinateReview:'verified',routingAnchorReview:'verified',routingAnchorSource:p.routingAnchorSource,routingProfiles:[...p.routingProfiles]}));
 }
 function serviceCandidates(scope,needs=[]){
  if(!exactScope(scope)||!Array.isArray(needs)||needs.some(c=>!capabilities.has(c)))return [];
  return document.services.filter(s=>!needs.length||s.capabilities.some(c=>needs.includes(c))).map(s=>{
   const geo=s.locationPrecision==='area_reference'?coordinates(byId.get(s.locationRef).coordinate):coordinates(s.coordinate);
   return {...structuredClone(s),coordinateReference:geo,verifiedOpen:false,verifiedOnRoute:false,detourMinutes:null,automaticPlacementAllowed:false,eligibleForDateCheck:s.availabilityState==='date_check_required'};
  });
 }
 return Object.freeze({lookupPointEvidence,lookupRoutePoints,serviceCandidates,scope:{countryCode:document.countryCode,cityId:document.cityId,excursionId:document.excursionId},summary:{coordinateReferences:document.points.length,routeAnchors:document.points.filter(x=>x.routingAnchorReview==='verified').length,serviceCandidates:document.services.length,conflictingOrClosedServices:document.services.filter(x=>x.availabilityState!=='date_check_required').length,publicationAuthorized:false}});
}
module.exports=Object.freeze({parseDms,coordinates,buildRegistry,reykjanes:buildRegistry(pilot)});
