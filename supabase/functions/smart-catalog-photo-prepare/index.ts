// Isolated pilot only: no uploads, no publication, no scheduler.
import { ImageMagick, initializeImageMagick, MagickFormat } from "npm:@imagemagick/magick-wasm@0.0.47";
import { approvedInput, downloadJpeg, jpegDimensions, webpMetadata, LIMITS } from "./policy.mjs";
const QA="https://gpfoqnnznncqisunmrlc.supabase.co";
const json=(status:number,data:unknown)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
let ready:Promise<void>|null=null;
Deno.serve(async(req:Request)=>{
 if(req.method!=="POST")return json(405,{ok:false});
 if((Deno.env.get("SUPABASE_URL")||"").replace(/\/$/,"")!==QA)return json(403,{ok:false});
 const token=(req.headers.get("authorization")||"").replace(/^Bearer /,"");
 if(!/^[a-f0-9-]{72}$/.test(token))return json(401,{ok:false});
 const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!key)return json(503,{ok:false});
 const get=async(path:string)=>{
  const r=await fetch(QA+"/rest/v1/"+path,{headers:{apikey:key,Authorization:"Bearer "+key},signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error("qa_lookup_failed");return r.json();
 };
 let stage="authorize";
 try{
  const cfg=await get("smart_catalog_worker_control?select=token_hash&id=eq.true");
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))),x=>x.toString(16).padStart(2,"0")).join("");
  if(!Array.isArray(cfg)||cfg.length!==1||cfg[0].token_hash!==hash)return json(401,{ok:false});
  // Fixed approved QA item, no arbitrary input URLs. No write or public URL.
  stage="load_approved_photo";
  const rows=await get("smart_catalog_photo_queue?select=city_id,item_id,subject,status,evidence&city_id=eq.ES-barcelona&item_id=eq.boqueria&status=eq.ready");
  if(rows.length!==1)return json(409,{ok:false,reason:"no_approved_pilot"});
  const photo=approvedInput(rows[0]);stage="download_thumbnail";const source=await downloadJpeg(photo.url);const input=jpegDimensions(source);
  stage="load_encoder";
  if(!ready)ready=(async()=>{const wasm=await Deno.readFile(new URL("magick.wasm",import.meta.resolve("npm:@imagemagick/magick-wasm@0.0.47")));await initializeImageMagick(wasm);})();
  await ready;
  stage="encode_webp";
  const result=ImageMagick.read(source,img=>{
   img.autoOrient();if(img.hasAlpha&&!img.isOpaque)throw Error("alpha");
   const scale=Math.min(1,LIMITS.maxOutputSide/Math.max(img.width,img.height));
   img.resize(Math.max(1,Math.round(img.width*scale)),Math.max(1,Math.round(img.height*scale)));
   img.quality=74;
   let encoded=img.write(MagickFormat.WebP,data=>Uint8Array.from(data));
   if(encoded.length>LIMITS.maxBytes){img.quality=60;encoded=img.write(MagickFormat.WebP,data=>Uint8Array.from(data));}
   return encoded;
  });
  stage="validate_webp";
  const metadata=webpMetadata(result);
  const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",result)),x=>x.toString(16).padStart(2,"0")).join("");
  return json(200,{ok:true,mode:"pilot_no_upload",item:rows[0].item_id,input:{...input,bytes:source.length},output:{...metadata,sha256},rightsPreserved:photo.license,publication:"not_published"});
 }catch(e){const reason=e instanceof Error&&/^[a-z_]{3,40}$/.test(e.message)?e.message:"prepare_failed";return json(422,{ok:false,reason,stage,mode:"pilot_no_upload"});}
});
