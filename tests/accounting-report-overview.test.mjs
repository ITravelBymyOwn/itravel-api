import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultReportCurrency,completeAccountRows,journalPageRows,loadOnce } from '../public/assets/js/itbmo-report-overview.mjs';
test('default authorized currency, CRC preferred; no unsupported fallback',()=>{
  assert.equal(defaultReportCurrency([{currency:'USD'},{currency:'CRC'}]),'CRC');
  assert.equal(defaultReportCurrency([{currency:'EUR'},{currency:'USD'}]),'EUR');
  assert.equal(defaultReportCurrency([]),'');
});
test('all account rows, including inactive historical and postable without activity; no parent totals double counted',()=>{
  const chart=[{code:'1000',name:'Activos',postable:false},{code:'1100',name:'Bancos',postable:true},{code:'1200',name:'Clientes',postable:true}];
  const posted=[{code:'1100',name:'Bancos',initial:'50.00',debit:'100.00',credit:'0.00',closing:'150.00'},{code:'1990',name:'Cuenta histórica',initial:'-12.00',debit:'0.00',credit:'0.00',closing:'-12.00'}];
  const rows=completeAccountRows(chart,posted);
  assert.deepEqual(rows.map(r=>r.code),['1100','1200','1990']);
  assert.equal(rows[0].closing,'150.00');assert.equal(rows[1].closing,'0.00');assert.equal(rows[1].hasReportedBalance,false);assert.equal(rows[2].closing,'-12.00');
  assert.equal(completeAccountRows(chart,[]).length,2);assert.deepEqual(completeAccountRows([],[]),[]);
});
test('journal lists every posted line exactly once, retaining references, signs and precision',()=>{
  const entries=[{id:'A',entry_date:'2026-12-11',currency:'CRC',billing_capture_reference:'sale-1',lines:[{code:'1100',account:{name:'Bancos'},debit:'123.45',credit:'0.00'},{code:'4100',account:{name:'Ingresos'},debit:'0.00',credit:'123.45'}]},
    {id:'B',entry_date:'2026-12-11',currency:'CRC',lines:[{code:'1200',debit:'1.00001',credit:'0.00'}]}];
  const rows=journalPageRows(entries);assert.equal(rows.length,3);assert.deepEqual(rows[0],['A','2026-12-11','sale-1','CRC','1100','Bancos','123.45','0.00']);assert.equal(rows[1][7],'123.45');assert.equal(rows[2][2],'B');assert.equal(rows[2][6],'1.00001');assert.deepEqual(journalPageRows([]),[]);
});
test('lazy activation only requests once per created view; fresh entity creates new loader',()=>{
  let calls=0;const first=loadOnce(()=>++calls),second=loadOnce(()=>++calls);
  assert.equal(calls,0);first();first();assert.equal(calls,1);second();first();assert.equal(calls,2);
});
