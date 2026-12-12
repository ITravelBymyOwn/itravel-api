import test from 'node:test';
import assert from 'node:assert/strict';
import {publishedTaxCatalog,buildTaxReferences} from '../public/assets/js/itbmo-tax-mapping.mjs';
import {collectTaxSources} from '../api/_lib/accounting-tax-sources.js';
const fields=(t,p)=>publishedTaxCatalog(t,p).flatMap(g=>g.fields);
test('published 150 and 101 labels, order and professional version boundary',()=>{
 assert.equal(fields('iva','2026-12').length,270);
 assert.equal(fields('iva','2027-01').length,275);
 assert.equal(fields('isu','2025').length,46);
 assert.equal(fields('isu','2026').length,51);
 assert.equal(fields('iva','2026-12')[3].label,'Total ventas a 0,5%');
 assert.ok(fields('isu','2026').some(f=>f.label==='Deducción única del 25%'));
 assert.ok(fields('iva','2026-12').some(f=>f.label==='Saldo a favor del periodo'));
});
test('ledger references stay provisional; empty sources never invent figures',()=>{
 const empty=buildTaxReferences('iva','2026-12',{},{entries:0},{status:'reference',reports:[],documents:{}});
 assert.equal(empty.sections.flatMap(x=>x.fields).filter(f=>f.reference).length,0);
 assert.deepEqual(empty.proposals,{});
 const iva=buildTaxReferences('iva','2026-12',{expense_review_count:1},{entries:1,missing:0,amount_crc:'130.00'},{status:'reference',reports:[],documents:{eligible_crc_tax:'55.00',pending:1}});
 assert.equal(iva.proposals.debit.value,'130.00');assert.equal(iva.proposals.credit.value,'55.00');assert.ok(!iva.proposals.carry);
 assert.ok(iva.warnings.length>0);
});
test('annual references reconcile net sales, exclude foreign-currency partial totals',()=>{
 const crc={currency:'CRC',opening_posted:true,position:{rows:[{code:'1100',amount:'100.00'}],assets:'100.00',liabilities:'0.00',equity:'100.00',accumulated_result:'0.00'},results:{income:'90.00',rows:[{code:'4100',amount:'100.00'},{code:'4300',amount:'-10.00'}]}};
 let r=buildTaxReferences('isu','2026',{},{entries:1,missing:0,amount_crc:'90.00'},{status:'reference',reports:[crc]});
 assert.equal(r.sections.flatMap(g=>g.fields).find(f=>f.label.startsWith('Venta de bienes')).reference.value,'90.00');
 assert.equal(r.proposals.base.value,'90.00');
 r=buildTaxReferences('isu','2026',{},{entries:1,missing:1,amount_crc:null},{status:'reference',reports:[crc,{currency:'USD',position:{rows:[{}]},results:{rows:[]}}]});
 assert.equal(r.sections.flatMap(g=>g.fields).find(f=>f.label.startsWith('Venta de bienes')).reference,null);
 assert.deepEqual(r.proposals,{});
});
test('read-only fiscal-source collection excludes foreign, credit notes and unconfirmed documents',async()=>{
 const calls=[];
 const rest=async(path,options)=>{calls.push([path,options]);if(path.startsWith('/accounting_entity_currencies?'))return [{currency:'CRC'}];
 if(path.startsWith('/accounting_journal_entries?'))return [];
 if(path.startsWith('/rpc/'))return {status:'ok',opening_posted:false,position:{rows:[]},results:{rows:[]}};
 return [{id:'not exposed',currency:'CRC',jurisdiction:'CR',document_kind:'invoice',vat_treatment:'eligible',tax:'13.00',subtotal:'100.00'},{currency:'CRC',jurisdiction:'CR',document_kind:'credit_note',vat_treatment:'eligible',tax:'3.00',subtotal:'10.00'},{currency:'USD',jurisdiction:'CR',document_kind:'invoice',vat_treatment:'eligible',tax:'13.00',subtotal:'100.00'},{currency:'CRC',jurisdiction:'CR',document_kind:'invoice',vat_treatment:'partial',tax:'5.00',subtotal:'30.00'}];};
 const r=await collectTaxSources(rest,{entity:'itbmo-cr',profile:'fixture',from:'2026-12-01',to:'2026-12-31'});
 assert.equal(r.documents.eligible_crc_tax,'13.00');assert.equal(r.documents.foreign,1);assert.equal(r.documents.notes,1);assert.equal(r.documents.pending,1);assert.ok(!JSON.stringify(r).includes('not exposed'));assert.equal(calls.length,4);
});
test('accepted posted checkout subset produces 13% reference, refunds block allocation',async()=>{
 let refund=false;
 const line=(code,debit,credit)=>({code,debit,credit});
 const rest=async(path)=>{
 if(path.startsWith('/accounting_entity_currencies?'))return [{currency:'CRC'}];
 if(path.startsWith('/rpc/'))return {status:'ok',opening_posted:true,position:{rows:[]},results:{rows:[]}};
 if(path.startsWith('/accounting_documents?'))return [];
 return [{currency:'CRC',source_rule:'paypal_itinerary_sale_v1',billing:{territorial_treatment:'domestic',fiscal_status:'accepted',document_type:'01',net_amount:'100.00',vat_amount:'13.00'},lines:[line('4100','0.00','100.00'),line('2200','0.00','13.00')]},...(refund?[{refund_sale_entry_id:'a'}]:[])];
 };
 const args={entity:'itbmo-cr',profile:'fixture',from:'2026-12-01',to:'2026-12-31'};
 let r=await collectTaxSources(rest,args);assert.equal(r.sales.domestic_13_base,'100.00');assert.equal(r.sales.domestic_13_tax,'13.00');
 refund=true;r=await collectTaxSources(rest,args);assert.equal(r.sales.domestic_13_base,null);
});

test('same label in month, prior year and annual close never inherits monthly reference',()=>{
 const r=buildTaxReferences('iva','2026-12',{},{entries:1,missing:0,amount_crc:'13.00'},{status:'reference',reports:[],sales:{domestic_13_base:'100.00',domestic_13_tax:'13.00'},documents:{eligible_crc_tax:'4.00'}});
 const monthly=r.sections[2].fields.find(x=>x.label==='Total ventas a 13%');
 assert.equal(monthly.reference.value,'100.00');
 for(const section of [7,15])assert.equal(r.sections[section].fields.find(x=>x.label==='Total ventas a 13%').reference,null);
 assert.equal(r.sections[17].fields.find(x=>x.label==='Monto del impuesto ventas generales').reference,null);
 assert.equal(r.sections[9].fields.find(x=>x.label==='Total impuesto soportado').reference.value,'4.00');
 assert.equal(r.sections[11].fields.find(x=>x.label==='Total impuesto soportado').reference,null);
 assert.equal(new Set(r.sections.flatMap(x=>x.fields.map(f=>f.key))).size,270);
});
