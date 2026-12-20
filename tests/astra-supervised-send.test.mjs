import test from 'node:test';
import assert from 'node:assert/strict';
import {commercialMime,supervisedSend,supervisedSendInput} from '../api/_lib/astra-supervised-send.mjs';
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'preview/astra',ITBMO_ASTRA_ENABLED:'1',SUPABASE_URL:'https://gpfoqnnznncqisunmrlc.supabase.co',PAYPAL_ENV:'sandbox',ITBMO_PREVIEW_PAYMENT_BYPASS:'false',ASTRA_GMAIL_SUPERVISED_SEND_ENABLED:'true'};
const key={plan_id:'01234567-1234-1234-1234-0123456789ab',index:0,locale:'es',version:1,confirmed:true};
const d=supervisedSendInput(key,'astra_supervised_send');
const claim={status:'ok',state:'claimed',id:'qa-id',recipient:'qa@example.com',subject:'Propuesta de colaboración',body:'Este mensaje es una prueba ficticia.'};
const conn={status:'verified',account:'itravelbymyown@gmail.com',alias:'affiliates@itravelbymyown.com',account_verified:true,alias_verified:true,scope_verified:true,access_token:'mock-token'};
test('real transport blocked by default and on production',async()=>{
 const never=()=>{throw Error('unexpected call')};
 for(const e of [{...env,ASTRA_GMAIL_SUPERVISED_SEND_ENABLED:'false'},{...env,VERCEL_ENV:'production'}])assert.equal((await supervisedSend('actor',d,{db:never,fetcher:never,env:e})).state,'disabled');
 assert.throws(()=>supervisedSendInput({...key,confirmed:false},'astra_supervised_send'));
});
test('MIME uses exact recipient and alias, localized UTF-8 body and no header injection',()=>{
 const mime=Buffer.from(commercialMime(claim),'base64url').toString();
 assert.match(mime,/To: qa@example.com\r\nReply-To: affiliates@itravelbymyown.com/);
 assert.match(mime,/Subject: =\?UTF-8\?B\?/);
 assert.equal(Buffer.from(mime.split('\r\n\r\n')[1].replaceAll('\r\n',''),'base64').toString(),claim.body);
 assert.throws(()=>commercialMime({...claim,subject:'test\r\nBcc: other@example.com'}));
});
test('only one exact claimed send; provider failure stays uncertain, no leaked ID',async()=>{
 for(const good of [true,false]){
 let calls=0,writes=0;
 const db=async(path,options)=>{if(path.includes('campaign_plans'))return [{market:'CR'}];if(path.includes('/rpc/'))return claim;writes++;return [{}];};
 const result=await supervisedSend('actor',d,{db,env,connection:async()=>conn,fetcher:async(url,options)=>{calls++;assert.match(url,/messages\/send$/);assert.equal(options.method,'POST');return {ok:good,json:async()=>({id:'provider-123'})};}});
 assert.equal(result.state,good?'accepted':'uncertain');assert.equal(calls,1);assert.equal(writes,1);assert.equal(JSON.stringify(result).includes('provider-123'),false);
 }
});
test('existing claim or excluded recipient never reaches Gmail',async()=>{
 for(const state of ['uncertain','prior_dispatch','recipient_blocked','permission_required']){
  const result=await supervisedSend('actor',d,{env,connection:async()=>conn,db:async path=>path.includes('campaign_plans')?[{market:'CR'}]:{status:'ok',state},fetcher:()=>{throw Error('no send')}});
  assert.equal(result.state,state);
 }
});
