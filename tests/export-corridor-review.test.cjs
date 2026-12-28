const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../public/planner.js'),'utf8');
const helpers=source.slice(source.indexOf('function _excelItineraryRowHeight_('),source.indexOf('async function exportItineraryToXLSX('));
const ctx=vm.createContext({parseDMY:v=>{const m=String(v).match(/^(\d{2})\/(\d{2})\/(\d{4})$/);return m?new Date(+m[3],+m[2]-1,+m[1]):null}});
vm.runInContext(helpers,ctx);
const run=(fn,...args)=>ctx[fn](...args);
const report={requiresReview:true,selected:[{id:'a',name:'Lake Kleifarvatn',labels:{fr:'Lac de Kleifarvatn',pt:'Lago Kleifarvatn'},state:'not_found_in_generated_rows'},{id:'b',name:'Already placed',state:'placed'}],excludedVisited:[{id:'c',name:'Excluded lagoon'}],ambiguous:[{name:'Combined visit'}]};
const entry={day:3,unit_id:'u1',excursion_id:'reykjanes',report};
const sourceItineraries={Base:{audit:{corridor_coverage:[entry,entry,{...entry,day:4,unit_id:'u2'}]},byDay:{3:[{activity:'Original activity'}]}},Legacy:{byDay:{1:[{}]}}};
const dateFor=(source,day)=>day===3?'17/06/2027':'18/06/2027';
test('exports retain precise day and all finding classes without changing generated activities or duplicating audit entries',()=>{
 const before=JSON.stringify(sourceItineraries);
 const rows=run('_corridorExportReviewRows_',sourceItineraries,'fr',dateFor);
 assert.equal(rows.length,6);
 assert.equal(rows[0].name,'Lac de Kleifarvatn');assert.equal(rows[0].date,'17/06/2027');
 assert.equal(rows[3].date,'18/06/2027');assert.deepEqual(Array.from(rows.slice(0,3),x=>x.kind),['missing','excluded','ambiguous']);
 assert.ok(!rows.some(x=>x.name==='Already placed'));assert.equal(JSON.stringify(sourceItineraries),before);
});
test('legacy and complete trips have no fabricated reviews; stamped source dates win',()=>{
 const rows=run('_corridorExportReviewRows_',{Legacy:{byDay:{}},Complete:{audit:{corridor_coverage:[{...entry,report:{requiresReview:false}}]}}},'en',dateFor);
 assert.equal(rows.length,0);
 const stamped=run('_corridorExportReviewRows_',{Base:{audit:{corridor_coverage:[{...entry,source_date:'02/07/2027'}]}}},'pt-BR',dateFor);
 assert.equal(stamped[0].name,'Lago Kleifarvatn');assert.equal(stamped[0].date,'02/07/2027');
});
test('all six document packs contain localized review headings, fields and findings',()=>{
 const titles=['Paradas pendientes de revisar','Stops to review','Zu prüfende Stopps','Étapes à revoir','Paradas a revisar','Tappe da rivedere'];
 ['es','en','de','fr','pt','it'].forEach((lang,i)=>{const copy=run('_corridorExportReviewCopy_',lang);assert.equal(copy.title,titles[i]);assert.ok(copy.sheet.length<=31);assert.ok(copy.detail.length>90);for(const field of ['date','day','stop','finding','missing','excluded','ambiguous','appendix','sheetLink'])assert.ok(copy[field]);});
});
function fakeSheet(){
 const cells=new Map(),rows=new Map(),cols=new Map(),merges=[];
 const cell=key=>{if(!cells.has(key))cells.set(key,{});return cells.get(key)};
 const row=key=>{if(!rows.has(key))rows.set(key,{eachCell(fn){this.values.forEach((v,i)=>fn(cell(key+':'+i)))}});return rows.get(key)};
 return {cells,rows,cols,merges,getCell:cell,getRow:row,getColumn(i){if(!cols.has(i))cols.set(i,{});return cols.get(i)},mergeCells(v){merges.push(v)},addRow(values){const r=row(Math.max(5,...rows.keys())+1);r.values=values;return r;}};
}
test('Excel review has its own worksheet, frozen headers, text values and no sheet for complete journeys',()=>{
 const summary=fakeSheet(),created=[];
 const workbook={addWorksheet(name,opts){const sheet=fakeSheet();created.push({name,opts,sheet});return sheet;}};
 const copy=run('_corridorExportReviewCopy_','it');
 const rows=run('_corridorExportReviewRows_',sourceItineraries,'it',dateFor);
 run('_appendCorridorReviewWorksheet_',workbook,summary,[],copy);assert.equal(created.length,0);assert.equal(summary.merges.length,0);
 run('_appendCorridorReviewWorksheet_',workbook,summary,rows,copy);assert.equal(created.length,1);assert.equal(created[0].opts.views[0].ySplit,5);
 assert.ok(summary.getCell('B20').value.includes(copy.sheetLink));const sheet=created[0].sheet;
 assert.deepEqual(Array.from(sheet.getRow(6).values),['17/06/2027',3,'Lake Kleifarvatn',copy.missing]);
 assert.equal(sheet.getRow(11).values[0],'18/06/2027');assert.equal(sheet.autoFilter.to.row,11);
 assert.ok(sheet.getRow(6).height>=24);
});
test('PDF review appendix paginates large findings lists inside margins and repeats explanation',()=>{
 const W=595,H=842,pages=[];let fontSize=10;
 const doc={addPage(){pages.push([])},setFillColor(){},rect(){},setTextColor(){},setDrawColor(){},line(x,y,x2,y2){assert.ok(y<=H-37);},text(lines,x,y){const arr=Array.isArray(lines)?Array.from(lines):[lines];assert.ok(y>=15);assert.ok(y+(arr.length-1)*fontSize*1.4<=H-37);assert.ok(x>=34&&x<W-34);pages.at(-1).push(...arr);}};
 const font=(style,size)=>{fontSize=size;};
 const wrapped=(text,style,size,width)=>{font(style,size);const max=Math.floor(width/(size*.62));const out=[];let line='';for(const word of String(text).split(/\s+/)){if(line&&line.length+word.length+1>max){out.push(line);line='';}line+=(line?' ':'')+word;}if(line)out.push(line);return out;};
 const copy=run('_corridorExportReviewCopy_','de');
 run('_appendCorridorReviewPdf_',doc,[],copy,{W,H,font,wrapped});assert.equal(pages.length,0);
 const rows=Array.from({length:90},(_,i)=>({date:'17/06/2027',day:3,kind:'missing',name:'STOP-'+i+' '+('Sehr langer Name '.repeat(i%12+1))}));
 run('_appendCorridorReviewPdf_',doc,rows,copy,{W,H,font,wrapped});assert.ok(pages.length>2);
 for(const page of pages){assert.ok(page.join(' ').includes('Zu prüfende Stopps'));assert.ok(page.join(' ').includes('Der Grund ist nicht bestätigt'));}
 for(let i=0;i<rows.length;i++)assert.equal(pages.flat().filter(line=>line.startsWith('STOP-'+i+' ')).length,1);
});
test('production export paths attach review data separately before writing files and PDF dates are marked',()=>{
 assert.match(source,/_appendCorridorReviewWorksheet_\(workbook,summary,reviewRows,_corridorExportReviewCopy_\(language\)\);\s*const buffer=await workbook.xlsx.writeBuffer/);
 assert.match(source,/_appendCorridorReviewPdf_\(doc,reviewRows,reviewCopy,\{W,H,font,wrapped\}\);\s*const total=doc.getNumberOfPages/);
 assert.match(source,/if\(reviewDates.has\(day.date\)\)/);
});