import {test} from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
process.env.SUPABASE_URL='https://fixture.invalid';
process.env.SUPABASE_SECRET_KEY='fixture-only';
const hash=t=>crypto.createHash('sha256').update(t).digest('hex');
const rows=new Map();
const session=t=>({id:'session-'+t,user_id:'user-'+t,expires_at:'2099-01-01T00:00:00Z',revoked_at:null});
let failure=null;
globalThis.fetch=async (url,options={})=>{
 const u=new URL(url);assert.equal(u.origin,'https://fixture.invalid');
 const p=u.searchParams,method=options.method||'GET',body=options.body?JSON.parse(options.body):null;
 if(u.pathname.endsWith('/user_sessions')){
  const token=['a','b'].find(t=>p.get('token_hash')==='eq.'+hash(t));
  return Response.json(token?[session(token)]:[]);
 }
 assert.ok(u.pathname.endsWith('/attributions'));
 if(failure)return Response.json({code:failure.code},{status:failure.status});
 if(method==='POST'){
  assert.match(options.headers.Prefer,/ignore-duplicates/);
  if(rows.has(body.attribution_id))return Response.json([]);
  rows.set(body.attribution_id,{...body});return Response.json([body],{status:201});
 }
 assert.equal(method,'PATCH');
 const id=p.get('attribution_id').slice(3), row=rows.get(id);
 if(!row||p.get('anonymous_id')!=='eq.'+row.anonymous_id)return Response.json([]);
 if(p.has('or')){
  const owner=p.get('or').match(/user_id\.eq\.([^)]*)/)[1];
  if(row.user_id!==null&&row.user_id!==owner)return Response.json([]);
 } else if(row.user_id!==null)return Response.json([]);
 Object.assign(row,body);return Response.json([row]);
};
const {default:handler}=await import('../api/attribution.js');
const touch={source:'partner-a',medium:'referral',campaign:'partner_referral',content:'website'};
async function call(body){const res={status(n){this.code=n;return this},json(x){this.body=x;return this}};await handler({method:'POST',body},res);return res;}
const base={attribution_id:'ref-a',anonymous_id:'browser-a',first_touch:touch,last_touch:touch};
test('anonymous first touch survives authentication, repeat landing and a delayed anonymous request',async()=>{
 assert.equal((await call(base)).code,201);
 const changed={source:'partner-b',medium:'referral',campaign:'partner_referral'};
 assert.equal((await call({...base,session_token:'a',first_touch:changed,last_touch:changed})).code,200);
 assert.equal((await call(base)).code,409);
 assert.equal((await call({...base,anonymous_id:'browser-b',session_token:'a'})).code,409);
 assert.equal((await call({...base,session_token:'b'})).code,409);
 const row=rows.get('ref-a');assert.equal(row.user_id,'user-a');assert.equal(row.session_id,'session-a');
 assert.deepEqual(row.first_touch,touch);assert.deepEqual(row.last_meaningful_touch,changed);
});
test('simultaneous competing claims permit one owner, never reassignment',async()=>{
 const b={...base,attribution_id:'race'};
 await call(b);
 const results=await Promise.all([call({...b,session_token:'a'}),call({...b,session_token:'b'})]);
 assert.deepEqual(results.map(r=>r.code).sort(),[200,409]);
 assert.ok(['user-a','user-b'].includes(rows.get('race').user_id));
});
test('expired or invalid session cannot downgrade to anonymous; identifiers must be unambiguous',async()=>{
 assert.equal((await call({...base,session_token:'invalid'})).code,401);
 assert.equal((await call({...base,anonymous_id:'bad,value'})).code,400);
 assert.equal((await call({...base,anonymous_id:''})).code,400);
});
test('operational failures are not mislabeled as missing migrations',async()=>{
 failure={status:403,code:'42501'};
 assert.equal((await call({...base,attribution_id:'failure'})).code,500);
 failure={status:404,code:'PGRST205'};
 const missing=await call({...base,attribution_id:'missing'});assert.equal(missing.code,202);assert.equal(missing.body.persisted,false);
 failure=null;
});
