import test from 'node:test';
import assert from 'node:assert/strict';
import {publishedTaxCatalog} from '../public/assets/js/itbmo-tax-mapping.mjs';
import {computeAnnexFields,matrixVariants,normalizeAmount,formatAmount} from '../public/assets/js/itbmo-tax-form-rules.mjs';
const field=(s,n,l)=>s[n].fields.find(f=>f.label===l);
test('annex amounts and rates have exact decimal arithmetic and no silent zero',()=>{
 assert.equal(normalizeAmount('1,25'),125n);
 assert.equal(normalizeAmount(''),null);assert.equal(normalizeAmount('1.234,56'),null);
 assert.equal(formatAmount(-125n),'-1,25');
 const s=publishedTaxCatalog('iva','2026-12');
 const values=new Map([[field(s,2,'Total ventas a 13%').key,'100,01']]);
 const result=computeAnnexFields('iva',s,values);
 assert.equal(result.get(field(s,2,'Monto de impuesto a 13%').key),'13,00');
 assert.equal(result.has(field(s,2,'Total ventas generales').key),false);
 assert.equal(result.has(field(s,7,'Total ventas a 13%').key),false);
});
test('matrix rates use templates without replacing destination rate; unique keys',()=>{
 const s=publishedTaxCatalog('iva','2026-12');
 const variants=matrixVariants(s[12].fields,'13',12);
 assert.equal(variants.length,24);
 assert.equal(variants[0].label,'Importe de compras realizadas a 13% destinadas a ventas 0,5%');
 assert.ok(variants.every(f=>f.derived&&f.reference===null));
 assert.equal(new Set(variants.map(f=>f.key)).size,24);
 assert.deepEqual(matrixVariants(s[12].fields,'2',12),[]);
});
test('annual balance sum requires all components, and 25% stays blocked',()=>{
 const s=publishedTaxCatalog('isu','2026');
 const values=new Map(s[1].fields.slice(0,4).map((f,i)=>[f.key,String(i*100)]));
 assert.equal(computeAnnexFields('isu',s,values).get(field(s,1,'Total activo neto').key),'600,00');
 assert.equal(field(s,3,'Deducción única del 25%').role,'blocked');
 assert.equal(field(s,0,'Número de formulario').role,'prefilled');
 assert.equal(field(s,5,'Total impuesto determinado').role,'calculated');
});
