import {test} from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
process.env.SUPABASE_URL='https://fixture.invalid';process.env.SUPABASE_SECRET_KEY='fixture-only';
const hash=t=>crypto.createHash('sha256').update(t).digest('hex');
const rows=[];
globalThis.fetch=async (url,options={})=>{
 const u=new URL(url);assert.equal(u.origin,'https://fixture.invalid');
 if(u.pathname.endsWith('/user_sessions')){
  const token=['a','b'].find(t=>u.searchParams.get('token_hash')==='eq.'+hash(t));
  return Response.json(token?[{id:'session-'+token,user_id:'user-'+token,expires_at:'2099-01-01T00:00:00Z'}]:[]);
 }
 if(u.pathname.endsWith('/attributions')){
  const id=u.searchParams.get('attribution_id');
  return Response.json(id==='eq.known'?[{anonymous_id:'browser-a',user_id:'user-a'}]:id==='eq.unowned'?[{anonymous_id:'browser-a',user_id:null}]:[]);
 }
 assert.ok(u.pathname.endsWith('/marketing_touchpoints'));rows.push(JSON.parse(options.body));return Response.json([]);
};
const {default:handler}=await import('../api/events.js');
const base={event_name:'planner_open',anonymous_id:'browser-a',attribution_id:'known',properties:{first_touch_source:'previous',last_touch_source:'previous'}};
async function call(body){const res={status(n){this.code=n;return this},json(x){this.body=x;return this}};await handler({method:'POST',body},res);assert.equal(res.code,201);return rows.at(-1);}
test('events drop another account or browser attribution, preserving event itself',async()=>{
 for(const data of [{...base,session_token:'b'},{...base,session_token:'a',anonymous_id:'browser-b'},{...base}]){
  const r=await call(data);assert.equal(r.attribution_id,null);assert.equal(r.properties.first_touch_source,undefined);assert.equal(r.properties.last_touch_source,undefined);
 }
});
test('same authenticated owner and same anonymous browser retain valid attribution',async()=>{
 assert.equal((await call({...base,session_token:'a'})).attribution_id,'known');
 assert.equal((await call({...base,attribution_id:'unowned',session_token:'a'})).attribution_id,'unowned');
 assert.equal((await call({...base,attribution_id:'unowned'})).attribution_id,'unowned');
});
test('anonymous landing may precede insert; authenticated unknown attribution fails closed',async()=>{
 assert.equal((await call({...base,attribution_id:'new'})).attribution_id,'new');
 assert.equal((await call({...base,attribution_id:'new',session_token:'a'})).attribution_id,null);
 assert.equal((await call({...base,attribution_id:'x'.repeat(81)})).attribution_id,null);
});
