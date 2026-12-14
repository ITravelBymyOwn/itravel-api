import { timingSafeEqual } from 'node:crypto';
import { sendBrevo } from '../email.js';
import { sendSmtpMail } from './itinerary-mail.js';
import { supabaseFetch } from './itbmo-foundation.js';

const emailPattern=/^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;
export function outreachAddress(value) {
  const address=typeof value==='string'?value.trim().toLowerCase():'';
  return address.length<=254&&emailPattern.test(address)?address:null;
}
function normalizeId(value) {
  if(typeof value!=='string')return null;
  const id=value.trim().replace(/^<|>$/g,'');
  return id.length>=3&&id.length<=300&&!/[\s<>]/.test(id)?id:null;
}
const smtpPrefix='OUTREACH_BREVO';

export function outreachMailConfig(env=process.env) {
  const sender=outreachAddress(env.OUTREACH_BREVO_SENDER_EMAIL);
  const reply=outreachAddress(env.OUTREACH_BREVO_REPLY_EMAIL);
  const allowed=(env.OUTREACH_BREVO_QA_RECIPIENTS||'').split(',').map(outreachAddress).filter(Boolean);
  const transport=(env.OUTREACH_BREVO_TRANSPORT||'api').trim().toLowerCase();
  const configured=(...keys)=>keys.every(key=>Boolean(env[key]?.trim()));
  const hasCredentials=transport==='smtp'
    ? configured('OUTREACH_BREVO_SMTP_USER','OUTREACH_BREVO_SMTP_KEY')
    : transport==='api'&&configured('BREVO_API_KEY');
  return {sender,reply,allowed,transport,enabled:Boolean(sender&&reply&&allowed.length&&hasCredentials)};
}
function rpc(actor,action,data) {
  return supabaseFetch('/rpc/itbmo_outreach_mail',{method:'POST',body:JSON.stringify({p_actor:actor,p_action:action,p_data:data})});
}
export async function outreachMail(actor,action,data) {
  const config=outreachMailConfig();
  const read=await rpc(actor,'read',{id:data.id});
  if(read?.status!=='ok')return read;
  if(action==='mail_status') return {...read,enabled:config.enabled};
  if(!config.enabled)return {status:'not_configured'};
  if(!config.allowed.includes(data.recipient))return {status:'recipient_blocked'};
  const claim=await rpc(actor,'claim',data);
  if(claim?.status!=='claimed')return claim;
  let providerId=null;
  try {
    const payload={to:[{email:data.recipient}],replyTo:{email:config.reply},subject:data.subject,textContent:claim.body};
    const sent=config.transport==='smtp'
      ? await sendSmtpMail(payload,config.sender,{prefix:smtpPrefix})
      : await sendBrevo({...payload,tags:['itbmo-outreach-qa'],headers:{idempotencyKey:data.id}},
        config.sender,AbortSignal.timeout(12000));
    providerId=normalizeId(sent?.messageId);
  } catch {}
  const saved=await rpc(actor,providerId?'accepted':'uncertain',{id:data.id,provider_id:providerId});
  if(saved?.status!=='saved')return saved;
  return {status:providerId?'ok':'uncertain',state:providerId?'accepted':'uncertain'};
}
export async function outreachInbound(req,res) {
  const secret=process.env.OUTREACH_BREVO_INBOUND_TOKEN?.trim();
  const auth=typeof req.headers?.authorization==='string'?req.headers.authorization:'';
  if(!secret||secret.length<24)return res.status(404).json({code:'UNAVAILABLE'});
  const expected=Buffer.from('Bearer '+secret);
  const supplied=Buffer.from(auth);
  if(expected.length!==supplied.length||!timingSafeEqual(expected,supplied))return res.status(401).json({code:'SIGN_IN'});
  const {reply}=outreachMailConfig();
  if(!reply)return res.status(404).json({code:'UNAVAILABLE'});
  let body;
  try {body=typeof req.body==='string'?JSON.parse(req.body):req.body;}
  catch {return res.status(400).json({code:'INVALID'});}
  if(!Array.isArray(body?.items)||body.items.length>100)return res.status(400).json({code:'INVALID'});
  for(const item of body.items) {
    const recipients=Array.isArray(item?.Recipients)?item.Recipients:[];
    if(!recipients.some(contact=>outreachAddress(typeof contact==='string'?contact:contact?.Address)===reply))continue;
    const message_id=normalizeId(item.MessageId),reply_to=normalizeId(item.InReplyTo),sender=outreachAddress(item.From?.Address);
    const raw=item.ExtractedMarkdownMessage||item.RawTextBody;
    const text=typeof raw==='string'?raw.trim().slice(0,4000):'';
    if(!message_id||!reply_to||!sender||text.length<3)continue;
    await rpc(null,'receive',{message_id,reply_to,sender,body:text});
  }
  return res.status(200).json({ok:true});
}
