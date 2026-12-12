// Published annex rules; internal keys are not Hacienda identifiers.
// No fiscal inference from a blank field, and no transfer of computed/prefilled values.
const rates=['0,5','1','2','3','4','13'];
export const taxAnnexSources={
 iva:{base:'https://www.imprentanacional.go.cr/pub/2025/09/02/ALCA113_02_09_2025.pdf#page=49',reform:'https://www.imprentanacional.go.cr/pub/2026/11/19/ALCA154_19_11_2026.pdf#page=133'},
 isu:{base:'https://direccionejecutiva.poder-judicial.go.cr/index.php/servicios/edictos/72-publicados-en-el-diario-oficial-la-gaceta-segun-articulos-81-y-172?download=497%3Adel-14-al-18-de-julio-2025-alcance-95-gaceta-140-del-30-de-julio-2025&start=40#page=115',reform:'https://www.imprentanacional.go.cr/pub/2026/11/20/COMP_20_11_2026.pdf#page=10'}
};
const annualAuto=new Set(['Total activo neto','Total renta bruta','Costo de ventas','Total costos, gastos y deducciones permitidos por ley','Renta neta','Pérdida neta','Renta neta después de exoneraciones','Impuesto sobre las utilidades','Impuesto de utilidades después de reducciones','Total impuesto determinado']);
export function fieldRole(tax,section,label){
 if((tax==='iva'&&section===18)||(tax==='isu'&&section===6))return label==='SI: NO:'?'input':'conditional';
 if(section===0)return label==='Periodo'?'period':'prefilled';
 if(tax==='isu'){
  if(label==='Deducción única del 25%')return 'blocked';
  return annualAuto.has(label)?'calculated':'input';
 }
 if(section===2)return /^(Monto de impuesto a |Total ventas generales|Monto del impuesto ventas generales)/.test(label)?'calculated':'input';
 if(section===7)return /^(Proporción |Total informado)/.test(label)?'calculated':'input';
 if(section===8)return /^(Impuesto soportado|Total compras .* identificadas y no identificadas)/.test(label)?'calculated':/ identificadas$/.test(label)&&!/ no identificadas$/.test(label)?'conditional':'input';
 if(section===9)return /^Total /.test(label)?'calculated':'input';
 if(section===10||section===11||section===13||section===15)return 'calculated';
 if(section===12)return /^Importe de compras realizadas/.test(label)?'input':'calculated';
 if(section===16)return /ajuste de bienes de capital/.test(label)?'input':'calculated';
 if(section===17)return /^(Débito por autorepercusión|Devolución del IVA|Total crédito fiscal para el IVA|Total gasto para utilidades)/.test(label)?'conditional':'calculated';
 return 'unverified';
}
export function annotateCatalog(tax,sections){
 return sections.map((s,si)=>({...s,fields:s.fields.map((f,fi)=>({...f,key:tax+':'+si+':'+fi,role:fieldRole(tax,si,f.label),
  kind: /^Proporción |^Tarifa de IVA aplicada$/.test(f.label)?'percent':f.kind}))}));
}
// Annex lists rate 2% as an example and explicitly describes X% for each purchase rate.
// Generated variants remain clearly labelled as normative template, not observed OVi fields.
export function matrixVariants(group,rate,section){
 if(!rates.includes(rate)||rate==='2'||![12,13,15].includes(section))return [];
 const examples=group.filter(f=>/^(Importe de compras realizadas a 2%|Crédito fiscal por compras (al|a) 2%|Importe de gasto para utilidades por compras al 2%|Importe compras 2%|Crédito fiscal compras a 2%|Gasto para utilidades de compras 2%)/.test(f.label));
 return examples.map(f=>({...f,key:f.key+':rate:'+rate,label:f.label.replace('2%',rate+'%'),derived:true,reference:null}));
}
export function normalizeAmount(value){
 const s=String(value??'').trim().replace(',','.');
 if(!/^-?\d{1,13}(?:\.\d{1,2})?$/.test(s))return null;
 const neg=s[0]==='-', [a,b='']=s.replace('-','').split('.'), n=BigInt(a)*100n+BigInt(b.padEnd(2,'0'));
 return neg?-n:n;
}
export function formatAmount(cents){if(cents===null)return null;const neg=cents<0n;const n=neg?-cents:cents;return (neg?'-':'')+n/100n+','+String(n%100n).padStart(2,'0');}
const sum=(values)=>values.some(v=>v===null)?null:values.reduce((a,b)=>a+b,0n);
function percent(n,r){if(n===null)return null;const neg=n<0n;const p=(neg?-n:n)*BigInt(r);return (neg?-1n:1n)*((p+500n)/1000n);}
const difference=(a,b)=>a===null||b===null?null:a-b;
// Calculate ONLY published relationships where the full set of operands is entered.
// Never infer an unentered amount is zero or substitute the ERP estimate for a fiscal total.
export function computeAnnexFields(tax,sections,values){
 const out=new Map();
 const section=(n)=>sections[n]?.fields||[];
 const field=(n,l)=>section(n).find(f=>f.label===l);
 const val=(n,l)=>{const f=field(n,l);return f?normalizeAmount(out.get(f.key)??values.get(f.key)):null;};
 const set=(n,l,v)=>{const f=field(n,l);if(f&&v!==null)out.set(f.key,formatAmount(v));};
 if(tax==='iva'){
  const suffixes=[...rates.map(r=>r+'%'),'4% (Servicios aéreos internacionales exclusivos)'];
  for(const label of suffixes){const r=Number(label.split('%')[0].replace(',','.'))*10;set(2,'Monto de impuesto a '+label,percent(val(2,'Total ventas a '+label),r));}
  const base=section(2).filter(f=>f.label.startsWith('Total ventas a ')).map(f=>val(2,f.label));
  const taxAmounts=section(2).filter(f=>f.label.startsWith('Monto de impuesto a ')).map(f=>val(2,f.label));
  const other=section(2).filter(f=>/^Total ventas (exentas|exoneradas|no sujetas|de bienes)/.test(f.label)).map(f=>val(2,f.label));
  set(2,'Total ventas generales gravadas',sum(base));set(2,'Total ventas generales',sum([...base,...other]));set(2,'Monto del impuesto ventas generales',sum(taxAmounts));
  for(const r of rates)set(8,'Impuesto soportado a '+r+'%',percent(val(8,'Total importe compras a '+r+'%'),Number(r.replace(',','.'))*10));
 }else{
  set(1,'Total activo neto',sum(section(1).slice(0,4).map(f=>val(1,f.label))));
  set(2,'Total renta bruta',sum(section(2).slice(0,7).map(f=>val(2,f.label))));
  const cost=sum([val(3,'Inventario inicial'),val(3,'Compras')]);set(3,'Costo de ventas',difference(cost,val(3,'Inventario final')));
  const expense=section(3).slice(3,-1).map(f=>f.role==='blocked'?0n:val(3,f.label));set(3,'Total costos, gastos y deducciones permitidos por ley',sum(expense));
  // Do not compute income-tax liability without validated fiscal adjustments, exclusions and credits.
 }
 return out;
}
