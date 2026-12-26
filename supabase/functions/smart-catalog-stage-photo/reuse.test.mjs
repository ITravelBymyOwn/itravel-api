import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {webpMetadata} from "../smart-catalog-photo-prepare/policy.mjs";
const now="2026-12-26T10:00:00Z",hash="a".repeat(64);
const fixture=()=>({now,hash,file:{format:"webp",width:360,height:480,bytes:39236},
 asset:{source_qid:"Q1",media_id:"M5",observed_day:"2026-12-25",state:"visual_reviewed",review_method:"assistant_visual_inspection",review_note:"Reviewed photograph of the exact subject",checked_at:"2026-12-25T10:02:00Z",source_thumb:"https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/Example.jpg/500px-Example.jpg",sha256:hash,object_key:"sha256/"+hash+".webp",width:360,height:480,byte_size:39236},
 card:{source_qid:"Q1",city_id:"XX-city",card_id:"q1",photo_sha256:null,publication_authorized:false,shared_fields:{identity:{qid:"Q1",cityQid:"Q2",countryQid:"Q3",namespace:"wikidata",source:"https://www.wikidata.org/wiki/Q1",locationStatus:"source_supported"}}},
 observation:{source_qid:"Q1",media_id:"M5",city_id:"XX-city",card_id:"q1",observed_day:"2026-12-25",checked_at:"2026-12-25T10:00:00Z",evidence:{qid:"Q1",mediaId:"M5",cityQid:"Q2",countryQid:"Q3",state:"source_evidence",source:"https://commons.wikimedia.org/wiki/File:Example.jpg",author:"Example Author",license:"CC BY-SA 4.0",licenseUrl:"https://creativecommons.org/licenses/by-sa/4.0/",photoApproved:false,publicationAuthorized:false,validation:{version:2,status:"source_supported",qid:"Q1",mediaId:"M5",identitySource:"https://www.wikidata.org/wiki/Q1",method:"wikidata_p18_exact_file",depictsMatch:true,prominent:true,communityQuality:["Category:Quality images"],authorNormalized:"Example Author",restrictions:false,conflictingAttribution:false,visualReview:"required",readyForPublication:false,checkedOn:"2026-12-25"}}}});

const qa="https://gpfoqnnznncqisunmrlc.supabase.co",token="a".repeat(72);
const sha=b=>createHash("sha256").update(b).digest("hex");
const binary=new Uint8Array(execFileSync("python",["-c",'from PIL import Image; import sys; Image.new("RGB",(480,360),(120,150,170)).save(sys.stdout.buffer,format="WEBP")']));
const digest=sha(binary),me=webpMetadata(binary);
let handler, project=qa;
globalThis.Deno={env:{get:k=>k==="SUPABASE_URL"?project:"fake-key"},serve:fn=>handler=fn};
await import("./index.ts");
const payload={mode:"reuse",source_qid:"Q1",sha256:digest};
const originalFetch=globalThis.fetch;
function mock({edit=()=>{},missing=false,object=binary,bucketPrivate=true,rpcError=null,rpcResult=null}={}){
 const x=fixture();x.asset.state="stored_private";x.asset.sha256=digest;x.asset.object_key="sha256/"+digest+".webp";
 Object.assign(x.asset,{byte_size:me.bytes,width:me.width,height:me.height});
 x.card.photo_sha256=digest;
 const date=new Date(Date.now()-86400000).toISOString();
 x.asset.observed_day=x.observation.observed_day=x.observation.evidence.validation.checkedOn=date.slice(0,10);
 x.asset.checked_at=x.observation.checked_at=date;
 edit(x);let present=!missing, calls=[];
 globalThis.fetch=async (url,opts)=>{
  const u=new URL(url),p=u.pathname,m=opts.method||"GET";calls.push({p,m,q:u.search});
  assert.equal(u.origin,qa);assert.equal(opts.redirect,"error");
  if(p.endsWith("/smart_catalog_worker_control"))return Response.json([{token_hash:sha(token)}]);
  if(p.endsWith("/smart_catalog_staged_photo_asset_qa")){
   assert.equal(m,"GET");
   assert.equal(u.searchParams.get("sha256"),"eq."+digest);return Response.json([x.asset]);
  }
  if(p.endsWith("/smart_catalog_canonical_staging_qa")){
   assert.equal(m,"GET");
   return Response.json([x.card]);
  }
  if(p.endsWith("/rpc/smart_catalog_finalize_staged_photo_qa")){
   assert.equal(m,"POST");assert.equal(present,true);
   assert.deepEqual(JSON.parse(opts.body),{p_asset:x.asset,p_card:x.card,p_observation:x.observation});
   if(rpcError)return Response.json({message:rpcError},{status:400});
   return Response.json(rpcResult??{ok:true,source_qid:x.asset.source_qid,sha256:digest,publication:"not_published",asset_changed:x.asset.state!=="stored_private",card_changed:x.card.photo_sha256===null});
  }
  if(p.endsWith("/smart_catalog_draft_photo_observations"))return Response.json([x.observation]);
  if(p.includes("/bucket/"))return Response.json({public:!bucketPrivate,file_size_limit:60000,allowed_mime_types:["image/webp"]});
  if(p.includes("/object/authenticated/"))return present?new Response(object,{headers:{"content-type":"image/webp"}}):new Response(null,{status:404});
  if(p.includes("/object/")&&m==="POST"){assert.equal(opts.headers["x-upsert"],"false");present=true;return Response.json({ok:true});}
  assert.fail("unexpected request "+p);
 };return calls;
}
async function request(body=payload,auth=token){const res=await handler(new Request(qa,{method:"POST",headers:{authorization:"Bearer "+auth},body:JSON.stringify(body)}));return {status:res.status,...await res.json()};}
const storageReads=c=>c.filter(x=>x.p.includes("/object/authenticated/")).length;
const mutations=c=>c.filter(x=>x.m!=="GET");
const rpcCalls=c=>c.filter(x=>x.p.includes("/rpc/smart_catalog_finalize_staged_photo_qa")).length;
test.after(()=>{globalThis.fetch=originalFetch;delete globalThis.Deno;});
test("reuse verifies exactly one stored object, never uploads or patches",async()=>{let c=mock();let r=await request();assert.equal(r.status,200);assert.equal(r.reused,true);assert.equal(r.publication,"not_published");assert.equal(storageReads(c),1);assert.equal(mutations(c).length,1);assert.equal(rpcCalls(c),1);});
test("recover missing card link only for stored, verified private asset",async()=>{let c=mock({edit:x=>x.card.photo_sha256=null});let r=await request();assert.equal(r.status,200);assert.equal(storageReads(c),1);assert.equal(mutations(c).length,1);assert.equal(rpcCalls(c),1);});
test("missing object never uploads or links in reuse mode",async()=>{let c=mock({missing:true});let r=await request();assert.equal(r.reason,"private_object_missing");assert.equal(mutations(c).length,0);});
test("wrong checksum rejects before mutation",async()=>{let other=new Uint8Array(execFileSync("python",["-c",'from PIL import Image; import sys; Image.new("RGB",(480,360),(1,2,3)).save(sys.stdout.buffer,format="WEBP")']));let c=mock({object:other});assert.equal((await request()).reason,"object_hash_mismatch");assert.equal(mutations(c).length,0);});
test("reuse rejects mismatched source qid before object read",async()=>{let c=mock();assert.equal((await request({...payload,source_qid:"Q2"})).reason,"asset_mismatch");assert.equal(storageReads(c),0);});
test("reuse recovers reviewed private object after interrupted upload finalization",async()=>{let c=mock({edit:x=>{x.asset.state="visual_reviewed";x.card.photo_sha256=null;}});let r=await request();assert.equal(r.status,200);assert.equal(storageReads(c),1);assert.equal(mutations(c).length,1);assert.equal(rpcCalls(c),1);});
test("reviewed candidate without a stored private object cannot be reused",async()=>{let c=mock({missing:true,edit:x=>{x.asset.state="visual_reviewed";x.card.photo_sha256=null;}});assert.equal((await request()).reason,"private_object_missing");assert.equal(storageReads(c),1);assert.equal(mutations(c).length,0);});
test("reuse rejects missing visual review before object read",async()=>{let c=mock({edit:x=>x.asset.review_note=""});assert.equal((await request()).reason,"visual_review_missing");assert.equal(storageReads(c),0);});
test("public bucket rejected without object read",async()=>{let c=mock({bucketPrivate:false});assert.equal((await request()).reason,"bucket_policy_mismatch");assert.equal(storageReads(c),0);});
test("reuse rejects published or differently linked card",async()=>{for(const edit of [x=>x.card.publication_authorized=true,x=>x.card.photo_sha256="b".repeat(64)]){let c=mock({edit});assert.equal((await request()).reason,"staging_mismatch");assert.equal(storageReads(c),0);}});
test("ambiguous requests, arbitrary URL and malformed hash rejected",async()=>{for(const b of [{...payload,base64:"AAAA"},{...payload,url:"https://example.com"},{...payload,sha256:"abc"},{...payload,source_qid:"Q0"},{mode:"other",base64:"AAAA"}]){let c=mock();assert.equal((await request(b)).reason,"invalid_body");assert.equal(c.length,1);}});
test("unauthorized and non-QA requests never access records",async()=>{let c=mock();assert.equal((await request(payload,"bad")).status,401);project="https://other.supabase.co";try{assert.equal((await request()).status,403);}finally{project=qa;}assert.equal(c.length,0);});
test("legacy base64 upload still saves, verifies, then links",async()=>{let c=mock({missing:true,edit:x=>{x.asset.state="visual_reviewed";x.card.photo_sha256=null;}});let r=await request({base64:Buffer.from(binary).toString("base64")});assert.equal(r.status,200);assert.equal(r.reused,false);assert.equal(storageReads(c),2);assert.equal(mutations(c).length,2);assert.equal(rpcCalls(c),1);});
test("legacy retry of existing linked file avoids additional mutations",async()=>{let c=mock();let r=await request({base64:Buffer.from(binary).toString("base64")});assert.equal(r.status,200);assert.equal(storageReads(c),1);assert.equal(mutations(c).length,1);assert.equal(rpcCalls(c),1);});
test("failed link does not report success or upload",async()=>{let c=mock({rpcError:"card_changed",edit:x=>x.card.photo_sha256=null});assert.equal((await request()).reason,"card_changed");assert.equal(mutations(c).length,1);});

test("RPC rejects changes after readback and does not upload",async()=>{for(const rpcError of ["observation_changed","asset_changed","storage_metadata_mismatch","bucket_policy_changed"]){let c=mock({rpcError});assert.equal((await request()).reason,rpcError);assert.equal(mutations(c).length,1);assert.equal(rpcCalls(c),1);}});
test("RPC malformed or mismatched success cannot be accepted",async()=>{for(const rpcResult of [{ok:true},{ok:true,source_qid:"Q2",sha256:digest,publication:"not_published",asset_changed:false,card_changed:false},{ok:true,source_qid:"Q1",sha256:digest,publication:"published",asset_changed:false,card_changed:false}]){let c=mock({rpcResult});assert.equal((await request()).reason,"atomic_link_failed");assert.equal(rpcCalls(c),1);}});
test("RPC internal error is sanitized",async()=>{let c=mock({rpcError:"internal detail"});assert.equal((await request()).reason,"atomic_link_failed");assert.equal(rpcCalls(c),1);});
