import {supervisedSendEnabled} from './astra-supervised-send.mjs';
import {permissionInput} from './astra-contact-permission.mjs';
import {verifiedGmail,GMAIL_ACCOUNT,GMAIL_ALIAS} from './astra-gmail-connection.mjs';
import {plainPart} from './astra-gmail-read.mjs';
const ROOT='https://gmail.googleapis.com/gmail/v1/users/me';
const idRx=/^[a-zA-Z0-9_-]{1,128}$/;
const midRx=/^<[^<>\s]{3,250}>$/;
const header=(m,n)=>{const a=(m?.payload?.headers||[]).filter(h=>h?.name?.toLowerCase()===n);return a.length===1&&typeof a[0].value==='string'?a[0].value.trim():null;};
function address(s){
 if(typeof s!=='string'||/[\r\n,;]/.test(s))return null;
 const m=s.match(/^(?:[^<>]*<([^<>]+)>|([^<>]+))$/);return (m?.[1]||m?.[2]||'').trim().toLowerCase();
}
const headers=['From','To','Reply-To','Message-ID','In-Reply-To'];
function metadata(){const p=new URLSearchParams({format:'metadata'});for(const h of headers)p.append('metadataHeaders',h);return '?'+p;}
export function supervisedReplyInput(body,action){
 const data=permissionInput(body,'astra_permission_read');
 if(!['astra_supervised_replies','astra_supervised_sync'].includes(action))throw Error('invalid');
 return {...data,sync:action==='astra_supervised_sync'};
}
// No mailbox-wide queries: load exact accepted provider message, verify headers, read
// that thread's metadata, then fetch bodies only for direct, unambiguous matched replies.
export async function directReplies(dispatch,{get,seen=new Set()}){
 if(!idRx.test(dispatch.provider_id||''))throw Error('invalid_dispatch');
 const parent=await get(ROOT+'/messages/'+dispatch.provider_id+metadata());
 const parentMid=header(parent,'message-id'),sent=Number(parent?.internalDate),claimed=Date.parse(dispatch.created_at);
 if(parent?.id!==dispatch.provider_id||!idRx.test(parent?.threadId||'')||!midRx.test(parentMid||'')||address(header(parent,'from'))!==GMAIL_ALIAS||address(header(parent,'to'))!==dispatch.recipient||address(header(parent,'reply-to'))!==GMAIL_ALIAS||
 !Number.isSafeInteger(sent)||!Number.isFinite(claimed)||sent<claimed-60000||!parent.labelIds?.includes('SENT'))throw Error('parent_unverified');
 const thread=await get(ROOT+'/threads/'+parent.threadId+metadata());
 if(thread?.id!==parent.threadId||!Array.isArray(thread.messages)||thread.messages.length>50)throw Error('thread_review');
 const matches=m=>m?.threadId===parent.threadId&&idRx.test(m.id||'')&&m.id!==parent.id&&Array.isArray(m.labelIds)&&!m.labelIds.some(x=>['SENT','SPAM','TRASH','DRAFT'].includes(x))&&address(header(m,'from'))===dispatch.recipient&&address(header(m,'to'))===GMAIL_ALIAS&&header(m,'in-reply-to')===parentMid&&midRx.test(header(m,'message-id')||'')&&header(m,'message-id')!==parentMid&&Number.isSafeInteger(Number(m.internalDate))&&Number(m.internalDate)>=sent;
 const rows=[];
 for(const m of thread.messages){
  if(!matches(m)||seen.has(m.id)||rows.some(r=>r.message_id===header(m,'message-id')))continue;
  const full=await get(ROOT+'/messages/'+m.id+'?format=full');
  if(full?.id!==m.id||!matches(full)||header(full,'message-id')!==header(m,'message-id')||full.internalDate!==m.internalDate)continue;
  const body=plainPart(full.payload);
  if(body)rows.push({provider_id:m.id,message_id:header(m,'message-id'),received_at:new Date(Number(m.internalDate)).toISOString(),body});
 }
 return rows;
}
export async function supervisedReplies(d,{db,env=process.env,fetcher=fetch,connection=verifiedGmail}){
 if(!supervisedSendEnabled(env))return {status:'ok',state:'disabled',rows:[]};
 const records=await db('/outreach_astra_supervised_dispatch?plan_id=eq.'+d.plan+'&candidate_index=eq.'+d.index+'&locale=eq.'+d.locale+'&version=eq.'+d.version+'&select=id,recipient,created_at&limit=1');
 if(!Array.isArray(records)||records.length!==1)return {status:'ok',state:'no_dispatch',rows:[]};
 const dispatch=records[0],results=await db('/outreach_astra_dispatch_results?dispatch_id=eq.'+dispatch.id+'&select=state,provider_id&limit=1');
 if(!Array.isArray(results)||results[0]?.state!=='accepted')return {status:'ok',state:'no_dispatch',rows:[]};
 const path='/outreach_astra_supervised_replies?dispatch_id=eq.'+dispatch.id+'&select=provider_id,received_at,body&order=received_at.asc&limit=51';
 let stored=await db(path);
 if(!Array.isArray(stored)||stored.length>50)return {status:'ok',state:'review_required',rows:[]};
 if(d.sync){
  const conn=await connection(env,fetcher);
  if(conn.status!=='verified'||conn.account!==GMAIL_ACCOUNT||conn.alias!==GMAIL_ALIAS||conn.account_verified!==true||conn.alias_verified!==true||conn.scope_verified!==true||typeof conn.access_token!=='string')return {status:'ok',state:'connection_unverified',rows:[]};
  try{
   const get=async url=>{const r=await fetcher(url,{method:'GET',headers:{Authorization:'Bearer '+conn.access_token},redirect:'error',signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('provider');return r.json();};
   const replies=await directReplies({...dispatch,provider_id:results[0].provider_id},{get,seen:new Set(stored.map(x=>x.provider_id))});
   if(replies.length)await db('/outreach_astra_supervised_replies?on_conflict=provider_id',{method:'POST',headers:{Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify(replies.map(r=>({...r,dispatch_id:dispatch.id})))});
   stored=await db(path);
   if(!Array.isArray(stored)||stored.length>50)throw Error('storage');
  }catch{return {status:'ok',state:'review_required',rows:[]};}
 }
 return {status:'ok',state:'ready',rows:stored.map(({received_at,body})=>({received_at,body}))};
}
