import test from 'node:test';
import assert from 'node:assert/strict';
import { validateTriage,priority,mergeTriage } from '../api/_lib/astra-triage-rules.mjs';
import { astraTriage,triageInput } from '../api/_lib/astra-triage.mjs';
const plan_id='12345678-1111-2222-3333-123456789abc';
const actor='12345678-1111-2222-3333-123456789abd';
const row=(index,editorial_fit=3,integration_fit=2)=>({index,editorial_fit,integration_fit,reason:'Evidencia de rutas por libre',suggestion:'Explorar guía de planificación'});
const candidate=(n)=>({name:'Marca '+n,source_url:'https://site'+n+'.com/',channel:'blog',evidence_items:[{evidence:'Publica rutas por libre',query:'consulta',source_url:'https://site'+n+'.com/'}]});
const ready={status:'ok',current:true,market:'ES',locale:'es',queries:[{state:'complete'}],candidates:Array.from({length:6},(_,i)=>candidate(i))};
function setup({info=ready,claim='claimed',saved=[]}={}){
 const calls=[];
 const db=async(path,options)=>{calls.push([path,options]);if(path.includes('triage_claim'))return {status:claim};if(options?.method==='PATCH')return [{state:JSON.parse(options.body).state}];return saved;};
 return {db,calls,research:async()=>info};
}
test('strict schema rejects missing, duplicate/out-of-range index, invalid scores and contact strings',()=>{
 assert.equal(validateTriage({results:[row(0)]},2),null);
 assert.equal(validateTriage({results:[row(0),row(0)]},2),null);
 assert.equal(validateTriage({results:[row(0,4)]},1),null);
 assert.equal(validateTriage({results:[row(2)]},1),null);
 assert.equal(validateTriage({results:[{...row(0),reason:'correo test@example.com'}]},1),null);
 assert.equal(validateTriage({results:[row(0,null,3)]},1).results[0].editorial_fit,null);
});
test('unknown data is separate from low fit and priority computed by server',()=>{assert.equal(priority(row(0,null,3)),'research_more');assert.equal(priority(row(0,3,3)),'explore_first');assert.equal(priority(row(0,0,3)),'review_fit');});
test('read ranks by provisional evidence only and keeps unevaluated candidates',()=>{const candidates=[candidate(0),candidate(1),candidate(2)];const results=[{source_url:candidates[0].source_url,priority:'review_fit'},{source_url:candidates[2].source_url,priority:'explore_first'}];const merged=mergeTriage(candidates,[{state:'complete',results}]);assert.deepEqual(merged.map(c=>c.name),['Marca 2','Marca 0','Marca 1']);assert.equal(merged[2].triage,null);});
test('no client evidence, read without spend',async()=>{assert.deepEqual(triageInput({plan_id,batch:0,evidence:'fake'},'astra_triage_step'),{plan_id,batch:0});assert.throws(()=>triageInput({plan_id,batch:4},'astra_triage_step'));const s=setup();const r=await astraTriage(actor,'astra_triage_read',{plan_id},{...s,ai:()=>assert.fail('spent on read')});assert.equal(r.batches.length,2);assert.equal(r.candidates.length,6);});
test('forbidden, stale, incomplete and duplicate claims cannot spend',async()=>{for(const opts of [{info:{status:'forbidden'}},{info:{...ready,current:false}},{info:{...ready,queries:[{state:'pending'}]}},{claim:'already_processed'}]){const s=setup(opts);const r=await astraTriage(actor,'astra_triage_step',{plan_id,batch:0},{...s,ai:()=>assert.fail('should not spend')});assert.notEqual(r.status,'ok');}});
test('evaluates only the stored batch and saves real source URLs, never sends names nor contact details',async()=>{const s=setup();const r=await astraTriage(actor,'astra_triage_step',{plan_id,batch:1},{...s,ai:async(a,b,data)=>{assert.equal(data.candidates.length,1);assert.equal(data.candidates[0].name,undefined);assert.equal(data.candidates[0].source_url,undefined);assert.equal(data.market,'ES');return {status:'ok',suggestion:{results:[row(0)]}};}});assert.equal(r.state,'complete');const saved=JSON.parse(s.calls.at(-1)[1].body).results[0];assert.equal(saved.source_url,candidate(5).source_url);assert.equal(saved.priority,'explore_first');assert.equal(saved.audience,undefined);});
test('budget refusals block; malformed provider result remains uncertain',async()=>{for(const [result,state] of [[{status:'limit'},'blocked'],[{status:'ok',suggestion:{results:[]}},'uncertain'],[{status:'provider_error'},'uncertain']]){const s=setup();const r=await astraTriage(actor,'astra_triage_step',{plan_id,batch:0},{...s,ai:async()=>result});assert.equal(r.state,state);}});
