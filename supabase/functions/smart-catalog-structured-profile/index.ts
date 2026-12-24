import { structuredProfile } from "./structured-profile.mjs";
const QA="https://gpfoqnnznncqisunmrlc.supabase.co";
const QID=/^Q[1-9][0-9]*$/, LANG=/^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/;
const output=(status:number,value:unknown)=>new Response(JSON.stringify(value),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
function fixedEqual(a:string,b:string){if(a.length!==64||b.length!==64)return false;let n=0;for(let i=0;i<64;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;}
async function entities(ids:string[],languages:string[],props:string,maxBytes:number){
  if(!ids.length||ids.length>2||ids.some(x=>!QID.test(x))||!languages.length||languages.length>20||languages.some(x=>!LANG.test(x)))throw Error("invalid_ids");
  const params=new URLSearchParams({action:"wbgetentities",ids:ids.join("|"),props,languages:languages.join("|"),format:"json",maxlag:"5"});
  const res=await fetch("https://www.wikidata.org/w/api.php?"+params,{redirect:"error",credentials:"omit",signal:AbortSignal.timeout(12000),headers:{"User-Agent":"ITBMO-catalog-pilot/1.0 (admin@itravelbymyown.com)","Accept":"application/json"}});
  if(!res.ok)throw Error("source_http_"+res.status);
  if(!res.headers.get("content-type")?.includes("application/json")||Number(res.headers.get("content-length"))>maxBytes||!res.body)throw Error("source_type_or_size");
  const reader=res.body.getReader(),decoder=new TextDecoder();let bytes=0,s="";
  try{while(true){const next=await reader.read();if(next.done)break;bytes+=next.value.byteLength;if(bytes>maxBytes){await reader.cancel();throw Error("source_oversize");}s+=decoder.decode(next.value,{stream:true});}s+=decoder.decode();}finally{reader.releaseLock();}
  const result=JSON.parse(s);
  if(result.error||!result.entities||typeof result.entities!=="object")throw Error("source_api_error");
  return result.entities;
}
Deno.serve(async(req:Request)=>{
  if(req.method!=="POST")return output(405,{ok:false});
  if((Deno.env.get("SUPABASE_URL")||"").replace(/\/$/,"")!==QA)return output(403,{ok:false});
  const token=(req.headers.get("authorization")||"").replace(/^Bearer /,"");
  if(!/^[a-f0-9-]{72}$/.test(token))return output(401,{ok:false});
  const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!key)return output(503,{ok:false});
  const rest=async(path:string,params:Record<string,string>,body?:unknown)=>{
    const res=await fetch(QA+"/rest/v1/"+path+"?"+new URLSearchParams(params),{method:body===undefined?"GET":"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(10000)});
    if(!res.ok)throw Error("rest_"+res.status);return res.status===204?null:res.json();
  };
  try {
    const cfg=await rest("smart_catalog_worker_control",{select:"token_hash",id:"eq.true"});
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))),x=>x.toString(16).padStart(2,"0")).join("");
    if(cfg?.length!==1||!fixedEqual(cfg[0].token_hash||"",digest))return output(401,{ok:false});
    const rows=await rest("rpc/smart_catalog_claim_structured_profile_qa",{},{});if(!Array.isArray(rows)||rows.length>1)return output(422,{ok:false});
    if(rows.length===0)return output(200,{ok:true,state:"no_work",publication:"not_published"});
    const job=rows[0];let p:any={state:"retry",reason:"source_unavailable"};
    try{
      if(job.identity?.qid!==job.source_qid)throw Error("invalid_identity");
      const source=await entities([job.identity.qid],job.languages,"claims|labels|info",768000);
      const places=await entities([job.identity.cityQid,job.identity.countryQid],job.languages,"labels|info",120000);
      p=structuredProfile({entities:{...source,...places},identity:job.identity,languages:job.languages,now:new Date().toISOString()});
    }catch(e){p={state:"retry",reason:e instanceof Error&&/^source_http_[0-9]{3}$/.test(e.message)?e.message:"source_unavailable"};}
    const stored=await rest("rpc/smart_catalog_finish_structured_profile_qa",{},{p_qid:job.source_qid,p_lease:job.lease_id,p_state:p.state,p_revision:p.source_revision??null,p_facts:p.facts??{},p_candidates:p.candidates??{},p_reason:p.reason??"wikidata_structured_worker"});
    if(stored!==true)return output(409,{ok:false,reason:"finish_rejected"});
    return output(200,{ok:true,state:p.state,publication:"not_published"});
  }catch{return output(422,{ok:false,reason:"structured_pilot_failed"});}
});
