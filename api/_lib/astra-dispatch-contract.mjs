// Pure, fail-closed preparation for a future transactional dispatch registry.
// This module has no network, database, or side effects and is not a live endpoint.
import {createHash} from 'node:crypto';
import {eligibleMarket} from './astra-policy.mjs';
import {GMAIL_ALIAS,GMAIL_ACCOUNT} from './astra-gmail-connection.mjs';
const locales=new Set(['es','en','de','fr','pt-BR','it']);
const addressRx=/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/i;
function address(v){return typeof v==='string'&&v.length<=254&&v===v.trim()&&addressRx.test(v)&&!v.includes('..')?v.toLowerCase():null;}
function token(v){return typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);}
function text(v,min,max){return typeof v==='string'&&v.length>=min&&v.length<=max&&v===v.trim()&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v);}
// Hash the exact final approved copy, address, identity and draft revision. No post-approval edits.
export function dispatchFingerprint(d){
 return createHash('sha256').update(JSON.stringify([d.draft_id,d.version,d.locale,d.market,d.recipient,GMAIL_ALIAS,d.subject,d.body])).digest('hex');
}
// Arguments must be loaded by the server from a future verified registry, NOT supplied by a browser.
export function prepareDispatch({draft,approval,suppression,prior,connection,contact,now=Date.now()}){
 if(!Number.isSafeInteger(now)||now<1||!draft||!approval||!contact||!connection||!suppression||!Array.isArray(prior))throw Error('missing_registry');
 if(connection.status!=='verified'||connection.account!==GMAIL_ACCOUNT||connection.alias!==GMAIL_ALIAS||!connection.scope_verified||!connection.account_verified||!connection.alias_verified)throw Error('connection_unverified');
 if(!token(draft.draft_id)||!Number.isSafeInteger(draft.version)||draft.version<1||draft.state!=='approved'||contact.active!==true||!eligibleMarket(draft.market)||draft.market==='UA'&&contact.territory_verified!==true||!locales.has(draft.locale)||!text(draft.subject,1,180)||/[\r\n]/.test(draft.subject)||!text(draft.body,5,6000))throw Error('invalid_draft');
 const recipient=address(draft.recipient);
 if(!recipient||recipient===GMAIL_ACCOUNT||recipient===GMAIL_ALIAS||address(contact.recipient)!==recipient||contact.professional_verified!==true||contact.contact_permission!=='confirmed'||contact.market!==draft.market||contact.locale!==draft.locale)throw Error('contact_unverified');
 // A missing or stale suppression lookup is not a negative result.
 if(suppression.recipient!==recipient||suppression.blocked!==false||!Number.isSafeInteger(suppression.checked_at)||suppression.checked_at>now||now-suppression.checked_at>60_000)throw Error('suppressed_or_unknown');
 const fingerprint=dispatchFingerprint(draft);
 if(approval.fingerprint!==fingerprint||approval.action!=='send_one'||!token(approval.actor)||!Number.isSafeInteger(approval.at)||approval.at>now||now-approval.at>86_400_000)throw Error('approval_required');
 // Prior ambiguous/provider-accepted/pending attempts all block duplicates; never blindly retry.
 if(prior.some(p=>p?.fingerprint===fingerprint||address(p?.recipient)===recipient&&!['cancelled_before_provider','rejected_before_provider'].includes(p?.state)))throw Error('duplicate_or_unresolved');
 return Object.freeze({fingerprint,recipient,from:GMAIL_ALIAS,reply_to:GMAIL_ALIAS,locale:draft.locale,market:draft.market,subject:draft.subject,body:draft.body,draft_id:draft.draft_id,version:draft.version,approved_by:approval.actor});
}
