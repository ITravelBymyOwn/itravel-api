// Navegación de administración: no concede permisos ni solicita datos.
// El módulo contable conserva el control de acceso y cada formulario original.
export const businessSections = Object.freeze({
  inicio: [], ingresos: ['afiliados','consultas','ventas'],
  gastos: ['comprobantes','consultas','archivo'],
  tesoreria: ['pago-colaborador','consultas','movimientos'],
  contabilidad: ['configuracion-contable','consultas','movimientos'],
  estados: ['estados-financieros'],
  declaraciones: ['iva-renta'],
  tributacion: ['fiscal-profile','tipo-cambio'],
  documentos: ['consultas','archivo']
});
const canonicalGroup = Object.freeze({
  afiliados:'ingresos', ventas:'ingresos', comprobantes:'gastos', archivo:'documentos',
  'pago-colaborador':'tesoreria', movimientos:'tesoreria','configuracion-contable':'contabilidad',
  'iva-renta':'declaraciones','tipo-cambio':'tributacion','fiscal-profile':'tributacion', consultas:'contabilidad', 'estados-financieros':'estados'
});
export function sectionForHash(hash, current='inicio', ancestorId=null) {
  const name = String(hash || '').replace(/^#/,'');
  if (name.startsWith('bc-') && Object.hasOwn(businessSections,name.slice(3))) return name.slice(3);
  if (!name) return 'inicio';
  if (/^report-(balance|resultados|patrimonio|fondos|comprobacion|mayor|diario|cobrar|pagar)$/.test(name)) return 'estados';
  const id = ancestorId || name;
  if (businessSections[current]?.includes(id)) return current;
  return canonicalGroup[id] || current;
}
export function mountBusinessNavigation(doc=document, win=window) {
  const ledger=doc.getElementById('ledger'), nav=doc.getElementById('business-navigation'), home=doc.getElementById('business-home');
  if (!ledger || !nav || !home) return null;
  const controls=Array.from(nav.querySelectorAll('[data-business-section]'));
  const ids=new Set(Object.values(businessSections).flat());
  let current='inicio';
  for(const id of ids)doc.getElementById(id)?.classList.add('bc-managed');
  function render(hash=win.location.hash) {
    const id=String(hash||'').replace(/^#/,'');
    const target=doc.getElementById(id);
    const ancestor=target?.closest('.bc-managed')?.id;
    current=sectionForHash(hash,current,ancestor);
    for(const sectionId of ids){
      const node=doc.getElementById(sectionId);
      if(node)node.classList.toggle('bc-active',businessSections[current].includes(sectionId));
    }
    home.hidden=current!=='inicio';
    for(const control of controls){
      if(control.dataset.businessSection===current)control.setAttribute('aria-current','page');
      else control.removeAttribute('aria-current');
    }
    win.dispatchEvent(new CustomEvent('itbmo-business-section',{detail:current}));
    // Deep links into existing details keep their state and scroll after reveal.
    if (id.startsWith('bc-') && !ledger.hidden) win.requestAnimationFrame(()=>nav.scrollIntoView({block:'start'}));
    if(target && ancestor && businessSections[current].includes(ancestor)){
      const card=doc.getElementById(ancestor);
      if(card?.tagName==='DETAILS')card.open=true;
      win.requestAnimationFrame(()=>{ if (!ledger.hidden) target.scrollIntoView({block:'start'}); });
    }
  }
  ledger.classList.add('bc-navigation-ready');
  win.addEventListener('hashchange',()=>render());
  render();
  return {render};
}
if (typeof window!=='undefined' && typeof document!=='undefined') mountBusinessNavigation();
