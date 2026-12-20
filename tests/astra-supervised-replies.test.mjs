import test from 'node:test';
import assert from 'node:assert/strict';
import {directReplies,supervisedReplies,analyzeSupervisedReply} from '../api/_lib/astra-supervised-replies.mjs';
const time=Date.parse('2026-12-20T10:00:00Z'),dispatch={provider_id:'outbound',recipient:'qa@example.com',created_at:new Date(time-1000).toISOString()};
const h=(from,to,id,parent=null)=>[{name:'From',value:from},{name:'To',value:to},{name:'Message-ID',value:id},...(parent?[{name:'In-Reply-To',value:parent}]:[{name:'Reply-To',value:'affiliates@itravelbymyown.com'}])];
const sent={id:'outbound',threadId:'thread1',internalDate:String(time),labelIds:['SENT'],payload:{headers:h('ITBMO Affiliates <affiliates@itravelbymyown.com>','qa@example.com','<outbound@itravelbymyown.com>')}};
const reply={id:'reply-id',threadId:'thread1',internalDate:String(time+1000),labelIds:['INBOX'],payload:{headers:h('qa@example.com','affiliates@itravelbymyown.com','<reply@example.com>','<outbound@itravelbymyown.com>'),mimeType:'text/plain',body:{data:Buffer.from('Gracias por la propuesta.').toString('base64url')}}};
test('reads only matched direct reply body, not unrelated thread entries',async()=>{
 const paths=[];
 const rows=await directReplies(dispatch,{get:async url=>{paths.push(url);if(url.includes('/messages/outbound'))return sent;if(url.includes('/threads/thread1'))return {id:'thread1',messages:[sent,reply,{...reply,id:'other',payload:{headers:h('other@example.com','affiliates@itravelbymyown.com','<other@example.com>','<outbound@itravelbymyown.com>')}}]};if(url.includes('/messages/reply-id'))return reply;throw Error('unexpected read');}});
 assert.equal(rows.length,1);assert.equal(rows[0].body,'Gracias por la propuesta.');assert.equal(paths.length,3);assert.equal(paths.some(x=>x.includes('/messages/other')),false);
});
test('wrong parent or disabled gate never reads reply body',async()=>{
 await assert.rejects(()=>directReplies(dispatch,{get:async()=>({...sent,labelIds:['INBOX']})}));
 const r=await supervisedReplies({sync:true},{env:{},db:()=>{throw Error('no access')}});
 assert.equal(r.state,'disabled');
});

test('reply analysis requires gate and one durable claim; validated advice only',async()=>{
 const d={reply_id:'a',plan:'b',index:0,locale:'es',version:1},env={ASTRA_GMAIL_SUPERVISED_SEND_ENABLED:'true',VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'preview/astra',ITBMO_ASTRA_ENABLED:'1',SUPABASE_URL:'https://gpfoqnnznncqisunmrlc.supabase.co',PAYPAL_ENV:'sandbox',ITBMO_PREVIEW_PAYMENT_BYPASS:'false'};
 let calls=0;
 const res=await analyzeSupervisedReply('actor',d,{env:{},db:()=>{throw Error('no access')},ai:()=>{throw Error('no ai')}});
 assert.equal(res.state,'disabled');
 let claimed=false;
 const db=async(path,opts)=>{if(path.includes('/rpc/')){if(claimed)return {status:'already_claimed'};claimed=true;return {status:'claimed',body:'Gracias'};}const row=JSON.parse(opts.body);assert.equal(row.analysis.requires_review,true);return [row];};
 const ai=async()=>{calls++;return {status:'ok',suggestion:{intent:'interested',summary:'Interés',next_step:'Revisar',objections:[]}}};
 const first=await analyzeSupervisedReply('actor',d,{env,db,ai});
 assert.equal(first.state,'complete');
 assert.equal((await analyzeSupervisedReply('actor',d,{env,db,ai})).status,'already_claimed');assert.equal(calls,1);
});
