import { supabaseFetch } from './itbmo-foundation.js';
import { outreachAi } from './creator-outreach-ai.js';
import { requireMarket } from './astra-policy.mjs';

const locales=['es','en','de','fr','pt-BR','it'];
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
function clean(v,min,max){const s=typeof v==='string'?v.trim():'';if(s.length<min||s.length>max)throw Error('invalid');return s;}
export function campaignBrief(body){
  const market=requireMarket(body.market);
  if(!locales.includes(body.language))throw Error('invalid');
  return {market,locale:body.language,goal:clean(body.goal,5,240)};
}
export function campaignInput(body,action){
  if(action==='campaign_add')return {name:clean(body.name,2,100),...campaignBrief(body)};
  if(!uuid.test(body.id||''))throw Error('invalid');
  if(action==='astra_campaign_read')return {id:body.id};
  const version=Number(body.version);
  if(!Number.isInteger(version)||version<1||version>2147483646)throw Error('invalid');
  return {id:body.id,version,...(action==='astra_campaign_configure'?campaignBrief(body):{})};
}
const rpc=(db,actor,action,data)=>db('/rpc/itbmo_astra_campaign',{method:'POST',body:JSON.stringify({p_actor:actor,p_action:action,p_data:data})});
export async function astraCampaign(actor,action,data,{db=supabaseFetch,ai=outreachAi}={}){
  const admin=await db('/rpc/itbmo_accounting_admin',{method:'POST',body:JSON.stringify({p_profile:actor})});
  if(admin!==true)return {status:'forbidden'};
  if(action==='campaign_add')return rpc(db,actor,'add',data);
  if(action==='astra_campaign_configure')return rpc(db,actor,'configure',data);
  const campaign=(await db('/outreach_campaigns?select=id,version,market:astra_market,locale:astra_locale,goal,brief_revision:astra_brief_revision,state&id=eq.'+data.id+'&limit=1'))?.[0];
  if(!campaign)return {status:'missing'};
  if(action==='astra_campaign_read'){
    const rows=await db('/outreach_astra_campaign_plans?select=id,brief_revision,market,locale,goal,strategy,created_at&campaign_id=eq.'+data.id+'&order=created_at.desc,id.desc&limit=10');
    return {status:'ok',campaign,rows};
  }
  if(action!=='astra_campaign_plan')return {status:'invalid'};
  if(campaign.state==='closed'||campaign.version!==data.version)return {status:'conflict'};
  if(!campaign.brief_revision||!campaign.market||!campaign.locale)return {status:'brief_required'};
  const brief=campaignBrief({market:campaign.market,language:campaign.locale,goal:campaign.goal});
  const result=await ai(actor,'astra_plan',{purpose:'plan',market:brief.market,locale:brief.locale,evidence:brief.goal});
  if(result?.status!=='ok')return result;
  // SQL checks current version again, atomically inserts the immutable snapshot and increments the campaign version.
  return rpc(db,actor,'plan_save',{id:data.id,version:data.version,strategy:result.suggestion});
}
