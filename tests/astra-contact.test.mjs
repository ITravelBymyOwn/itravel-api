import test from 'node:test';
import assert from 'node:assert/strict';
import {parseContact,contactHost} from '../api/_lib/astra-contact-rules.mjs';
import {contactInput,astraContacts} from '../api/_lib/astra-contact-store.mjs';
const plan='12345678-1234-1234-1234-123456789012';
const candidate={channel:'blog',source_url:'https://travel.example.org/'};
const research=async()=>({status:'ok',current:true,queries:[{state:'complete'}],candidates:[candidate,{channel:'youtube',source_url:'https://youtube.com/@travel'}]});
const output=(text,urls)=>({status:'completed',output:[{type:'web_search_call',status:'completed'},{type:'message',role:'assistant',content:[{type:'output_text',text,annotations:urls.map(url=>({type:'url_citation',url}))}]}]});
test('accepts only exact-domain cited contact pages and allowed types',()=>{
 const url='https://www.travel.example.org/contacto/';
 assert.deepEqual(parseContact(output('contact_form | '+url,[url]),'travel.example.org'),{status:'ok',rows:[{kind:'contact_form',url:'https://travel.example.org/contacto'}]});
});
test('rejects fabricated, cross-domain, homepage, query and unknown kind',()=>{
 for(const [line,url] of [['contact_form | https://travel.example.org/contact','https://travel.example.org/other'],['contact_form | https://travel.example.org.evil.com/contact','https://travel.example.org.evil.com/contact'],['press | https://travel.example.org/','https://travel.example.org/'],['press | https://travel.example.org/contact?email=x','https://travel.example.org/contact?email=x'],['email | https://travel.example.org/contact','https://travel.example.org/contact']])assert.equal(parseContact(output(line,[url]),'travel.example.org').status,'no_sources');
 assert.equal(contactHost('https://127.0.0.1/contact'),null);
});
test('rejects noncompleted web search; deduplicates same canonical URL',()=>{
 const url='https://travel.example.org/contact';
 assert.equal(parseContact({status:'completed',output:[]},'travel.example.org'),null);
 assert.equal(parseContact(output('contact_page | '+url+'\ncontact_form | '+url,[url]),'travel.example.org').rows.length,1);
});
test('accepts server plan and index only',()=>{
 assert.deepEqual(contactInput({plan_id:plan,index:1,host:'evil.com'},'astra_channels_check'),{plan_id:plan,index:1});
 assert.throws(()=>contactInput({plan_id:plan,index:20},'astra_channels_check'));
});
test('cached results and social profile only; no AI for reads',async()=>{
 const db=async()=>[{candidate_index:0,source_url:candidate.source_url,state:'complete',results:[{kind:'press',url:'https://travel.example.org/press'}]}];
 const r=await astraContacts('actor','astra_channels_read',{plan_id:plan},{db,ai:()=>assert.fail(),research});
 assert.equal(r.candidates[0].state,'complete');assert.equal(r.candidates[1].state,'profile_only');
});
test('claim before AI; only server-derived hostname transmitted; persist result',async()=>{
 const calls=[];const db=async(path,init)=>{calls.push(path);if(!init)return [];if(path.startsWith('/rpc/'))return {status:'claimed'};return [{state:'complete'}];};
 const ai=async(a,b,data)=>{assert.deepEqual(data,{purpose:'contact_exact',host:'travel.example.org'});return {status:'ok',rows:[{kind:'press',url:'https://travel.example.org/press'}]};};
 const r=await astraContacts('actor','astra_channels_check',{plan_id:plan,index:0},{db,ai,research});assert.equal(r.state,'complete');assert.match(calls[1],/claim/);
});
test('does not charge again when claim already processed or social candidate',async()=>{
 const db=async(path)=>path.startsWith('/rpc/')?{status:'already_processed'}:[];
 const opts={db,ai:()=>assert.fail(),research};
 assert.equal((await astraContacts('actor','astra_channels_check',{plan_id:plan,index:0},opts)).status,'already_processed');
 assert.equal((await astraContacts('actor','astra_channels_check',{plan_id:plan,index:1},opts)).status,'invalid');
});
test('provider error is uncertain and documented limit is blocked',async()=>{
 for(const [status,state] of [['provider_error','uncertain'],['limit','blocked'],['no_sources','no_sources']]){
 const db=async(path,init)=>!init?[]:path.startsWith('/rpc/')?{status:'claimed'}:(assert.equal(JSON.parse(init.body).state,state),[{state}]);
 const r=await astraContacts('actor','astra_channels_check',{plan_id:plan,index:0},{db,ai:async()=>({status}),research});assert.equal(r.state,state);
 }
});
