const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../public/trip-workspace.js'),'utf8');
const slice=(a,b)=>source.slice(source.indexOf('function '+a+'('),source.indexOf('function '+b+'('));
const helpers=slice('parseDate','routeDate')+slice('corridorReviewEntries','refreshOverviewCorridorReview')+slice('recoveryDateLabel','cacheWorkspaceSnapshot');
const ctx=vm.createContext({normalizeWorkspaceEntity:x=>String(x||'').toLowerCase(),esc:x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')});
vm.runInContext(helpers,ctx);
const run=(fn,...args)=>ctx[fn](...args);
const report={requiresReview:true,selected:[{id:'a',name:'<Lake>',labels:{pt:'Lago'},state:'not_found_in_generated_rows'},{id:'b',name:'Placed',state:'placed'}],excludedVisited:[],ambiguous:[]};
const audit={corridor_coverage:[{day:3,unit_id:'u1',excursion_id:'reykjanes',report}]};
const checkpoint={itineraries:{Base:{baseDate:'15/06/2027',audit,byDay:{1:[{physical_location:'Site',stay_unit_id:'other'}],3:[{physical_location:'Site',stay_unit_id:'u1'},{physical_location:'Site',stay_unit_id:'u1'},{physical_location:'Other',stay_unit_id:'u1'},{physical_location:'Unrelated',stay_unit_id:'u2'}]}}}};
test('server recovery keeps the exact circuit unit and date, even with gaps and multiple physical places',()=>{
 const recovered=run('checkpointPhysicalWorkspace',checkpoint,null);
 const entries=recovered.itineraries.Site.audit.corridor_coverage;
 assert.equal(entries.length,1);assert.equal(entries[0].day,2);assert.equal(entries[0].source_day,3);assert.equal(entries[0].source_date,'17/06/2027');
 assert.equal(recovered.itineraries.Unrelated.audit,undefined);
 const overview=run('corridorReviewEntries',recovered);
 assert.equal(overview.length,1);assert.equal(overview[0].date,'17/06/2027');
});
test('review does not disappear when an older richer cache wins',()=>{
 const cached={trip_id:'qa',destinations:[{city:'Base'},{city:'Other'}],itineraries:{}};
 const recovery={trip_id:'qa',destinations:[{city:'Base'}],itineraries:checkpoint.itineraries};
 const result=run('chooseRicherWorkspace',cached,recovery,'qa');
 assert.equal(result.destinations.length,2);assert.equal(result.corridor_reviews.length,1);assert.equal(cached.corridor_reviews,undefined);
 assert.equal(run('chooseRicherWorkspace',{...cached,trip_id:'other'},recovery,'qa').trip_id,'qa');
});
test('six languages surface missing stops and escape names; confirmed visits are not listed',()=>{
 const review=run('corridorReviewEntries',{itineraries:checkpoint.itineraries});
 const titles=['Paradas pendientes de revisar','Stops to review','Zu prüfende Stopps','Étapes à revoir','Paradas a revisar','Tappe da rivedere'];
 ['es','en','de','fr','pt-BR','it'].forEach((lang,i)=>{const html=run('corridorReviewMarkup',review,lang);assert.ok(html.includes(titles[i]));assert.ok(!html.includes('<Lake>'));assert.ok(!html.includes('Placed'));assert.ok(html.includes(lang==='pt-BR'?'Lago':'&lt;Lake&gt;'));});
 assert.equal(run('corridorReviewMarkup',[],'en'),'');
 assert.equal(run('corridorReviewEntries',{itineraries:{Legacy:{byDay:{}}}}).length,0);
});
test('overview and day views call the same notice and snapshot preserves source date',()=>{
 assert.match(source,/refreshOverviewCorridorReview\(\);scrollTo/);
 assert.match(source,/corridorReviewMarkup\(audit,uiLang\)\+html/);
 assert.match(fs.readFileSync(require('node:path').join(__dirname,'../public/planner.js'),'utf8'),/source_day:entry\.day,source_date:date/);
});