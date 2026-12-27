import {enrichCandidate,summarizeReviewPayload,catalogLanguages,requestedCatalogLanguages} from './research.mjs';
// QA only. No external sources, no publication, no existing card rewrite.
const qid=x=>typeof x==='string'&&/^Q[1-9][0-9]*$/.test(x);
const key=x=>typeof x==='string'&&/^[A-Za-z0-9-]{1,120}$/.test(x);
const timestamp=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const exact=(x,cq,coq)=>{
 const d=x?.cardDraft,i=d?.planningDraft?.identity;
 return qid(x?.qid)&&x.source==='https://www.wikidata.org/wiki/'+x.qid&&d?.id===x.qid.toLowerCase()&&i?.namespace==='wikidata'&&i.qid===x.qid&&i.source===x.source&&i.cityQid===cq&&i.countryQid===coq&&i.locationStatus==='source_supported';
};
export function prepareDemandMerge(city,row,registry){
 const p=city?.payload,x=row?.candidate,d=x?.cardDraft;
 if(!city||city.status!=='review'||p?.status!=='review'||p.approvedAt||p.reviewedAt||!Array.isArray(p.candidates)||!timestamp(city.updated_at))return {state:'skip'};
 if([p.languageBackfill,p.operationalBackfill].some(b=>b?.state==='running'&&Date.parse(b.nextAttemptAt)>Date.now()))return {state:'skip'};
 if(!key(city.id)||city.id!==row?.city_id||row.status!=='review'||!timestamp(row.updated_at)||!qid(p.cityQid)||!qid(p.countryQid)||city.seed_qid&&city.seed_qid!==p.cityQid||row.city_qid!==p.cityQid||row.country_qid!==p.countryQid||row.qid!==x?.qid||!exact(x,p.cityQid,p.countryQid)||x.status!=='review'||d.status!=='review'||x.approvedAt||x.reviewedAt||d.approvedAt||d.reviewedAt||d.planningDraft.usableForLiveItinerary!==false||d.quality?.readyForPublication!==false||d.publicationAuthorized===true||x.publicationAuthorized===true||!Array.isArray(d.sourceEvidence?.administrativeQids)||!d.sourceEvidence.administrativeQids.includes(p.cityQid)||!Array.isArray(d.sourceEvidence.countryQids)||d.sourceEvidence.countryQids.some(q=>q!==p.countryQid)||['minutes','season','booking','accessibility','hours','photo','section'].some(k=>d[k]!=null))return {state:'needs_review'};
 const duplicate=p.candidates.filter(c=>c?.qid===row.qid);
 if(duplicate.length)return {state:duplicate.length===1&&exact(duplicate[0],p.cityQid,p.countryQid)?'integrated':'needs_review'};
 if(p.candidates.length>=25)return {state:'needs_review'};
 const languages=catalogLanguages(registry);
 const item=enrichCandidate(x,{cityQid:p.cityQid,countryQid:p.countryQid,languages});
 if(!exact(item,p.cityQid,p.countryQid)||!item.cardDraft.categories?.length)return {state:'needs_review'};
 // Keep all existing card objects byte-for-byte, recompute aggregate metrics only.
 const provenance={...item,cardDraft:{...item.cardDraft,sourceEvidence:{...item.cardDraft.sourceEvidence,ingestOrigin:'explicit_public_demand'}}};
 const summarized=summarizeReviewPayload({...p,candidates:[...p.candidates,provenance]},{countryQid:p.countryQid,languages});
 // A local summary is not a new source request for the entire city.
 const next={...summarized,requestedLanguages:requestedCatalogLanguages(p.requestedLanguages)};
 if(p.mobilitySummary?.version===1)next.mobilitySummary={...p.mobilitySummary,coordinateCandidates:summarized.mobilitySummary.coordinateCandidates,serviceCandidates:summarized.mobilitySummary.serviceCandidates};
 // If a newly added card has not had operational evidence, allow historical enrichment.
 if(!item.cardDraft.operationalEvidence){delete next.operationalBackfill;delete next.operationalSummary;}
 // If the original demand source has not requested a current locale, allow the language worker to inspect it.
 const original=d.sourceEvidence?.languageEvidence||{};
 if(languages.some(l=>!Object.hasOwn(original,l))){
  next.requestedLanguages=next.requestedLanguages.filter(l=>Object.hasOwn(original,l));
  delete next.languageBackfill;
 }
 if(JSON.stringify(next).length>950000)return {state:'needs_review'};
 return {state:'added',payload:next};
}
export async function runDemandMerge({list,read,save,mark,registry,limit=2}={}){
 if(![list,read,save,mark].every(f=>typeof f==='function')||!Array.isArray(registry)||!registry.length||!Number.isInteger(limit)||limit<1||limit>2)return {status:'invalid_configuration'};
 const rows=await list(limit);
 if(!Array.isArray(rows)||rows.length>limit)return {status:'invalid_batch'};
 const result={status:rows.length?'processed':'idle',selected:rows.length,added:0,integrated:0,needsReview:0,skipped:0,errors:0};
 // Sequential: two rows for the same city must see the latest payload.
 for(const row of rows){
  try{
   if(!key(row?.city_id)||!qid(row?.qid)||row.status!=='review'||!timestamp(row.updated_at)){result.skipped++;continue;}
   const city=await read(row.city_id);
   const p=prepareDemandMerge(city,row,registry);
   if(p.state==='skip'){result.skipped++;continue;}
   if(p.state==='added'){
    if(await save(city,p.payload)!==true){result.skipped++;continue;}
    result.added++;
   }
   const state=p.state==='needs_review'?'needs_review':'integrated';
   if(await mark(row,state)!==true){result.skipped++;continue;}
   if(state==='integrated')result.integrated++;else result.needsReview++;
  }catch{result.errors++;}
 }
 return result;
}
