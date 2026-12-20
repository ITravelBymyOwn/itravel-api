/* Deterministic, read-only UI recommendations. No AI calls, approvals or sends. */
(function(root){
  'use strict';
  const integer = value => {
    if(typeof value!=='number' && !(typeof value==='string' && /^\d+$/.test(value)))return null;
    const n=Number(value);return Number.isSafeInteger(n)&&n>=0?n:null;
  };
  const percent=value=>{const n=integer(value);return n!==null&&n<=100?n:null;};
  function prospectAction(row,available=true){
    if(!row||row.stage==='archived')return {key:'archived',title:'Ficha archivada',description:'No se recomienda contacto. Revisa su estado si necesitas reactivarla.',target:'followup',rank:90};
    if(['overdue','today'].includes(row.followup_state))return {key:'due',title:'Atender seguimiento',description:row.followup_state==='overdue'?'La fecha de seguimiento ya venció.':'El seguimiento está previsto para hoy.',target:'followup',rank:0};
    const s=row.astra_evaluation;
    if(!available)return {key:'unavailable',title:'Consultar evaluación',description:'No se pudo comprobar el estado de la evaluación. Actualiza antes de decidir.',target:'evaluate',rank:80};
    if(!s)return {key:'new',title:'Evaluar oportunidad',description:'Comprueba las fuentes para entender el potencial comercial.',target:'evaluate',rank:40};
    if(s.prospect_version!==row.version||row.astra_current_version!=null&&row.astra_current_version!==row.version)return {key:'stale',title:'Actualizar evaluación',description:'La ficha cambió desde que se evaluó. El resultado anterior es histórico.',target:'evaluate',rank:20};
    if(s.comparable!==true||percent(s.observed_score)===null||percent(s.coverage)===null)return {key:'research',title:'Completar evidencia',description:'No hay evidencia suficiente para comparar su potencial.',target:'evaluate',rank:30};
    if(!s.reviewed_at)return {key:'review',title:'Revisar evaluación',description:'Comprueba las razones de VELYRA antes de decidir.',target:'evaluate',rank:10};
    if(s.recommendation==='low_fit_review'||s.observed_score<45)return {key:'low',title:'Revisar encaje limitado',description:'La evaluación no respalda priorizar este contacto.',target:'evaluate',rank:70};
    if(s.recommendation==='research'||!['priority_review','review'].includes(s.recommendation))return {key:'research',title:'Completar evidencia',description:'La recomendación no es concluyente.',target:'evaluate',rank:30};
    return {key:'channel',title:'Revisar canales profesionales',description:'Evaluación revisada. Verifica el canal, sus reglas y el permiso antes de contactar.',target:'contact',rank:s.recommendation==='priority_review'?15:35};
  }
  function todayAction({due=null,contact=null,pending=null,campaigns=null}={}){
    if(integer(due)>0)return {key:'due',title:'Atiende tus seguimientos',description:'Tienes prospectos con fecha de seguimiento de hoy o vencida.',action:'Ver seguimientos'};
    if(integer(contact)>0)return {key:'contact',title:'Revisa las tareas de contacto',description:'Hay revisiones internas programadas para hoy o vencidas.',action:'Abrir agenda de contacto'};
    if(integer(pending)>0)return {key:'inbox',title:'Revisa los borradores de VELYRA',description:'Hay propuestas pendientes de aprobación interna.',action:'Revisar mensajes'};
    if([due,contact,pending].some(v=>integer(v)===null)||!Array.isArray(campaigns))return {key:'refresh',title:'Comprueba las tareas pendientes',description:'No se han podido comprobar todos los datos. Actualiza la agenda antes de decidir.',action:'Actualizar agenda'};
    if(campaigns.some(c=>c.state==='active'||c.state==='draft'))return {key:'campaign',title:'Continúa una campaña',description:'Revisa las acciones disponibles en una campaña abierta.',action:'Ver campañas'};
    return {key:'create',title:'Crea tu primera campaña',description:'Define el mercado, idioma y objetivo para empezar a buscar aliados.',action:'Crear campaña'};
  }
  const activityFields=[['prospects','Con actividad'],['contacted','Contactados'],['replied','Respondieron'],['demos','Demostraciones'],['invited','Invitados'],['converted','Vinculados']];
  function campaignActivity(campaign){
    const values=activityFields.map(([key,label])=>({key,label,count:integer(campaign?.[key])}));
    const max=Math.max(0,...values.map(x=>x.count??0));
    return values.map(x=>({...x,width:x.count===null?null:max?Math.round(x.count/max*100):0}));
  }
  function campaignNext({current,busy,uncertain,search,triage,contact,draft,hasDraft,hasCandidates}={}){
    if(!current)return {key:'inactive',title:'Estrategia no vigente',description:'Revisa la configuración o el historial; no se ejecutan acciones.'};
    if(busy)return {key:'wait',title:'Consultando o procesando',description:'Espera a que termine esta acción.'};
    if(uncertain)return {key:'refresh',title:'Comprueba el estado',description:'Hay un resultado en curso o incierto. No repitas una operación automáticamente.'};
    if(search)return {key:'search',title:'Investigar oportunidades',description:'Completa las búsquedas de esta estrategia.'};
    if(triage)return {key:'triage',title:'Priorizar oportunidades',description:'La IA evalúa los hallazgos disponibles.'};
    if(contact)return {key:'contact',title:'Identificar canales',description:'Busca canales profesionales candidatos y verifica su finalidad.'};
    if(draft)return {key:'draft',title:'Preparar borradores',description:'Genera propuestas en el idioma seleccionado, sin enviarlas.'};
    if(hasDraft)return {key:'review',title:'Revisar borradores',description:'Comprueba si hay mensajes pendientes de revisión interna.'};
    if(hasCandidates)return {key:'candidates',title:'Revisar oportunidades',description:'Comprueba los hallazgos y cualquier requisito pendiente.'};
    return {key:'refresh',title:'Revisar el estado de la campaña',description:'No hay acciones disponibles según los datos consultados.'};
  }
  // Advisory only. A checked permission is not approval to dispatch a message.
  function communicationNext({current,reviewState,permissionLoaded=false,permission}={}){
    if(current!==true)return {key:'historical',title:'Mensaje histórico',description:'Esta versión no puede utilizarse para contactar.',action:null};
    if(reviewState==='pending')return {key:'review',title:'Revisar el mensaje',description:'Comprueba el texto, el idioma y el canal. Guarda cualquier ajuste antes de aprobar.',action:null};
    if(reviewState==='rejected')return {key:'discarded',title:'Mensaje descartado',description:'No contactar desde esta versión.',action:null};
    if(reviewState!=='approved')return {key:'unknown',title:'Estado no verificable',description:'Actualiza la bandeja antes de decidir.',action:null};
    if(!permissionLoaded)return {key:'check',title:'Comprobar permiso de contacto',description:'El texto está aprobado internamente. Falta consultar la autorización de esta versión.',action:'Consultar permiso'};
    if(permission===null)return {key:'missing',title:'Falta permiso de contacto',description:'Registra una autorización explícita si existe. Una dirección pública no equivale a permiso.',action:'Ver requisitos'};
    if(permission?.blocked===true)return {key:'blocked',title:'No contactar',description:'Esta dirección está excluida. No utilizar el mensaje ni programar un envío.',action:'Ver exclusión'};
    if(permission?.blocked!==false||typeof permission.recipient!=='string'||!permission.recipient||!['explicit_request','documented_permission'].includes(permission.kind))return {key:'check',title:'Permiso no verificable',description:'Vuelve a consultar. No se ha confirmado que se pueda contactar.',action:'Consultar permiso'};
    return {key:'internal_ready',title:'Permiso registrado · preparar seguimiento',description:'Texto y permiso registrados. Ensaya los controles de despacho o programa una revisión interna. El envío externo sigue desactivado.',action:'Ensayar despacho'};
  }
  const api=Object.freeze({prospectAction,todayAction,campaignActivity,campaignNext,communicationNext});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.VelyraWorkflow=api;
})(typeof window!=='undefined'?window:globalThis);
