import test from 'node:test';import assert from 'node:assert/strict';
import {checkGmail,gmailConfiguration,GMAIL_ACCOUNT,GMAIL_ALIAS} from '../api/_lib/astra-gmail-connection.mjs';
const e={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'preview/astra',ITBMO_ASTRA_ENABLED:'1',SUPABASE_URL:'https://gpfoqnnznncqisunmrlc.supabase.co',PAYPAL_ENV:'sandbox',ITBMO_PREVIEW_PAYMENT_BYPASS:'false',ASTRA_GMAIL_CLIENT_ID:'dummy-client',ASTRA_GMAIL_CLIENT_SECRET:'dummy-secret',ASTRA_GMAIL_REFRESH_TOKEN:'dummy-refresh'};
const scope='https://www.googleapis.com/auth/gmail.modify';
const reply=x=>({ok:true,json:async()=>x});
test('not configured or not isolated preview never calls Google',async()=>{
 for (const x of [{...e,VERCEL_ENV:'production'},{...e,ASTRA_GMAIL_REFRESH_TOKEN:''},{...e,VERCEL_GIT_COMMIT_REF:'main'}])assert.equal((await checkGmail(x,()=>{throw Error('never')})).status,'not_configured');
 assert.equal(gmailConfiguration(e).delivery_enabled,false);
});
test('verifies profile and send-as without reading messages and returns no secrets',async()=>{
 const calls=[];const r=await checkGmail(e,async(url,o)=>{calls.push([url,o.method]);if(url.endsWith('/token'))return reply({scope,access_token:'dummy-access-token'});if(url.endsWith('/profile'))return reply({emailAddress:GMAIL_ACCOUNT,messagesTotal:999});return reply({sendAs:[{sendAsEmail:GMAIL_ALIAS,verificationStatus:'accepted'}]});});
 assert.equal(r.status,'verified');assert.equal(r.delivery_enabled,false);assert.equal(calls.length,3);assert.ok(!JSON.stringify(r).includes('dummy'));assert.ok(!JSON.stringify(r).includes('999'));assert.ok(calls.every(([u])=>!u.includes('/messages')));
});
test('rejects other account before listing aliases; rejects unknown or excessive scope',async()=>{
 let n=0;const r=await checkGmail(e,async()=>++n===1?reply({scope,access_token:'dummy-access-token'}):reply({emailAddress:'someone@example.invalid'}));assert.equal(r.status,'wrong_account');assert.equal(n,2);
 for (const s of ['',scope+' https://mail.google.com/','https://www.googleapis.com/auth/gmail.readonly'])assert.equal((await checkGmail(e,async()=>reply({scope:s,access_token:'dummy-access-token'}))).status,'scope_unverified');
});
test('unverified alias or revoked grant cannot enable delivery',async()=>{
 let n=0;const r=await checkGmail(e,async()=>++n===1?reply({scope,access_token:'dummy-access-token'}):n===2?reply({emailAddress:GMAIL_ACCOUNT}):reply({sendAs:[{sendAsEmail:GMAIL_ALIAS,verificationStatus:'pending'}]}));assert.equal(r.status,'alias_unverified');assert.equal(r.delivery_enabled,false);assert.equal((await checkGmail(e,async()=>({ok:false,status:400}))).status,'authorization_required');
});

import {gmailInternalPilot,internalPilotMessage} from '../api/_lib/astra-gmail-connection.mjs';
const pilotFixtures=()=>{let saved=null;const calls=[];
 const db=async(path,options)=>{if(!options)return saved?[saved]:[];
  if(path.includes('/rpc/')){if(saved)return false;saved={state:'reserved'};return true;}
  if(path.includes('state=eq.reserved')){const change=JSON.parse(options.body);if(saved?.state!=='reserved')return [];saved={...saved,...change};return [saved];}
  throw Error('unexpected db');
 };
 const fetcher=async(url,opt)=>{calls.push(url);
  if(url.endsWith('/token'))return reply({scope,access_token:'dummy-access-token'});
  if(url.endsWith('/profile'))return reply({emailAddress:GMAIL_ACCOUNT});
  if(url.endsWith('/settings/sendAs'))return reply({sendAs:[{sendAsEmail:GMAIL_ALIAS,verificationStatus:'accepted'}]});
  if(url.endsWith('/messages/send')){assert.equal(opt.method,'POST');assert.equal(JSON.parse(opt.body).raw,internalPilotMessage());return reply({id:'qa_message_1'});}
  throw Error('unexpected provider');
 };
 return {db,fetcher,calls};};
test('only fixed internal receiving mailbox and verified alias; no arbitrary addresses or cc/bcc',()=>{
 const raw=Buffer.from(internalPilotMessage(),'base64url').toString('utf8');assert.match(raw,/^From: ITBMO Affiliates <affiliates@itravelbymyown\.com>\r\nTo: itravelbymyown@gmail\.com\r\n/);assert.doesNotMatch(raw,/\r\n(?:Cc|Bcc):/i);
});
test('internal pilot sends only once, status and public result omit token and provider ID',async()=>{
 const f=pilotFixtures(),opts={...f,env:e};
 assert.equal((await gmailInternalPilot('admin','status',opts)).status,'not_attempted');
 assert.equal(f.calls.length,0);
 const results=await Promise.all([gmailInternalPilot('admin','send',opts),gmailInternalPilot('admin','send',opts)]);
 assert.equal(results.filter(r=>r.status==='accepted').length,1);assert.equal(f.calls.filter(x=>x.endsWith('/messages/send')).length,1);
 const result=await gmailInternalPilot('admin','send',opts);assert.equal(result.status,'accepted');assert.equal(result.external_send_enabled,false);assert.ok(!JSON.stringify(result).includes('qa_message_1'));assert.ok(!JSON.stringify(result).includes('dummy'));
});
test('lost provider response prevents retry and production never touches storage or Google',async()=>{
 const f=pilotFixtures();
 const fetcher=async(url,opt)=>{if(url.endsWith('/messages/send')){f.calls.push(url);throw Error('network');}return f.fetcher(url,opt);};
 const opts={db:f.db,fetcher,env:e};
 assert.equal((await gmailInternalPilot('admin','send',opts)).status,'uncertain');
 assert.equal((await gmailInternalPilot('admin','send',opts)).status,'uncertain');
 assert.equal(f.calls.filter(x=>x.endsWith('/messages/send')).length,1);
 assert.equal((await gmailInternalPilot('admin','send',{env:{...e,VERCEL_ENV:'production'},db:()=>assert.fail(),fetcher:()=>assert.fail()})).status,'unavailable');
});
test('missing or unverified OAuth never makes a claim or sends',async()=>{
 const f=pilotFixtures();
 const result=await gmailInternalPilot('admin','send',{db:f.db,env:{...e,ASTRA_GMAIL_REFRESH_TOKEN:''},fetcher:()=>assert.fail()});
 assert.equal(result.status,'not_configured');assert.equal((await gmailInternalPilot('admin','status',{db:f.db,env:e,fetcher:()=>assert.fail()})).status,'not_attempted');
});

test('receipt check only reads metadata for the reserved accepted test message; no body or other mailbox search',async()=>{
 const f=pilotFixtures();const opts={...f,env:e};
 await gmailInternalPilot('admin','send',opts);
 const fetcher=async(url,o)=>{
  if(!url.includes('/messages/qa_message_1?'))return f.fetcher(url,o);
  const u=new URL(url);assert.equal(o.method,'GET');assert.equal(u.searchParams.get('format'),'metadata');
  assert.deepEqual(u.searchParams.getAll('metadataHeaders'),['From','To','Reply-To','Subject']);
  return reply({id:'qa_message_1',labelIds:['INBOX','SENT'],payload:{headers:[
   {name:'From',value:'ITBMO Affiliates <'+GMAIL_ALIAS+'>'},{name:'To',value:GMAIL_ACCOUNT},{name:'Reply-To',value:GMAIL_ALIAS},{name:'Subject',value:'VELYRA - prueba interna de conexion Gmail'}]}});
 };
 const r=await gmailInternalPilot('admin','verify_receipt',{db:f.db,fetcher,env:e});assert.equal(r.status,'receipt_verified');assert.equal(r.external_send_enabled,false);assert.ok(!JSON.stringify(r).includes('qa_message_1'));
 const noInbox=async(url,o)=>url.includes('/messages/qa_message_1?')?reply({...await (await fetcher(url,o)).json(),labelIds:['SENT']}):fetcher(url,o);
 assert.equal((await gmailInternalPilot('admin','verify_receipt',{db:f.db,fetcher:noInbox,env:e})).status,'receipt_headers_verified');
 const wrong=async(url,o)=>url.includes('/messages/qa_message_1?')?reply({id:'other',labelIds:['INBOX']}):fetcher(url,o);
 assert.equal((await gmailInternalPilot('admin','verify_receipt',{db:f.db,fetcher:wrong,env:e})).status,'receipt_headers_unverified');
});
test('receipt verification before a pilot makes no Google calls',async()=>{
 const f=pilotFixtures();assert.equal((await gmailInternalPilot('admin','verify_receipt',{db:f.db,fetcher:()=>assert.fail(),env:e})).status,'receipt_not_available');
});
