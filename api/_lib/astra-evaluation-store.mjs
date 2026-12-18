import { supabaseFetch } from './itbmo-foundation.js';
import { outreachAi } from './creator-outreach-ai.js';
import { summarizeAssessment } from './astra-assessment.mjs';

const fields='id,prospect_id,prospect_version,market,locale,evidence,sources,assessment,rule_version,coverage,observed_score,comparable,recommendation,created_at,reviewed_at';
const table='/outreach_astra_evaluations';
export async function astraEvaluation(actor,action,data,{db=supabaseFetch,ai=outreachAi}={}){
  const admin=await db('/rpc/itbmo_accounting_admin',{method:'POST',body:JSON.stringify({p_profile:actor})});
  if(admin!==true)return {status:'forbidden'};
  const prospect=(await db('/outreach_prospects?select=id,version,merged_into&id=eq.'+data.id+'&limit=1'))?.[0];
  if(!prospect||prospect.merged_into)return {status:'missing'};
  if(action==='astra_evaluation_read'){
    const rows=await db(table+'?select='+fields+'&prospect_id=eq.'+data.id+'&order=created_at.desc,id.desc&limit=10');
    return {status:'ok',rows,current_version:prospect.version};
  }
  if(data.version!==prospect.version)return {status:'conflict'};
  if(action==='astra_evaluation_review'){
    // A review only acknowledges an existing snapshot; it never enables contact.
    const rows=await db(table+'?id=eq.'+data.evaluation_id+'&prospect_id=eq.'+data.id+'&prospect_version=eq.'+data.version+'&reviewed_at=is.null&select='+fields,{
      method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({reviewed_at:new Date().toISOString(),reviewed_by:actor})
    });
    return rows?.length===1?{status:'ok',evaluation:rows[0]}:{status:'conflict'};
  }
  if(action!=='astra_evaluate')return {status:'invalid'};
  const {market,locale,evidence,sources}=data;
  const result=await ai(actor,'astra_evaluate',{purpose:'assessment',market,locale,evidence,sources});
  if(result?.status!=='ok')return result;
  const assessment=result.suggestion;
  const score=summarizeAssessment(assessment);
  const rows=await db(table+'?select='+fields,{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({
    prospect_id:prospect.id,prospect_version:prospect.version,actor,market,locale,evidence,sources,assessment,
    rule_version:score.version,coverage:score.coverage,observed_score:score.observed,comparable:score.comparable,recommendation:score.recommendation
  })});
  return rows?.length===1?{status:'ok',evaluation:rows[0]}:{status:'provider_error'};
}

export async function withAstraSummaries(rows,{db=supabaseFetch}={}){
  if(!Array.isArray(rows)||!rows.length)return rows;
  const ids=[...new Set(rows.map(r=>r.id).filter(id=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)))];
  if(!ids.length||ids.length>50)return rows;
  const summaries=await db('/outreach_astra_latest_evaluations?prospect_id=in.('+ids.join(',')+')&select=prospect_id,prospect_version,market,locale,coverage,observed_score,comparable,recommendation,reviewed_at');
  const byId=new Map((summaries||[]).map(row=>[row.prospect_id,row]));
  return rows.map(row=>({...row,astra_evaluation:byId.get(row.id)||null}));
}
