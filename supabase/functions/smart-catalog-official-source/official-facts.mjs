import {extractHistoryFacts} from "./history-facts.mjs";
// Deterministic extraction of factual opening-hours evidence from structured official-site data.
// Never interprets prose, scripts, instructions, offers or reservations as verified facts.
// The caller must separately establish exact authority/identity and revalidate freshness.
const DAY=new Set(["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"]);
const TYPES=new Set(["Museum","TouristAttraction","ArtGallery","LandmarksOrHistoricalBuildings","Park","Zoo","Aquarium","Church","PlaceOfWorship","PerformingArtsTheater"]);
const time=/^(?:[01]\d|2[0-3]):[0-5]\d(?::00)?$/;
const clean=s=>typeof s==="string"?s.normalize("NFKC").trim().toLowerCase().replace(/\s+/g," "):"";
const tail=s=>typeof s==="string"?s.split(/[\/#]/).filter(Boolean).at(-1):"";
const types=n=>(Array.isArray(n?.["@type"])?n["@type"]:[n?.["@type"]]).map(tail);
const arr=x=>Array.isArray(x)?x:x==null?[]:[x];
const validDate=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+"T00:00:00Z"))&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s;
function schemaContext(c){
  return arr(c).some(v=>typeof v==="string"&&/^https?:\/\/schema\.org\/?$/.test(v));
}
function safeRecords(value, inherited, output, depth=0){
  if(depth>8||output.length>=100)return;
  if(Array.isArray(value)){for(const x of value)safeRecords(x,inherited,output,depth+1);return;}
  if(!value||typeof value!=="object")return;
  const context=Object.hasOwn(value,"@context")?schemaContext(value["@context"]):inherited;
  if(context&&types(value).some(t=>TYPES.has(t)))output.push(value);
  if(Array.isArray(value["@graph"]))safeRecords(value["@graph"],context,output,depth+1);
}
function extractHours(n){
 const hours=[];
 for(const spec of arr(n.openingHoursSpecification)){
   if(!spec||!types(spec).includes("OpeningHoursSpecification"))continue;
   const days=[...new Set(arr(spec.dayOfWeek).map(tail))];
   if(!days.length||days.some(d=>!DAY.has(d))||!time.test(spec.opens)||!time.test(spec.closes))continue;
   const opens=spec.opens.slice(0,5),closes=spec.closes.slice(0,5);
   // Closed-day/all-day/overnight encodings are ambiguous; retain none rather than guess.
   if(opens>=closes)continue;
   const from=spec.validFrom??null,through=spec.validThrough??null;
   if((from!==null&&!validDate(from))||(through!==null&&!validDate(through))||(from&&through&&from>through))continue;
   hours.push({days:days.sort(),opens,closes,validFrom:from,validThrough:through});
 }
 return [...new Map(hours.map(h=>[JSON.stringify(h),h])).values()];
}
export function extractOfficialHours(html,{expectedNames=[],expectedLocality="",sourceUrl,observedAt}={}){
 const result={state:"needs_review",fields:{},sourceUrl,observedAt,method:"official_schema_org_hours_v1",publicationAuthorized:false};
 if(typeof html!=="string"||html.length>1_000_000||!expectedNames.length||!clean(expectedLocality))return {...result,reason:"missing_binding_or_oversize"};
 const names=new Set(expectedNames.map(clean).filter(Boolean));
 const nodes=[];let scripts=0;
 for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
   if(!/\btype\s*=\s*["']application\/ld\+json["']/i.test(match[1]))continue;
   if(++scripts>20)return {...result,reason:"too_many_structured_blocks"};
   try{safeRecords(JSON.parse(match[2]),false,nodes);}catch{/* malformed JSON is not evidence */}
 }
 const candidates=nodes.filter(n=>names.has(clean(n.name))&&arr(n.address).some(a=>a&&clean(a.addressLocality)===clean(expectedLocality)));
 if(candidates.length!==1)return {...result,reason:candidates.length?"ambiguous_entity":"identity_not_confirmed"};
 const hours=extractHours(candidates[0]);
 if(!hours.length)return {...result,reason:"no_supported_hours"};
 return {...result,state:"source_evidence",reason:"hours_candidates",fields:{openingHoursSpecification:hours},requiresFreshnessAndExceptionReview:true};
}

// Reusable adapter for the operator's English museum pages. The trusted
// binding must come from a reviewed registry, never from a candidate URL alone.
function textOnly(s){return s.replace(/<[^>]*>/g," ").replace(/&nbsp;|&#160;/gi," ").replace(/\s+/g," ").trim();}
function ampm(matchHour,minute,meridiem){
 const h=Number(matchHour),m=Number(minute);
 if(h<1||h>12||m>59)return null;
 return String((h%12)+(meridiem.toLowerCase()==="pm"?12:0)).padStart(2,"0")+":"+String(m).padStart(2,"0");
}
export function extractBargelloHours(html,{binding,observedAt}={}){
 const fallback={state:"needs_review",fields:{},sourceUrl:binding?.sourceUrl,observedAt,method:"bargello_weekly_hours_v1",publicationAuthorized:false};
 if(typeof html!=="string"||html.length>1_000_000||!binding||binding.operator!=="musei_del_bargello"||!/^Q[1-9]\d*$/.test(binding.qid||"")||!binding.expectedName)return {...fallback,reason:"missing_binding_or_oversize"};
 let url;try{url=new URL(binding.sourceUrl);}catch{return {...fallback,reason:"bad_url"};}
 if(url.protocol!=="https:"||url.hostname!=="bargellomusei.it"||url.username||url.password||url.port||url.search||url.hash||!/^\/en\/museum\/[a-z0-9-]+\/$/.test(url.pathname))return {...fallback,reason:"unapproved_operator_path"};
 const title=html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]||"";
 if(clean(textOnly(title))!==clean(binding.expectedName+" | Musei del Bargello"))return {...fallback,reason:"identity_not_confirmed"};
 const start=html.search(/<h3\b[^>]*\bid=["']orari-title["'][^>]*>/i);
 if(start<0)return {...fallback,reason:"hours_section_missing"};
 const after=html.slice(start+1),end=after.search(/<h3\b/i);
 if(end<0||end>18000)return {...fallback,reason:"hours_section_unbounded"};
 const section=after.slice(0,end);
 const rows=[...section.matchAll(/<div\s+class=["']box-orari my-1 row["']\s*>\s*<div\b[^>]*>\s*<span>([^<]+)<\/span>\s*<\/div>\s*<div\b[^>]*\borario\b[^>]*>\s*<span>([\s\S]*?)<\/span>\s*<\/div>\s*<\/div>/gi)];
 if(rows.length!==7)return {...fallback,reason:"weekly_rows_incomplete"};
 const schedule=[];
 for(const row of rows){
  const day=textOnly(row[1]),v=textOnly(row[2]);if(!DAY.has(day)||schedule.some(r=>r.day===day))return {...fallback,reason:"duplicate_or_unknown_day"};
  if(/^closed$/i.test(v)){schedule.push({day,state:"closed"});continue;}
  const tm=v.match(/^(\d{1,2})[.:](\d{2})\s*(am|pm)\s*[-–]\s*(\d{1,2})[.:](\d{2})\s*(am|pm)$/i);
  if(!tm)return {...fallback,reason:"unrecognized_time"};
  const opens=ampm(tm[1],tm[2],tm[3]),closes=ampm(tm[4],tm[5],tm[6]);
  if(!opens||!closes||opens>=closes)return {...fallback,reason:"invalid_or_overnight_interval"};
  schedule.push({day,state:"open",opens,closes});
 }
 const last=textOnly(section).match(/Last entry (\d{1,3}) minutes before closing time\./i);
 return {...fallback,state:"source_evidence",reason:"weekly_hours_candidates",fields:{regularWeeklyHours:schedule,...extractHistoryFacts(html,binding),...(last&&Number(last[1])>0&&Number(last[1])<=180?{lastEntryMinutesBeforeClose:Number(last[1])}:{})},requiresFreshnessAndExceptionReview:true};
}

export function permitsBargelloPilot(robots,pathname){
 if(typeof robots!=="string"||robots.length>50000||!/^\/en\/museum\/[a-z0-9-]+\/$/.test(pathname))return false;
 let wildcard=false;
 for(const line of robots.split(/\r?\n/)){
  const raw=line.replace(/#.*$/,"").trim();if(!raw)continue;
  const m=raw.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);if(!m)return false;
  const k=m[1].toLowerCase(),v=m[2].trim();
  if(k==="user-agent"){if(v!=="*")return false;wildcard=true;continue;}
  if(k==="sitemap")continue;
  if(k!=="allow"&&k!=="disallow")return false;
  if(!wildcard||/[\*$]/.test(v))return false;
  if(k==="disallow"&&v&&pathname.startsWith(v))return false;
 }
 return wildcard;
}

/** Conservative robots parser for reviewed hosts. Unknown groups or directives fail closed. */
export function reviewedRobots(robots,path){
 const denied={allowed:false,delayMs:0};
 if(typeof robots!=="string"||robots.length>50000||!/^\/[a-z0-9_/-]+$/i.test(path))return denied;
 let wildcard=false,delay=0; const matches=[];
 for(const line of robots.split(/\r?\n/)){
  const raw=line.replace(/#.*$/,"").trim();if(!raw)continue;
  const m=raw.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);if(!m)return denied;
  const k=m[1].toLowerCase(),v=m[2].trim();
  if(k==="sitemap")continue;
  if(k==="user-agent"){if(v!=="*"||wildcard)return denied;wildcard=true;continue;}
  if(!wildcard)return denied;
  if(k==="crawl-delay"){if(!/^\d+$/.test(v)||Number(v)>10)return denied;delay=Math.max(delay,Number(v)*1000);continue;}
  if(k!=="allow"&&k!=="disallow")return denied;
  if(!v)continue;
  if(!v.startsWith("/")||/[%\s]/.test(v)||v.length>500||v.slice(0,-1).includes("$"))return denied;
  const end=v.endsWith("$"),s=end?v.slice(0,-1):v;
  const esc=s.split("*").map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join(".*");
  if(new RegExp("^"+esc+(end?"$":"")).test(path))matches.push({allowed:k==="allow",length:s.replaceAll("*","").length});
 }
 matches.sort((a,b)=>b.length-a.length||Number(b.allowed)-Number(a.allowed));
 return wildcard?{allowed:matches[0]?.allowed??true,delayMs:delay}:denied;
}
const cityPath="https://www.museicapitolini.org/en/informazioni_pratiche/orari_e_indirizzi/musei_capitolini";
const months={January:1,February:2,March:3,April:4,May:5,June:6,July:7,August:8,September:9,October:10,November:11,December:12};
const military=(h,m)=>Number(h)<24&&Number(m)<60?String(h).padStart(2,"0")+":"+m:null;
function interval(str){const m=str.match(/^(\d{1,2})[.:](\d{2})\s*[-–]\s*(\d{1,2})[.:](\d{2})$/);if(!m)return null;const opens=military(m[1],m[2]),closes=military(m[3],m[4]);return opens&&closes&&opens<closes?{opens,closes}:null;}
const monthDay=(d,m)=>months[m]&&Number(d)>0&&Number(d)<=new Date(Date.UTC(2024,months[m],0)).getUTCDate()?String(months[m]).padStart(2,"0")+"-"+String(d).padStart(2,"0"):null;
export function extractCapitoliniHours(html,{binding,observedAt}={}){
 const base={state:"needs_review",fields:{},sourceUrl:binding?.sourceUrl,observedAt,method:"capitolini_hours_v1",publicationAuthorized:false};
 if(typeof html!=="string"||html.length>1_000_000||binding?.qid!=="Q333906"||binding?.sourceUrl!==cityPath||binding?.operator!=="roma_capitale_musei")return {...base,reason:"missing_binding_or_oversize"};
 const title=html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]||"";
 if(clean(textOnly(title))!=="musei capitolini | musei capitolini")return {...base,reason:"identity_not_confirmed"};
 const blocks=[...html.matchAll(/<div\s+class=["']field field-name-field-orario[^"']*["']>\s*<div[^>]*>[\s\S]{0,200}?<\/div>\s*<div[^>]*>\s*<div[^>]*>\s*<p>([\s\S]{1,1800}?)<\/p>/gi)];
 if(blocks.length!==1)return {...base,reason:"hours_block_missing_or_ambiguous"};
 const lines=blocks[0][1].split(/<br\s*\/?>/gi).map(textOnly).filter(Boolean);
 const regular=interval(lines.shift()?.replace(/^Everyday\s+/i,"")||"");
 if(!regular)return {...base,reason:"unrecognized_regular_hours"};
 const exceptions=[];let closed=false,lastEntry=null;
 for(const line of lines){
  if(line==="Closed"){closed=true;continue;}
  if(line==="Last admission one hour before closing time"){lastEntry=60;continue;}
  let m=line.match(/^(\d{1,2}) and (\d{1,2}) ([A-Za-z]+) (\d{1,2}[.:]\d{2}\s*[-–]\s*\d{1,2}[.:]\d{2})$/);
  if(m&&!closed){const iv=interval(m[4]),ds=[monthDay(m[1],m[3]),monthDay(m[2],m[3])];if(!iv||ds.some(x=>!x))return {...base,reason:"bad_exception"};for(const monthDay of ds)exceptions.push({monthDay,year:null,state:"open",...iv});continue;}
  m=line.match(/^(\d{1,2}) ([A-Za-z]+) (\d{4})\s*(\d{1,2}[.:]\d{2}\s*[-–]\s*\d{1,2}[.:]\d{2})$/);
  if(m&&!closed){const iv=interval(m[4]),md=monthDay(m[1],m[2]),date=m[3]+"-"+md;if(!iv||!md||!validDate(date))return {...base,reason:"bad_exception"};exceptions.push({date,state:"open",...iv});continue;}
  m=line.match(/^(\d{1,2}) ([A-Za-z]+) and (\d{1,2}) ([A-Za-z]+)$/);
  if(m&&closed){const ds=[monthDay(m[1],m[2]),monthDay(m[3],m[4])];if(ds.some(x=>!x))return {...base,reason:"bad_exception"};for(const monthDay of ds)exceptions.push({monthDay,year:null,state:"closed"});continue;}
  return {...base,reason:"unrecognized_exception"};
 }
 return {...base,state:"source_evidence",reason:"regular_and_explicit_exception_candidates",fields:{regularWeeklyHours:[...DAY].map(day=>({day,state:"open",...regular})),dateExceptions:exceptions,lastEntryMinutesBeforeClose:lastEntry},requiresFreshnessAndExceptionReview:true,exceptionYearRule:"dated_exceptions_only_apply_on_exact_date; undated_not_guaranteed_for_future_years"};
}

