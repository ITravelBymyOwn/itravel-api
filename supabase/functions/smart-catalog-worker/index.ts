import { researchWithFallback, researchCatalogPhoto, researchDraftPhoto, enrichResearchPayload, validateCatalogPhotoIdentity, rehydrateLegacyPayload, enrichOperationalPayload, catalogLanguages, requestedCatalogLanguages, refreshCatalogLanguages, runMobilityBackfill } from "./research.mjs";
import { runDemandMerge } from "./demand-merge.mjs";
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
  // Backfill current quality-review items without touching approval or source queue leases.
  const requestUrl=new URL(req.url);
  const mode=requestUrl.searchParams.get("mode");
  if(mode==="validate_photo_identity"||mode==="enrich_review_batch"||mode==="rehydrate_review"||mode==="enrich_operational"||mode==="refresh_languages"){
    const city=requestUrl.searchParams.get("city"),item=requestUrl.searchParams.get("item");
    if(mode==="validate_photo_identity"&&(!city||!item||!(/^[A-Za-z0-9-]{1,120}$/).test(city)||!(/^[A-Za-z0-9-]{1,120}$/).test(item)))return respond(400,{ok:false});
    const headers={apikey:key,Authorization:"Bearer "+key};
    const rest=async(path:string,params:Record<string,string>,init:RequestInit={})=>{
      const r=await fetch(QA+"/rest/v1/"+path+"?"+new URLSearchParams(params),{...init,headers:{...headers,...init.headers},signal:AbortSignal.timeout(10000)});
      if(!r.ok)throw Error("rest_"+r.status);return r.status===204?null:r.json();
    };
    try{
      const cfg=await rest("smart_catalog_worker_control",{select:"token_hash,catalog_languages",id:"eq.true"});
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))),x=>x.toString(16).padStart(2,"0")).join("");
      if(!Array.isArray(cfg)||cfg.length!==1||cfg[0].token_hash!==hash)return respond(401,{ok:false});
      const languages=catalogLanguages(cfg[0].catalog_languages);
      if(mode==="refresh_languages"){
        if(!city||!(/^[A-Za-z0-9-]{1,120}$/).test(city))return respond(400,{ok:false});
        const rows=await rest("smart_catalog_cities",{select:"id,status,payload,updated_at",id:"eq."+city,status:"eq.review"});
        if(rows.length!==1)return respond(409,{ok:false,reason:"not_in_review"});
        const row=rows[0],prev=row.payload;
        if(prev?.status!=="review"||prev.approvedAt||prev.reviewedAt||!Array.isArray(prev.candidates)||prev.candidates.length>25)return respond(409,{ok:false,reason:"not_eligible"});
        const signature=languages.join(","),old=prev.languageBackfill?.signature===signature?prev.languageBackfill:null;
        const prior=requestedCatalogLanguages(prev.requestedLanguages);
        if(languages.every(l=>prior.includes(l)))return respond(200,{ok:true,reason:"already_requested",languages});
        if((old?.attempts||0)>=3||old?.state==="needs_review"||old?.state==="complete"||old?.nextAttemptAt&&Date.parse(old.nextAttemptAt)>Date.now())return respond(200,{ok:true,reason:"retry_wait"});
        const now=new Date(),attempts=(old?.attempts||0)+1,nextAttemptAt=new Date(now.getTime()+86400000).toISOString();
        const reserved={...prev,languageBackfill:{signature,attempts,state:"running",nextAttemptAt}};
        const reservation=await rest("smart_catalog_cities",{id:"eq."+city,status:"eq.review",updated_at:"eq."+row.updated_at},{method:"PATCH",headers:{"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({payload:reserved,updated_at:now.toISOString()})});
        if(reservation?.length!==1)return respond(409,{ok:false,reason:"review_changed"});
        let result=reserved,state="complete",reason="checked";
        try{
          const enriched=await refreshCatalogLanguages(reserved,languages);
          if(!enriched){state="needs_review";reason="not_eligible";}
          else {result=enriched;if(enriched.languageRefreshResult?.pending){state=attempts>=3?"needs_review":"retry";reason="identity_or_source_pending";}}
        }catch(e){state=attempts>=3?"needs_review":"retry";reason=e instanceof Error&&/^Source HTTP [0-9]{3}$/.test(e.message)?e.message:"source_unavailable";}
        const payload={...result,languageBackfill:{signature,attempts,state,reason,checkedAt:new Date().toISOString(),nextAttemptAt:state==="retry"?nextAttemptAt:null}};
        const updated=await rest("smart_catalog_cities",{id:"eq."+city,status:"eq.review",updated_at:"eq."+reservation[0].updated_at},{method:"PATCH",headers:{"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({payload,updated_at:new Date().toISOString()})});
        if(updated?.length!==1)return respond(409,{ok:false,reason:"review_changed"});
        return respond(200,{ok:true,city,state,reason,languages,result:payload.languageRefreshResult||null,publication:"not_published"});
      }
      if(mode==="enrich_operational"){
        if(!city||!(/^[A-Za-z0-9-]{1,120}$/).test(city))return respond(400,{ok:false});
        const rows=await rest("smart_catalog_cities",{select:"id,status,payload,updated_at",id:"eq."+city,status:"eq.review"});
        if(rows.length!==1)return respond(409,{ok:false,reason:"not_in_review"});
        const row=rows[0],prev=row.payload,b=prev?.operationalBackfill;
        if(prev?.status!=="review"||prev.reviewedAt||prev.approvedAt||!Array.isArray(prev.candidates)||prev.candidates.length>25)return respond(409,{ok:false,reason:"not_eligible"});
        if((b?.attempts||0)>=3||b?.state==="complete"||b?.state==="needs_review"||(!b&&prev.operationalSummary?.version===1))return respond(200,{ok:true,reason:"already_checked"});
        if(b?.nextAttemptAt&&Date.parse(b.nextAttemptAt)>Date.now())return respond(200,{ok:true,reason:"retry_wait"});
        const now=new Date(),attempt=(b?.attempts||0)+1,next=new Date(now.getTime()+24*3600*1000).toISOString();
        // Atomically reserve this row before calling a source, with one-day recovery
        // after a crash. Only review payloads are affected; no publish action.
        const reserved={...prev,operationalBackfill:{version:1,state:"running",attempts:attempt,nextAttemptAt:next,checkedAt:now.toISOString()}};
        const reservation=await rest("smart_catalog_cities",{id:"eq."+city,status:"eq.review",updated_at:"eq."+row.updated_at},{method:"PATCH",headers:{"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({payload:reserved,updated_at:now.toISOString()})});
        if(reservation?.length!==1)return respond(409,{ok:false,reason:"review_changed"});
        let result=reserved,state="complete",reason="checked";
        try{
          const enriched=await enrichOperationalPayload(reserved);
          if(!enriched){state="needs_review";reason="not_eligible";}
          else {result=enriched;if(enriched.operationalPending){state=attempt>=3?"needs_review":"retry";reason="incomplete_source";}}
        }catch(e){state=attempt>=3?"needs_review":"retry";reason=e instanceof Error&&/^Source HTTP [0-9]{3}$/.test(e.message)?e.message:"source_unavailable";}
        const payload={...result,operationalBackfill:{version:1,state,reason,attempts:attempt,checkedAt:new Date().toISOString(),nextAttemptAt:state==="retry"?next:null}};
        const updated=await rest("smart_catalog_cities",{id:"eq."+city,status:"eq.review",updated_at:"eq."+reservation[0].updated_at},{method:"PATCH",headers:{"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({payload,updated_at:new Date().toISOString()})});
        if(updated?.length!==1)return respond(409,{ok:false,reason:"review_changed"});
        return respond(200,{ok:true,city,state,reason,summary:payload.operationalSummary||null,publication:"not_published"});
      }
      if(mode==="rehydrate_review"){
        if(!city||!(/^[A-Za-z0-9-]{1,120}$/).test(city))return respond(400,{ok:false});
        const rows=await rest("smart_catalog_cities",{select:"id,status,payload,updated_at,country_code",id:"eq."+city,status:"eq.review"});
        if(rows.length!==1)return respond(409,{ok:false,reason:"not_in_review"});
        const row=rows[0];if(row.payload?.legacyUpgrade)return respond(200,{ok:true,reason:"already_hydrated"});
        const payload=await rehydrateLegacyPayload(row.payload,row.country_code,{languages});
        if(!payload)return respond(200,{ok:true,reason:"no_verified_legacy_upgrade"});
        const updated=await rest("smart_catalog_cities",{id:"eq."+city,status:"eq.review",updated_at:"eq."+row.updated_at},{method:"PATCH",headers:{"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({payload,updated_at:new Date().toISOString()})});
        if(updated?.length!==1)return respond(409,{ok:false,reason:"review_changed"});
        return respond(200,{ok:true,city,hydrated:payload.legacyUpgrade.hydrated,quality:payload.qualitySummary,publication:"not_published"});
      }
      if(mode==="enrich_review_batch"){
        const ids=(requestUrl.searchParams.get("cities")||"").split(",");
        if(ids.length<1||ids.length>5||ids.some(id=>!(/^[A-Za-z0-9-]{1,120}$/).test(id)))return respond(400,{ok:false});
        const rows=await rest("smart_catalog_cities",{select:"id,status,payload,updated_at",id:"in.("+ids.join(",")+")",status:"eq.review"});
        const results=[];
        for(const row of rows){
          const prev=row.payload;
          if(prev?.status!=="review"||!Array.isArray(prev.candidates)||prev.candidates.length>25||prev.qualitySummary?.version===2||prev.reviewedAt||prev.approvedAt){results.push({city:row.id,reason:"skip"});continue;}
          const payload=enrichResearchPayload(prev,{countryQid:prev.countryQid||null,languages});
          const updated=await rest("smart_catalog_cities",{id:"eq."+row.id,status:"eq.review",updated_at:"eq."+row.updated_at},{method:"PATCH",headers:{"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({payload,updated_at:new Date().toISOString()})});
          results.push({city:row.id,reason:updated?.length===1?"enriched":"review_changed",quality:payload.qualitySummary});
        }
        return respond(200,{ok:true,mode:"enrich_review_batch",results,publication:"not_published"});
      }
      const rows=await rest("smart_catalog_photo_queue",{select:"city_id,item_id,subject,status,evidence,updated_at",city_id:"eq."+city,item_id:"eq."+item,status:"eq.quality_review"});
      if(rows.length!==1)return respond(409,{ok:false,reason:"not_in_review"});
      const prev=rows[0];
      if(prev.evidence?.identityResearch?.version===2)return respond(200,{ok:true,reason:"already_validated",count:prev.evidence.identityResearch.candidates.length});
      const cities=await rest("smart_catalog_cities",{select:"city_name,country_code",id:"eq."+city});
      if(cities.length!==1)return respond(409,{ok:false,reason:"no_city"});
      const validation=await validateCatalogPhotoIdentity({...prev,...cities[0]});
      if(!validation)return respond(409,{ok:false,reason:"identity_not_bound"});
      // Compare original update timestamp; a reviewer may have changed the row.
      const updated=await rest("smart_catalog_photo_queue",{city_id:"eq."+city,item_id:"eq."+item,status:"eq.quality_review",updated_at:"eq."+prev.updated_at},{method:"PATCH",headers:{"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({evidence:{...prev.evidence,identityResearch:validation},updated_at:new Date().toISOString()})});
      if(!Array.isArray(updated)||updated.length!==1)return respond(409,{ok:false,reason:"review_changed"});
      return respond(200,{ok:true,mode:"identity_review",city,item,identity:validation.identity,reason:validation.reason,candidates:validation.candidates.map((x:any)=>({file:x.file,source:x.source,validation:x.validation})),publication:"not_published"});
    }catch(e){return respond(422,{ok:false,reason:e instanceof Error&&/^Source HTTP [0-9]{3}$/.test(e.message)?e.message:"identity_validation_failed"});}
  }
  async function cityWork(){
    const claim=await rpc("smart_catalog_claim_v2",{p_token:token});
    if(claim?.status!=="claimed")return {status:claim?.status||"idle"};
    const configuration=await fetch(QA+"/rest/v1/smart_catalog_worker_control?select=catalog_languages&id=eq.true",{headers:{apikey:key!,Authorization:"Bearer "+key},signal:AbortSignal.timeout(10000)});
    if(!configuration.ok)throw Error("language_configuration_unavailable");
    const configurationRows=await configuration.json();
    if(!Array.isArray(configurationRows)||configurationRows.length!==1||!Array.isArray(configurationRows[0].catalog_languages))throw Error("language_configuration_unavailable");
    const languages=catalogLanguages(configurationRows[0].catalog_languages);
    // The legacy claim RPC omits seed_qid. Read only the leased row, and fail
    // closed if the lease changed; do not silently fall back to name research.
    const seedParams=new URLSearchParams({select:"seed_qid",id:"eq."+claim.job.id,lease_id:"eq."+claim.job.lease_id,limit:"2"});
    const seedResponse=await fetch(QA+"/rest/v1/smart_catalog_cities?"+seedParams,{headers:{apikey:key!,Authorization:"Bearer "+key},signal:AbortSignal.timeout(10000)});
    if(!seedResponse.ok)throw Error("seed_configuration_unavailable");
    const seedRows=await seedResponse.json();
    if(!Array.isArray(seedRows)||seedRows.length!==1||!("seed_qid" in seedRows[0]))return {status:"lease_changed"};
    const researched=await researchWithFallback({...claim.job,seed_qid:seedRows[0].seed_qid},{languages});
    const payload=enrichResearchPayload(researched,{countryQid:researched.countryQid||null,observedAt:new Date().toISOString(),languages});
    const result=await rpc("smart_catalog_finish_v2",{p_token:token,p_id:claim.job.id,p_lease:claim.job.lease_id,p_payload:payload});
    return {status:result,candidates:payload.candidates?.length||0};
  }
  async function photoWork(){
    const claim=await rpc("smart_catalog_photo_claim_v3",{p_token:token});
    if(claim?.status==="idle"){
      try{return {status:"idle",refill:await rpc("smart_catalog_refill_draft_photo_qa",{p_token:token})};}
      catch(_){return {status:"retry_later",reason:"draft_photo_refill_error"};}
    }
    if(claim?.status!=="claimed")return {status:claim?.status||"idle"};
    let payload;
    if(/^q[1-9][0-9]*$/.test(claim.job.item_id)){
      const headers={apikey:key!,Authorization:"Bearer "+key!};
      const params=new URLSearchParams({id:"eq."+claim.job.city_id,status:"eq.review",select:"country_code,payload",limit:"2"});
      const response=await fetch(QA+"/rest/v1/smart_catalog_cities?"+params,{headers,signal:AbortSignal.timeout(6000)});
      if(!response.ok)throw Error("draft_photo_identity_read");
      const rows=await response.json();
      payload=await researchDraftPhoto(claim.job,Array.isArray(rows)&&rows.length===1&&rows[0].country_code===claim.job.country_code?rows[0].payload:null);
    }else payload=await researchCatalogPhoto(claim.job);
    const result=await rpc("smart_catalog_photo_finish_v3",{p_token:token,p_city_id:claim.job.city_id,p_item_id:claim.job.item_id,p_lease:claim.job.lease_id,p_payload:payload});
    return {status:result,candidates:payload.candidates?.length||0};
  }
  // Use only idle/pace-wait cycles of the existing authenticated city task.
  // No new cron, source requests or city/photo budget claims.
  async function mobilityBackfill(){
    const headers={apikey:key!,Authorization:"Bearer "+key!,"Content-Type":"application/json"};
    const base=QA+"/rest/v1/smart_catalog_cities?";
    const eligible={status:"eq.review","payload->>status":"eq.review","payload->>approvedAt":"is.null","payload->>reviewedAt":"is.null","payload->mobilitySummary->>version":"is.null"};
    return runMobilityBackfill({
      list:async(limit:number)=>{
        const url=base+new URLSearchParams({...eligible,select:"id,status,payload,updated_at",order:"priority.asc,created_at.asc,id.asc",limit:String(limit)});
        const r=await fetch(url,{headers,signal:AbortSignal.timeout(6000)});
        if(!r.ok)throw Error("mobility_backfill_list");return r.json();
      },
      save:async(row:any,payload:any)=>{
        const params={...eligible,id:"eq."+row.id,updated_at:"eq."+row.updated_at,select:"id"};
        const r=await fetch(base+new URLSearchParams(params),{method:"PATCH",headers:{...headers,Prefer:"return=representation"},body:JSON.stringify({payload,updated_at:new Date().toISOString()}),signal:AbortSignal.timeout(6000)});
        if(!r.ok)throw Error("mobility_backfill_save");
        const rows=await r.json();return Array.isArray(rows)&&rows.length===1&&rows[0].id===row.id;
      }
    });
  }
  async function demandBackfill(){
    const headers={apikey:key!,Authorization:"Bearer "+key!,"Content-Type":"application/json"};
    const rest=async(path:string,params:Record<string,string>,init:RequestInit={})=>{
      const r=await fetch(QA+"/rest/v1/"+path+"?"+new URLSearchParams(params),{...init,headers:{...headers,...init.headers},signal:AbortSignal.timeout(6000)});
      if(!r.ok)throw Error("demand_rest_"+r.status);
      return r.status===204?null:r.json();
    };
    const cfg=await rest("smart_catalog_worker_control",{select:"catalog_languages",id:"eq.true"});
    if(!Array.isArray(cfg)||cfg.length!==1||!Array.isArray(cfg[0].catalog_languages))throw Error("demand_language_registry");
    return runDemandMerge({
      registry:cfg[0].catalog_languages,
      list:async(limit:number)=>rest("smart_catalog_demand_items",{select:"city_id,qid,city_qid,country_qid,candidate,status,updated_at,smart_catalog_cities!inner(status)",status:"eq.review","smart_catalog_cities.status":"eq.review",order:"created_at.asc,city_id.asc,qid.asc",limit:String(limit)}),
      read:async(id:string)=>{
        const rows=await rest("smart_catalog_cities",{select:"id,status,payload,seed_qid,updated_at",id:"eq."+id,status:"eq.review",limit:"2"});
        return Array.isArray(rows)&&rows.length===1?rows[0]:null;
      },
      save:async(row:any,payload:any)=>{
        const rows=await rest("smart_catalog_cities",{id:"eq."+row.id,status:"eq.review",updated_at:"eq."+row.updated_at,select:"id"},{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({payload,updated_at:new Date().toISOString()})});
        return Array.isArray(rows)&&rows.length===1&&rows[0].id===row.id;
      },
      mark:async(row:any,state:string)=>{
        const rows=await rest("smart_catalog_demand_items",{city_id:"eq."+row.city_id,qid:"eq."+row.qid,status:"eq.review",updated_at:"eq."+row.updated_at,select:"qid"},{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({status:state,updated_at:new Date().toISOString()})});
        return Array.isArray(rows)&&rows.length===1&&rows[0].qid===row.qid;
      }
    });
  }
  const [city,photo]=await Promise.allSettled([cityWork(),photoWork()]);
  const result=(r:PromiseSettledResult<unknown>)=>r.status==="fulfilled"?r.value:{status:"retry_later",reason:r.reason instanceof Error&&/^rpc_[0-9]{3}$/.test(r.reason.message)?r.reason.message:"worker_error"};
  if(city.status==="fulfilled"&&(city.value as {status:string}).status==="unauthorized")return respond(401,{ok:false});
  // The SQL claim authenticates the token before returning these statuses.
  // Unauthorized, busy, failed and active city research do not enter backfill.
  let mobility:unknown={status:"not_scheduled"};
  let demand:unknown={status:"not_scheduled"};
  if(city.status==="fulfilled"&&["pace_wait","daily_limit","idle"].includes((city.value as {status:string}).status)){
    try{mobility=await mobilityBackfill();}catch(_){mobility={status:"retry_later",reason:"mobility_backfill_error"};}
    try{demand=await demandBackfill();}catch(_){demand={status:"retry_later",reason:"demand_backfill_error"};}
  }
  return respond(city.status==="rejected"&&photo.status==="rejected"?503:200,{ok:city.status==="fulfilled"||photo.status==="fulfilled",city:result(city),photo:result(photo),mobility,demand});
});
