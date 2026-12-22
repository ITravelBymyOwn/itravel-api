// Isolated draft-photo evidence pilot. Exactly one existing file; no discovery or image downloads.
import {assessIdentityCandidate} from "./photo-identity.mjs";
import {photoEvidence} from "./research.mjs";
const WD="https://www.wikidata.org/w/api.php?",COMMONS="https://commons.wikimedia.org/w/api.php?";
const qid=s=>typeof s==="string"&&/^Q[1-9][0-9]*$/.test(s);
const current=(e,p)=>(e?.claims?.[p]||[]).filter(x=>x?.rank!=="deprecated"&&!x?.qualifiers?.P582?.length&&x?.mainsnak?.snaktype==="value");
const vals=(e,p)=>current(e,p).map(x=>x.mainsnak.datavalue?.value);
const ids=(e,p)=>[...new Set(vals(e,p).map(x=>x?.id).filter(qid))];
const norm=s=>typeof s==="string"?s.normalize("NFC").replaceAll("_"," ").trim():"";
const failure=reason=>({state:"needs_review",reason,photoApproved:false,publicationAuthorized:false});
export function draftIdentity(card){
 const i=card?.planningDraft?.identity,e=card?.sourceEvidence;
 if(i?.namespace!=="wikidata"||i.locationStatus!=="source_supported"||![i.qid,i.countryQid,i.cityQid].every(qid)||card.id!==i.qid.toLowerCase()||i.source!=="https://www.wikidata.org/wiki/"+i.qid||e?.identity!==i.source||e.cityQid!==i.cityQid||e.countryQids?.length!==1||e.countryQids[0]!==i.countryQid)return null;
 if(e.locationMethod==="direct_administrative_claim"&&e.administrativeQids?.includes(i.cityQid))return {...i,via:null};
 const via=e.locationMethod==="two_step_administrative_claim"&&e.administrativePaths?.filter(x=>x.city===i.cityQid&&qid(x.via)&&e.administrativeQids?.includes(x.via));
 if(Array.isArray(via)&&via.length===1)return {...i,via:via[0].via};
 return null;
}
export async function verifyDraftPhoto(card,file,{api,checkedOn=new Date().toISOString().slice(0,10)}){
 const i=draftIdentity(card);if(!i)return failure("draft_identity_unverified");
 if(typeof file!=="string"||file.length>240||!file||!/[.]jpe?g$/i.test(file)||/[<>|\u0000-\u001f]/.test(file))return failure("invalid_existing_file");
 // One entity lookup including country and any known one-hop administrative parent.
 const requested=[...new Set([i.qid,i.countryQid,i.cityQid,i.via].filter(Boolean))];
 const d=await api(WD,{action:"wbgetentities",ids:requested.join("|"),props:"claims"});
 const e=d?.entities?.[i.qid],c=d?.entities?.[i.cityQid],country=d?.entities?.[i.countryQid],v=i.via?d?.entities?.[i.via]:null;
 if(e?.id!==i.qid||c?.id!==i.cityQid||country?.id!==i.countryQid||!ids(e,"P17").includes(i.countryQid)||ids(e,"P17").some(x=>x!==i.countryQid)||!ids(c,"P17").includes(i.countryQid)||ids(c,"P17").some(x=>x!==i.countryQid))return failure("country_or_entity_changed");
 if(i.via?(v?.id!==i.via||!ids(e,"P131").includes(i.via)||!ids(v,"P131").includes(i.cityQid)):!ids(e,"P131").includes(i.cityQid))return failure("city_claim_changed");
 const p18=vals(e,"P18").some(v=>norm(v)===norm(file));
 const m=await api(COMMONS,{action:"query",prop:"imageinfo|categories",iiprop:"url|extmetadata|mime",iiurlwidth:"480",clcategories:"Category:Quality images|Category:Featured pictures on Wikimedia Commons",cllimit:"10",titles:"File:"+file});
 const pages=Object.values(m?.query?.pages||{});if(pages.length!==1||!Number.isInteger(pages[0]?.pageid)||pages[0].pageid<=0)return failure("file_not_found");
 const page=pages[0],mediaId="M"+page.pageid;
 const evidence=photoEvidence(file,m);if(!evidence)return failure("commercial_license_or_attribution_unverified");
 const depicts=await api(COMMONS,{action:"wbgetentities",ids:mediaId,props:"claims"});
 const assessment=assessIdentityCandidate({identity:i,file,page,evidence,media:depicts?.entities?.[mediaId],checkedOn,viaP18:p18});
 if(!assessment)return failure("exact_subject_unconfirmed");
 // Retain normalized attribution only. Do not store raw author markup or download anything.
 const {validation,license,licenseUrl,source}=assessment;
 return {state:"source_evidence",reason:"exact_subject_candidate",qid:i.qid,countryQid:i.countryQid,cityQid:i.cityQid,mediaId,source,license,licenseUrl,author:validation.authorNormalized,validation,photoApproved:false,publicationAuthorized:false};
}
