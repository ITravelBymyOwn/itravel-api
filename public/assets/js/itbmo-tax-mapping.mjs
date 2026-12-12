import {publishedForms} from './itbmo-tax-catalog.mjs';
import {annotateCatalog} from './itbmo-tax-form-rules.mjs';
const professional=['SI: NO:','Número de documento de identificación','Nombre','Nombre del Colegio Profesional al que se encuentra incorporado','Número de carné de agremiado'];
const amount=value=>{
 const s=String(value??''); if(!/^-?\d+(?:\.\d{1,5})?$/.test(s))return null;
 const neg=s.startsWith('-'),[whole,dec='']=s.replace('-','').split('.');
 return (neg?-1n:1n)*(BigInt(whole)*100000n+BigInt(dec.padEnd(5,'0')));
};
const format=n=>{const sign=n<0n?'-':'';n=n<0n?-n:n;const c=(n+500n)/1000n;return sign+(c/100n)+'.'+String(c%100n).padStart(2,'0');};
function add(rows,codes){const selected=rows.filter(r=>codes.includes(r.code));if(!selected.length)return null;let sum=0n;for(const row of selected){const n=amount(row.amount);if(n===null)return null;sum+=n;}return format(sum);}
export function publishedTaxCatalog(tax,period){
 const base=publishedForms[tax].sections.map(s=>({...s,fields:s.fields.map(f=>({...f}))}));
 if((tax==='iva'&&period>='2027-01')||(tax==='isu'&&period>='2026'))base.push({title:(tax==='iva'?'V. ':'')+'Profesional que elaboró esta autoliquidación con carácter de declaración jurada',fields:professional.map((label,i)=>({label,kind:i===0?'choice':'text'}))});
 return annotateCatalog(tax,base);
}
export function buildTaxReferences(tax,period,sheet,crc,sources){
 const result=new Map(),set=(label,value,source,scope)=>{if(value!==null&&value!==undefined&&String(value)!=='')result.set((scope??'unique')+':'+label,{value:String(value),source,status:'Referencia contable · revisar'});};
 const reports=sources?.reports||[],crcReport=reports.find(r=>r.currency==='CRC');
 const otherCurrency=reports.some(r=>r.currency!=='CRC'&&((r.position?.rows||[]).length||(r.results?.rows||[]).length));
 const warnings=[];
 if(sources?.status!=='reference')warnings.push('Respaldo adicional no disponible: no se completan importes.');
 if(otherCurrency)warnings.push('Hay cuentas con saldos o resultados en otras monedas; los totales CRC parciales no equivalen al cierre fiscal.');
 if(!crcReport?.opening_posted)warnings.push('Apertura en CRC no contabilizada o no disponible; los saldos de cierre no se proponen como patrimonio definitivo.');
 if(sheet.expense_review_count)warnings.push('Existen gastos pendientes de clasificación fiscal.');
 if(sheet.unposted_sales)warnings.push('Existen ventas de prueba sin asiento.');
 if(crc?.missing)warnings.push('Hay operaciones sin conversión BCCR.');
 const proposals={};
 if(crc?.entries>0&&!crc.missing&&crc.amount_crc!=null){
  if(tax==='iva'){set('Monto del impuesto ventas generales',crc.amount_crc,'Diario · 2200, ventas y devoluciones vinculadas; no incluye otros débitos fiscales',2);proposals.debit={value:String(crc.amount_crc),source:'Ventas y devoluciones contabilizadas; revisar alcance fiscal'};}
  else {proposals.base={value:String(crc.amount_crc),source:'Resultado contable antes del impuesto; requiere ajustes fiscales y deducibilidad'};}
 }
 if(tax==='iva'){
  const sales=sources?.sales;
  if(sales?.domestic_13_base!=null){set('Total ventas a 13%',sales.domestic_13_base,'Ventas de checkout aceptadas y contabilizadas en CRC; verificar tarifa y demás operaciones',2);set('Monto de impuesto a 13%',sales.domestic_13_tax,'Diario 2200 de ventas aceptadas del checkout',2);}
  if(sales?.review||sales?.truncated)warnings.push('Hay ventas, devoluciones o exportaciones cuya tarifa/clasificación requiere revisión antes de asignar las casillas.');
  const docs=sources?.documents;
  if(docs?.eligible_crc_tax!=null){set('Total impuesto soportado',docs.eligible_crc_tax,'Solo comprobantes nacionales CRC marcados elegibles; no equivale necesariamente al crédito fiscal',9);proposals.credit={value:docs.eligible_crc_tax,source:'IVA documentado elegible en CRC · revisar proporcionalidad, conciliación y notas'};}
  if(docs?.truncated||docs?.foreign||docs?.notes||docs?.pending)warnings.push('Hay comprobantes que requieren revisión adicional o no se cubren en la referencia nacional CRC.');
 }else if(crcReport && !otherCurrency){
  const pos=crcReport.position?.rows||[],inc=crcReport.results?.rows||[];
  if(crcReport.opening_posted){
   set('Efectivo, bancos, inversiones transitorias, documentos y cuentas por cobrar',add(pos,['1100','1101','1110','1111','1120','1200','1210']),'Mayor CRC · cuentas 1100–1210 seleccionadas');
   set('Activos fijos',add(pos,['1500','1590']),'Mayor CRC · equipo neto de depreciación');
   set('Total activo neto',crcReport.position.assets,'Balance CRC');set('Total pasivos',crcReport.position.liabilities,'Balance CRC');
   set('Total patrimonio',add([{code:'e',amount:crcReport.position.equity},{code:'r',amount:crcReport.position.accumulated_result}],['e','r']),'Balance CRC · patrimonio y resultado acumulado');
  }
  set('Venta de bienes y servicios (excepto servicios profesionales)',add(inc,['4100','4300']),'Mayor CRC · ventas netas y devoluciones');
  set('Comisiones',add(inc,['4200']),'Mayor CRC · comisiones de afiliados');
  set('Otros ingresos diferentes a los anteriores',add(inc,['4400']),'Mayor CRC · ganancia cambiaria, revisar tratamiento');
  set('Total renta bruta',crcReport.results.income,'Ingresos contables CRC; verificar exclusiones fiscales');
  set('Gastos de ventas y administrativos',add(inc,['6100','6200','6300','6400']),'Mayor CRC · gastos operativos; deducibilidad por confirmar');
  set('Depreciaciones, amortización y agotamiento',add(inc,['6500']),'Mayor CRC · depreciación contable; ajustar fiscalmente');
  set('Otros costos, gastos y deducciones permitidos por ley',add(inc,['5100','5200','5300','6600']),'Mayor CRC · costos directos y pérdida cambiaria; deducibilidad por confirmar');
 }
 // Saved internal worksheet values are human-confirmed inputs, not filing results.
 if(sheet.revision&&sheet.inputs){
  if(tax==='iva')set('Total crédito fiscal para el IVA',sheet.inputs.credit,'Borrador interno guardado; contrastar con compras y cálculo OVi',17);
  else{
   set('Monto no sujeto aplicado al monto al salario (acumulado anual)',sheet.inputs.used_exemption,'Borrador interno guardado; verificar certificación salarial',4);
   const base=amount(sheet.inputs.base);
   if(base!==null){set('Renta neta',format(base>0n?base:0n),'Renta fiscal del borrador guardado; contrastar conciliación',4);set('Pérdida neta',format(base<0n?-base:0n),'Renta fiscal del borrador guardado; contrastar conciliación',4);}
  }
 }
 const catalog=publishedTaxCatalog(tax,period);
 const counts=new Map(); for(const g of catalog)for(const f of g.fields)counts.set(f.label,(counts.get(f.label)||0)+1);
 return {sections:catalog.map((s,i)=>({...s,fields:s.fields.map(f=>({...f,reference:result.get(i+':'+f.label)||(counts.get(f.label)===1?result.get('unique:'+f.label):null)||null}))})),warnings,proposals};
}
