// Source-scoped candidate extraction. No claims from arbitrary origins; no publication.
const origin="https://bargellomusei.it";
const museum=origin+"/en/museum/orsanmichele/";
const ticket=origin+"/en/tickets/museo-e-chiesa-di-orsanmichele/";
const notice=origin+"/dal-15-marzo-2026-nei-nostri-musei-biglietti-cumulativi-e-orari-unificati/";
const plain=s=>s.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi," ").replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi," ").replace(/<[^>]*>/g," ").replace(/&nbsp;|&#160;/gi," ").replace(/&euro;|&#8364;/gi,"€").replace(/&amp;/gi,"&").replace(/\s+/g," ").trim();
const result=(url,reason,fields={},state="needs_review")=>({sourceUrl:url,state,reason,fields,publicationAuthorized:false});
const valid=html=>typeof html==="string"&&html.length>0&&html.length<=1000000;
const uniqueBlock=(html,heading,end)=>{
 const all=[...html.matchAll(heading)];if(all.length!==1)return null;
 const rest=html.slice(all[0].index+all[0][0].length);const stop=rest.search(end);return stop<0||stop>20000?null:plain(rest.slice(0,stop));
};
export function extractOrsanVisitFacts(html,{sourceUrl}={}){
 const base=result(sourceUrl,"identity_or_structure_unconfirmed");
 if(sourceUrl!==museum||!valid(html)||!/\bor san michele\b|orsanmichele/i.test(plain(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]||"")))return base;
 const area=uniqueBlock(html,/<h3\b[^>]*>\s*Accessibility and Public Services\s*<\/h3>/gi,/<(?:h3|footer)\b/i);
 if(!area)return base;
 const fields={};
 // Positive and negative contradictory claims are not resolved by guessing.
 if(/museum does not have facilities for disabled access/i.test(area)&&!/museum (?:is equipped with|has) facilities for disabled access/i.test(area))fields.mobilityAccessFacilities=false;
 if(/museum does not have restrooms/i.test(area)&&!/museum (?:has|is equipped with) restrooms/i.test(area))fields.restrooms=false;
 const school=area.match(/Reservations are compulsory for school groups, up to a maximum of (\d+) per group/i);
 if(school&&+school[1]>0&&+school[1]<=100)fields.schoolGroups={reservationRequired:true,maxStudents:+school[1]};
 const visitors=area.match(/Groups of visitors, up to a maximum of (\d+) people[^.]{0,100}without a reservation/i);
 if(visitors&&+visitors[1]>0&&+visitors[1]<=100)fields.visitorGroups={reservationRequired:false,maxVisitors:+visitors[1]};
 return Object.keys(fields).length?result(sourceUrl,"scoped_visit_candidates",fields,"source_evidence"):base;
}
export function extractOrsanTicketFacts(html,{sourceUrl}={}){
 const base=result(sourceUrl,"identity_or_structure_unconfirmed");
 if(sourceUrl!==ticket||!valid(html)||plain(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]||"")!=="Museo e Chiesa di Orsanmichele")return base;
 const price=(h)=>{const v=uniqueBlock(html,h,/<h[1-4]\b/i);if(!v)return null;const m=v.match(/^€\s*(\d{1,3})[.,](\d{2})$/);return m?Number(m[1])+Number(m[2])/100:null;};
 const adult=price(/<h3\b[^>]*>\s*Full-price ticket\s*<\/h3>/gi),reduced=uniqueBlock(html,/<h3\b[^>]*>\s*Reduced-price ticket\s*<\/h3>/gi,/<h[1-4]\b/i);
 const rp=reduced?.match(/€\s*(\d{1,3})[.,](\d{2})$/);
 const free=uniqueBlock(html,/<h3\b[^>]*>\s*Free admission\s*<\/h3>/gi,/<h[1-4]\b/i);
 const purchase=uniqueBlock(html,/<h2\b[^>]*>\s*Purchase\s*<\/h2>/gi,/<h[1-2]\b/i);
 const fee=purchase?.match(/Reservation fee:\s*€\s*(\d{1,3})[.,](\d{2})/i);
 if(adult===null||!rp||!free||!purchase)return base;
 return result(sourceUrl,"ticket_candidates",{currency:"EUR",adultPrice:adult,reducedPrice:Number(rp[1])+Number(rp[2])/100,under18Free:/Until the day you turn 18/i.test(free),officialProvider:/B-ticket is the only official website/i.test(purchase)?"B-ticket":null,reservationFee:fee?Number(fee[1])+Number(fee[2])/100:null,individualReservationRequired:null},"source_evidence");
}
export function extractOrsanNoticeHours(html,{sourceUrl}={}){
 const base=result(sourceUrl,"identity_or_structure_unconfirmed");
 if(sourceUrl!==notice||!valid(html))return base;
 const t=plain(html);
 // Exact dated authority announcement; do not infer a future notice or venue.
 if(!/Dal 15 marzo 2026 nei nostri Musei/i.test(t)||!/11 Marzo,? 2026/i.test(t)||!/Complesso di Orsanmichele/i.test(t))return base;
 const m=t.match(/dal martedì alla domenica,?\s*dalle\s*(\d{1,2})[.:](\d{2})\s*alle\s*(\d{1,2})[.:](\d{2})/i);
 if(!m||[+m[1],+m[3]].some(n=>n>23)||[+m[2],+m[4]].some(n=>n>59))return base;
 const opens=m[1].padStart(2,"0")+":"+m[2],closes=m[3].padStart(2,"0")+":"+m[4];if(opens>=closes)return base;
 return result(sourceUrl,"dated_weekly_hours_candidate",{effectiveFrom:"2026-03-15",regularWeeklyHours:["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].map(day=>day==="Monday"?{day,state:"closed"}:{day,state:"open",opens,closes})},"source_evidence");
}
export function reconcileHours(observations,now=new Date().toISOString()){
 const validRecords=observations.filter(o=>o?.state==="source_evidence"&&o.validUntil&&Date.parse(o.validUntil)>Date.parse(now)&&Array.isArray(o.fields?.regularWeeklyHours)&&o.fields.regularWeeklyHours.length===7&&(!o.fields.effectiveFrom||o.fields.effectiveFrom<=now.slice(0,10)));
 // Conflicting regular hours remain blocked even when both come from the same authority.
 if(!validRecords.length)return {state:"unverified",publicationAuthorized:false};
 const sig=o=>JSON.stringify(o.fields.regularWeeklyHours.map(x=>[x.day,x.state,x.opens??null,x.closes??null]).sort((a,b)=>a[0].localeCompare(b[0])));
 if(new Set(validRecords.map(sig)).size>1)return {state:"conflict",sources:validRecords.map(o=>o.sourceUrl),publicationAuthorized:false};
 return {state:"source_candidate",sources:validRecords.map(o=>o.sourceUrl),requiresHolidayAndFreshnessReview:true,publicationAuthorized:false};
}
