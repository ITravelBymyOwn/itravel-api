// Marketing snapshot only. Commercial entitlements, discounts and commissions
// remain exclusively controlled by the verified promotion/payment flow.
const safeId=value=>typeof value==='string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value);
const KEYS=['source','medium','campaign','content','term','creator','referral'];
function marketingTouch(value){
  const clean={};
  if(value && typeof value==='object' && !Array.isArray(value)){
    for(const key of KEYS)if(typeof value[key]==='string' && value[key].trim())clean[key]=value[key].trim().slice(0,160);
  }
  return clean;
}
export async function checkoutMarketingSnapshot(database,session,body){
  const id=body?.attribution_id, anonymous=body?.anonymous_id;
  if(!id&&!anonymous)return {version:1,state:'not_supplied'};
  if(!safeId(id)||!safeId(anonymous)||!session?.id||!session?.user_id)return {version:1,state:'unverified'};
  try{
    const rows=await database('/attributions?select=attribution_id,anonymous_id,user_id,session_id,first_touch,last_meaningful_touch&attribution_id=eq.'+encodeURIComponent(id)+
      '&anonymous_id=eq.'+encodeURIComponent(anonymous)+'&user_id=eq.'+encodeURIComponent(session.user_id)+'&session_id=eq.'+encodeURIComponent(session.id)+'&limit=1',{method:'GET'});
    const row=rows?.[0];
    if(!row||row.attribution_id!==id||row.anonymous_id!==anonymous||row.user_id!==session.user_id||row.session_id!==session.id)return {version:1,state:'unverified'};
    const first=marketingTouch(row.first_touch),last=marketingTouch(row.last_meaningful_touch);
    if(!Object.keys(first).length&&!Object.keys(last).length)return {version:1,state:'unverified'};
    return {version:1,state:'verified_session',attribution_id:id,first_touch:first,last_touch:last};
  }catch(_){
    // Attribution is not a payment entitlement. Never prevent a checkout
    // because analytics is temporarily unavailable.
    return {version:1,state:'unavailable'};
  }
}
