// Preview: server-only route matrix adapter. No API calls without explicit enablement,
// authoritative public anchors and an atomic quota reservation supplied by the host.
// A road matrix is planning evidence, never a statement about closures or live traffic.
const PROFILES=Object.freeze({car:'driving-car',walk:'foot-walking',bike:'cycling-regular'});
const SOURCE='https://routing.heigit.org/';
const ATTRIBUTION='© openrouteservice by HeiGIT | Data from OpenStreetMap';
const LICENSE='https://creativecommons.org/licenses/by-sa/4.0/';
const validId=x=>typeof x==='string'&&/^[a-z0-9-]{1,80}$/.test(x);
const validMinute=x=>Number.isInteger(x)&&x>=0&&x<=1440;
const validDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const https=x=>{try{const u=new URL(x);return typeof x==='string'&&u.protocol==='https:'&&!u.username&&!u.password&&!u.port;}catch{return false;}};
const point=(p)=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Math.abs(p[0])<=180&&Number.isFinite(p[1])&&Math.abs(p[1])<=90;
const pending=(code,extra={})=>({state:'route_matrix_pending',code,liveAccessConfirmed:false,automaticPlacementAllowed:false,...extra});
const fresh=(row,now)=>Number.isFinite(Date.parse(row?.observedAt))&&Date.parse(row.observedAt)<=now&&Number.isFinite(Date.parse(row.validUntil))&&Date.parse(row.validUntil)>now;
const edgeKey=(a,b)=>a+'>'+b;

// Rebuild directed edges rather than trusting client-provided arbitrary edges.
export function roadMatrixPlan(request,anchors,{now=Date.now()}={}){
 const scope=request?.scope,stops=scope?.stops;
 if(request?.state!=='evidence_required'||scope?.version!==1||request.requestKey!==JSON.stringify(scope)||!Number.isFinite(now)||!validDate(scope.date)||!validMinute(scope.start)||!validMinute(scope.end)||scope.end<=scope.start||!/^([A-Z]{2})-[a-z0-9-]+$/.test(scope.cityId||'')||!validId(scope.excursionId)||typeof scope.baseAnchorId!=='string'||!/^[A-Za-z0-9:_-]{1,120}$/.test(scope.baseAnchorId)||!Array.isArray(stops)||!stops.length||stops.length>30||!stops.every(x=>validId(x?.id)&&Array.isArray(x.minutes)&&x.minutes.length===2&&x.minutes.every(n=>validMinute(n)&&n>0)&&x.minutes[0]<=x.minutes[1]&&['core','optional'].includes(x.priority)&&typeof x.requiresReservation==='boolean'&&https(x.source))||new Set(stops.map(x=>x.id)).size!==stops.length)return pending('INVALID_SCOPE');
 if(!Object.hasOwn(PROFILES,scope.mode))return pending('MODE_NOT_SUPPORTED');
 const ids=['@base',...stops.map(x=>x.id)],anchorsById=new Map();
 if(!Array.isArray(anchors)||anchors.length!==ids.length)return pending('PUBLIC_ANCHORS_REQUIRED');
 for(const row of anchors){
  // No private hotel address, customer location or client-side coordinates.
  if(!row||row.status!=='verified_public'||
     !ids.includes(row.stopId)||anchorsById.has(row.stopId)||row.cityId!==scope.cityId||row.excursionId!==scope.excursionId||
     !point(row.coordinates)||!https(row.source)||!fresh(row,now)||
     (row.stopId==='@base'?(row.anchorId!==scope.baseAnchorId||row.kind!=='public_meeting_point'):(row.kind!=='public_attraction_access'||row.anchorId!==row.stopId)))return pending('PUBLIC_ANCHORS_REQUIRED');
  anchorsById.set(row.stopId,row);
 }
 const chain=[...ids,'@base'],required=[],alternatives=[];
 for(let i=1;i<chain.length;i++)required.push(edgeKey(chain[i-1],chain[i]));
 for(let i=0;i<chain.length-1;i++)for(let j=i+1;j<chain.length;j++)if(chain[i]!==chain[j]&&!required.includes(edgeKey(chain[i],chain[j])))alternatives.push(edgeKey(chain[i],chain[j]));
 if(JSON.stringify(required)!==JSON.stringify(request.requiredLegs)||JSON.stringify(alternatives)!==JSON.stringify(request.alternativeLegs))return pending('INVALID_EDGE_SCOPE');
 return {state:'road_matrix_ready',requestKey:request.requestKey,mode:scope.mode,profile:PROFILES[scope.mode],ids,locations:ids.map(id=>[...anchorsById.get(id).coordinates]),required,alternatives,anchorExpiry:Math.min(...anchors.map(a=>Date.parse(a.validUntil))),elements:ids.length**2};
}

// Server responses report durations in seconds. Null, malformed or excessive snap distances
// are deliberately missing evidence (never zero). Round up to whole minutes.
export function normalizeRoadMatrix(plan,body,{observedAt,validUntil,maxSnapMeters=150}={}){
 const n=plan?.ids?.length;
 if(plan?.state!=='road_matrix_ready'||!Number.isInteger(n)||n<2||n>31||!Number.isFinite(maxSnapMeters)||maxSnapMeters<0||maxSnapMeters>150||!Number.isFinite(observedAt)||!Number.isFinite(validUntil)||validUntil<=observedAt||validUntil>plan.anchorExpiry)return pending('INVALID_MATRIX');
 if(!Array.isArray(body?.durations)||body.durations.length!==n||!body.durations.every(row=>Array.isArray(row)&&row.length===n)||!Array.isArray(body.sources)||body.sources.length!==n||!Array.isArray(body.destinations)||body.destinations.length!==n)return pending('INVALID_MATRIX');
 const snapped=(p,anchor)=>{
  if(!p||!point(p.location)||typeof p.snapped_distance!=='number'||!Number.isFinite(p.snapped_distance)||p.snapped_distance<0||p.snapped_distance>maxSnapMeters)return false;
  const rad=x=>x*Math.PI/180,dy=rad(p.location[1]-anchor[1]),dx=rad(p.location[0]-anchor[0]);
  const a=Math.sin(dy/2)**2+Math.cos(rad(anchor[1]))*Math.cos(rad(p.location[1]))*Math.sin(dx/2)**2;
  const distance=6371000*2*Math.asin(Math.min(1,Math.sqrt(Math.max(0,a))));
  return distance<=maxSnapMeters+2; // numeric/coordinate rounding tolerance
 };
 const legs={},missing=[];
 for(const key of [...plan.required,...plan.alternatives]){
  const [a,b]=key.split('>'),i=plan.ids.indexOf(a),j=plan.ids.indexOf(b),seconds=body.durations[i]?.[j];
  if(!snapped(body.sources[i],plan.locations[i])||!snapped(body.destinations[j],plan.locations[j])||typeof seconds!=='number'||!Number.isFinite(seconds)||seconds<0||seconds>86400||(seconds===0&&JSON.stringify(plan.locations[i])!==JSON.stringify(plan.locations[j]))){missing.push(key);continue;}
  legs[key]={state:'source_supported',mode:plan.mode,minutes:Math.ceil(seconds/60),source:SOURCE,provider:'openrouteservice',kind:'network_planning_estimate'};
 }
 return {state:missing.some(x=>plan.required.includes(x))?'route_matrix_incomplete':'route_matrix_available',requestKey:plan.requestKey,observedAt:new Date(observedAt).toISOString(),validUntil:new Date(validUntil).toISOString(),legs,missing,provider:'openrouteservice',attribution:ATTRIBUTION,license:LICENSE,liveAccessConfirmed:false,automaticPlacementAllowed:false};
}

// authorizeScope, getVerifiedAnchors and reserveQuota MUST be server-owned adapters, not request-body values.\n// authorizeScope compares the authenticated trip and authoritative catalog to the request.
// Quota reservation is consumed even if a provider times out or returns an error.
export async function fetchRoadMatrix(request,{enabled=false,apiKey,termsApproved=false,authorizeScope,getVerifiedAnchors,reserveQuota,fetchImpl=globalThis.fetch,now=()=>Date.now()}={}){
 if(enabled!==true||termsApproved!==true||typeof apiKey!=='string'||!apiKey.trim()||typeof authorizeScope!=='function'||typeof getVerifiedAnchors!=='function'||typeof reserveQuota!=='function'||typeof fetchImpl!=='function')return pending('PROVIDER_NOT_CONFIGURED');
 const precheck=roadMatrixPlan(request,[],{now:now()});
 if(precheck.code!=='PUBLIC_ANCHORS_REQUIRED')return precheck;
 try{if(await authorizeScope(request)!==true)return pending('SCOPE_NOT_AUTHORIZED');}catch{return pending('SCOPE_NOT_AUTHORIZED');}
 let plan;
 try{const anchors=await getVerifiedAnchors(request?.scope);plan=roadMatrixPlan(request,anchors,{now:now()});}catch{return pending('ANCHOR_LOOKUP_UNAVAILABLE');}
 if(plan.state!=='road_matrix_ready')return plan;
 try{if(await reserveQuota({provider:'openrouteservice',requests:1,elements:plan.elements})!==true)return pending('QUOTA_UNAVAILABLE');}catch{return pending('QUOTA_UNAVAILABLE');}
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
 try{
  const response=await fetchImpl('https://api.heigit.org/openrouteservice/v2/matrix/'+plan.profile,{method:'POST',redirect:'error',signal:controller.signal,headers:{Authorization:apiKey,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({locations:plan.locations,metrics:['duration']})});
  if(response.status===429)return pending('PROVIDER_RATE_LIMIT');
  if(!response.ok)return pending('PROVIDER_ERROR');
  const body=await response.json(),observedAt=now();
  return normalizeRoadMatrix(plan,body,{observedAt,validUntil:Math.min(observedAt+15*60*1000,plan.anchorExpiry)});
 }catch(error){return pending(error?.name==='AbortError'?'PROVIDER_TIMEOUT':'PROVIDER_UNAVAILABLE');}
 finally{clearTimeout(timer);}
}

// Access, pauses and bookings come from independent server-authorized readers.
// Road-network evidence does not establish a date's opening hours, road closures,
// weather or availability. Never fabricate these to produce a complete result.
export function validateCorridorConstraints(request,{accessRecords=[],breakBefore,bookings=[],now=Date.now()}={}){
 const fail=(code,missing=[])=>({state:'route_validation_pending',code,missing,automaticPlacementAllowed:false,liveAccessConfirmed:false});
 const scope=request?.scope,ids=Array.isArray(scope?.stops)?scope.stops.map(x=>x?.id):null;
 if(request?.state!=='evidence_required'||!Array.isArray(ids)||!ids.length||request.requestKey!==JSON.stringify(scope))return fail('INVALID_SCOPE');
 const reqIds=ids.filter(id=>scope.stops.find(s=>s.id===id).requiresReservation===true);
 if(!Array.isArray(accessRecords)||!Array.isArray(bookings))return fail('ACCESS_OR_BOOKING_PENDING');
 const access={},confirmedBookings={},missing=[],expiries=[];
 const unique=(rows,id)=>{const a=rows.filter(x=>x?.stopId===id);return a.length===1?a[0]:null;};
 for(const id of ids){
  const row=unique(accessRecords,id);
  if(!row||row.status!=='source_supported'||row.cityId!==scope.cityId||row.excursionId!==scope.excursionId||row.date!==scope.date||!fresh(row,now)||!https(row.source)||!Array.isArray(row.windows)||!row.windows.every(w=>validMinute(w.start)&&validMinute(w.end)&&w.end>w.start))missing.push('access:'+id);
  else {access[id]={state:'source_supported',date:row.date,source:row.source,windows:row.windows.map(w=>({start:w.start,end:w.end}))};expiries.push(Date.parse(row.validUntil));}
  const matching=bookings.filter(x=>x?.stopId===id),b=matching.length===1?matching[0]:null;
  if(b&&b.status==='traveler_confirmed'&&b.date===scope.date&&validMinute(b.start)&&validMinute(b.end)&&b.end>b.start)confirmedBookings[id]={date:b.date,start:b.start,end:b.end};
  else if(reqIds.includes(id)||matching.length)missing.push('booking:'+id);
 }
 const pauses={};
 for(const id of [...ids,'@return']){
  if(!breakBefore||!Object.hasOwn(breakBefore,id)||!validMinute(breakBefore[id]))missing.push('break:'+id);
  else pauses[id]=breakBefore[id];
 }
 if(missing.length)return fail('INCOMPLETE_EVIDENCE',missing);
 return {state:'constraints_ready',access,breakBefore:pauses,confirmedBookings,validUntil:new Date(Math.min(...expiries)).toISOString()};
}
export function assembleCorridorEvidence(request,matrix,options={}){
 const fail=(code,missing=[])=>({state:'route_validation_pending',code,missing,automaticPlacementAllowed:false,liveAccessConfirmed:false});
 const now=options.now??Date.now();
 if(matrix?.state!=='route_matrix_available'||matrix.requestKey!==request?.requestKey||!fresh(matrix,now))return fail('MATRIX_PENDING');
 const constraints=validateCorridorConstraints(request,options);
 if(constraints.state!=='constraints_ready')return constraints;
 const missing=(request.requiredLegs||[]).filter(key=>matrix.legs?.[key]?.state!=='source_supported').map(key=>'leg:'+key);
 if(missing.length)return fail('INCOMPLETE_EVIDENCE',missing);
 return {version:1,requestKey:request.requestKey,observedAt:matrix.observedAt,validUntil:new Date(Math.min(Date.parse(matrix.validUntil),Date.parse(constraints.validUntil))).toISOString(),legs:matrix.legs,access:constraints.access,breakBefore:constraints.breakBefore,confirmedBookings:constraints.confirmedBookings,provider:matrix.provider,attribution:matrix.attribution,license:matrix.license,liveAccessConfirmed:false,automaticPlacementAllowed:false};
}
