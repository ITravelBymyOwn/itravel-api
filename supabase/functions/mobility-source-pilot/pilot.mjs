// Official-source pilot; exact URL bindings, no arbitrary URLs or redirects.
// Observations only. Never confirms an entrance, date-specific access or safety.
export const BINDINGS=Object.freeze([
 ['gardskagi','Garðskagi Lighthouses','https://www.visitreykjanes.is/en/place/the-lighthouse-on-gardskagi'],
 ['bridge-between-continents','Bridge Between Continents','https://www.visitreykjanes.is/en/place/bridge-between-continents'],
 ['gunnuhver','Gunnuhver','https://www.visitreykjanes.is/en/place/gunnuhver'],
 ['reykjanesviti','Reykjanes Lighthouse','https://www.visitreykjanes.is/en/moya/toy/index/place/reykjanes-lighthouse'],
 ['brimketill','Brimketill','https://www.visitreykjanes.is/en/destinations/nature/scenic-nature/brimketill'],
 ['blue-lagoon','Blue Lagoon','https://www.bluelagoon.com/day-visit/the-blue-lagoon','https://www.bluelagoon.com/en/opening-hours'],
 ['seltun','Seltún','https://www.visitreykjanes.is/en/place/seltun'],
 ['kleifarvatn','Kleifarvatn','https://www.visitreykjanes.is/en/destinations/nature/scenic-nature/kleifarvatn']
].map(([stopId,name,url,hint])=>Object.freeze({cityId:'IS-reykjavik',excursionId:'reykjanes',stopId,name,url,hint:hint||url})));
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
export const robotsUrl=b=>new URL('/robots.txt',b.url).href;
export const allowedUrl=u=>BINDINGS.some(b=>u===b.url||u===robotsUrl(b));
const norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');
const clock=x=>typeof x==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x);
const numeric=x=>typeof x==='number'&&Number.isFinite(x);
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x);
const types=v=>Array.isArray(v)?v:[v];
const placeTypes=new Set(['Place','TouristAttraction','LandmarksOrHistoricalBuildings','Park','CivicStructure','Spa','HealthAndBeautyBusiness']);
const plain=x=>x.replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&ndash;|&#8211;|&mdash;|&#8212;/g,'–').replace(/\s+/g,' ').trim();
function lagoonSeason(html){
 const matches=[...html.matchAll(/<h[1-6]\b[^>]*>([\s\S]{1,250}?)<\/h[1-6]>([\s\S]{0,10000}?)(?=<h[1-6]\b|$)/gi)].filter(m=>norm(plain(m[1]))==='blue lagoon opening hours');
 if(matches.length!==1)return null;
 const text=plain(matches[0][2]);
 const patterns=[
  ['06-01','06-14',/June 1\s*[-–]\s*June 14,?\s*(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})/i],
  ['06-15','08-20',/June 15\s*[-–]\s*August 20,?\s*(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})/i],
  ['08-21','12-31',/August 21\s*[-–]\s*December 31,?\s*(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})/i],
  ['01-01','05-31',/January 1\s*[-–]\s*May 31,?\s*(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})/i],
  ['12-24','12-24',/Christmas Eve,?\s*(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})/i],
  ['12-31','12-31',/New Year(?:'|’)?s Eve,?\s*(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})/i]
 ];
 const all=patterns.map(([start,end,re])=>{const m=text.match(re);return m&&clock(m[1])&&clock(m[2])&&m[1]<m[2]?{start,end,opens:m[1],closes:m[2]}:null});
 return all.every(Boolean)?{seasonal:all.slice(0,4),exceptions:all.slice(4),yearUnspecified:true}:null;
}
export function extractOfficial(html,binding,observedAt){
 const base={sourceUrl:binding?.url,observedAt,method:'official_structured_v1',publicationAuthorized:false,liveAccessConfirmed:false,requiresIdentityEntranceAndDateReview:true};
 if(typeof html!=='string'||html.length>1000000||!BINDINGS.includes(binding))return {...base,state:'needs_review',reason:'invalid_binding_or_body'};
 const fields={};
 if(binding.stopId==='blue-lagoon'){
  const hours=lagoonSeason(html);
  if(hours)fields.seasonalHoursCandidate=hours;
 }
 // Only top-level or graph nodes, not arbitrary nested related places.
 const found=[];
 for(const m of html.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
  if(m[1].length>120000)continue;let value;try{value=JSON.parse(m[1]);}catch{continue;}
  for(const n of (Array.isArray(value)?value:[value]).flatMap(v=>Array.isArray(v?.['@graph'])?v['@graph']:[v])){
   if(n&&types(n['@type']).some(t=>placeTypes.has(t))&&norm(n.name)===norm(binding.name))found.push(n);
  }
 }
 if(found.length===1){
  const n=found[0],lat=n.geo?.latitude,lng=n.geo?.longitude;
  if(numeric(lat)&&numeric(lng)&&lat>=-90&&lat<=90&&lng>=-180&&lng<=180)fields.placeCoordinatesCandidate={latitude:lat,longitude:lng,notEntrance:true};
  const specs=Array.isArray(n.openingHoursSpecification)?n.openingHoursSpecification:[n.openingHoursSpecification];
  if(specs.length<=14&&specs.length&&specs.every(s=>s&&clock(s.opens)&&clock(s.closes)&&s.opens<s.closes&&(!s.validFrom||date(s.validFrom))&&(!s.validThrough||date(s.validThrough))&&types(s.dayOfWeek).every(d=>typeof d==='string'&&/^(?:https?:\/\/schema\.org\/)?(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$/.test(d))))
   fields.weeklyHoursCandidate=specs.map(s=>({days:types(s.dayOfWeek).map(d=>d.split('/').at(-1)),opens:s.opens,closes:s.closes,...(s.validFrom?{validFrom:s.validFrom}:{}),...(s.validThrough?{validThrough:s.validThrough}:{})}));
 }
 return Object.keys(fields).length?{...base,state:'candidate',reason:'structured_candidate_requires_review',fields}:{...base,state:'needs_review',reason:'no_unambiguous_structured_fields',fields:{}};
}
export function eligibleHistory(rows,today,now){
 if(!Array.isArray(rows)||rows.some(r=>r.observed_day===today))return false;
 if(rows[0]?.state==='candidate'&&Date.parse(rows[0].valid_until)>now)return false;
 return !(rows.length>=3&&rows.slice(0,3).every(r=>['retry','needs_review','running'].includes(r.state)));
}
