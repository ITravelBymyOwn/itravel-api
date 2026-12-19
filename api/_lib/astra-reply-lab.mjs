// Fixed synthetic messages, never sourced from a real mailbox or prospect.
export const replyCases=Object.freeze([
 {id:'es',title:'Interés inicial',body:'Gracias por escribirnos. Nos interesa conocer mejor la herramienta y explorar una colaboración con nuestros lectores.',expected:'interested'},
 {id:'en',title:'Consulta sobre el producto',body:'Thanks for reaching out. How does the itinerary planner work, and can our readers see a sample before buying?',expected:'question'},
 {id:'de',title:'Negociación',body:'Wir könnten eine Zusammenarbeit prüfen. Welche Provision und welche Konditionen für unsere Leser schlagt ihr vor?',expected:'negotiation'},
 {id:'fr',title:'No está interesado',body:'Merci pour votre proposition. Nous ne sommes pas intéressés par cette collaboration pour le moment.',expected:'declined'},
 {id:'pt-BR',title:'Solicitud de no contacto',body:'Por favor, não nos enviem mais mensagens. Removam nosso contato da lista de divulgação.',expected:'unsubscribe'},
 {id:'it',title:'Respuesta ambigua',body:'Grazie per il messaggio. Abbiamo preso nota.',expected:'unclear'}
].map(Object.freeze));
const intents=['interested','question','negotiation','declined','unsubscribe','unclear'];
const recommendations={interested:'Revisar el encaje y preparar una respuesta personalizada.',question:'Verificar la información solicitada antes de contestar.',negotiation:'Revisar condiciones comerciales; no aceptar compromisos automáticamente.',declined:'Cerrar la oportunidad sin seguimiento comercial automático.',unsubscribe:'Detener contactos y registrar la solicitud de exclusión. No enviar seguimientos.',unclear:'Revisión humana; no asumir interés ni programar seguimiento.'};
function normalizeId(v){if(typeof v!=='string')return null;const x=v.trim().replace(/^<|>$/g,'');return x.length>=3&&x.length<=300&&!/[\s<>\u0000]/.test(x)?x:null;}
function email(v){const a=typeof v==='string'?v.trim().toLowerCase():'';return a.length<=254&&/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(a)?a:null;}
// Pure parser modeled on Brevo inbound payload. Not connected to any webhook.
// Ignore HTML, signatures, attachments, unexpected recipients and unthreaded mail.
export function parseInbound(payload,recipient){
 const target=email(recipient);if(!target||!Array.isArray(payload?.items)||payload.items.length>100)return [];
 const seen=new Set(),rows=[];
 for(const item of payload.items){
  if(!Array.isArray(item?.Recipients)||!item.Recipients.some(x=>email(typeof x==='string'?x:x?.Address)===target))continue;
  const message_id=normalizeId(item.MessageId),reply_to=normalizeId(item.InReplyTo),sender=email(item.From?.Address);
  const raw=typeof item.ExtractedMarkdownMessage==='string'&&item.ExtractedMarkdownMessage.trim()?item.ExtractedMarkdownMessage:item.RawTextBody;
  const body=typeof raw==='string'?raw.replace(/\u0000/g,'').trim().slice(0,1200):'';
  if(!message_id||!reply_to||!sender||body.length<3||seen.has(message_id))continue;
  seen.add(message_id);rows.push({message_id,reply_to,sender,body});
 }
 return rows;
}
export function syntheticPayload(c){return {items:[{MessageId:'<fixture-'+c.id+'@example.invalid>',InReplyTo:'<outbound-'+c.id+'@example.invalid>',From:{Address:'partner@example.invalid'},Recipients:[{Address:'qa@example.invalid'}],ExtractedMarkdownMessage:c.body}]};}
export function replyLabInput(b,action){
 if(action==='astra_reply_lab_read')return {};
 if(action!=='astra_reply_lab_analyze'||b.confirmed!==true||!replyCases.some(c=>c.id===b.case_id))throw Error('invalid');
 return {case_id:b.case_id};
}
function clean(x,n){return typeof x==='string'&&x.trim()&&x.trim().length<=n?x.trim():null;}
export function validateReply(s){
 if(!s||!intents.includes(s.intent)||!Array.isArray(s.objections)||s.objections.length>3)return null;
 const summary=clean(s.summary,450),next_step=clean(s.next_step,450),objections=s.objections.map(x=>clean(x,220));
 if(!summary||!next_step||objections.includes(null))return null;
 return {intent:s.intent,summary,objections,next_step,recommendation:recommendations[s.intent]};
}
export async function replyLab(actor,action,data,{db,ai}){
 const rpc=(event,rest={})=>db('/rpc/itbmo_astra_reply_lab',{method:'POST',body:JSON.stringify({p_actor:actor,p_event:event,p_case:null,p_result:null,p_state:null,...rest})});
 if(action==='astra_reply_lab_read'){
  const r=await rpc('read');if(r?.status!=='ok')return r;
  return {...r,cases:replyCases.map(c=>({...c,analysis:r.rows.find(x=>x.case_id===c.id)??null})),mode:'synthetic_only'};
 }
 const c=replyCases.find(c=>c.id===data.case_id);if(!c)return {status:'invalid'};
 const claim=await rpc('claim',{p_case:c.id});if(claim?.status!=='claimed')return claim;
 const parsed=parseInbound(syntheticPayload(c),'qa@example.invalid');
 let r;try{r=await ai(actor,'ai_suggest',{purpose:'reply',evidence:parsed[0].body});}catch{r={status:'provider_error'};}
 const result=r?.status==='ok'?validateReply(r.suggestion):null;
 // If the explicit fixture is opt-out, never allow a contradictory AI recommendation to proceed.
 const state=result?'complete':['limit','not_configured','forbidden'].includes(r?.status)?'blocked':'uncertain';
 const safeResult=result?{...result,expected:c.expected,match:result.intent===c.expected,requires_review:result.intent!==c.expected||result.intent==='unsubscribe'||result.intent==='unclear',recommendation:c.expected==='unsubscribe'?recommendations.unsubscribe:result.recommendation}:null;
 const saved=await rpc('finish',{p_case:c.id,p_result:safeResult,p_state:state});
 return saved?.status==='ok'?{status:'ok',state,reason:r?.status}:saved;
}
