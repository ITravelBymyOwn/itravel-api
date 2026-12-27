// QA-only orchestration. Host must supply a canonical city resolved from its
// GeoNames gate and server-only persistence; never accept raw trip data.
import {createHmac} from 'node:crypto';
import {catalogLanguages} from '../../supabase/functions/smart-catalog-worker/research.mjs';
import {researchDemand} from '../../scripts/smart-catalog-demand-research.mjs';
import {workingCatalogCards} from './catalog-working-cards.mjs';
const QA_URL='https://gpfoqnnznncqisunmrlc.supabase.co';
const qid=x=>typeof x==='string'&&/^Q[1-9][0-9]*$/.test(x);
const text=x=>typeof x==='string'&&x.trim().length>0&&x.length<=120&&!/[\x00-\x1f\x7f]/.test(x);
const normalize=x=>String(x).normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
const abstain=status=>({ok:false,status,workingCards:[]});
function scope(env){return env?.VERCEL_ENV==='preview'&&env?.VERCEL_GIT_COMMIT_REF==='preview/astra'&&String(env?.SUPABASE_URL||'').replace(/\/$/,'')===QA_URL;}
export async function resolveCatalogDemand({canonical,place='',publicSearch=false,env,secret,languages,persistence,research=researchDemand}){
  if(!scope(env)||!secret||!persistence)return abstain('disabled');
  if(!canonical||!text(canonical.name)||!/^[A-Z]{2}$/.test(canonical.country)||typeof canonical.id!=='string'||!new RegExp('^'+canonical.country+'-[a-z0-9-]{1,117}$').test(canonical.id))return abstain('unresolved');
  if(place!==''&&(!publicSearch||!text(place)))return abstain('manual_only');
  if(!publicSearch)return abstain('manual_only');
  let registry;
  try{registry=catalogLanguages(languages);}catch(_){return abstain('unavailable');}
  // The key includes locale revision, country/city and query kind. Never log
  // raw name or include traveler identity, dates, preferences or notes.
  const kind=place?'place':'city';
  const key=createHmac('sha256',secret).update(JSON.stringify([canonical.id,canonical.country,kind,normalize(place),registry])).digest('hex');
  const present=await persistence.reserve(canonical.id,key,kind).catch(()=>null);
  if(!present)return abstain('unavailable');
  const hydrate=async r=>{
    if(r?.status!=='research_ready')return abstain(r?.status||'unavailable');
    const ids=Array.isArray(r.qids)?[...new Set(r.qids.filter(qid))].slice(0,8):[];
    if(!qid(r.cityQid)||!qid(r.countryQid)||!ids.length)return abstain('no_candidates');
    const items=await persistence.readItems(canonical.id,ids).catch(()=>null);
    if(!Array.isArray(items))return abstain('unavailable');
    const candidates=items.filter(x=>x.city_id===canonical.id&&ids.includes(x.qid)&&x.city_qid===r.cityQid&&x.country_qid===r.countryQid&&x.candidate?.qid===x.qid&&['review','integrated','needs_review'].includes(x.status)).map(x=>x.candidate);
    const cards=workingCatalogCards({cityQid:r.cityQid,countryQid:r.countryQid,candidates});
    return cards.length?{ok:true,status:'research_ready',workingCards:cards}:abstain('no_candidates');
  };
  if(present.status==='cached')return hydrate(present.result);
  if(present.status!=='reserved'||typeof present.lease!=='string')return abstain(['pending','budget_wait','city_wait','unavailable','invalid'].includes(present.status)?present.status:'unavailable');
  let result;
  try{result=await research({city:canonical.name,country:canonical.country,place,languages:registry});}
  catch(_){result={status:'unavailable',candidates:[]};}
  // Persist only canonical IDs/candidates, never user text or caller cards.
  const stored={status:result?.status,cityQid:result?.cityQid,countryQid:result?.countryQid,candidates:Array.isArray(result?.candidates)?result.candidates:[]};
  const done=await persistence.finish(canonical.id,key,present.lease,stored).catch(()=>null);
  if(done!=='complete')return abstain('unavailable');
  // Cache is authoritative, using the same scope guard and canonical projection
  // as later reads. Re-reading this exact reservation does not consume quota.
  const completed=await persistence.reserve(canonical.id,key,kind).catch(()=>null);
  return completed?.status==='cached'?hydrate(completed.result):abstain('unavailable');
}
