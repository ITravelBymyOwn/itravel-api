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
export async function verifiedGmail(env=process.env,fetcher=fetch){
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
  return result('verified',{account_verified:true,alias_verified:true,scope_verified:true,access_token:t.access_token});
 }catch{return result('provider_error');}
}

// The verification endpoint never exposes the token.
export async function checkGmail(env=process.env,fetcher=fetch){
 const {access_token, ...safe}=await verifiedGmail(env,fetcher);
 return safe;
}
const pilotPath='/outreach_astra_gmail_pilot?pilot_id=eq.internal-v1';
export function internalPilotMessage(){
 return Buffer.from([
  'From: ITBMO Affiliates <'+GMAIL_ALIAS+'>',
  'To: '+GMAIL_ACCOUNT,
  'Reply-To: '+GMAIL_ALIAS,
  'Subject: VELYRA - prueba interna de conexion Gmail',
  'MIME-Version: 1.0',
  'Content-Type: text/plain; charset=UTF-8',
  'Content-Transfer-Encoding: 8bit',
  '',
  'Prueba interna exclusiva de Preview. No es una comunicacion comercial.',
  'Si recibiste este mensaje, verifica el remitente y destino. No se ha contactado a ningun prospecto.'
 ].join('\r\n'),'utf8').toString('base64url');
}
export async function gmailInternalPilot(actor,action,{db,env=process.env,fetcher=fetch}){
 const base={recipient:GMAIL_ACCOUNT,from:GMAIL_ALIAS,external_send_enabled:false};
 if(!astraPreview(env)||!['status','send','verify_receipt'].includes(action))return {...base,status:'unavailable'};
 const existing=await db(pilotPath+'&select=state,created_at,finished_at'+(action==='verify_receipt'?',provider_message_id':'')+'&limit=1');
 if(!Array.isArray(existing))return {...base,status:'storage_unavailable'};
 if(action==='verify_receipt'){
  const row=existing[0];
  if(row?.state!=='accepted'||typeof row.provider_message_id!=='string'||! /^[a-zA-Z0-9_-]{1,128}$/.test(row.provider_message_id))return {...base,status:'receipt_not_available'};
  const connection=await verifiedGmail(env,fetcher);
  if(connection.status!=='verified')return {...base,status:connection.status};
  try{
   const query=new URLSearchParams({format:'metadata'});
   for(const name of ['From','To','Reply-To','Subject'])query.append('metadataHeaders',name);
   const response=await fetcher(BASE+'/messages/'+encodeURIComponent(row.provider_message_id)+'?'+query,{method:'GET',headers:{Authorization:'Bearer '+connection.access_token},redirect:'error',signal:AbortSignal.timeout(10000)});
   if(!response.ok)return {...base,status:'receipt_not_available'};
   const data=await response.json();
   const header=name=>{const hs=data?.payload?.headers;if(!Array.isArray(hs))return null;const values=hs.filter(x=>x?.name?.toLowerCase()===name.toLowerCase());return values.length===1&&typeof values[0].value==='string'?values[0].value.trim():null;};
   const address=(value,expected)=>typeof value==='string'&&(value.toLowerCase()===expected||value.toLowerCase()==='itbmo affiliates <'+expected+'>');
   if(data?.id!==row.provider_message_id||!address(header('From'),GMAIL_ALIAS)||!address(header('To'),GMAIL_ACCOUNT)||!address(header('Reply-To'),GMAIL_ALIAS)||header('Subject')!=='VELYRA - prueba interna de conexion Gmail')return {...base,status:'receipt_headers_unverified'};
   return {...base,status:Array.isArray(data.labelIds)&&data.labelIds.includes('INBOX')?'receipt_verified':'receipt_headers_verified'};
  }catch{return {...base,status:'receipt_not_available'};}
 }
 if(existing.length)return {...base,status:existing[0].state,created_at:existing[0].created_at,finished_at:existing[0].finished_at};
 if(action==='status')return {...base,status:'not_attempted'};
 const connection=await verifiedGmail(env,fetcher);
 if(connection.status!=='verified')return {...base,status:connection.status};
 // Atomic, single claim. A lost response cannot trigger a second provider write.
 const claimed=await db('/rpc/itbmo_astra_gmail_pilot_claim',{method:'POST',body:JSON.stringify({p_actor:actor})});
 if(claimed!==true)return {...base,status:'already_attempted'};
 let state='uncertain',id=null;
 try{
  const response=await fetcher(BASE+'/messages/send',{method:'POST',
    headers:{Authorization:'Bearer '+connection.access_token,'Content-Type':'application/json'},
    body:JSON.stringify({raw:internalPilotMessage()}),redirect:'error',signal:AbortSignal.timeout(10000)});
  if(response.ok){
   const data=await response.json();
   if(typeof data.id==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(data.id)){state='accepted';id=data.id;}
  }
 }catch{}
 try{
  const rows=await db(pilotPath+'&state=eq.reserved',{method:'PATCH',headers:{Prefer:'return=representation'},
    body:JSON.stringify({state,provider_message_id:id,finished_at:new Date().toISOString()})});
  if(!Array.isArray(rows)||rows.length!==1)return {...base,status:'uncertain'};
 }catch{return {...base,status:'uncertain'};}
 return {...base,status:state};
}
