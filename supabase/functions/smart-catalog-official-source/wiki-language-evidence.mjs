// Candidate-only source-language short descriptions from an exact Wikidata sitelink.
// No automatic translation or editorial certification; caller must apply budget, robots, and freshness.
const qidPattern=/^Q[1-9][0-9]*$/;
const localePattern=/^[a-z]{2,3}$/;
const acceptedLicense=/^https:\/\/creativecommons\.org\/licenses\/by-sa\/4\.0\/(?:deed\.[a-z-]+)?$/;
export function wikipediaLeadPlan(entity,qid,locale){
 if(!qidPattern.test(qid)||entity?.id!==qid||!localePattern.test(locale))return null;
 const link=entity.sitelinks?.[locale+"wiki"];if(link?.site!==locale+"wiki"||typeof link.title!=="string"||link.title.length>250)return null;
 let uri;try{uri=new URL(link.url);}catch{return null;}
 if(uri.protocol!=="https:"||uri.host!==locale+".wikipedia.org"||uri.username||uri.password||uri.search||uri.hash||!uri.pathname.startsWith("/wiki/"))return null;
 const params=new URLSearchParams({action:"query",format:"json",formatversion:"2",prop:"extracts|pageprops|info",exintro:"1",explaintext:"1",exsentences:"1",inprop:"url",ppprop:"wikibase_item",meta:"siteinfo",siprop:"rightsinfo",titles:link.title});
 return {qid,locale,title:link.title,url:uri.origin+"/w/api.php?"+params.toString(),sourceUrl:uri.href};
}
export function evaluateWikipediaLead(plan,response){
 const fail=reason=>({state:"needs_review",reason,publicationAuthorized:false,qid:plan?.qid,locale:plan?.locale});
 if(!plan||!qidPattern.test(plan.qid)||!localePattern.test(plan.locale)||response?.error)return fail("invalid_binding_or_response");
 const q=response?.query,p=q?.pages?.[0],license=q?.rightsinfo?.url;
 if(q?.pages?.length!==1||p?.missing||p?.ns!==0||p?.title!==plan.title||p?.pagelanguage!==plan.locale||p?.pageprops?.wikibase_item!==plan.qid||!Number.isSafeInteger(p?.lastrevid)||p.lastrevid<1||p.canonicalurl!==plan.sourceUrl)return fail("identity_or_revision_unconfirmed");
 if(typeof license!=="string"||!acceptedLicense.test(license))return fail("reuse_license_unconfirmed");
 const originalRevision="https://"+plan.locale+".wikipedia.org/w/index.php?oldid="+p.lastrevid;
 const text=typeof p.extract==="string"?p.extract.trim():"";
 const source={url:plan.sourceUrl,originalRevision,license:"https://creativecommons.org/licenses/by-sa/4.0/",attribution:"Wikipedia contributors",modification:"none",language:plan.locale};
 // Retain only a whole short source sentence. No arbitrary truncation, prompting, or silent template substitution.
 if(!text||text.length>250||text.split(/\s+/).length>25||/[\r\n<>\u0000-\u001f]/.test(text)||!/[.!?。！？]$/.test(text))return {...fail("source_requires_summary_or_validation"),source};
 return {qid:plan.qid,locale:plan.locale,state:"source_unvalidated",description:text,source,publicationAuthorized:false,requiresEditorialValidation:true};
}
