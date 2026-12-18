import { discoveryInput } from './astra-discovery.mjs';
import { requireMarket } from './astra-policy.mjs';

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const table='/outreach_astra_discovery_runs';
const fields='id,query,market,locale,channel,status,rows,created_at,campaign_id,campaign:outreach_campaigns(id,name,state,astra_market,astra_locale)';
export function discoveryRunInput(body,action){
  if(action==='astra_discovery_history')return {};
  const data=discoveryInput(body);
  if(body.campaign_id!=null&&(!uuid.test(body.campaign_id)||typeof body.campaign_id!=='string'))throw Error('invalid');
  return {...data,campaign_id:body.campaign_id??null};
}
export async function astraDiscovery(actor,action,data,{db,ai}){
  if(await db('/rpc/itbmo_accounting_admin',{method:'POST',body:JSON.stringify({p_profile:actor})})!==true)return {status:'forbidden'};
  if(action==='astra_discovery_history'){
    const runs=await db(table+'?select='+fields+'&order=created_at.desc,id.desc&limit=20');
    return {status:'ok',runs:runs.filter(r=>{try{return requireMarket(r.market)===r.market;}catch{return false;}})};
  }
  if(action!=='astra_discover_web')return {status:'invalid'};
  const {campaign_id,...brief}=data;
  if(campaign_id){
    const campaign=(await db('/outreach_campaigns?select=id,state,astra_market,astra_locale&id=eq.'+campaign_id+'&limit=1'))?.[0];
    if(!campaign||campaign.state==='closed'||campaign.astra_market!==brief.market||campaign.astra_locale!==brief.locale)return {status:'campaign_conflict'};
  }
  const result=await ai(actor,action,brief);
  if(!['ok','no_sources'].includes(result?.status))return result;
  // Only parsed, cited public candidates and the public search brief are retained.
  try{
    const saved=await db(table+'?select=id',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({
      actor,campaign_id,query:brief.query,market:brief.market,locale:brief.locale,channel:brief.channel,
      status:result.status,rows:result.rows??[]
    })});
    return {...result,history_saved:!!saved?.[0]?.id,history_id:saved?.[0]?.id??null};
  }catch{
    console.warn('ASTRA discovery history could not be saved');
    return {...result,history_saved:false};
  }
}
