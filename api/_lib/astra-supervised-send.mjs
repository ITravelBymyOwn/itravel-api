import {astraPreview,eligibleMarket} from './astra-policy.mjs';
import {verifiedGmail,GMAIL_ALIAS,GMAIL_ACCOUNT} from './astra-gmail-connection.mjs';
import {permissionInput} from './astra-contact-permission.mjs';
const BASE='https://gmail.googleapis.com/gmail/v1/users/me';
const idRx=/^[a-zA-Z0-9_-]{1,128}$/;
const address=/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/i;
export const supervisedSendEnabled=env=>astraPreview(env)&&env.ASTRA_GMAIL_SUPERVISED_SEND_ENABLED==='true';
export function supervisedSendInput(body,action){
 const d=permissionInput(body,'astra_permission_read');
 const op=action==='astra_supervised_send'?'claim':action==='astra_supervised_status'?'status':null;
 if(!op||op==='claim'&&body.confirmed!==true)throw Error('invalid');
 return {...d,op};
}
export function commercialMime({id,recipient,subject,body}){
 if(!idRx.test(id)||typeof recipient!=='string'||recipient.length>254||!address.test(recipient)||recipient.includes('..')||[GMAIL_ALIAS,GMAIL_ACCOUNT].includes(recipient.toLowerCase())||
 typeof subject!=='string'||subject.length<3||subject.length>160||/[\u0000-\u001f\u007f]/.test(subject)||typeof body!=='string'||body.length<20||body.length>2000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(body))throw Error('invalid_message');
 // RFC 2047 encoded words, split on UTF-8 codepoint boundaries.
 const words=[];let chunk='';
 for(const ch of subject){if(Buffer.byteLength(chunk+ch)>39){words.push(chunk);chunk='';}chunk+=ch;}if(chunk)words.push(chunk);
 const encodedSubject=words.map(w=>'=?UTF-8?B?'+Buffer.from(w).toString('base64')+'?=').join('\r\n ');
 return Buffer.from(['From: ITBMO Affiliates <'+GMAIL_ALIAS+'>','To: '+recipient,'Reply-To: '+GMAIL_ALIAS,'Subject: '+encodedSubject,
 'Message-ID: <'+id+'@itravelbymyown.com>','MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',
 Buffer.from(body.replace(/\r?\n/g,'\r\n')).toString('base64').match(/.{1,76}/g).join('\r\n')].join('\r\n')).toString('base64url');
}
export async function supervisedSend(actor,d,{db,env=process.env,fetcher=fetch,connection=verifiedGmail}){
 if(!supervisedSendEnabled(env))return {status:'ok',state:'disabled',enabled:false};
 const plans=await db('/outreach_astra_campaign_plans?id=eq.'+d.plan+'&select=market&limit=1');
 if(!Array.isArray(plans)||plans.length!==1)return {status:'missing'};
 const market=plans[0].market;if(!eligibleMarket(market)||market==='UA')return {status:'market_blocked'};
 const rpc=action=>db('/rpc/itbmo_astra_supervised_dispatch',{method:'POST',body:JSON.stringify({p_actor:actor,p_action:action,p_plan:d.plan,p_index:d.index,p_locale:d.locale,p_version:d.version,p_market:market,p_confirm:action==='claim'})});
 if(d.op==='status'){const result=await rpc('status');return {status:result?.status||'storage',state:result?.state,enabled:true};}
 const conn=await connection(env,fetcher);
 if(conn.status!=='verified'||conn.account!==GMAIL_ACCOUNT||conn.alias!==GMAIL_ALIAS||conn.account_verified!==true||conn.alias_verified!==true||conn.scope_verified!==true||typeof conn.access_token!=='string')return {status:'ok',state:'connection_unverified',enabled:true};
 const claim=await rpc('claim');
 if(claim?.status!=='ok'||claim.state!=='claimed')return {status:claim?.status||'storage',state:claim?.state,enabled:true};
 // After the atomic claim, every failure is uncertain and no automatic repeat is permitted.
 let state='uncertain',provider=null;
 try{
  const raw=commercialMime(claim);
  const response=await fetcher(BASE+'/messages/send',{method:'POST',headers:{Authorization:'Bearer '+conn.access_token,'Content-Type':'application/json'},body:JSON.stringify({raw}),redirect:'error',signal:AbortSignal.timeout(10000)});
  if(response.ok){const result=await response.json();if(idRx.test(result?.id||'')){state='accepted';provider=result.id;}}
 }catch{}
 try{
  const saved=await db('/outreach_astra_dispatch_results',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({dispatch_id:claim.id,state,provider_id:provider})});
  if(!Array.isArray(saved)||saved.length!==1)state='uncertain';
 }catch{state='uncertain';}
 return {status:'ok',state,enabled:true};
}
