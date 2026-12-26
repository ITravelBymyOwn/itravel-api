// QA-only, content-addressed staged-photo persistence. No network photo fetches.
import {webpMetadata,LIMITS} from "../smart-catalog-photo-prepare/policy.mjs";
import {assessStagedPhoto} from "./preflight.mjs";
const QA="https://gpfoqnnznncqisunmrlc.supabase.co",BUCKET="itbmo-smart-catalog-photo-qa";
const reply=(status:number,data:unknown)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
async function digest(b:Uint8Array){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),x=>x.toString(16).padStart(2,"0")).join("");}
function same(a:string,b:string){if(a.length!==64||b.length!==64)return false;let d=0;for(let i=0;i<64;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
async function boundedBody(r:Request|Response,max:number){
 if(!r.body||Number(r.headers.get("content-length")||0)>max)throw Error("body_limit");
 const reader=r.body.getReader(),out=new Uint8Array(max);let n=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;if(n+value.byteLength>max)throw Error("body_limit");out.set(value,n);n+=value.byteLength;}}
 finally{await reader.cancel().catch(()=>{});}
 return out.slice(0,n);
}
Deno.serve(async(req)=>{
 if(req.method!=="POST")return reply(405,{ok:false});
 if((Deno.env.get("SUPABASE_URL")||"").replace(/\/$/,"")!==QA)return reply(403,{ok:false});
 const token=(req.headers.get("authorization")||"").replace(/^Bearer /,"");if(!/^[a-f0-9-]{72}$/.test(token))return reply(401,{ok:false});
 const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!key)return reply(503,{ok:false});
 const call=(path:string,options:RequestInit={})=>fetch(QA+path,{...options,redirect:"error",signal:AbortSignal.timeout(10000),headers:{apikey:key,Authorization:"Bearer "+key,...options.headers}});
 const rest=async(table:string,params:Record<string,string>,options:RequestInit={})=>{
 const res=await call("/rest/v1/"+table+"?"+new URLSearchParams(params),options);if(!res.ok)throw Error("rest_failed");return res.status===204?null:res.json();
 };
 let stage="authorize";
 try{
 const cfg=await rest("smart_catalog_worker_control",{select:"token_hash",id:"eq.true"});
 if(cfg?.length!==1||!same(cfg[0].token_hash||"",await digest(new TextEncoder().encode(token))))return reply(401,{ok:false});
 stage="body";
 const body=JSON.parse(new TextDecoder().decode(await boundedBody(req,85000)));
 if(!body||typeof body!=="object"||Array.isArray(body))throw Error("invalid_body");
 const reuse=body.mode==="reuse";
 let bytes:Uint8Array|null=null,hash:string;
 if(reuse){
  if(Object.keys(body).sort().join(",")!=="mode,sha256,source_qid"||typeof body.sha256!=="string"||!/^[a-f0-9]{64}$/.test(body.sha256)||typeof body.source_qid!=="string"||!/^Q[1-9][0-9]{0,19}$/.test(body.source_qid))throw Error("invalid_body");
  hash=body.sha256;
 }else{
  if(Object.keys(body).join(",")!=="base64"||typeof body.base64!=="string"||!body.base64.length||body.base64.length>80000||!/^([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(body.base64))throw Error("invalid_body");
  bytes=Uint8Array.from(atob(body.base64),c=>c.charCodeAt(0));webpMetadata(bytes);hash=await digest(bytes);
 }
 const assets=await rest("smart_catalog_staged_photo_asset_qa",{select:"*",sha256:"eq."+hash});
 if(assets?.length!==1)throw Error("not_visually_reviewed");
 const a=assets[0];
 if(!["visual_reviewed","stored_private"].includes(a.state)||a.object_key!=="sha256/"+hash+".webp"||(reuse&&(a.state!=="stored_private"||a.source_qid!==body.source_qid)))throw Error("asset_mismatch");
 const rows=await rest("smart_catalog_canonical_staging_qa",{select:"source_qid,card_id,city_id,photo_sha256,publication_authorized,shared_fields",source_qid:"eq."+a.source_qid});
 if(rows?.length!==1||rows[0].publication_authorized!==false||(rows[0].photo_sha256&&rows[0].photo_sha256!==hash))throw Error("staging_mismatch");
 const obs=await rest("smart_catalog_draft_photo_observations",{select:"source_qid,media_id,observed_day,city_id,card_id,checked_at,evidence",source_qid:"eq."+a.source_qid,media_id:"eq."+a.media_id,observed_day:"eq."+a.observed_day});
 if(obs?.length!==1)throw Error("observation_mismatch");
 const e=obs[0].evidence;
 // For reuse, verify the existing provenance/expected metadata before reading storage.
 stage="preflight";
 const expected=bytes?webpMetadata(bytes):{format:"webp",bytes:a.byte_size,width:a.width,height:a.height};
 const assessment=assessStagedPhoto({asset:a,card:rows[0],observation:obs[0],file:expected,hash});
 if(assessment.state!=="eligible_private_stage")throw Error(assessment.reason);
 stage="bucket";
 const bucket=await call("/storage/v1/bucket/"+BUCKET);if(!bucket.ok)throw Error("bucket_missing");
 const b=await bucket.json();if(b.public!==false||Number(b.file_size_limit)!==LIMITS.maxBytes||b.allowed_mime_types?.length!==1||b.allowed_mime_types[0]!=="image/webp")throw Error("bucket_policy_mismatch");
 stage="store";
 const path=BUCKET+"/"+a.object_key;
 const read=async()=>{
 const r=await call("/storage/v1/object/authenticated/"+path);
 if(r.status===404)return false;
 if(r.status===400){const m=await r.json().catch(()=>null);if(String(m?.statusCode)==="404"||m?.error==="not_found"||m?.message==="Object not found")return false;throw Error("object_read_failed");}
 if(!r.ok||r.headers.get("content-type")?.split(";")[0]!=="image/webp")throw Error("object_read_failed");
 const data=await boundedBody(r,LIMITS.maxBytes);const meta=webpMetadata(data);if(!same(await digest(data),hash))throw Error("object_hash_mismatch");
 const checked=assessStagedPhoto({asset:a,card:rows[0],observation:obs[0],file:meta,hash});
 if(checked.state!=="eligible_private_stage")throw Error(checked.reason);
 return meta;
 };
 const existing=await read();
 let file=existing||expected;
 if(!existing){
 if(reuse||!bytes)throw Error("private_object_missing");
 const metadata={source:e.source,author:e.author,license:e.license,licenseUrl:e.licenseUrl,sourceQid:a.source_qid,mediaId:a.media_id,sha256:hash,width:file.width,height:file.height,modifications:"resized to 480px long side, re-encoded WebP, metadata removed; same license",publication:"not_published"};
 const xmeta=btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(metadata))));
 const up=await call("/storage/v1/object/"+path,{method:"POST",headers:{"Content-Type":"image/webp","Cache-Control":"max-age=31536000","x-upsert":"false","x-metadata":xmeta},body:bytes});
 if(!up.ok&&![400,409].includes(up.status))throw Error("object_upload_failed");
 const verified=await read();if(!verified)throw Error("object_not_verified");file=verified;
 }
 stage="link";
 // A single SQL transaction rechecks the exact observation, asset and canonical identity under locks.
 // It is a no-op on a completed retry; no second storage read, no separate PATCH operations.
 const final=await call("/rest/v1/rpc/smart_catalog_finalize_staged_photo_qa",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({p_asset:a,p_card:rows[0],p_observation:obs[0]})});
 const result=await final.json().catch(()=>null);
 if(!final.ok){
  const known=["invalid_snapshot","observation_changed","asset_changed","card_changed","invalid_evidence","bucket_policy_changed","storage_metadata_mismatch"];
  throw Error(known.includes(result?.message)?result.message:"atomic_link_failed");
 }
 if(result?.ok!==true||result.source_qid!==a.source_qid||result.sha256!==hash||result.publication!=="not_published"||typeof result.asset_changed!=="boolean"||typeof result.card_changed!=="boolean")throw Error("atomic_link_failed");
 return reply(200,{ok:true,source_qid:a.source_qid,media_id:a.media_id,sha256:hash,bytes:file.bytes,width:file.width,height:file.height,reused:!!existing,visibility:"private",publication:"not_published"});
 }catch(e){return reply(422,{ok:false,stage,reason:e instanceof Error&&/^[a-z_]{3,45}$/.test(e.message)?e.message:"stage_photo_failed"});}
});
