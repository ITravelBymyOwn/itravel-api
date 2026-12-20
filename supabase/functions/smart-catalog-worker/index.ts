import { research, nearbyResearch } from "./research.mjs";
const QA="https://gpfoqnnznncqisunmrlc.supabase.co";
const respond=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async (req:Request)=>{
  if(req.method!=="POST")return respond(405,{ok:false});
  if((Deno.env.get("SUPABASE_URL")||"").replace(/\/$/,"")!==QA)return respond(403,{ok:false});
  const token=(req.headers.get("authorization")||"").replace(/^Bearer /,"");
  if(!/^[a-f0-9-]{72}$/.test(token))return respond(401,{ok:false});
  const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!key)return respond(503,{ok:false});
  async function rpc(name:string,args:Record<string,unknown>){
    const res=await fetch(QA+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:key!,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify(args),signal:AbortSignal.timeout(10000)});
    if(!res.ok)throw Error("rpc_"+res.status);
    return res.json();
  }
  try{
    const claim=await rpc("smart_catalog_claim_v2",{p_token:token});
    if(claim?.status==="unauthorized")return respond(401,{ok:false});
    if(claim?.status!=="claimed")return respond(200,{ok:true,status:claim?.status||"idle"});
    let payload;
    try{payload=await research(claim.job);}
    catch(e){try{payload=await nearbyResearch(claim.job);}catch(f){
      const safe=(x:unknown)=>x instanceof Error&&/^Source HTTP [0-9]{3}$/.test(x.message)?x.message:"source_timeout_or_transport";
      payload={status:"failed",reason:"source_unavailable",primary:safe(e),fallback:safe(f)};
    }}
    const result=await rpc("smart_catalog_finish_v2",{p_token:token,p_id:claim.job.id,p_lease:claim.job.lease_id,p_payload:payload});
    return respond(200,{ok:true,status:result,candidates:payload.candidates?.length||0});
  }catch(_){return respond(503,{ok:false,status:"retry_later"});}
});
