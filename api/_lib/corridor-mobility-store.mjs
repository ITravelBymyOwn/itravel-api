// Server-only Supabase readers for corridor evidence. No direct browser access.
import {fetchRoadMatrix,assembleCorridorEvidence,validateCorridorConstraints} from './corridor-road-provider.mjs';
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x);
const id=x=>typeof x==='string'&&/^[a-z0-9-]{1,80}$/.test(x);
function validScope(s){
 return s&&/^([A-Z]{2})-[a-z0-9-]+$/.test(s.cityId||'')&&id(s.excursionId)&&date(s.date)&&typeof s.baseAnchorId==='string'&&/^[A-Za-z0-9:_-]{1,120}$/.test(s.baseAnchorId)&&Array.isArray(s.stops)&&s.stops.length>0&&s.stops.length<=30&&s.stops.every(x=>id(x?.id))&&new Set(s.stops.map(x=>x.id)).size===s.stops.length;
}
const path=(table,filters)=>'/'+table+'?'+new URLSearchParams(filters).toString();
const common=s=>({city_id:'eq.'+s.cityId,excursion_id:'eq.'+s.excursionId});
const stopList=s=>'in.('+s.stops.map(x=>x.id).join(',')+')';
const anchor=r=>({cityId:r.city_id,excursionId:r.excursion_id,stopId:r.stop_id,anchorId:r.anchor_id,kind:r.kind,coordinates:[r.longitude,r.latitude],source:r.source,status:r.status,observedAt:r.observed_at,validUntil:r.valid_until});
const access=r=>({cityId:r.city_id,excursionId:r.excursion_id,stopId:r.stop_id,date:r.access_date,source:r.source,status:r.status,windows:r.windows,observedAt:r.observed_at,validUntil:r.valid_until});
export function createMobilityStore(rest){
 if(typeof rest!=='function')throw new TypeError('SERVER_REST_REQUIRED');
 const get=async(table,filters)=>{const a=await rest(path(table,filters));if(!Array.isArray(a))throw new Error('INVALID_DB_RESPONSE');return a;};
 return Object.freeze({
  async getVerifiedAnchors(scope){
   if(!validScope(scope))return [];
   const filters={...common(scope),status:'eq.verified_public',select:'city_id,excursion_id,stop_id,anchor_id,kind,longitude,latitude,source,status,observed_at,valid_until'};
   const [base,stops]=await Promise.all([get('mobility_public_anchor',{...filters,stop_id:'eq.@base',anchor_id:'eq.'+scope.baseAnchorId,limit:'2'}),get('mobility_public_anchor',{...filters,stop_id:stopList(scope),limit:'31'})]);
   return [...base,...stops].map(anchor);
  },
  async getDateAccess(scope){
   if(!validScope(scope))return [];
   return (await get('mobility_date_access',{...common(scope),status:'eq.source_supported',access_date:'eq.'+scope.date,stop_id:stopList(scope),select:'city_id,excursion_id,stop_id,access_date,source,status,windows,observed_at,valid_until',limit:'31'})).map(access);
  },
  async reserveQuota({provider,requests,elements}={}){
   if(provider!=='openrouteservice'||requests!==1||!Number.isInteger(elements)||elements<1||elements>961)return false;
   return (await rest('/rpc/mobility_reserve_quota',{method:'POST',body:JSON.stringify({p_provider:provider,p_requests:requests,p_elements:elements})}))===true;
  }
 });
}
const pending=(code)=>({state:'route_validation_pending',code,liveAccessConfirmed:false,automaticPlacementAllowed:false});
// Host must supply authoritative trip/catalog scope authorization and private booking/break
// context. No HTTP endpoint is registered by this module. No live call if prerequisites absent.
export async function resolveCorridorEvidence(request,{store,authorizeScope,enabled=false,termsApproved=false,apiKey,breakBefore,bookings,fetchImpl,now=()=>Date.now()}={}){
 if(enabled!==true||termsApproved!==true||typeof apiKey!=='string'||!apiKey.trim()||typeof authorizeScope!=='function'||!store||typeof store.getDateAccess!=='function')return pending('PROVIDER_NOT_CONFIGURED');
 if(request?.state!=='evidence_required'||!validScope(request.scope)||request.requestKey!==JSON.stringify(request.scope))return pending('INVALID_SCOPE');
 try{if(await authorizeScope(request)!==true)return pending('SCOPE_NOT_AUTHORIZED');}catch{return pending('SCOPE_NOT_AUTHORIZED');}
 let records;
 try{records=await store.getDateAccess(request.scope);}catch{return pending('ACCESS_LOOKUP_UNAVAILABLE');}
 // Check independent constraints before reserving any external quota.
 const preflight=validateCorridorConstraints(request,{accessRecords:records,breakBefore,bookings,now:now()});
 if(preflight.state!=='constraints_ready')return preflight;
 const matrix=await fetchRoadMatrix(request,{enabled,termsApproved,apiKey,authorizeScope:async r=>r.requestKey===request.requestKey,getVerifiedAnchors:s=>store.getVerifiedAnchors(s),reserveQuota:q=>store.reserveQuota(q),fetchImpl,now});
 if(matrix.state!=='route_matrix_available')return pending(matrix.code||'MATRIX_INCOMPLETE');
 return assembleCorridorEvidence(request,matrix,{accessRecords:records,breakBefore,bookings,now:now()});
}
