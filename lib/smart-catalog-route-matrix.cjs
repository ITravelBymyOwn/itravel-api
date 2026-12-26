'use strict';
// Server-only adapter; deliberately not an HTTP endpoint. Never call it until
// the account, license, privacy, quota reservation and verified coordinate
// registry have been configured. No private addresses or user identifiers.
const URL_ROOT='https://api.heigit.org/openrouteservice/v2/matrix/';
const PROVIDER='heigit-openrouteservice';
const ATTRIBUTION='© openrouteservice by HeiGIT | Data from OpenStreetMap contributors';
const PROFILES=new Set(['driving-car','foot-walking','cycling-regular','wheelchair']);
const MAX_POINTS=31;
const MAX_SNAP_METERS=300;
const pending=reason=>({state:'route_time_pending',reason,provider:PROVIDER,automaticPlacementAllowed:false});
function safeSource(s){try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port;}catch{return false;}}
function validPoints(points){
 return Array.isArray(points)&&points.length>=2&&points.length<=MAX_POINTS&&points[0]?.id==='@base'&&new Set(points.map(p=>p?.id)).size===points.length&&points.every((p,i)=>p&&(i===0||/^[a-z0-9-]{1,80}$/.test(p.id))&&p.publicCatalogPoint===true&&p.coordinateReview==='verified'&&p.routingAnchorReview==='verified'&&safeSource(p.routingAnchorSource)&&Array.isArray(p.routingProfiles)&&safeSource(p.source)&&Number.isFinite(p.lon)&&Math.abs(p.lon)<=180&&Number.isFinite(p.lat)&&Math.abs(p.lat)<=90&&!(p.lon===0&&p.lat===0));
}
function normalizeMatrix(points,payload,{profile='driving-car',fetchedAt=new Date().toISOString()}={}){
 if(!validPoints(points)||!PROFILES.has(profile)||points.some(p=>!p.routingProfiles.includes(profile))||!Number.isFinite(Date.parse(fetchedAt)))return pending('invalid_input');
 const n=points.length,shape=a=>Array.isArray(a)&&a.length===n&&a.every(row=>Array.isArray(row)&&row.length===n);
 if(!shape(payload?.durations)||!shape(payload?.distances))return pending('invalid_matrix_shape');
 const safeSnap=a=>Array.isArray(a)&&a.length===n&&a.every(p=>p&&Number.isFinite(p.snapped_distance)&&p.snapped_distance>=0&&p.snapped_distance<=MAX_SNAP_METERS);
 if(!safeSnap(payload.sources)||!safeSnap(payload.destinations))return pending('unverified_or_distant_road_snap');
 const legMinutes={},legMeters={},missingLegs=[];
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){
  if(i===j)continue;
  const key=points[i].id+'>'+points[j].id,d=payload.durations[i][j],m=payload.distances[i][j];
  if(d===null||m===null){missingLegs.push(key);continue;}
  if(!Number.isFinite(d)||d<0||!Number.isFinite(m)||m<0||d>86400)return pending('invalid_matrix_values');
  legMinutes[key]=Math.ceil(d/60);legMeters[key]=Math.ceil(m);
 }
 return {state:missingLegs.length?'partial_network_estimate':'network_estimate',provider:PROVIDER,profile,attribution:ATTRIBUTION,licenseReviewRequired:true,fetchedAt,pointIds:points.map(p=>p.id),legMinutes,legMeters,missingLegs,liveTrafficConfirmed:false,dateAccessConfirmed:false,automaticPlacementAllowed:false};
}
// reserveQuota must reserve one request atomically in durable shared storage,
// independently of the catalog worker. The caller must enforce its own auth.
// None of these gates can be selected by an unauthenticated browser request.
async function fetchMatrix({points,profile='driving-car',env=process.env,reserveQuota,fetchImpl=globalThis.fetch}={}){
 if(env.VERCEL_ENV!=='preview'||env.ITBMO_ROUTE_MATRIX_ENABLED!=='true')return pending('provider_disabled');
 if(typeof env.ITBMO_ORS_API_KEY!=='string'||!env.ITBMO_ORS_API_KEY.trim())return pending('provider_key_missing');
 if(!validPoints(points)||!PROFILES.has(profile)||points.some(p=>!p.routingProfiles.includes(profile)))return pending('unverified_catalog_coordinates');
 if(typeof reserveQuota!=='function'||typeof fetchImpl!=='function')return pending('quota_guard_missing');
 try{
  if(await reserveQuota({provider:PROVIDER,profile,points:points.length,pairs:points.length**2})!==true)return pending('quota_not_reserved');
 }catch{return pending('quota_not_reserved');}
 try{
  const response=await fetchImpl(URL_ROOT+profile,{method:'POST',headers:{Authorization:env.ITBMO_ORS_API_KEY,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({locations:points.map(p=>[p.lon,p.lat]),metrics:['duration','distance'],units:'m'}),redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!response?.ok)return pending(response?.status===429?'provider_rate_limited':'provider_unavailable');
  return normalizeMatrix(points,await response.json(),{profile});
 }catch{return pending('provider_unavailable');}
}
// This is the single server-side composition point. The caller must be an
// authenticated worker/handler, not client-supplied evidence. Date constraints
// and public catalog points are resolved through trusted, injected repositories.
async function evaluateCorridor({stay,dt,nextStay,lookupPoints,lookupConstraints,lockedStopIds=[],profile='driving-car',env=process.env,reserveQuota,fetchImpl}={}){
 const engine=require('../public/assets/js/itbmo-smart-journey.js');
 const manifest=engine.corridorManifest(stay,dt),window=engine.corridorDayWindow(stay,dt?.day,{nextStay,dt});
 if(!manifest||!window)return pending('invalid_corridor_or_day_window');
 if(env.VERCEL_ENV!=='preview'||env.ITBMO_ROUTE_MATRIX_ENABLED!=='true')return pending('provider_disabled');
 if(typeof lookupPoints!=='function'||typeof lookupConstraints!=='function')return pending('catalog_evidence_repository_missing');
 const ids=['@base',...manifest.orderedStops.map(x=>x.id)];
 let points,constraints;
 try{
  points=await lookupPoints({base:manifest.base,countryCode:manifest.countryCode,cityId:manifest.cityId,excursionId:manifest.excursionId,pointIds:ids,profile});
  constraints=await lookupConstraints({manifest,window});
 }catch{return pending('catalog_evidence_unavailable');}
 if(!validPoints(points)||points.length!==ids.length||points.some((p,i)=>p.id!==ids[i]))return pending('unverified_catalog_coordinates');
 if(!constraints||constraints.date!==window.date||constraints.reviewState!=='reviewed'||!constraints.accessByStop||!constraints.breakBefore||!constraints.confirmedBookings)return pending('date_constraints_pending');
 for(const stop of manifest.orderedStops){
  const access=constraints.accessByStop[stop.id];
  if(!access||access.date!==window.date||!safeSource(access.source)||!Array.isArray(access.windows)||!access.windows.every(w=>Number.isInteger(w.start)&&Number.isInteger(w.end)&&w.start>=0&&w.end<=1440&&w.end>w.start)||!Object.hasOwn(constraints.breakBefore,stop.id)||!Number.isInteger(constraints.breakBefore[stop.id])||constraints.breakBefore[stop.id]<0||constraints.breakBefore[stop.id]>1440||(stop.requiresReservation&&!constraints.confirmedBookings[stop.id]))return pending('date_constraints_pending');
 }
 if(!Number.isInteger(constraints.breakBefore['@return'])||constraints.breakBefore['@return']<0||constraints.breakBefore['@return']>1440)return pending('date_constraints_pending');
 const matrix=await fetchMatrix({points,profile,env,reserveQuota,fetchImpl});
 if(!['network_estimate','partial_network_estimate'].includes(matrix.state))return matrix;
 const result=engine.corridorOptimize(manifest,{window,legMinutes:matrix.legMinutes,accessByStop:constraints.accessByStop,breakBefore:constraints.breakBefore,confirmedBookings:constraints.confirmedBookings},{lockedStopIds});
 return {...result,provider:matrix.provider,profile:matrix.profile,attribution:matrix.attribution,licenseReviewRequired:true,routingFetchedAt:matrix.fetchedAt,date:window.date,liveTrafficConfirmed:false,dateAccessConfirmed:false,automaticPlacementAllowed:false};
}
module.exports=Object.freeze({fetchMatrix,normalizeMatrix,validPoints,evaluateCorridor,MAX_POINTS,ATTRIBUTION});
