import {BINDINGS,bindingMatches,robotsUrl,isApprovedUrl,isEligibleObservation,reviewedSourceRobots} from "./authority-registry.mjs";
const QA="https://gpfoqnnznncqisunmrlc.supabase.co";
const output=(status:number,value:unknown)=>new Response(JSON.stringify(value),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const fixedEqual=(a:string,b:string)=>{if(a.length!==64||b.length!==64)return false;let diff=0;for(let i=0;i<64;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;};
async function getBounded(url:string,max:number,kind:"html"|"text"){
  // Exact reviewed host/paths only, no redirects, no credentials, explicit timeout.
  if(!isApprovedUrl(url))throw Error("unapproved_source");
  const res=await fetch(url,{redirect:"error",credentials:"omit",signal:AbortSignal.timeout(10000),headers:{"User-Agent":"ITBMO-catalog-pilot/1.0 (admin@itravelbymyown.com)","Accept":kind==="html"?"text/html":"text/plain"}});
  if(!res.ok)throw Error("source_http_"+res.status);
  const type=res.headers.get("content-type")||"";
  if(kind==="html"&&!/text\/html|application\/xhtml\+xml/i.test(type))throw Error("invalid_content_type");
  if(kind==="text"&&!/text\/plain/i.test(type))throw Error("invalid_robots_type");
  const length=Number(res.headers.get("content-length"));
  if(length>max||!res.body)throw Error("oversize_or_empty");
  const reader=res.body.getReader(),decoder=new TextDecoder();let bytes=0,s="";
  try{while(true){const next=await reader.read();if(next.done)break;bytes+=next.value.byteLength;if(bytes>max){await reader.cancel();throw Error("oversize");}s+=decoder.decode(next.value,{stream:true});}s+=decoder.decode();}finally{reader.releaseLock();}
  return s;
}
Deno.serve(async(req:Request)=>{
  if(req.method!=="POST")return output(405,{ok:false});
  if((Deno.env.get("SUPABASE_URL")||"").replace(/\/$/,"")!==QA)return output(403,{ok:false});
  const token=(req.headers.get("authorization")||"").replace(/^Bearer /,"");
  if(!/^[a-f0-9-]{72}$/.test(token))return output(401,{ok:false});
  const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!key)return output(503,{ok:false});
  const rest=async(path:string,params:Record<string,string>,init:RequestInit={})=>{
    const res=await fetch(QA+"/rest/v1/"+path+"?"+new URLSearchParams(params),{...init,headers:{apikey:key,Authorization:"Bearer "+key,...init.headers},signal:AbortSignal.timeout(10000)});
    if(!res.ok)throw Error("rest_"+res.status);return res.status===204?null:res.json();
  };
  try{
    const cfg=await rest("smart_catalog_worker_control",{select:"token_hash",id:"eq.true"});
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))),x=>x.toString(16).padStart(2,"0")).join("");
    if(cfg?.length!==1||!fixedEqual(cfg[0].token_hash||"",digest))return output(401,{ok:false});
    const table="smart_catalog_official_source_observations", day=new Date().toISOString().slice(0,10);
    // One reserved binding per invocation. No requests to arbitrary candidate URLs.
    let selected:null|{binding:(typeof BINDINGS)[number],filters:Record<string,string>}=null;
    for(const binding of BINDINGS){
      const work=await rest("smart_catalog_card_work_v1",{select:"city_id,card_id,next_action",city_id:"eq."+binding.cityId,card_id:"eq."+binding.cardId});
      if(work?.length!==1||work[0].next_action!=="verify_official_source")continue;
      const filters={city_id:"eq."+binding.cityId,card_id:"eq."+binding.cardId,adapter:"eq."+binding.adapter};
      const old=await rest(table,{...filters,select:"state,observed_day,valid_until",order:"observed_day.desc",limit:"3"});
      if(!isEligibleObservation(old,day,Date.now()))continue;
      const city=await rest("smart_catalog_cities",{select:"payload,status",id:"eq."+binding.cityId,status:"eq.review"});
      const cards=city?.[0]?.payload?.candidates?.map((x:any)=>x.cardDraft).filter((x:any)=>x?.id===binding.cardId)||[];
      if(city?.length!==1||cards.length!==1||!bindingMatches(binding,cards[0]))continue;
      selected={binding,filters};break;
    }
    if(!selected)return output(200,{ok:true,state:"no_work"});
    const {binding,filters}=selected,adapter=binding.adapter;
    const reserved=await rest(table,{}, {method:"POST",headers:{"Content-Type":"application/json",Prefer:"resolution=ignore-duplicates,return=representation"},body:JSON.stringify({city_id:binding.cityId,card_id:binding.cardId,adapter,observed_day:day,source_qid:binding.qid,source_url:binding.sourceUrl,state:"running"})});
    if(reserved?.length!==1)return output(200,{ok:true,state:"already_reserved"});
    let evidence:any,state="needs_review";
    try{
      const robots=await getBounded(robotsUrl(binding),50000,"text");
      const rule=reviewedSourceRobots(binding,robots);
      if(!rule.allowed){evidence={reason:"robots_not_confirmed",publicationAuthorized:false};}
      else{
        if(rule.delayMs)await new Promise(resolve=>setTimeout(resolve,rule.delayMs));
        const html=await getBounded(binding.sourceUrl,1_000_000,"html");
        evidence=binding.extract(html,{binding,observedAt:new Date().toISOString()});
        state=evidence.state==="source_evidence"?"source_evidence":"needs_review";
      }
    }catch(e){state="retry";evidence={reason:e instanceof Error&&/^source_http_[0-9]{3}$/.test(e.message)?e.message:"source_unavailable",publicationAuthorized:false};}
    const checkedAt=new Date(),validUntil=state==="source_evidence"?new Date(checkedAt.getTime()+7*86400000).toISOString():null;
    const updated=await rest(table,{...filters,observed_day:"eq."+day,state:"eq.running"},{method:"PATCH",headers:{"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({state,evidence,checked_at:checkedAt.toISOString(),valid_until:validUntil})});
    if(updated?.length!==1)return output(409,{ok:false,reason:"reservation_changed"});
    return output(200,{ok:true,state,reason:evidence.reason,publication:"not_published"});
  }catch{return output(422,{ok:false,reason:"pilot_failed"});}
});
