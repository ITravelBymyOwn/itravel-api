import {LIMITS,webpMetadata,approvedInput} from './policy.mjs';
export const BUCKET='itbmo-smart-catalog-photo-qa';
// Only this previously verified output is permitted to be persisted by the pilot.
export const PILOT_HASH='b7726eb997dde8e6437a6648f4e000e8b46d3f24cbd3bfbef67b06c554744944';
const QA='https://gpfoqnnznncqisunmrlc.supabase.co';
async function digest(b){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');}
export async function persistPilot({projectUrl,key,bytes,photo,cityId,itemId},fetcher=fetch){
 if(projectUrl!==QA||!key||cityId!=='ES-barcelona'||itemId!=='boqueria')throw Error('storage_pilot_guard');
 const file=webpMetadata(bytes),hash=await digest(bytes);
 if(hash!==PILOT_HASH||!file.targetMet)throw Error('storage_pilot_hash_mismatch');
 return storeVerified({key,bytes,photo,cityId,itemId,file,hash},fetcher);
}
// Only a verified, leased ready record supplied by the worker can be prepared.
export async function persistApproved({projectUrl,key,bytes,row},fetcher=fetch){
 if(projectUrl!==QA||!key||!row||typeof row.city_id!=='string'||typeof row.item_id!=='string'||!row.city_id||!row.item_id)throw Error('storage_guard');
 const photo=approvedInput(row),file=webpMetadata(bytes),hash=await digest(bytes);
 return storeVerified({key,bytes,photo,cityId:row.city_id,itemId:row.item_id,file,hash},fetcher);
}
async function storeVerified({key,bytes,photo,cityId,itemId,file,hash},fetcher){
 const path=`sha256/${hash}.webp`;
 const call=(endpoint,opts={})=>fetcher(`${QA}/storage/v1/${endpoint}`,{...opts,redirect:'error',signal:AbortSignal.timeout(10000),headers:{apikey:key,Authorization:`Bearer ${key}`,...opts.headers}});
 const checkBucket=async()=>{
  const r=await call("bucket");
  if(!r.ok)throw Error('storage_bucket_read_failed');
  const list=await r.json();
  if(!Array.isArray(list))throw Error('storage_bucket_read_failed');
  const v=list.find(x=>x.id===BUCKET);if(!v)return false;
  if(v.id!==BUCKET||v.public!==false||Number(v.file_size_limit)!==LIMITS.maxBytes||!Array.isArray(v.allowed_mime_types)||v.allowed_mime_types.length!==1||v.allowed_mime_types[0]!=='image/webp')throw Error('storage_bucket_policy_mismatch');
  return true;
 };
 if(!await checkBucket()){
  const r=await call('bucket',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:BUCKET,name:BUCKET,public:false,file_size_limit:LIMITS.maxBytes,allowed_mime_types:['image/webp']})});
  if(!r.ok)throw Error('storage_bucket_create_failed');
  if(!await checkBucket())throw Error('storage_bucket_read_failed');
 }
 const readVerified=async()=>{
  const r=await call(`object/authenticated/${BUCKET}/${path}`);
  if(r.status===404)return false;
  if(r.status===400){const error=await r.json().catch(()=>null);if(String(error?.statusCode)==='404'||error?.error==='not_found'||error?.message==='Object not found')return false;throw Error('storage_object_read_failed');}
  if(!r.ok)throw Error('storage_object_read_failed');
  if(r.headers.get('content-type')?.split(';')[0]!=='image/webp'||Number(r.headers.get('content-length')||0)>LIMITS.maxBytes||!r.body)throw Error('storage_object_invalid');
  const reader=r.body.getReader(),out=new Uint8Array(LIMITS.maxBytes);let n=0;
  try{while(true){const {value,done}=await reader.read();if(done)break;if(n+value.byteLength>out.length)throw Error('storage_object_invalid');out.set(value,n);n+=value.byteLength;}}finally{await reader.cancel().catch(()=>{});}
  const actual=out.slice(0,n);webpMetadata(actual);if(await digest(actual)!==hash)throw Error('storage_object_hash_mismatch');return true;
 };
 if(await readVerified())return {bucket:BUCKET,path,sha256:hash,bytes:file.bytes,reused:true,visibility:'private',publication:'not_published'};
 const provenance={cityId,itemId,subject:photo.subject,title:photo.title,author:photo.author,source:photo.source,sourceThumbnail:photo.url,license:photo.license,licenseUrl:photo.licenseUrl,checkedOn:photo.checkedOn,sha256:hash,width:file.width,height:file.height,modifications:'resized, re-encoded to WebP, metadata removed',publication:'not_published'};
 const metadata=btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(provenance))));
 const response=await call(`object/${BUCKET}/${path}`,{method:'POST',headers:{'Content-Type':'image/webp','Cache-Control':'max-age=31536000','x-upsert':'false','x-metadata':metadata},body:bytes});
 if(!response.ok&&![400,409].includes(response.status))throw Error('storage_upload_failed');
 if(!await readVerified())throw Error('storage_upload_unverified');
 return {bucket:BUCKET,path,sha256:hash,bytes:file.bytes,reused:!response.ok,visibility:'private',publication:'not_published'};
}
