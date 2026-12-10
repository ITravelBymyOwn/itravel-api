import {test} from 'node:test';
import assert from 'node:assert/strict';
import {smtpConfig, sendItineraryMail, itineraryTransport} from '../api/_lib/itinerary-mail.js';
const fixtures = ['itinerary.pdf','itinerary.xlsx','receipt.pdf'].map(name=>({name,content:Buffer.from(name).toString('base64')}));
const payload={to:[{email:'qa@example.test'}],subject:'Seu itinerário ITBMO',htmlContent:'<div lang="pt-BR">Sua viagem está pronta</div>',attachment:fixtures};
const env={BREVO_ITINERARY_TRANSPORT:'smtp',BREVO_ITINERARY_SMTP_USER:'test-user',BREVO_ITINERARY_SMTP_KEY:'test-password'};
test('API stays the default and untouched',async()=>{
  let calls=0;
  const result=await sendItineraryMail(payload,'sender@example.test',async(p,s)=>{calls++;assert.equal(p,payload);assert.equal(s,'sender@example.test');return {messageId:'api'}},{env:{}});
  assert.equal(calls,1);assert.equal(result.messageId,'api');
  assert.throws(()=>itineraryTransport({BREVO_ITINERARY_TRANSPORT:'invalid'}),{code:'EMAIL_NOT_CONFIGURED'});
});
test('SMTP requires dedicated credentials, validated TLS and all three files',async()=>{
  assert.throws(()=>smtpConfig({}),{code:'EMAIL_NOT_CONFIGURED'});
  let closed=false,apiCalls=0,sent=0;
  const response=await sendItineraryMail(payload,'sender@example.test',()=>{apiCalls++},{env,createTransport:config=>{
    assert.equal(config.host,'smtp-relay.brevo.com');assert.equal(config.port,587);
    assert.equal(config.requireTLS,true);assert.equal(config.tls.rejectUnauthorized,true);
    assert.equal(config.disableUrlAccess,true);assert.equal(config.disableFileAccess,true);
    return {sendMail:async m=>{sent++;assert.equal(m.subject,payload.subject);assert.equal(m.html,payload.htmlContent);assert.deepEqual(m.attachments.map(x=>x.filename),fixtures.map(x=>x.name));assert.deepEqual(m.attachments.map(x=>x.content.toString()),fixtures.map(x=>x.name));assert.equal(m.attachments[1].contentType,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');return {accepted:['qa@example.test'],rejected:[],messageId:'smtp'}},close:()=>{closed=true}};
  }});
  assert.equal(response.messageId,'smtp');assert.equal(sent,1);assert.equal(apiCalls,0);assert.equal(closed,true);
});
test('SMTP failures do not silently retry through API',async()=>{
  let apiCalls=0;
  await assert.rejects(sendItineraryMail(payload,'sender@example.test',()=>{apiCalls++},{env,createTransport:()=>({sendMail:async()=>({accepted:[],rejected:['qa@example.test']})})}),{code:'EMAIL_PROVIDER_FAILED'});
  assert.equal(apiCalls,0);
});
