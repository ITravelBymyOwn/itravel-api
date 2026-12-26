// Conservative exact-identity research. No text-search result, metadata signal,
// community badge or P18 claim alone constitutes independent visual approval.
const WD='https://www.wikidata.org/w/api.php?';
const COMMONS='https://commons.wikimedia.org/w/api.php?';
const QID=/^Q[1-9][0-9]*$/;
const KEY=/^[A-Za-z0-9-]+$/;
const norm=s=>typeof s==='string'?s.normalize('NFC').replaceAll('_',' ').trim():'';
const identityMap=Object.freeze({
 'ES-barcelona/eixample':{qid:'Q64124',subject:'Eixample',country:'ES',countryQid:'Q29'},
 'ES-barcelona/gothic-area':{qid:'Q17154',subject:'Barri Gòtic',country:'ES',countryQid:'Q29'},
 'ES-barcelona/montjuic':{qid:'Q1122701',subject:'Montjuïc',country:'ES',countryQid:'Q29'},
 'ES-barcelona/sants':{qid:'Q2476184',subject:'Sants',country:'ES',countryQid:'Q29'},
 'IS-reykjavik/harpa':{qid:'Q1783706',subject:'Harpa',country:'IS',countryQid:'Q189'},
 'PE-cusco/saqsaywaman':{qid:'Q828336',subject:'Saqsaywaman',country:'PE',countryQid:'Q419'}
});
export function verifiedIdentity(job){
 if(!KEY.test(job?.city_id||'')||!KEY.test(job?.item_id||''))return null;
 const v=identityMap[job.city_id+'/'+job.item_id];
 return v&&v.subject===job.subject&&v.country===job.country_code?v:null;
}
export function draftPhotoIdentity(job,payload){
 if(!/^q[1-9][0-9]*$/.test(job?.item_id||'')||!KEY.test(job?.city_id||'')||!(/^[A-Z]{2}$/.test(job?.country_code||'')))return null;
 const qid=job.item_id.toUpperCase();
 if(payload?.status!=='review'||payload.approvedAt!=null||payload.reviewedAt!=null||!QID.test(payload.cityQid||'')||!QID.test(payload.countryQid||'')||!Array.isArray(payload.candidates))return null;
 const matches=payload.candidates.filter(x=>x?.qid===qid);
 if(matches.length!==1)return null;
 const x=matches[0],d=x.cardDraft,identity=d?.planningDraft?.identity,subject=typeof x.labels?.en==='string'?x.labels.en.trim():'';
 if(x.status!=='review'||d?.status!=='review'||x.approvedAt!=null||d.approvedAt!=null||x.source!=='https://www.wikidata.org/wiki/'+qid||d.id!==job.item_id||d.quality?.location!=='source_supported'||d.planningDraft?.routeEligibility!=='review_candidate'||identity?.qid!==qid||identity.cityQid!==payload.cityQid||d.operationalEvidence?.fields?.dissolutionOrDemolition?.claims?.length)return null;
 const countries=d.sourceEvidence?.countryQids;
 if(!Array.isArray(countries)||countries.length!==1||countries[0]!==payload.countryQid||!subject||subject.length>120||/[<>\u0000-\u001f]/.test(subject)||subject!==job.subject)return null;
 return {qid,subject,country:job.country_code,countryQid:payload.countryQid};
}
const current=(entity,p)=>((entity?.claims||entity?.statements)?.[p]||[]).filter(s=>s?.rank!=='deprecated'&&!s?.qualifiers?.P582?.length&&s?.mainsnak?.snaktype!=='novalue');
const value=x=>x?.mainsnak?.datavalue?.value;
const qualityCategories=new Set(['Category:Quality images','Category:Featured pictures on Wikimedia Commons']);
const categoryFlags=page=>(page?.categories||[]).map(x=>x?.title).filter(x=>qualityCategories.has(x));
const validFile=s=>typeof s==='string'&&s.length>0&&s.length<=240&&!/[<>|\u0000-\u001f]/.test(s)&&/\.jpe?g$/i.test(s);
const exactTitle=(file,page)=>norm(page?.title)===('File:'+norm(file));
const sourceFile=e=>{try{return norm(decodeURIComponent(new URL(e.source).pathname.slice('/wiki/File:'.length)));}catch{return '';}};
// Only simple Commons Artist markup is decoded. Complex markup remains review.
export function normalizeAuthor(s){
 if(typeof s!=='string'||s.length>2000)return null;
 let text=s.replace(/<\/?(?:bdi|span|a|b|i|strong|em)(?:\s+[^<>]*)?>/gi,'').trim();
 const replacements={'amp':'&','quot':'"','apos':"'",'#39':"'",'nbsp':' '};
 text=text.replace(/&(amp|quot|apos|#39|nbsp);/g,(_,k)=>replacements[k]).trim();
 return text&&text.length<=250&&!/[<>\u0000-\u001f]/.test(text)&&!/&(?:#\d+|#x[\da-f]+|\w+);/i.test(text)?text:null;
}
export function assessIdentityCandidate({identity,file,page,evidence,media,checkedOn,viaP18=true}){
 if(!identity||!QID.test(identity.qid)||!validFile(file)||!exactTitle(file,page)||!evidence||norm(evidence.file)!==norm(file)||sourceFile(evidence)!==norm(file)||page?.imageinfo?.[0]?.mime!=='image/jpeg'||!Number.isInteger(page.pageid)||page.pageid<1)return null;
 const info=page.imageinfo[0],m=info.extmetadata||{};
 const mediaId='M'+page.pageid;
 const depicts=media?.id===mediaId?current(media,'P180').filter(x=>value(x)?.id===identity.qid):[];
 if(!viaP18&&!depicts.length)return null;
 const prominent=depicts.some(x=>x.rank==='preferred');
 const community=categoryFlags(page);
 const author=normalizeAuthor(evidence.authorMetadata);
 const conflictingAttribution=!!m.Attribution?.value&&normalizeAuthor(m.Attribution.value)!==author;
 const restrictions=!!m.Restrictions?.value||!!m.Permission?.value;
 const validation={version:2,status:'source_supported',qid:identity.qid,identitySource:'https://www.wikidata.org/wiki/'+identity.qid,method:viaP18?'wikidata_p18_exact_file':'commons_depicts_exact_qid',mediaId,depictsMatch:depicts.length>0,prominent,communityQuality:community,authorNormalized:author,conflictingAttribution,restrictions,visualReview:'required',readyForPublication:false,checkedOn};
 const priority=!author||conflictingAttribution||restrictions?'blocked':prominent&&community.length?'high':depicts.length?'medium':'standard';
 return {...evidence,validation:{...validation,priority}};
}
export async function researchIdentityPhoto(job,{api,photoEvidence,checkedOn=new Date().toISOString().slice(0,10),draftPayload=null}){
 const identity=/^q[1-9][0-9]*$/.test(job?.item_id||'')?draftPhotoIdentity(job,draftPayload):verifiedIdentity(job);if(!identity)return null;
 const data=await api(WD,{action:'wbgetentities',ids:identity.qid,props:'claims'});
 const entity=data?.entities?.[identity.qid];
 if(entity?.id!==identity.qid)return {version:2,status:'quality_review',identity:identity.qid,reason:'entity_mismatch',candidates:[]};
 const countries=current(entity,'P17').map(x=>value(x)?.id).filter(x=>QID.test(x||''));
 if(!countries.includes(identity.countryQid)||countries.some(x=>x!==identity.countryQid))return {version:2,status:'quality_review',identity:identity.qid,reason:'country_unverified',candidates:[]};
 const images=current(entity,'P18');
 const ranked=images.some(x=>x.rank==='preferred')?images.filter(x=>x.rank==='preferred'):images;
 const files=[...new Set(ranked.map(value).filter(validFile))].slice(0,4);
 const meta={action:'query',prop:'imageinfo|categories',iiprop:'url|extmetadata|mime',iiurlwidth:'480',clcategories:[...qualityCategories].join('|'),cllimit:'10'};
 const direct=files.length?await api(COMMONS,{...meta,titles:files.map(x=>'File:'+x).join('|')}):{};
 // Structured Commons search, not free text. Four results maximum; re-check each
 // P180 statement against its actual media entity instead of trusting search.
 const structured=await api(COMMONS,{...meta,generator:'search',gsrnamespace:'6',gsrlimit:'4',gsrsearch:'haswbstatement:P180='+identity.qid+' filetype:bitmap incategory:"Quality images"'});
 const pages=new Map();
 for(const [source,data] of [['p18',direct],['depicts',structured]]){
  for(const page of Object.values(data?.query?.pages||{}).slice(0,4)){
   if(Number.isInteger(page.pageid)&&page.pageid>0&&!pages.has(page.pageid))pages.set(page.pageid,{page,source});
  }
 }
 const mediaIds=[...pages.keys()].map(p=>'M'+p);
 const md=mediaIds.length?await api(COMMONS,{action:'wbgetentities',ids:mediaIds.join('|'),props:'claims'}):{};
 const candidates=[];
 for(const {page,source} of pages.values()){
  const file=source==='p18'?files.find(f=>exactTitle(f,page)):page?.title?.startsWith('File:')?page.title.slice(5):null;
  if(!validFile(file))continue;
  const evidence=photoEvidence(file,{query:{pages:{single:page}}});
  const item=assessIdentityCandidate({identity,file,page,evidence,media:md?.entities?.['M'+page.pageid],checkedOn,viaP18:source==='p18'});
  if(item)candidates.push(item);
 }
 const score={high:3,medium:2,standard:1,blocked:0};candidates.sort((a,b)=>score[b.validation.priority]-score[a.validation.priority]);
 return {version:2,status:'quality_review',identity:identity.qid,reason:candidates.length?'exact_identity_candidates':'no_licensed_exact_candidate',candidates};
}
