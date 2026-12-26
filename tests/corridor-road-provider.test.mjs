import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {roadMatrixPlan,normalizeRoadMatrix,fetchRoadMatrix,assembleCorridorEvidence} from '../api/_lib/corridor-road-provider.mjs';
const require=createRequire(import.meta.url),engine=require('../public/assets/js/itbmo-smart-journey.js');
const now=Date.parse('2026-12-26T17:00:00Z'),iso=n=>new Date(n).toISOString();
function fixture(mode='car'){
 const stay={place:'Reykjavík',countryCode:'IS'};
 const manifest=engine.corridorManifest(stay,{place:'Reykjanes / Blue Lagoon',countryCode:'IS',corridorSelection:engine.corridorSelection(stay,'reykjanes',['gunnuhver','blue-lagoon'])});
 const options={window:{date:'2027-01-12',start:480,end:1100},mode,baseAnchorId:'meeting:qa'};
 const request=engine.corridorEvidenceRequest(manifest,options);
 // Synthetic coordinates only, not a claim about actual locations.
 const anchors=['@base','gunnuhver','blue-lagoon'].map((stopId,i)=>({stopId,anchorId:i===0?'meeting:qa':stopId,kind:i===0?'public_meeting_point':'public_attraction_access',cityId:manifest.cityId,excursionId:manifest.excursionId,status:'verified_public',coordinates:[-22+i/10,63+i/10],source:'https://example.test/anchor',observedAt:iso(now-1000),validUntil:iso(now+3600000)}));
 const snapped=anchors.map(a=>({location:a.coordinates,snapped_distance:5}));
 const body={durations:[[0,3601,2000],[3602,0,1201],[3300,1200,0]],sources:snapped,destinations:structuredClone(snapped)};
 const accessRecords=manifest.orderedStops.map(x=>({stopId:x.id,status:'source_supported',cityId:manifest.cityId,excursionId:manifest.excursionId,date:options.window.date,source:'https://example.test/access',observedAt:iso(now-1000),validUntil:iso(now+600000),windows:[{start:480,end:1100}]}));
 const bookings=[{stopId:'blue-lagoon',status:'traveler_confirmed',date:options.window.date,start:700,end:820}];
 return {manifest,options,request,anchors,body,accessRecords,bookings,breakBefore:{gunnuhver:0,'blue-lagoon':15,'@return':15}};
}
test('road matrix uses directional edges, one public base and verified public anchors',()=>{
 const f=fixture(),p=roadMatrixPlan(f.request,f.anchors,{now});
 assert.equal(p.state,'road_matrix_ready');assert.equal(p.elements,9);assert.equal(p.profile,'driving-car');assert.equal(p.locations.length,3);assert.equal(p.required.length,3);assert.equal(p.alternatives.length,2);
 for(const mode of ['walk','bike']){const f=fixture(mode);assert.equal(roadMatrixPlan(f.request,f.anchors,{now}).state,'road_matrix_ready');}
 for(const mode of ['public','taxi','tour','plane']){const f=fixture(mode);assert.equal(roadMatrixPlan(f.request,f.anchors,{now}).code,'MODE_NOT_SUPPORTED');}
});
test('rejects private, stale, swapped, or unverified coordinates and forged edge scope',()=>{
 const f=fixture();
 for(const mutation of [a=>a[0].kind='private_hotel',a=>a[0].anchorId='other',a=>a[1].validUntil=iso(now),a=>a[2].status='unverified',a=>a[1].coordinates=[null,63],a=>a[1].cityId='ES-barcelona',a=>a[1].source='http://example.test',a=>a[1].anchorId=a[2].anchorId]){
  const a=structuredClone(f.anchors);mutation(a);assert.equal(roadMatrixPlan(f.request,a,{now}).code,'PUBLIC_ANCHORS_REQUIRED');
 }
 const forged=structuredClone(f.request);forged.requiredLegs.push('other>@base');assert.equal(roadMatrixPlan(forged,f.anchors,{now}).code,'INVALID_EDGE_SCOPE');
});
test('duration seconds round up; null, false, zero distinct or snapped-too-far are not treated as routes',()=>{
 const f=fixture(),p=roadMatrixPlan(f.request,f.anchors,{now});
 const norm=b=>normalizeRoadMatrix(p,b,{observedAt:now,validUntil:now+60000});
 const m=norm(f.body);assert.equal(m.state,'route_matrix_available');assert.equal(m.legs['@base>gunnuhver'].minutes,61);assert.equal(m.legs['gunnuhver>blue-lagoon'].minutes,21);assert.equal(m.legs['blue-lagoon>@base'].minutes,55);assert.equal(m.legs['gunnuhver>@base'].minutes,61);assert.equal(m.liveAccessConfirmed,false);assert.ok(m.attribution.includes('HeiGIT'));
 for(const value of [null,false,0,-1,'60',Infinity]){const b=structuredClone(f.body);b.durations[0][1]=value;assert.equal(norm(b).state,'route_matrix_incomplete');assert.equal(norm(b).legs['@base>gunnuhver'],undefined);}
 const b=structuredClone(f.body);b.sources[1].snapped_distance=151;assert.equal(norm(b).legs['gunnuhver>blue-lagoon'],undefined);
 const wrong=structuredClone(f.body);wrong.sources[1].location=[1,1];assert.equal(norm(wrong).state,'route_matrix_incomplete');
 const bad=structuredClone(f.body);bad.durations.pop();assert.equal(norm(bad).code,'INVALID_MATRIX');
});
test('no provider requests or quota consumption without configuration and trusted anchors',async()=>{
 const f=fixture();let calls=0,quota=0,lookup=0;
 const deps={enabled:true,termsApproved:true,apiKey:'mock-key',authorizeScope:async()=>true,getVerifiedAnchors:async()=>{lookup++;return f.anchors;},reserveQuota:async()=>{quota++;return true;},fetchImpl:async()=>{calls++;return {ok:true,json:async()=>f.body}},now:()=>now};
 for(const changes of [{enabled:false},{termsApproved:false},{apiKey:''},{reserveQuota:null}])assert.equal((await fetchRoadMatrix(f.request,{...deps,...changes})).code,'PROVIDER_NOT_CONFIGURED');
 assert.equal(lookup,0);assert.equal(quota,0);assert.equal(calls,0);
 assert.equal((await fetchRoadMatrix(f.request,{...deps,authorizeScope:async()=>false})).code,'SCOPE_NOT_AUTHORIZED');assert.equal(lookup,0);
 assert.equal((await fetchRoadMatrix({scope:null},{...deps})).code,'INVALID_SCOPE');assert.equal(lookup,0);
 assert.equal((await fetchRoadMatrix(f.request,{...deps,getVerifiedAnchors:async()=>[]})).code,'PUBLIC_ANCHORS_REQUIRED');assert.equal(quota,0);
 assert.equal((await fetchRoadMatrix(f.request,{...deps,reserveQuota:async()=>false})).code,'QUOTA_UNAVAILABLE');assert.equal(calls,0);
});
test('quota reserved once, HTTP request uses modern fixed endpoint and only public coordinates, no names or trip ids',async()=>{
 const f=fixture();let calls=0,quota=0;
 const deps={enabled:true,termsApproved:true,apiKey:'mock-key',authorizeScope:async()=>true,getVerifiedAnchors:async()=>f.anchors,reserveQuota:async x=>{quota++;assert.deepEqual(x,{provider:'openrouteservice',requests:1,elements:9});return true;},fetchImpl:async(url,init)=>{calls++;assert.equal(url,'https://api.heigit.org/openrouteservice/v2/matrix/driving-car');assert.equal(init.redirect,'error');assert.equal(init.headers.Authorization,'mock-key');assert.deepEqual(JSON.parse(init.body),{locations:f.anchors.map(a=>a.coordinates),metrics:['duration']});return {ok:true,json:async()=>f.body};},now:()=>now};
 const r=await fetchRoadMatrix(f.request,deps);assert.equal(r.state,'route_matrix_available');assert.equal(quota,1);assert.equal(calls,1);assert.equal(Date.parse(r.validUntil),now+900000);
 assert.equal((await fetchRoadMatrix(f.request,{...deps,fetchImpl:async()=>({ok:false,status:429})})).code,'PROVIDER_RATE_LIMIT');
 assert.equal((await fetchRoadMatrix(f.request,{...deps,fetchImpl:async()=>{throw new Error('test')}})).code,'PROVIDER_UNAVAILABLE');
});
test('independent source access, user-confirmed reservations and explicit breaks assemble conditional frontend evidence',()=>{
 const f=fixture(),p=roadMatrixPlan(f.request,f.anchors,{now}),m=normalizeRoadMatrix(p,f.body,{observedAt:now,validUntil:now+900000});
 const deps={now,accessRecords:f.accessRecords,bookings:f.bookings,breakBefore:f.breakBefore};
 const r=assembleCorridorEvidence(f.request,m,deps);assert.equal(r.version,1);assert.equal(r.provider,'openrouteservice');assert.equal(Date.parse(r.validUntil),now+600000);assert.equal(r.liveAccessConfirmed,false);
 const evaluation=engine.corridorEvaluateEvidence(f.manifest,f.options,r,{now});assert.equal(evaluation.state,'conditional_all_stops_fit');assert.equal(evaluation.liveAccessConfirmed,false);assert.equal(evaluation.automaticPlacementAllowed,false);
 for(const [changes,missing] of [[{accessRecords:[]},'access:gunnuhver'],[{bookings:[]},'booking:blue-lagoon'],[{breakBefore:{}},'break:@return'],[{accessRecords:f.accessRecords.map(a=>({...a,date:'2027-01-13'}))},'access:gunnuhver']]){
  const r=assembleCorridorEvidence(f.request,m,{...deps,...changes});assert.equal(r.state,'route_validation_pending');assert.ok(r.missing.includes(missing));
 }
 assert.equal(assembleCorridorEvidence(f.request,{...m,validUntil:iso(now)},deps).code,'MATRIX_PENDING');
});

test('required attribution and license are visible in route review with provider evidence',async()=>{
 const f=fixture(),p=roadMatrixPlan(f.request,f.anchors,{now}),m=normalizeRoadMatrix(p,f.body,{observedAt:now,validUntil:now+900000});
 const evidence=assembleCorridorEvidence(f.request,m,{now,accessRecords:f.accessRecords,bookings:f.bookings,breakBefore:f.breakBefore});
 class El{constructor(tag){this.tag=tag;this.children=[];this.textContent='';}append(...x){this.children.push(...x)}replaceChildren(...x){this.children=x}setAttribute(){}}
 const old=global.document;global.document={createElement:t=>new El(t)};
 const walk=(el,tag)=>[...(el.tag===tag?[el]:[]),...el.children.flatMap(x=>x&&typeof x==='object'?walk(x,tag):[])];
 try{const host=new El('div');engine.mountCorridorReview(host,{lang:'es',getContext:()=>({manifest:f.manifest,options:f.options}),requestEvidence:async()=>evidence,onApply:()=>assert.fail(),now:()=>now});await walk(host,'button')[0].onclick();assert.ok(walk(host,'p').some(x=>x.textContent.includes('© openrouteservice by HeiGIT')));assert.ok(walk(host,'a').some(x=>x.href==='https://creativecommons.org/licenses/by-sa/4.0/'));}finally{global.document=old;}
});
