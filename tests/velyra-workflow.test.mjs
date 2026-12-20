import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const context={};runInNewContext(readFileSync(new URL('../public/assets/js/itbmo-velyra-workflow.js',import.meta.url),'utf8'),context);
const workflow=context.VelyraWorkflow;
const {prospectAction,todayAction,campaignActivity,campaignNext}=workflow;
const assessed={version:3,stage:'reviewing',astra_evaluation:{prospect_version:3,observed_score:82,coverage:90,comparable:true,recommendation:'priority_review',reviewed_at:'2026-12-19'}};
test('archived prospects never suggest contact even if score and deadline exist',()=>assert.equal(prospectAction({...assessed,stage:'archived',followup_state:'overdue'}).key,'archived'));
test('due task is prioritized over reviewed evaluation',()=>assert.equal(prospectAction({...assessed,followup_state:'today'}).key,'due'));
test('unavailable, missing, and stale evaluations are distinct',()=>{assert.equal(prospectAction(assessed,false).key,'unavailable');assert.equal(prospectAction({...assessed,astra_evaluation:null}).key,'new');assert.equal(prospectAction({...assessed,version:4}).key,'stale');});
test('provisional, missing coverage, unreviewed and low fit cannot recommend contact',()=>{for(const [diff,key] of [[{comparable:false},'research'],[{coverage:null},'research'],[{reviewed_at:null},'review'],[{observed_score:30,recommendation:'low_fit_review'},'low']])assert.equal(prospectAction({...assessed,astra_evaluation:{...assessed.astra_evaluation,...diff}}).key,key);});
test('reviewed evidence only recommends checking contact channels',()=>{const result=prospectAction(assessed);assert.equal(result.key,'channel');assert.match(result.description,/permiso/);});
test('today recommendation prioritizes true pending tasks and unknowns are not zero',()=>{assert.equal(todayAction({due:3,contact:2,pending:6}).key,'due');assert.equal(todayAction({due:0,contact:2,pending:6}).key,'contact');assert.equal(todayAction({due:0,contact:0,pending:6}).key,'inbox');assert.equal(todayAction({due:0,contact:0,pending:null,campaigns:[]}).key,'refresh');assert.equal(todayAction({due:0,contact:0,pending:0,campaigns:[{state:'active'}]}).key,'campaign');assert.equal(todayAction({due:0,contact:0,pending:0,campaigns:[]}).key,'create');});
test('activity bars represent individual recorded counts, unknown not zero; no assumed nested funnel',()=>{const rows=campaignActivity({prospects:5,contacted:3,replied:7,demos:0,invited:null,converted:'2'});assert.deepEqual(Array.from(rows,x=>x.count),[5,3,7,0,null,2]);assert.equal(rows[2].width,100);assert.equal(rows[4].width,null);assert.equal(rows[5].width,29);});
test('current campaign workflow refuses stale or uncertain operations and never sends',()=>{assert.equal(campaignNext({current:false,search:true}).key,'inactive');assert.equal(campaignNext({current:true,busy:true,search:true}).key,'wait');assert.equal(campaignNext({current:true,uncertain:true,search:true}).key,'refresh');for(const k of ['search','triage','contact','draft'])assert.equal(campaignNext({current:true,[k]:true}).key,k);assert.equal(campaignNext({current:true,hasDraft:true}).key,'review');});

test('communication guidance distinguishes pending, historical and discarded copy',()=>{
 const next=workflow.communicationNext;
 assert.equal(next({current:false,reviewState:'approved'}).key,'historical');
 assert.equal(next({current:true,reviewState:'pending'}).key,'review');
 assert.equal(next({current:true,reviewState:'rejected'}).key,'discarded');
});
test('approved text requires permission check; uncertain and excluded contacts stay blocked',()=>{
 const next=workflow.communicationNext,base={current:true,reviewState:'approved'};
 assert.equal(next(base).key,'check');
 assert.equal(next({...base,permissionLoaded:true,permission:null}).key,'missing');
 assert.equal(next({...base,permissionLoaded:true,permission:{blocked:true}}).key,'blocked');
 for(const permission of [undefined,{}, {blocked:false},{blocked:false,recipient:'x@example.com',kind:'public'}])assert.equal(next({...base,permissionLoaded:true,permission}).key,'check');
});
test('permission does not authorize send and only recommends internal review',()=>{
 const result=workflow.communicationNext({current:true,reviewState:'approved',permissionLoaded:true,permission:{blocked:false,recipient:'x@example.com',kind:'explicit_request'}});
 assert.equal(result.key,'internal_ready');assert.equal(result.action,'Programar revisión');assert.match(result.description,/envío externo sigue desactivado/);
});
