// Pure QA photo intake policy. Inspects metadata only; never fetches a source or grants visual/public approval.
import {LIMITS} from "../smart-catalog-photo-prepare/policy.mjs";
const QID=/^Q[1-9][0-9]*$/, MID=/^M[1-9][0-9]*$/, HASH=/^[a-f0-9]{64}$/;
const LICENSE=Object.freeze({
 "CC0":"https://creativecommons.org/publicdomain/zero/1.0/",
 "CC0 1.0":"https://creativecommons.org/publicdomain/zero/1.0/",
 "CC BY 4.0":"https://creativecommons.org/licenses/by/4.0/",
 "CC BY-SA 4.0":"https://creativecommons.org/licenses/by-sa/4.0/",
 "CC BY-SA 3.0":"https://creativecommons.org/licenses/by-sa/3.0/"
});
const plain=(s,max)=>typeof s==="string"&&s.trim()===s&&s.length>0&&s.length<=max&&!/[<>\u0000-\u001f\u007f]/.test(s);
const normal=s=>decodeURIComponent(s).normalize("NFC").replaceAll("_"," ");
function cleanUrl(s,hosts){
 if(typeof s!=="string"||s.length>1500)throw Error("untrusted_source_url");
 const u=new URL(s);
 if(u.protocol!=="https:"||!hosts.includes(u.hostname)||u.username||u.password||u.port||u.search||u.hash)throw Error("untrusted_source_url");
 return u;
}
function sourceFile(s){
 const u=cleanUrl(s,["commons.wikimedia.org"]);
 if(!u.pathname.startsWith("/wiki/File:"))throw Error("untrusted_source_url");
 const f=normal(u.pathname.slice("/wiki/File:".length));
 if(!plain(f,240)||/[\/\\|]/.test(f)||!/\.jpe?g$/i.test(f))throw Error("untrusted_source_file");
 return f;
}
function thumbFile(s){
 const u=cleanUrl(s,["upload.wikimedia.org","thumb.wikimedia.org"]);
 const parts=u.pathname.split("/");
 if(parts.length!==8||parts.slice(1,4).join("/")!=="wikipedia/commons/thumb"||!(/^[a-f0-9]$/.test(parts[4]))||!(/^[a-f0-9]{2}$/.test(parts[5]))||parts[4]!==parts[5][0])throw Error("untrusted_thumbnail");
 const name=normal(parts[6]),tail=normal(parts[7]),m=/^(\d{2,4})px-(.+)$/.exec(tail);
 if(!m||m[2]!==name||Number(m[1])<LIMITS.minInputSide||Number(m[1])>LIMITS.maxInputSide)throw Error("thumbnail_identity_mismatch");
 return name;
}
const stamp=s=>typeof s==="string"?Date.parse(s):NaN;
const day=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||"")&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const blocked=reason=>({state:"blocked",reason,photoApproved:false,publicationAuthorized:false});
const pending=(state,extra={})=>({state,...extra,photoApproved:false,publicationAuthorized:false});
export function assessPhotoObservation(row,{now=new Date().toISOString()}={}){
 const e=row?.evidence,v=e?.validation,n=stamp(now),observed=stamp(row?.checked_at);
 if(!Number.isFinite(n)||!Number.isFinite(observed)||observed>n||!day(row?.observed_day)||new Date(observed).toISOString().slice(0,10)!==row.observed_day||v?.checkedOn!==row.observed_day)return blocked("observation_date_mismatch");
 if(!QID.test(row?.source_qid||"")||!MID.test(row?.media_id||"")||row.card_id!==row.source_qid.toLowerCase()||!plain(row.city_id,120)||e?.qid!==row.source_qid||e?.mediaId!==row.media_id||!QID.test(e?.cityQid||"")||!QID.test(e?.countryQid||"")||v?.qid!==row.source_qid||v?.mediaId!==row.media_id||v.identitySource!=="https://www.wikidata.org/wiki/"+row.source_qid)return blocked("observation_identity_mismatch");
 if(e.state!=="source_evidence"||v.version!==2||v.status!=="source_supported"||e.photoApproved!==false||e.publicationAuthorized!==false||v.readyForPublication!==false||v.visualReview!=="required")return blocked("observation_not_candidate");
 if(v.method!=="wikidata_p18_exact_file"&&(v.method!=="commons_depicts_exact_qid"||v.depictsMatch!==true))return blocked("subject_evidence_missing");
 if(typeof v.depictsMatch!=="boolean"||typeof v.prominent!=="boolean"||(v.prominent&&!v.depictsMatch))return blocked("subject_evidence_invalid");
 if(v.restrictions!==false||v.conflictingAttribution!==false||!plain(e.author,250)||v.authorNormalized!==e.author||!Object.hasOwn(LICENSE,e.license)||e.licenseUrl!==LICENSE[e.license])return blocked("photo_rights_unconfirmed");
 let file;
 try{file=sourceFile(e.source);}catch{return blocked("untrusted_source_url");}
 // Two distinct evidence routes can inform prioritization, not independent visual approval.
 // Quality badges never strengthen an otherwise unverified identity.
 const priority=v.depictsMatch&&v.prominent&&Array.isArray(v.communityQuality)&&v.communityQuality.some(q=>["Category:Quality images","Category:Featured pictures on Wikimedia Commons"].includes(q))?"high":v.depictsMatch?"medium":"standard";
 return pending("needs_visual_review",{file,priority});
}
export function assessStagedPhoto({asset,card,observation,file,hash,now=new Date().toISOString()}){
 const o=assessPhotoObservation(observation,{now});if(o.state==="blocked")return o;
 const i=card?.shared_fields?.identity,e=observation.evidence;
 if(!asset||!card||asset.source_qid!==observation.source_qid||asset.media_id!==observation.media_id||asset.observed_day!==observation.observed_day||card.source_qid!==observation.source_qid||card.city_id!==observation.city_id||card.card_id!==observation.card_id||card.publication_authorized!==false||i?.qid!==card.source_qid||i.namespace!=="wikidata"||i.source!=="https://www.wikidata.org/wiki/"+card.source_qid||i.locationStatus!=="source_supported"||i.cityQid!==e.cityQid||i.countryQid!==e.countryQid)return blocked("staged_identity_mismatch");
 if(!["visual_reviewed","stored_private"].includes(asset.state)||asset.review_method!=="assistant_visual_inspection"||!plain(asset.review_note,2000)||!Number.isFinite(stamp(asset.checked_at))||stamp(asset.checked_at)<stamp(observation.checked_at)||stamp(asset.checked_at)>stamp(now))return blocked("visual_review_missing");
 if(!HASH.test(hash||"")||asset.sha256!==hash||asset.object_key!=="sha256/"+hash+".webp"||(card.photo_sha256!=null&&card.photo_sha256!==hash))return blocked("staged_hash_mismatch");
 if(file?.format!=="webp"||!Number.isInteger(file.bytes)||file.bytes<30||file.bytes>LIMITS.maxBytes||!Number.isInteger(file.width)||!Number.isInteger(file.height)||Math.min(file.width,file.height)<1||Math.max(file.width,file.height)<LIMITS.minInputSide||Math.max(file.width,file.height)>LIMITS.maxOutputSide||asset.byte_size!==file.bytes||asset.width!==file.width||asset.height!==file.height)return blocked("staged_dimensions_mismatch");
 try{if(thumbFile(asset.source_thumb)!==o.file)return blocked("thumbnail_identity_mismatch");}catch{return blocked("thumbnail_identity_mismatch");}
 return pending("eligible_private_stage",{priority:o.priority,within_target:file.bytes<=LIMITS.targetBytes,reuse_candidate:asset.state==="stored_private"});
}