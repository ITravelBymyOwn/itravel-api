import test from 'node:test';
import assert from 'node:assert/strict';
import {taxInputDefinitions,taxResultRows,taxValuePresent} from '../public/assets/js/itbmo-tax-overview.mjs';
test('separate IVA and renta definitions exactly match current internal calculation inputs',()=>{
 assert.deepEqual(taxInputDefinitions('iva').map(x=>x[0]),['debit','credit','carry']);
 assert.deepEqual(taxInputDefinitions('isu').map(x=>x[0]),['base','used_exemption','credits','payments']);
 assert.equal(taxResultRows('iva',null).length,2);assert.equal(taxResultRows('isu',null).length,5);
});
test('unprepared declaration displays pending rather than fabricated zeros; genuine zero stays numeric',()=>{
 assert.ok(taxResultRows('iva',null).every(x=>x[1]===null));
 assert.ok(taxResultRows('isu',{}).every(x=>x[1]===null));
 assert.deepEqual(taxResultRows('iva',{payable:'0.00',credit_balance:'12.34'}),[['Saldo estimado por pagar','0.00'],['Saldo estimado a favor','12.34']]);
 assert.equal(taxValuePresent('0.00'),true);assert.equal(taxValuePresent(0),true);assert.equal(taxValuePresent(null),false);assert.equal(taxValuePresent(''),false);
 assert.deepEqual(taxResultRows('isu',{gross:'100.00'})[1],['Impuesto antes de créditos','100.00']);
});
