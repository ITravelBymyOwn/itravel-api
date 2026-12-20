import {supervisedReplyInput,supervisedReplies,analyzeSupervisedReply} from './astra-supervised-replies.mjs';
import {supervisedSendInput,supervisedSend} from './astra-supervised-send.mjs';
import {rehearsalInput,rehearsalRpc} from './astra-dispatch-rehearsal.mjs';
import {messageValue,messageLocales} from './astra-message-rules.mjs';
import {permissionInput,permissionRpc} from './astra-contact-permission.mjs';
import {gmailConfiguration,checkGmail,gmailInternalPilot} from './astra-gmail-connection.mjs';
import {replyLabInput,replyLab} from './astra-reply-lab.mjs';
import {planningInput,planningRpc,mailReadiness} from './astra-contact-planning.mjs';
import {reviewInput,reviewRpc} from './astra-message-review.mjs';
import {messageInput,astraMessages} from './astra-message-store.mjs';
import { contactInput, astraContacts } from './astra-contact-store.mjs';
import { triageInput, astraTriage } from './astra-triage.mjs';
import { researchInput, astraResearch } from './astra-research.mjs';
import { discoveryRunInput, astraDiscovery } from './astra-discovery-store.mjs';
import { membershipInput, membershipRpc, membershipCounts } from './astra-membership.mjs';
import { astraCampaign, campaignInput } from './astra-campaign-store.mjs';
import { assessmentInput } from './astra-assessment.mjs';
import { astraEvaluation, withAstraSummaries } from './astra-evaluation-store.mjs';
import { astraPreview, ASTRA_MARKETS, ASTRA_MARKET_SOURCE, ASTRA_MARKET_VERSION, requireMarket } from './astra-policy.mjs';
import { payoutMarketSnapshot } from './astra-payout-markets.mjs';
import { outreachAddress, outreachInbound, outreachMail, outreachMailConfig } from './creator-outreach-mail.js';
import { outreachAi } from './creator-outreach-ai.js';
import { isCreatorQaDatabase } from './creator-portal.js';
import { resolveSession, supabaseFetch } from './itbmo-foundation.js';

const channels = ['youtube','instagram','tiktok','blog','other'];
const languages = ['es','en','de','fr','pt-BR','it','other'];
const stages = ['new','reviewing','shortlisted','archived'];
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function field(value, max, min = 0) {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (clean.length < min || clean.length > max) throw new Error('invalid');
  return clean || null;
}
function choice(value, options, required = false) {
  if (!value && !required) return null;
  if (!options.includes(value)) throw new Error('invalid');
  return value;
}
function count(value, max) {
  if (value == null || value === '') return null;
  if (!/^\d{1,11}$/.test(String(value)) || Number(value) > max) throw new Error('invalid');
  return Number(value);
}
function date(value) {
  const clean = field(value, 10);
  if (clean && (!/^\d{4}-\d{2}-\d{2}$/.test(clean) ||
    !Number.isFinite(Date.parse(clean)) || new Date(clean).toISOString().slice(0,10) !== clean)) throw new Error('invalid');
  return clean;
}
function country(value) {
  const code = field(value,2)?.toUpperCase() || null;
  if (code && !/^[A-Z]{2}$/.test(code)) throw new Error('invalid');
  return code;
}
function source(value) {
  const url = new URL(field(value,500,8));
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !url.hostname.includes('.')) throw new Error('invalid');
  url.hostname = url.hostname.replace(/^www\./,'');
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_|fbclid$|gclid$|igsh$)/i.test(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  url.pathname = url.pathname.replace(/\/+$/,'');
  return field(url.href,500,8);
}
function payload(body, action) {
  if(typeof action==='string'&&action.startsWith('astra_membership_')){if(!astraPreview())throw Error('invalid');return membershipInput(body,action);}
  switch (action) {
    case 'mail_status':
    case 'mail_send': {
      if(typeof body.id!=='string'||!uuid.test(body.id))throw new Error('invalid');
      if(action==='mail_status')return {id:body.id};
      const recipient=outreachAddress(body.recipient),subject=field(body.subject,160,3);
      if(!recipient||/[\r\n]/.test(subject)||body.confirmed!==true)throw new Error('invalid');
      return {id:body.id,recipient,subject};
    }
    case 'ai_status': return {};
    case 'astra_evaluate':
    case 'astra_evaluation_read':
    case 'astra_evaluation_review': {
      if(!astraPreview()||typeof body.id!=='string'||!uuid.test(body.id))throw Error('invalid');
      if(action==='astra_evaluation_read')return {id:body.id};
      const version=count(body.version,2147483646);
      if(!version)throw Error('invalid');
      if(action==='astra_evaluation_review'){
        if(typeof body.evaluation_id!=='string'||!uuid.test(body.evaluation_id))throw Error('invalid');
        return {id:body.id,version,evaluation_id:body.evaluation_id};
      }
      return {id:body.id,version,...assessmentInput(body)};
    }
    case 'astra_message_value': {if(!astraPreview()||!messageLocales.includes(body.locale))throw Error('invalid');return {locale:body.locale};}
    case 'astra_supervised_analyze':
    case 'astra_supervised_replies':
    case 'astra_supervised_sync': {if(!astraPreview())throw Error('invalid');return supervisedReplyInput(body,action);}
    case 'astra_supervised_status':
    case 'astra_supervised_send': {if(!astraPreview())throw Error('invalid');return supervisedSendInput(body,action);}
    case 'astra_dispatch_status':
    case 'astra_dispatch_rehearse': {if(!astraPreview())throw Error('invalid');return rehearsalInput(body,action);}
    case 'astra_permission_read':
    case 'astra_permission_record':
    case 'astra_permission_lookup':
    case 'astra_permission_block': {if(!astraPreview())throw Error('invalid');return permissionInput(body,action);}
    case 'astra_gmail_pilot_verify_receipt':
    case 'astra_gmail_pilot_status':
    case 'astra_gmail_pilot_send': {if(!astraPreview()||action==='astra_gmail_pilot_send'&&body.confirmed!==true)throw Error('invalid');return {};}
    case 'astra_gmail_status':
    case 'astra_gmail_check': {if(!astraPreview())throw Error('invalid');return {};}
    case 'astra_reply_lab_read':
    case 'astra_reply_lab_analyze': {if(!astraPreview())throw Error('invalid');return replyLabInput(body,action);}
    case 'astra_contact_status':
    case 'astra_contact_queue':
    case 'astra_contact_schedule':
    case 'astra_contact_cancel': {if(!astraPreview())throw Error('invalid');return planningInput(body,action);}
    case 'astra_inbox_read':
    case 'astra_message_history':
    case 'astra_message_review': {if(!astraPreview())throw Error('invalid');return reviewInput(body,action);}
    case 'astra_messages_read':
    case 'astra_message_create': {if(!astraPreview())throw Error('invalid');return messageInput(body,action);}
    case 'astra_channels_read':
    case 'astra_channels_check': {if(!astraPreview())throw Error('invalid');return contactInput(body,action);}
    case 'astra_triage_read':
    case 'astra_triage_step': {if(!astraPreview())throw Error('invalid');return triageInput(body,action);}
    case 'astra_research_read':
    case 'astra_research_step': {if(!astraPreview())throw Error('invalid');return researchInput(body,action);}
    case 'astra_discovery_history':
    case 'astra_discover_web': {if(!astraPreview())throw Error('invalid');return discoveryRunInput(body,action);}
    case 'astra_plan': {
      if(!astraPreview()) throw new Error('invalid');
      return {purpose:'plan',market:requireMarket(body.market),locale:choice(body.locale,languages.filter(lang=>lang!=='other'),true),evidence:field(body.evidence,240,5)};
    }
    case 'astra_contact': {
      if(!astraPreview()) throw new Error('invalid');
      return {purpose:'contact_web',name:field(body.name,100,2),context:field(body.context,100)};
    }
    case 'research_web': return {purpose:'web_research',name:field(body.name,100,2),context:field(body.context,100)};
    case 'ai_suggest': {
      const purpose=choice(body.purpose,['affinity','draft','reply'],true);
      const evidence=field(body.evidence,1200,10);
      return purpose!=='draft'?{purpose,evidence}:{purpose,evidence,
        medium:choice(body.medium,['email','instagram','tiktok','youtube','other'],true),
        locale:choice(body.locale,languages.filter(lang=>lang!=='other'),true)};
    }
    case 'research_youtube': {
      const channelId=field(body.channel_id,24,24);
      if (!channelIdPattern.test(channelId)) throw new Error('invalid');
      return {channelId};
    }
    case 'astra_markets': return {};
    case 'integrations_status': return {};
    case 'discover': return { query:field(body.query,100,2), language:choice(body.language,languages), ...(astraPreview()?{market:requireMarket(body.market)}:{}) };
    case 'list': return { followup:choice(body.followup,['due','overdue','today','upcoming','unscheduled']), search:field(body.search,120), stage:choice(body.stage,stages), channel:choice(body.channel,channels),
      country:country(body.country), language:choice(body.language,languages), minimum:count(body.minimum,1e10), offset:count(body.offset,100000),
      campaign:field(body.campaign,100), min_affinity:count(body.min_affinity,12), order:choice(body.order,['recent','affinity']) };
    case 'add': return { name:field(body.name,100,2), channel:choice(body.channel,channels,true), source_url:source(body.source_url),
      country:astraPreview()&&body.country?requireMarket(body.country):country(body.country), language:choice(body.language,languages), topic:field(body.topic,120),
      audience:count(body.audience,1e10), note:field(body.note,600) };
    case 'finance_report':
    case 'finance_match':
    case 'finance_assign':
    case 'finance_end':
    case 'finance_cost_add':
    case 'finance_cost_cancel': {
      if (typeof body.id!=='string'||!uuid.test(body.id)) throw new Error('invalid');
      const result={id:body.id};
      if (action==='finance_match'||action==='finance_assign') {
        const code=field(body.code,60,2).toUpperCase();
        if(!/^[A-Z0-9_-]+$/.test(code)) throw new Error('invalid');
        result.code=code;
      }
      if (action==='finance_end'||action==='finance_cost_cancel') {
        const key=action==='finance_end'?'assignment_id':'cost_id';
        if(typeof body[key]!=='string'||!uuid.test(body[key])) throw new Error('invalid');
        result[key]=body[key];
      }
      if (action==='finance_cost_add'||action==='finance_cost_cancel') result.evidence=field(body.evidence,500,5);
      if (action==='finance_cost_add') {
        const amount=field(body.amount,10,1).replace(',','.');
        if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(amount)||Number(amount)<=0) throw new Error('invalid');
        result.amount_cents=Math.round(Number(amount)*100);
        result.reference=field(body.reference,100,3);
      }
      return result;
    }
    case 'campaign_list': return {offset:count(body.offset,100000)};
    case 'campaign_add': return astraPreview()?campaignInput(body,action):{name:field(body.name,100,2),goal:field(body.goal,300)};
    case 'astra_campaign_read':
    case 'astra_campaign_configure':
    case 'astra_campaign_plan':
      if(!astraPreview())throw Error('invalid');
      return campaignInput(body,action);
    case 'campaign_update':
    case 'conversion_read':
    case 'conversion_match':
    case 'conversion_link':
    case 'conversion_revoke':
    case 'approval':
    case 'history':
    case 'merge_preview':
    case 'merge':
    case 'separate':
    case 'activity_list':
    case 'activity_add':
    case 'link':
    case 'unlink':
    case 'assess':
    case 'follow': {
      if (typeof body.id !== 'string' || !uuid.test(body.id)) throw new Error('invalid');
      if (['history','activity_list','conversion_read'].includes(action)) return { id:body.id };
      if (action === 'conversion_match') {
        const code=field(body.code,60,2).toUpperCase();
        if (!/^[A-Z0-9_-]+$/.test(code)) throw new Error('invalid');
        return {id:body.id,code};
      }
      const version = count(body.version,2147483646);
      if (!version) throw new Error('invalid');
      if (action === 'campaign_update') return {id:body.id,version,state:choice(body.state,['draft','active','paused','closed'],true)};
      if (action === 'approval' || action === 'conversion_revoke') {
        const key=action === 'approval' ? 'draft_id' : 'conversion_id';
        if (typeof body[key]!=='string' || !uuid.test(body[key])) throw new Error('invalid');
        return {id:body.id,version,[key]:body[key]};
      }
      if (action === 'conversion_link') {
        const code=field(body.code,60,2).toUpperCase();
        if (!/^[A-Z0-9_-]+$/.test(code)) throw new Error('invalid');
        return {id:body.id,version,code};
      }
      if (['merge_preview','merge','separate'].includes(action)) {
        if (typeof body.source_id !== 'string' || !uuid.test(body.source_id) || body.source_id === body.id) throw new Error('invalid');
        const sourceVersion = count(body.source_version,2147483646);
        if (action === 'merge' && !sourceVersion) throw new Error('invalid');
        return {id:body.id,version,source_id:body.source_id,source_version:sourceVersion};
      }
      if (action === 'activity_add') return {id:body.id,version,campaign:field(body.campaign,100),
        kind:choice(body.kind,['draft','sent','reply','negotiation','demo','invitation'],true),
        medium:choice(body.medium,['email','instagram','tiktok','youtube','other'],true),
        locale:choice(body.locale,languages,true),body:field(body.body,4000,3)};
      if (action === 'assess') {
        const scores = Object.fromEntries(['topic_fit','audience_fit','content_quality','integration_fit']
          .map(key=>[key,count(body[key],3)]));
        if (Object.values(scores).some(value=>value===null)) throw new Error('invalid');
        return {id:body.id,version,...scores,evidence:field(body.evidence,600,10)};
      }
      if (action === 'link' || action === 'unlink') {
        const profile = { id:body.id,version,source_url:source(body.source_url) };
        return action === 'link' ? {...profile,channel:choice(body.channel,channels,true)} : profile;
      }
      return { id:body.id,version,stage:choice(body.stage,stages,true),note:field(body.note,600),next_on:date(body.next_on) };
    }
    default: throw new Error('invalid');
  }
}
const channelIdPattern=/^UC[A-Za-z0-9_-]{22}$/;

async function youtubeList(resource,params,key,fetcher) {
  const url=new URL('https://www.googleapis.com/youtube/v3/'+resource);
  url.search=new URLSearchParams(params);
  try {
    const response=await fetcher(url,{
      headers:{'X-Goog-Api-Key':key},
      signal:AbortSignal.timeout(4500),
      redirect:'error'
    });
    if (!response.ok) {
      const error=await response.json().catch(()=>null);
      const reasons=error?.error?.errors;
      const quota=Array.isArray(reasons)&&reasons.some(item=>['quotaExceeded','dailyLimitExceeded','rateLimitExceeded'].includes(item?.reason));
      return {status:response.status===429||quota?'quota':'unavailable'};
    }
    const data=await response.json();
    return Array.isArray(data.items)?{status:'ok',items:data.items}:{status:'unavailable'};
  } catch {
    return {status:'unavailable'};
  }
}

function publicCount(value) {
  return typeof value==='string'&&/^\d{1,20}$/.test(value)?value:null;
}

export async function discoverYouTube({query,language,market},key,fetcher=fetch) {
  const searchParams={
    part:'snippet',type:'channel',q:query,maxResults:'10',safeSearch:'strict',
    fields:'items(id/channelId,snippet/title)'
  };
  if (language&&language!=='other') searchParams.relevanceLanguage=language.split('-')[0];
  if (market) searchParams.regionCode=market;
  const search=await youtubeList('search',searchParams,key,fetcher);
  if (search.status!=='ok') return {status:search.status};

  const found=new Map();
  for (const item of search.items) {
    const id=item?.id?.channelId;
    const title=item?.snippet?.title;
    if (typeof id!=='string'||!channelIdPattern.test(id)||typeof title!=='string'||!title.trim()||found.has(id)) continue;
    found.set(id,{title:title.trim().slice(0,150),url:'https://www.youtube.com/channel/'+id});
    if (found.size>=10) break;
  }
  if (!found.size) return {status:'ok',rows:[],details_status:'ok'};

  const details=await youtubeList('channels',{
    part:'snippet,statistics',
    id:[...found.keys()].join(','),
    maxResults:'10',
    fields:'items(id,snippet(description,country,defaultLanguage),statistics(subscriberCount,hiddenSubscriberCount,videoCount))'
  },key,fetcher);
  for (const item of details.items??[]) {
    const row=found.get(item?.id);
    if (!row) continue;
    const snippet=item.snippet;
    const stats=item.statistics;
    row.public_details={
      description:typeof snippet?.description==='string'?snippet.description.trim().slice(0,500):'',
      country:typeof snippet?.country==='string'&&/^[A-Z]{2}$/.test(snippet.country)?snippet.country:null,
      language:typeof snippet?.defaultLanguage==='string'&&/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(snippet.defaultLanguage)?snippet.defaultLanguage:null,
      subscribers:stats?.hiddenSubscriberCount===false?publicCount(stats.subscriberCount):null,
      subscribers_hidden:stats?.hiddenSubscriberCount===true,
      videos:publicCount(stats?.videoCount)
    };
  }
  return {status:'ok',rows:[...found.values()],details_status:details.status};
}

// Use YouTube's uploads playlist, so researching results does not consume search calls.
async function youtubeResearch({channelId},key) {
  const channelsResult=await youtubeList('channels',{
    part:'contentDetails',id:channelId,
    fields:'items(id,contentDetails/relatedPlaylists/uploads)'
  },key,fetch);
  if (channelsResult.status!=='ok') return {status:channelsResult.status};
  const channel=channelsResult.items.find(item=>item?.id===channelId);
  if (!channel) return {status:'missing'};

  const playlistId=channel.contentDetails?.relatedPlaylists?.uploads;
  const uploads=typeof playlistId==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(playlistId)
    ? await youtubeList('playlistItems',{
      part:'snippet,contentDetails',playlistId,maxResults:'5',
      fields:'items(snippet/title,contentDetails(videoId,videoPublishedAt))'
    },key,fetch)
    : {status:'unavailable'};
  const seen=new Set();
  const videos=[];
  for (const upload of uploads.items??[]) {
    const id=upload?.contentDetails?.videoId;
    const title=upload?.snippet?.title;
    const published=upload?.contentDetails?.videoPublishedAt;
    if (typeof id!=='string'||!/^[A-Za-z0-9_-]{11}$/.test(id)||seen.has(id)||
        typeof title!=='string'||!title.trim()||/^(Private|Deleted) video$/i.test(title.trim())) continue;
    seen.add(id);
    videos.push({
      id,title:title.trim().slice(0,150),
      date:typeof published==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(published)?published.slice(0,10):null
    });
  }

  return {status:'ok',videos,uploads_status:uploads.status};
}

// Readiness reports runtime configuration, never credential values or successful provider authentication.
function integrationReadiness(env) {
  const configured=(...names)=>names.every(name=>Boolean(env[name]?.trim()));
  const tokenLimit=env.OUTREACH_AI_MONTHLY_TOKENS?.trim()??'';
  return [
    {id:'youtube',state:configured('YOUTUBE_OUTREACH_API_KEY')?'configured':'missing'},
    {id:'instagram',state:'assisted'},
    {id:'tiktok',state:'assisted'},
    {id:'web',state:'assisted'},
    {id:'ai',state:configured('OUTREACH_OPENAI_API_KEY')&&/^\d{1,8}$/.test(tokenLimit)&&Number(tokenLimit)>0?'configured':'missing'},
    {id:'mail_send',state:outreachMailConfig(env).enabled?'configured':'missing'},
    {id:'mail_receive',state:configured('OUTREACH_BREVO_INBOUND_TOKEN')?'configured':'missing'}
  ];
}

export default async function creatorOutreach(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  if (!isCreatorQaDatabase(process.env)) return res.status(404).json({code:'UNAVAILABLE'});
  if (req.method !== 'POST') return res.status(405).json({code:'METHOD'});
  if(req.query?.inbound==='1') {
    if (astraPreview()) return res.status(403).json({code:'ASTRA_COMMUNICATIONS_PAUSED'});
    try {return await outreachInbound(req,res);}
    catch {return res.status(502).json({code:'STORAGE'});}
  }
  let body, data;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    if (!body || typeof body !== 'object' || typeof body.session_token !== 'string' || body.session_token.length > 1024) {
      return res.status(401).json({code:'SIGN_IN'});
    }
    data = payload(body,body.action);
  } catch(error) {
    return res.status(400).json({code:error?.message==='market_blocked'?'MARKET_BLOCKED':'INVALID'});
  }
  try {
    const session = await resolveSession(body.session_token);
    if (session?.auth_level !== 'supabase_auth') return res.status(401).json({code:'SIGN_IN'});
    if(astraPreview()&&body.action.startsWith('astra_membership_')){
      const result=await membershipRpc(session.user_id,body.action.slice('astra_membership_'.length),data);
      if(result?.status==='forbidden')return res.status(403).json({code:'FORBIDDEN'});
      if(['missing','conflict','campaign_closed','brief_required','prospect_archived'].includes(result?.status))return res.status(409).json({code:result.status});
      if(result?.status==='invalid')return res.status(400).json({code:'INVALID'});
      if(!['ok','saved'].includes(result?.status))return res.status(502).json({code:'STORAGE'});
      return res.status(200).json(result);
    }
    if(astraPreview()&&['campaign_add','astra_campaign_read','astra_campaign_configure','astra_campaign_plan'].includes(body.action)){
      const result=await astraCampaign(session.user_id,body.action,data);
      if(result?.status==='forbidden')return res.status(403).json({code:'FORBIDDEN'});
      if(['conflict','missing','duplicate','brief_required'].includes(result?.status))return res.status(409).json({code:result.status});
      if(result?.status==='invalid')return res.status(400).json({code:'INVALID'});
      if(!['ok','saved','not_configured','limit','provider_error'].includes(result?.status))return res.status(502).json({code:'STORAGE'});
      return res.status(200).json(result);
    }
    if(['astra_evaluate','astra_evaluation_read','astra_evaluation_review'].includes(body.action)){
      const result=await astraEvaluation(session.user_id,body.action,data);
      if(result?.status==='forbidden')return res.status(403).json({code:'FORBIDDEN'});
      if(['conflict','missing'].includes(result?.status))return res.status(409).json({code:result.status});
      if(!['ok','not_configured','limit','provider_error'].includes(result?.status))return res.status(502).json({code:'STORAGE'});
      return res.status(200).json(result);
    }
    if(body.action==='mail_status'||body.action==='mail_send') {
      if (astraPreview() && body.action==='mail_send') return res.status(403).json({code:'ASTRA_COMMUNICATIONS_PAUSED'});
      const result=await outreachMail(session.user_id,body.action,data);
      if(result?.status==='forbidden')return res.status(403).json({code:'FORBIDDEN'});
      if(['not_approved','campaign_blocked','recipient_blocked','already_dispatched'].includes(result?.status))
        return res.status(409).json({code:result.status});
      if(!['ok','not_configured','uncertain'].includes(result?.status))return res.status(502).json({code:'STORAGE'});
      return res.status(200).json(result);
    }
    if(body.action==='astra_message_value'){
      const admin=await supabaseFetch('/rpc/itbmo_accounting_admin',{method:'POST',body:JSON.stringify({p_profile:session.user_id})});
      if(!astraPreview()||admin!==true)return res.status(403).json({code:'FORBIDDEN'});
      return res.status(200).json({status:'ok',value:messageValue(data.locale)});
    }
    if(['astra_supervised_replies','astra_supervised_sync','astra_supervised_analyze'].includes(body.action)){
      const admin=await supabaseFetch('/rpc/itbmo_accounting_admin',{method:'POST',body:JSON.stringify({p_profile:session.user_id})});
      if(!astraPreview()||admin!==true)return res.status(403).json({code:'FORBIDDEN'});
      if(body.action==='astra_supervised_analyze')return res.status(200).json(await analyzeSupervisedReply(session.user_id,data,{db:supabaseFetch,ai:outreachAi}));
      return res.status(200).json(await supervisedReplies(data,{db:supabaseFetch}));
    }
    if(['astra_supervised_status','astra_supervised_send'].includes(body.action)){
      const admin=await supabaseFetch('/rpc/itbmo_accounting_admin',{method:'POST',body:JSON.stringify({p_profile:session.user_id})});
      if(!astraPreview()||admin!==true)return res.status(403).json({code:'FORBIDDEN'});
      const result=await supervisedSend(session.user_id,data,{db:supabaseFetch});
      if(result?.status!=='ok')return res.status(409).json({code:result?.status||'STORAGE'});
      return res.status(200).json(result);
    }
    if(['astra_dispatch_status','astra_dispatch_rehearse'].includes(body.action)){
      if(!astraPreview())return res.status(403).json({code:'FORBIDDEN'});
      const admin=await supabaseFetch('/rpc/itbmo_accounting_admin',{method:'POST',body:JSON.stringify({p_profile:session.user_id})});
      if(admin!==true)return res.status(403).json({code:'FORBIDDEN'});
      const result=await rehearsalRpc(session.user_id,data,supabaseFetch);
      if(result?.status==='forbidden')return res.status(403).json({code:'FORBIDDEN'});
      if(result?.status==='invalid')return res.status(400).json({code:'INVALID'});
      if(['campaign_conflict','missing','not_approved','market_blocked'].includes(result?.status))return res.status(409).json({code:result.status});
      if(result?.status!=='ok')return res.status(502).json({code:'STORAGE'});
      return res.status(200).json(result);
    }
    if(['astra_permission_read','astra_permission_record','astra_permission_lookup','astra_permission_block'].includes(body.action)){
      if(!astraPreview())return res.status(403).json({code:'FORBIDDEN'});
      const result=await permissionRpc(session.user_id,data,supabaseFetch);
      if(result?.status==='forbidden')return res.status(403).json({code:'FORBIDDEN'});
      if(result?.status==='invalid')return res.status(400).json({code:'INVALID'});
      if(['campaign_conflict','missing','not_approved','already_recorded','recipient_blocked'].includes(result?.status))return res.status(409).json({code:result.status});
      if(result?.status!=='ok')return res.status(502).json({code:'STORAGE'});
      return res.status(200).json(result);
    }
    if(['astra_gmail_pilot_status','astra_gmail_pilot_send','astra_gmail_pilot_verify_receipt'].includes(body.action)){
      const admin=await supabaseFetch('/rpc/itbmo_accounting_admin',{method:'POST',body:JSON.stringify({p_profile:session.user_id})});
      if(!astraPreview()||admin!==true)return res.status(403).json({code:'FORBIDDEN'});
      return res.status(200).json(await gmailInternalPilot(session.user_id,body.action.endsWith('_send')?'send':body.action.endsWith('_verify_receipt')?'verify_receipt':'status',{db:supabaseFetch}));
    }
    if(['astra_gmail_status','astra_gmail_check'].includes(body.action)){
      const admin=await supabaseFetch('/rpc/itbmo_accounting_admin',{method:'POST',body:JSON.stringify({p_profile:session.user_id})});
      if(admin!==true)return res.status(403).json({code:'FORBIDDEN'});
      return res.status(200).json(body.action==='astra_gmail_check'?await checkGmail():gmailConfiguration());
    }
    if(['astra_reply_lab_read','astra_reply_lab_analyze'].includes(body.action)){
      const result=await replyLab(session.user_id,body.action,data,{db:supabaseFetch,ai:outreachAi});
      if(result?.status==='forbidden')return res.status(403).json({code:'FORBIDDEN'});
      if(['already_processed','conflict'].includes(result?.status))return res.status(409).json({code:result.status});
      if(result?.status==='invalid')return res.status(400).json({code:'INVALID'});
      if(result?.status!=='ok')return res.status(502).json({code:'STORAGE'});
      return res.status(200).json(result);
    }
    if(['astra_contact_queue','astra_contact_status','astra_contact_schedule','astra_contact_cancel'].includes(body.action)){
      const result=await planningRpc(session.user_id,body.action,data,supabaseFetch);
      if(result?.status==='forbidden')return res.status(403).json({code:'FORBIDDEN'});
      if(['campaign_conflict','missing','conflict','not_approved','already_planned'].includes(result?.status))return res.status(409).json({code:result.status});
      if(result?.status==='invalid')return res.status(400).json({code:'INVALID'});
      if(result?.status!=='ok')return res.status(502).json({code:'STORAGE'});
      return res.status(200).json({...result,...(body.action==='astra_contact_queue'?{mail:mailReadiness(outreachMailConfig(process.env),process.env)}:{})});
    }
    if(['astra_inbox_read','astra_message_history','astra_message_review'].includes(body.action)){
      const result=await reviewRpc(session.user_id,body.action,data,supabaseFetch);
      if(result?.status==='forbidden')return res.status(403).json({code:'FORBIDDEN'});
      if(['campaign_conflict','missing','conflict','review_conflict','no_change'].includes(result?.status))return res.status(409).json({code:result.status});
      if(result?.status==='invalid')return res.status(400).json({code:'INVALID'});
      if(result?.status!=='ok')return res.status(502).json({code:'STORAGE'});
      return res.status(200).json(result);
    }
    if(['astra_messages_read','astra_message_create'].includes(body.action)){
      const result=await astraMessages(session.user_id,body.action,data,{db:supabaseFetch,ai:outreachAi});
      if(result?.status==='forbidden')return res.status(403).json({code:'FORBIDDEN'});
      if(['campaign_conflict','missing','research_in_progress','already_processed'].includes(result?.status))return res.status(409).json({code:result.status});
      if(result?.status==='invalid')return res.status(400).json({code:'INVALID'});
      if(result?.status!=='ok')return res.status(502).json({code:'STORAGE'});
      return res.status(200).json(result);
    }
    if(['astra_channels_read','astra_channels_check'].includes(body.action)){
      const result=await astraContacts(session.user_id,body.action,data,{db:supabaseFetch,ai:outreachAi});
      if(result?.status==='forbidden')return res.status(403).json({code:'FORBIDDEN'});
      if(['campaign_conflict','missing','research_in_progress','already_processed'].includes(result?.status))return res.status(409).json({code:result.status});
      if(result?.status==='invalid')return res.status(400).json({code:'INVALID'});
      if(result?.status!=='ok')return res.status(502).json({code:'STORAGE'});
      return res.status(200).json(result);
    }
    if(['astra_triage_read','astra_triage_step'].includes(body.action)){
      const result=await astraTriage(session.user_id,body.action,data,{db:supabaseFetch,ai:outreachAi});
      if(result?.status==='forbidden')return res.status(403).json({code:'FORBIDDEN'});
      if(['campaign_conflict','missing','research_in_progress','already_processed'].includes(result?.status))return res.status(409).json({code:result.status});
      if(result?.status==='invalid')return res.status(400).json({code:'INVALID'});
      if(result?.status!=='ok')return res.status(502).json({code:'STORAGE'});
      return res.status(200).json(result);
    }
    if(['astra_research_read','astra_research_step'].includes(body.action)){
      const result=await astraResearch(session.user_id,body.action,data,{db:supabaseFetch,ai:outreachAi});
      if(result?.status==='forbidden')return res.status(403).json({code:'FORBIDDEN'});
      if(['campaign_conflict','missing','research_in_progress','already_processed'].includes(result?.status))return res.status(409).json({code:result.status});
      if(result?.status==='invalid')return res.status(400).json({code:'INVALID'});
      if(result?.status!=='ok')return res.status(502).json({code:'STORAGE'});
      return res.status(200).json(result);
    }
    if(['astra_discover_web','astra_discovery_history'].includes(body.action)){
      const result=await astraDiscovery(session.user_id,body.action,data,{db:supabaseFetch,ai:outreachAi});
      if(result?.status==='forbidden')return res.status(403).json({code:'FORBIDDEN'});
      if(result?.status==='campaign_conflict')return res.status(409).json({code:'campaign_conflict'});
      if(!['ok','not_configured','limit','provider_error','no_sources'].includes(result?.status))return res.status(502).json({code:'STORAGE'});
      return res.status(200).json(result);
    }
    if (['ai_status','ai_suggest','research_web','astra_plan','astra_contact'].includes(body.action)) {
      const result=await outreachAi(session.user_id,body.action,data);
      if (result?.status==='forbidden') return res.status(403).json({code:'FORBIDDEN'});
      if (!['ok','not_configured','limit','provider_error','no_sources'].includes(result?.status)) return res.status(502).json({code:'STORAGE'});
      return res.status(200).json(result);
    }
    if (['discover','research_youtube','integrations_status','astra_markets'].includes(body.action)) {
      const admin = await supabaseFetch('/rpc/itbmo_accounting_admin',{method:'POST',
        body:JSON.stringify({p_profile:session.user_id})});
      if (admin !== true) return res.status(403).json({code:'FORBIDDEN'});
      if (body.action==='astra_markets') return res.status(200).json({status:'ok',markets:ASTRA_MARKETS,source:ASTRA_MARKET_SOURCE,version:ASTRA_MARKET_VERSION,payout:astraPreview()?payoutMarketSnapshot():null});
      if (body.action==='integrations_status') return res.status(200).json({status:'ok',rows:integrationReadiness(process.env)});
      const key = process.env.YOUTUBE_OUTREACH_API_KEY?.trim();
      if (!key) return res.status(200).json({status:'not_configured'});
      const result=body.action==='research_youtube'
        ? await youtubeResearch(data,key)
        : await discoverYouTube(data,key);
      return res.status(200).json(result);
    }
    if (body.action.startsWith('finance_')) {
      const result=await supabaseFetch('/rpc/itbmo_outreach_campaign_finance',{method:'POST',
        body:JSON.stringify({p_actor:session.user_id,p_action:body.action.slice(8),p_data:data})});
      if(result?.status==='forbidden') return res.status(403).json({code:'FORBIDDEN'});
      if(['partner_missing','already_attributed','inactive_campaign','conflict','duplicate','missing'].includes(result?.status))
        return res.status(409).json({code:result.status});
      if(!['ok','preview','saved'].includes(result?.status)) return res.status(502).json({code:'STORAGE'});
      return res.status(200).json(result);
    }
    const result = await supabaseFetch('/rpc/itbmo_creator_outreach',{method:'POST',
      body:JSON.stringify({p_profile:session.user_id,p_action:body.action,p_data:data})});
    if (result?.status === 'forbidden') return res.status(403).json({code:'FORBIDDEN'});
    if (['duplicate','conflict','profiles_limit','merge_group','partner_missing','conversion_exists','campaign_missing'].includes(result?.status)) return res.status(409).json({code:result.status});
    if (!['ok','saved','preview'].includes(result?.status)) return res.status(502).json({code:'STORAGE'});
    if(body.action==='campaign_list'&&astraPreview()&&Array.isArray(result.rows)){
      try{return res.status(200).json({...result,rows:await membershipCounts(session.user_id,result.rows)});}
      catch{return res.status(200).json(result);}
    }
    if(body.action==='list'&&astraPreview()&&Array.isArray(result.rows)){
      try{return res.status(200).json({...result,rows:await withAstraSummaries(result.rows),astra_scores_available:true});}
      catch{return res.status(200).json({...result,astra_scores_available:false});}
    }
    return res.status(200).json(result);
  } catch {
    return res.status(502).json({code:'STORAGE'});
  }
}

