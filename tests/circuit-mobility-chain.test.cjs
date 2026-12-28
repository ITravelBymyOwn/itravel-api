const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const engine=require('../public/assets/js/itbmo-smart-journey.js');
const source=fs.readFileSync(require('node:path').join(__dirname,'../public/planner.js'),'utf8');
const helpers=source.slice(source.indexOf('function _v3CircuitMobilityErrors_('),source.indexOf('function _v3MissingSelectedCorridorUnits_('));
const key=v=>String(v||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' ').trim();
const {audit,ledger}=vm.runInNewContext(helpers+';({audit:_v3CircuitMobilityErrors_,ledger:_v3CircuitPlannedTimeAudit_})',{
 ITBMOSmartJourney:engine,_v3PhysicalKey_:key,_v3StayContract_:()=>({lodging_base:'Hotel Example'}),_isPureTransportRow_:r=>r?.kind==='transport',_v114LogicalRowCompare_:(a,b)=>a.start.localeCompare(b.start)
});
const stay={id:'a',place:'Reykjavík',countryCode:'IS'};
const dt={place:'Reykjanes',corridorSelection:engine.corridorSelection(stay,'reykjanes',['gunnuhver','kleifarvatn'])};
const corridor=engine.corridorManifest(stay,dt);
const unit={id:'c1',days:[3],parent_stay_id:'a',circuit:{state:'planning_window',mode:'car',base:'Reykjavík',routeName:'Reykjanes',excursionId:'reykjanes',start:'08:00',end:'20:00'},day_trips:[{corridor}]};
const move=(start,end,from,to)=>({day:3,stay_unit_id:'c1',start,end,from,to,kind:'transport',transport:'Car'});
const visit=(start,end,name)=>({day:3,stay_unit_id:'c1',start,end,from:name,to:name,activity:name,kind:'visit',commerce_context:{semantic_type:'FREE_SIGHT',canonical_place:name}});
const normal=[move('08:00','09:00','Hotel Example','Gunnuhver parking'),visit('09:00','09:40','Gunnuhver'),move('09:50','10:20','Gunnuhver','Lake Kleifarvatn'),visit('10:20','11:00','Lake Kleifarvatn'),move('11:00','12:00','Lake Kleifarvatn','Hotel Example')];
const reason=(rows,why)=>audit(rows,unit).some(e=>e.reason===why);
test('coherent itinerary connects catalog access aliases and records explicitly unverified scheduled minutes',()=>{
 assert.equal(audit(normal,unit).length,0);
 const m=ledger(normal,unit);
 assert.equal(m.movement_minutes,150);assert.equal(m.other_minutes,80);assert.equal(m.unallocated_minutes,10);
 assert.equal(m.scheduled_span_minutes,240);assert.equal(m.route_times_verified,false);assert.equal(m.live_access_confirmed,false);
 assert.equal(m.departure,'08:00');assert.equal(m.return_arrival,'12:00');
});
test('a round trip can have correct first and last endpoints yet still contain discontinuities or visits without arrival',()=>{
 assert.ok(reason(normal.map((r,i)=>i===2?{...r,from:'Different beach'}:r),'disconnected_movement_chain'));
 assert.ok(reason(normal.map((r,i)=>i===0?{...r,to:'Central Reykjavík'}:r),'visit_without_arrival'));
 assert.ok(reason(normal.map((r,i)=>i===2?{...r,to:''}:r),'missing_movement_endpoint'));
 assert.ok(reason(normal.map((r,i)=>i===1?{...r,activity:'Lake Kleifarvatn',commerce_context:{semantic_type:'FREE_SIGHT',canonical_place:'Lake Kleifarvatn'}}:r),'visit_without_arrival'));
});
test('different translated names for the same selected stop preserve continuity in all six languages',()=>{
 for(const lang of engine.LANGS){
  const lake=corridor.orderedStops.find(s=>s.id==='kleifarvatn');
  const g=corridor.orderedStops.find(s=>s.id==='gunnuhver');
  const rows=[move('08:00','09:00','Hotel Example',g.labels[lang]),visit('09:00','09:40',g.name),move('09:50','10:20',g.name,lake.labels[lang]),visit('10:20','11:00',lake.name),move('11:00','12:00',lake.name,'Hotel Example')];
  assert.equal(audit(rows,unit).length,0,lang);
 }
});
test('overlapping visits, reversed/malformed clocks and out-of-window rows fail closed',()=>{
 for(const [index,patch] of [[1,{start:'08:50'}],[3,{end:'09:00'}],[3,{end:'11:99'}],[4,{end:'20:01'}]]){
  const rows=normal.map((r,i)=>i===index?{...r,...patch}:r);
  assert.ok(reason(rows,'invalid_circuit_time_ledger'));assert.equal(ledger(rows,unit).movement_minutes,null);
 }
});
test('rows from different dates or physical units do not contaminate the circuit ledger',()=>{
 const rows=[...normal,{...normal[1],day:4,start:'08:00'},{...normal[1],stay_unit_id:'other',start:'08:00'}];
 assert.equal(audit(rows,unit).length,0);assert.equal(ledger(rows,unit).movement_minutes,150);
 assert.equal(ledger(rows,{...unit,circuit:null}),null);
 assert.match(source,/corridor_mobility:\(generated\.units\|\|\[\]\)\.map\(unit=>_v3CircuitPlannedTimeAudit_/);
});