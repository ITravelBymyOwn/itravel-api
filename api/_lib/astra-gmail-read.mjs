// Read-only Gmail adapter; no scheduled job, OAuth credential, write or live endpoint.
// The label is an additional filter, not an OAuth permission boundary.
const ROOT='https://gmail.googleapis.com/gmail/v1/users/me';
const blockedLabels=new Set(['SPAM','TRASH','SENT','DRAFT']);
const emailRx=/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;
function address(v){
 if(typeof v!=='string'||v.length>320||/[\r\n,;]/.test(v))return null;
 const m=v.trim().match(/^(?:[^<>]*<([^<>]+)>|([^<>]+))$/);
 const a=(m?.[1]||m?.[2]||'').trim().toLowerCase();
 return emailRx.test(a)&&a.length<=254?a:null;
}
function messageId(v){return typeof v==='string'&&/^<[^<>\s]{3,250}>$/.test(v)?v:null;}
function gmailId(v){return typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v)?v:null;}
function header(p,name){
 const values=(Array.isArray(p?.headers)?p.headers:[]).filter(h=>h?.name?.toLowerCase()===name).map(h=>h.value);
 return values.length===1&&typeof values[0]==='string'?values[0]:null;
}
function config(c){
 const account=address(c?.account),recipient=address(c?.recipient),label=c?.label,start=c?.start;
 if(!account||!recipient||account===recipient||typeof label!=='string'||!/^Label_[a-zA-Z0-9_-]{1,120}$/.test(label)||!Number.isSafeInteger(start)||start<1)throw Error('invalid_config');
 return {account,recipient,label,start};
}
// Only direct, single-recipient replies to an explicitly approved dispatch can pass.
// Unknown / forwarded-as-new / ambiguous messages are not read automatically.
export function matchGmailMetadata(m,c,dispatches){
 const cfg=config(c),labels=m?.labelIds, p=m?.payload;
 if(!gmailId(m?.id)||!gmailId(m?.threadId)||!Array.isArray(labels)||!labels.includes(cfg.label)||labels.some(x=>blockedLabels.has(x)))return null;
 const date=Number(m.internalDate);
 if(!Number.isSafeInteger(date)||date<cfg.start*1000)return null;
 const to=address(header(p,'to')),from=address(header(p,'from')),mid=messageId(header(p,'message-id')),parent=messageId(header(p,'in-reply-to'));
 if(to!==cfg.recipient||!from||from===cfg.account||from===cfg.recipient||!mid||!parent||mid===parent)return null;
 const matches=(Array.isArray(dispatches)?dispatches:[]).filter(d=>d?.state==='sent_authorized'&&d.message_id===parent&&address(d.recipient)===from&&address(d.reply_to)===to&&Number.isSafeInteger(d.sent_at)&&d.sent_at>=cfg.start*1000&&d.sent_at<=date&&gmailId(d.id));
 if(matches.length!==1)return null;
 return {id:m.id,thread_id:m.threadId,message_id:mid,reply_to:parent,sender:from,dispatch_id:matches[0].id};
}
export function plainPart(p){
 if(!p||p.filename||header(p,'content-disposition')||p.body?.attachmentId)return null;
 if(p.mimeType==='text/plain'){
  const s=p.body?.data;if(typeof s!=='string'||s.length>16000||!/^[A-Za-z0-9_-]+={0,2}$/.test(s))return null;
  const body=Buffer.from(s,'base64url').toString('utf8').replace(/\u0000/g,'').trim();
  // Don't truncate potentially meaningful opt-outs or accept malformed encoding.
  return body.length>=3&&body.length<=1200&&!body.includes('\uFFFD')?body:null;
 }
 if(!['multipart/alternative','multipart/mixed'].includes(p.mimeType)||!Array.isArray(p.parts)||p.parts.length>12)return null;
 const texts=p.parts.map(plainPart).filter(Boolean);return texts.length===1?texts[0]:null;
}
export function extractGmailReply(m,c,dispatches,expected){
 const check=matchGmailMetadata(m,c,dispatches);
 if(!check||!expected||Object.keys(check).some(k=>check[k]!==expected[k]))return null;
 const body=plainPart(m.payload);return body?{...check,body}:null;
}
// The caller supplies an authenticated GET-only client and a server-side dispatch registry.
// First fetch metadata; never request body of an unmatched message. No labels changed.
export async function readGmailReplies(c,dispatches,{get,seen=new Set()}){
 const cfg=config(c);
 const profile=await get(ROOT+'/profile');
 if(address(profile?.emailAddress)!==cfg.account)throw Error('wrong_mailbox');
 if(!Array.isArray(dispatches)||!dispatches.length)return {rows:[],next_page:null,scanned:0};
 const q=new URLSearchParams({labelIds:cfg.label,q:'to:'+cfg.recipient+' after:'+cfg.start+' -in:sent -in:drafts -in:spam -in:trash',maxResults:'10'});
 const page=await get(ROOT+'/messages?'+q);
 if(!Array.isArray(page?.messages)||page.messages.length>10)return {rows:[],next_page:null,scanned:0};
 const rows=[],batch=new Set();
 for(const x of page.messages){
  if(!gmailId(x?.id)||seen.has(x.id)||batch.has(x.id))continue;
  batch.add(x.id);
  const params=new URLSearchParams({format:'metadata'});for(const h of ['To','From','Message-ID','In-Reply-To'])params.append('metadataHeaders',h);
  const m=await get(ROOT+'/messages/'+x.id+'?'+params);
  if(m?.id!==x.id)continue;
  const matched=matchGmailMetadata(m,c,dispatches);
  if(!matched||seen.has(matched.message_id))continue;
  const full=await get(ROOT+'/messages/'+x.id+'?format=full');
  const reply=extractGmailReply(full,c,dispatches,matched);
  if(reply&&!rows.some(r=>r.message_id===reply.message_id))rows.push(reply);
 }
 return {rows,next_page:typeof page.nextPageToken==='string'?page.nextPageToken:null,scanned:batch.size};
}
