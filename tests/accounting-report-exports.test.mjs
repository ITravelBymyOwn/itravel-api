import test from 'node:test';
import assert from 'node:assert/strict';
import {makeWorkbook,makePdf,makeCsv,numericCell} from '../public/assets/js/itbmo-report-export.mjs';
import {sectionForHash} from '../public/assets/js/itbmo-business-navigation.mjs';
const fixture={title:'Estado de situación financiera',notes:['Borrador · CRC'],tables:[{title:'Detalle',headers:['Cuenta','Importe'],rows:[['=1+1',1234.56],...Array.from({length:80},(_,i)=>['Cuenta '+i,i])]}]};
test('navegación de nueve informes y declaraciones separadas',()=>{
 for(const key of ['balance','resultados','patrimonio','fondos','comprobacion','mayor','diario','cobrar','pagar'])assert.equal(sectionForHash('#report-'+key),'estados');
 assert.equal(sectionForHash('#iva-renta'),'declaraciones');assert.equal(sectionForHash('#tipo-cambio'),'tributacion');
});
test('formato de exportación, precisión y texto no ejecutable',async()=>{
 assert.equal(numericCell('1234.56'),1234.56);assert.equal(numericCell('9999999999999.12345'),'9999999999999.12345');
 const x=new Uint8Array(await makeWorkbook(fixture).arrayBuffer());assert.deepEqual([...x.slice(0,4)],[80,75,3,4]);
 const p=await makePdf(fixture).text();assert.match(p,/^%PDF-1.4/);assert.match(p,/\/Count [2-9]/);
 assert.match(await makeCsv(fixture).text(),/'=1\+1/);
});
