import { eligibleMarket } from './astra-policy.mjs';
import { permissionInput } from './astra-contact-permission.mjs';

export function rehearsalInput(body,action){
 const d=permissionInput(body,'astra_permission_read');
 const op=action==='astra_dispatch_rehearse'?'rehearse':action==='astra_dispatch_status'?'status':null;
 if(!op||op==='rehearse'&&body.confirmed!==true)throw Error('invalid');
 return {...d,op};
}
export async function rehearsalRpc(actor,d,db){
 // Resolve market from trusted plan, never from the browser.
 const plans=await db('/outreach_astra_campaign_plans?id=eq.'+d.plan+'&select=market&limit=1');
 if(!Array.isArray(plans))return {status:'storage'};
 if(plans.length!==1)return {status:'missing'};
 const market=plans[0].market;
 if(!eligibleMarket(market)||market==='UA')return {status:'market_blocked'};
 return db('/rpc/itbmo_astra_dispatch_rehearsal',{method:'POST',body:JSON.stringify({p_actor:actor,p_action:d.op,p_plan:d.plan,p_index:d.index,p_locale:d.locale,p_version:d.version,p_market:market})});
}
