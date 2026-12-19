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
