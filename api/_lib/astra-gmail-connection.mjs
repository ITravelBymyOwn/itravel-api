import {astraPreview} from './astra-policy.mjs';
const BASE='https://gmail.googleapis.com/gmail/v1/users/me';
export const GMAIL_ACCOUNT='itravelbymyown@gmail.com';
export const GMAIL_ALIAS='affiliates@itravelbymyown.com';
const MODIFY='https://www.googleapis.com/auth/gmail.modify';
const KEYS=['ASTRA_GMAIL_CLIENT_ID','ASTRA_GMAIL_CLIENT_SECRET','ASTRA_GMAIL_REFRESH_TOKEN'];
export function gmailConfiguration(env=process.env){
 return {status:astraPreview(env)&&KEYS.every(k=>typeof env[k]==='string'&&env[k].trim().length>=8)?'configured':'not_configured',account:GMAIL_ACCOUNT,alias:GMAIL_ALIAS,delivery_enabled:false};
}
// Health check calls only token, profile and aliases; returns no token, IDs,
// mailbox counts, credentials or addresses other than the approved ITBMO identities.
export async function checkGmail(env=process.env,fetcher=fetch){
 const common=gmailConfiguration(env);if(common.status!=='configured')return common;
 const result=(status,extra={})=>({...common,status,...extra});
 try{
  const response=await fetcher('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',client_id:env[KEYS[0]].trim(),client_secret:env[KEYS[1]].trim(),refresh_token:env[KEYS[2]].trim()}),redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!response.ok)return result(response.status===400||response.status===401?'authorization_required':'provider_error');
  const t=await response.json();if(typeof t.access_token!=='string'||t.access_token.length<10)return result('provider_error');
  // Reject both insufficient and unexpected broader scopes. No full-mail scope.
  const scopes=typeof t.scope==='string'?t.scope.trim().split(/\s+/):[];
  if(scopes.length!==1||scopes[0]!==MODIFY)return result('scope_unverified');
  const get=async endpoint=>{const r=await fetcher(BASE+endpoint,{method:'GET',headers:{Authorization:'Bearer '+t.access_token},redirect:'error',signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('provider');return r.json();};
  const p=await get('/profile');
  if(p?.emailAddress?.toLowerCase()!==GMAIL_ACCOUNT)return result('wrong_account');
  const a=await get('/settings/sendAs');
  const matching=Array.isArray(a?.sendAs)?a.sendAs.filter(x=>x?.sendAsEmail?.toLowerCase()===GMAIL_ALIAS):[];
  if(matching.length!==1||matching[0].verificationStatus!=='accepted'||matching[0].isPrimary===true)return result('alias_unverified',{account_verified:true});
  return result('verified',{account_verified:true,alias_verified:true,scope_verified:true});
 }catch{return result('provider_error');}
}
