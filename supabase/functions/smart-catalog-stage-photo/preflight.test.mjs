import test from "node:test";
import assert from "node:assert/strict";
import {assessPhotoObservation,assessStagedPhoto} from "./preflight.mjs";
const now="2026-12-26T10:00:00Z",hash="a".repeat(64);
const fixture=()=>({now,hash,file:{format:"webp",width:360,height:480,bytes:39236},
 asset:{source_qid:"Q1",media_id:"M5",observed_day:"2026-12-25",state:"visual_reviewed",review_method:"assistant_visual_inspection",review_note:"Reviewed photograph of the exact subject",checked_at:"2026-12-25T10:02:00Z",source_thumb:"https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/Example.jpg/500px-Example.jpg",sha256:hash,object_key:"sha256/"+hash+".webp",width:360,height:480,byte_size:39236},
 card:{source_qid:"Q1",city_id:"XX-city",card_id:"q1",photo_sha256:null,publication_authorized:false,shared_fields:{identity:{qid:"Q1",cityQid:"Q2",countryQid:"Q3",namespace:"wikidata",source:"https://www.wikidata.org/wiki/Q1",locationStatus:"source_supported"}}},
 observation:{source_qid:"Q1",media_id:"M5",city_id:"XX-city",card_id:"q1",observed_day:"2026-12-25",checked_at:"2026-12-25T10:00:00Z",evidence:{qid:"Q1",mediaId:"M5",cityQid:"Q2",countryQid:"Q3",state:"source_evidence",source:"https://commons.wikimedia.org/wiki/File:Example.jpg",author:"Example Author",license:"CC BY-SA 4.0",licenseUrl:"https://creativecommons.org/licenses/by-sa/4.0/",photoApproved:false,publicationAuthorized:false,validation:{version:2,status:"source_supported",qid:"Q1",mediaId:"M5",identitySource:"https://www.wikidata.org/wiki/Q1",method:"wikidata_p18_exact_file",depictsMatch:true,prominent:true,communityQuality:["Category:Quality images"],authorNormalized:"Example Author",restrictions:false,conflictingAttribution:false,visualReview:"required",readyForPublication:false,checkedOn:"2026-12-25"}}}});
test("candidate metadata cannot substitute for visual review",()=>{const x=fixture();const o=assessPhotoObservation(x.observation,{now});assert.equal(o.state,"needs_visual_review");assert.equal(o.priority,"high");assert.equal(o.photoApproved,false);assert.equal(o.publicationAuthorized,false);});
test("visual review, provenance and asset matching permit only private staging",()=>{const r=assessStagedPhoto(fixture());assert.equal(r.state,"eligible_private_stage");assert.equal(r.within_target,true);assert.equal(r.photoApproved,false);assert.equal(r.publicationAuthorized,false);});
test("already stored asset becomes reuse candidate but still requires endpoint readback",()=>{const x=fixture();x.asset.state="stored_private";x.card.photo_sha256=hash;assert.equal(assessStagedPhoto(x).reuse_candidate,true);});
test("valid photo above preferred weight remains within hard limit",()=>{let x=fixture();x.file.bytes=x.asset.byte_size=50000;const r=assessStagedPhoto(x);assert.equal(r.state,"eligible_private_stage");assert.equal(r.within_target,false);});
const rejected=[
 ["missing restriction evidence",x=>delete x.observation.evidence.validation.restrictions,"photo_rights_unconfirmed"],
 ["license mismatch",x=>x.observation.evidence.licenseUrl="https://creativecommons.org/licenses/by/4.0/","photo_rights_unconfirmed"],
 ["NC unsupported",x=>x.observation.evidence.license="CC BY-NC 4.0","photo_rights_unconfirmed"],
 ["different author",x=>x.observation.evidence.validation.authorNormalized="Other","photo_rights_unconfirmed"],
 ["explicit conflicting attribution",x=>x.observation.evidence.validation.conflictingAttribution=true,"photo_rights_unconfirmed"],
 ["source impostor",x=>x.observation.evidence.source="https://commons.wikimedia.org.example/wiki/File:Example.jpg","untrusted_source_url"],
 ["source query string",x=>x.observation.evidence.source+="?x=1","untrusted_source_url"],
 ["file mismatch",x=>x.asset.source_thumb="https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/Other.jpg/500px-Other.jpg","thumbnail_identity_mismatch"],
 ["thumbnail filename mismatch",x=>x.asset.source_thumb="https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/Example.jpg/500px-Other.jpg","thumbnail_identity_mismatch"],
 ["thumbnail too large",x=>x.asset.source_thumb=x.asset.source_thumb.replace("500px","1800px"),"thumbnail_identity_mismatch"],
 ["wrong city",x=>x.card.shared_fields.identity.cityQid="Q4","staged_identity_mismatch"],
 ["wrong country",x=>x.card.shared_fields.identity.countryQid="Q4","staged_identity_mismatch"],
 ["wrong observation card",x=>x.observation.card_id="q9","observation_identity_mismatch"],
 ["wrong visual review method",x=>x.asset.review_method="metadata_only","visual_review_missing"],
 ["missing visual note",x=>x.asset.review_note="","visual_review_missing"],
 ["wrong hash",x=>x.hash="b".repeat(64),"staged_hash_mismatch"],
 ["card already linked to different photo",x=>x.card.photo_sha256="b".repeat(64),"staged_hash_mismatch"],
 ["wrong object key",x=>x.asset.object_key="other.webp","staged_hash_mismatch"],
 ["too heavy",x=>x.file.bytes=x.asset.byte_size=60001,"staged_dimensions_mismatch"],
 ["too small",x=>{x.file.width=x.asset.width=100;x.file.height=x.asset.height=200;},"staged_dimensions_mismatch"],
 ["wrong size",x=>x.file.width=359,"staged_dimensions_mismatch"],
 ["future observation",x=>x.observation.checked_at="2026-12-27T10:00:00Z","observation_date_mismatch"],
 ["wrong checked date",x=>x.observation.evidence.validation.checkedOn="2026-12-24","observation_date_mismatch"],
 ["premature photo approval",x=>x.observation.evidence.photoApproved=true,"observation_not_candidate"],
 ["claimed visual approval in observation",x=>x.observation.evidence.validation.visualReview="approved","observation_not_candidate"],
 ["P180 route without match",x=>{x.observation.evidence.validation.method="commons_depicts_exact_qid";x.observation.evidence.validation.depictsMatch=false;x.observation.evidence.validation.prominent=false;},"subject_evidence_missing"]
];
for(const [name,mutate,reason] of rejected)test(name,()=>{let x=fixture();mutate(x);const r=assessStagedPhoto(x);assert.equal(r.state,"blocked");assert.equal(r.reason,reason);assert.equal(r.publicationAuthorized,false);});
test("ordinary P18 candidate is ranked but not photo approved",()=>{let x=fixture();x.observation.evidence.validation.depictsMatch=false;x.observation.evidence.validation.prominent=false;const o=assessPhotoObservation(x.observation,{now});assert.equal(o.priority,"standard");assert.equal(o.state,"needs_visual_review");});
