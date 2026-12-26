import test from 'node:test';
import assert from 'node:assert/strict';
import {createMobilityStore,resolveCorridorEvidence} from '../api/_lib/corridor-mobility-store.mjs';
const date='2027-01-12',now=Date.parse('2026-12-26T19:00:00Z'),iso=n=>new Date(n).toISOString();
const scope={version:1,cityId:'IS-reykjavik',excursionId:'reykjanes',date,start:480,end:1100,mode:'car',baseAnchorId:'meeting:qa',stops:[{id:'gunnuhver',minutes:[30,45],priority:'core',requiresReservation:false,source:'https://example.test/stop'}]};
const req={state:'evidence_required',scope,requestKey:JSON.stringify(scope),requiredLegs:['@base>gunnuhver','gunnuhver>@base'],alternativeLegs:[]};
const row={city_id:scope.cityId,excursion_id:scope.excursionId,source:'https://example.test/qa',observed_at:iso(now-1000),valid_until:iso(now+600000)};
const anchors=[{...row,stop_id:'@base',anchor_id:scope.baseAnchorId,kind:'public_meeting_point',longitude:-22,latitude:63,status:'verified_public'},{...row,stop_id:'gunnuhver',anchor_id:'gunnuhver',kind:'public_attraction_access',longitude:-22.1,latitude:63.1,status:'verified_public'}];
const access={...row,stop_id:'gunnuhver',access_date:date,status:'source_supported',windows:[{start:480,end:1100}]};
function setup({records=[access],quota=true}={}){
 const calls=[];const store=createMobilityStore(async(p,o)=>{calls.push([p,o]);const q=new URL(p,'https://example.test');if(q.pathname.includes('/rpc/'))return quota;if(q.pathname.includes('date_access'))return records;return q.searchParams.get('stop_id')==='eq.@base'?[anchors[0]]:[anchors[1]];});
 const fetches=[];const points=anchors.map(a=>({location:[a.longitude,a.latitude],snapped_distance:5}));
 const deps={store,enabled:true,termsApproved:true,apiKey:'mock',authorizeScope:async()=>true,breakBefore:{gunnuhver:0,'@return':15},bookings:[],now:()=>now,fetchImpl:async(...a)=>{fetches.push(a);return {ok:true,json:async()=>({durations:[[0,1200],[1300,0]],sources:points,destinations:points})}}};
 return {store,calls,fetches,deps};
}
test('store uses exact public base, date, city, circuit and stop filters and scalar atomic quota',async()=>{
 const {store,calls}=setup();
 assert.equal((await store.getVerifiedAnchors(scope)).length,2);assert.equal((await store.getDateAccess(scope))[0].date,date);
 assert.equal(await store.reserveQuota({provider:'openrouteservice',requests:1,elements:4}),true);
 assert.equal(await store.reserveQuota({provider:'openrouteservice',requests:1,elements:962}),false);
 const p=calls.map(([s])=>new URL(s,'https://example.test'));assert.equal(p[0].searchParams.get('anchor_id'),'eq.meeting:qa');assert.equal(p[1].searchParams.get('stop_id'),'in.(gunnuhver)');assert.equal(p[2].searchParams.get('access_date'),'eq.'+date);assert.equal(p[2].searchParams.get('status'),'eq.source_supported');assert.deepEqual(JSON.parse(calls[3][1].body),{p_provider:'openrouteservice',p_requests:1,p_elements:4});assert.equal(calls.length,4);
});
test('disabled and unauthorized scope never queries database or upstream',async()=>{
 const {deps,calls,fetches}=setup();
 assert.equal((await resolveCorridorEvidence(req,{...deps,enabled:false})).code,'PROVIDER_NOT_CONFIGURED');
 assert.equal((await resolveCorridorEvidence(req,{...deps,authorizeScope:async()=>false})).code,'SCOPE_NOT_AUTHORIZED');
 assert.equal(calls.length,0);assert.equal(fetches.length,0);
});
test('missing date access blocks routing before quota reservation',async()=>{
 const {deps,calls,fetches}=setup({records:[]});const r=await resolveCorridorEvidence(req,deps);
 assert.equal(r.code,'INCOMPLETE_EVIDENCE');assert.ok(r.missing.includes('access:gunnuhver'));assert.equal(calls.length,1);assert.equal(fetches.length,0);
});
test('quota rejection blocks network; full pipeline returns date-qualified conditional evidence',async()=>{
 const denied=setup({quota:false});assert.equal((await resolveCorridorEvidence(req,denied.deps)).code,'QUOTA_UNAVAILABLE');assert.equal(denied.fetches.length,0);
 const a=setup(),r=await resolveCorridorEvidence(req,a.deps);assert.equal(r.version,1);assert.equal(r.legs['@base>gunnuhver'].minutes,20);assert.equal(r.access.gunnuhver.date,date);assert.equal(a.fetches.length,1);assert.equal(r.liveAccessConfirmed,false);
});
