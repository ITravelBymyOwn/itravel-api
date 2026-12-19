import test from 'node:test';import assert from 'node:assert/strict';
import {matchGmailMetadata,extractGmailReply,readGmailReplies} from '../api/_lib/astra-gmail-read.mjs';
const c={account:'hub@example.invalid',recipient:'affiliates@example.invalid',label:'Label_123',start:100};
const d={id:'dispatch-1',state:'sent_authorized',message_id:'<outbound@example.invalid>',recipient:'partner@example.invalid',reply_to:c.recipient,sent_at:101000};
const headers=[{name:'To',value:c.recipient},{name:'From',value:'Partner <partner@example.invalid>'},{name:'Message-ID',value:'<reply@example.invalid>'},{name:'In-Reply-To',value:d.message_id}];
const m={id:'msg-1',threadId:'thread-1',internalDate:'102000',labelIds:[c.label,'INBOX'],payload:{headers,mimeType:'text/plain',body:{data:Buffer.from('Gracias, nos interesa.').toString('base64url')}}};
const h=(name,value)=>({...m,payload:{...m.payload,headers:headers.map(x=>x.name===name?{...x,value}:x)}});
test('requires exact mailbox alias, label, authorized dispatch and sender',()=>{
 assert.equal(matchGmailMetadata(m,c,[d]).dispatch_id,d.id);
 for(const x of [h('To','admin@example.invalid'),h('To',c.recipient+', admin@example.invalid'),h('From','other@example.invalid'),h('In-Reply-To','<unknown@example.invalid>'),{...m,labelIds:['INBOX']},{...m,labelIds:[c.label,'SPAM']},{...m,internalDate:'99000'}])assert.equal(matchGmailMetadata(x,c,[d]),null);
 assert.equal(matchGmailMetadata(m,c,[{...d,state:'approved_draft'}]),null);
 assert.equal(matchGmailMetadata(m,c,[d,d]),null);
});
test('rejects changed headers, HTML, attachments, ambiguous multipart or oversized bodies',()=>{
 const e=matchGmailMetadata(m,c,[d]); assert.equal(extractGmailReply(m,c,[d],e).body,'Gracias, nos interesa.');
 for(const p of [{...m.payload,mimeType:'text/html'},{...m.payload,filename:'file.txt'},{...m.payload,body:{attachmentId:'attach',data:m.payload.body.data}},{...m.payload,body:{data:Buffer.from('x'.repeat(1201)).toString('base64url')}},{...m.payload,mimeType:'multipart/mixed',parts:[m.payload,m.payload]}])assert.equal(extractGmailReply({...m,payload:p},c,[d],e),null);
 assert.equal(extractGmailReply(h('Message-ID','<new@example.invalid>'),c,[d],e),null);
});
test('wrong account fails before listing; no dispatches means no list',async()=>{
 let n=0;await assert.rejects(readGmailReplies(c,[d],{get:async()=>{n++;return {emailAddress:'personal@example.invalid'}}}),/wrong_mailbox/);assert.equal(n,1);
 n=0;assert.deepEqual(await readGmailReplies(c,[],{get:async()=>{n++;return {emailAddress:c.account}}}),{rows:[],next_page:null,scanned:0});assert.equal(n,1);
});
test('metadata first, no full request for unrelated or duplicate message; no writes',async()=>{
 const calls=[];const result=await readGmailReplies(c,[d],{get:async url=>{
  calls.push(url);if(url.endsWith('/profile'))return {emailAddress:c.account};
  if(url.includes('/messages?')){const u=new URL(url);assert.equal(u.searchParams.get('labelIds'),c.label);assert.match(u.searchParams.get('q'),/to:affiliates@example.invalid/);return {messages:[{id:'msg-1'},{id:'msg-2'},{id:'msg-3'},{id:'msg-1'}]};}
  if(url.includes('/msg-2?'))return {...h('To','admin@example.invalid'),id:'msg-2'};
  return m;
 },seen:new Set(['msg-3'])});
 assert.equal(result.rows.length,1);assert.equal(calls.filter(u=>u.includes('format=full')).length,1);assert.equal(calls.length,5);assert.ok(calls.every(x=>x.startsWith('https://gmail.googleapis.com/')));
});
