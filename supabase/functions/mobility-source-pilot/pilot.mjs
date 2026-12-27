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
].map(([stopId,name,url,hint])=>Object.freeze({cityId:'IS-reykjavik',excursionId:'reykjanes',stopId,name,url,hint:hint||url})).concat([Object.freeze({cityId:'IS-reykjavik',excursionId:'reykjanes',stopId:'@circuit',name:'A day in Reykjanes',url:'https://www.visitreykjanes.is/en/travel-info/blogg/a-day-in-reykjanes-1',hint:'https://www.visiticeland.com/',kind:'corridor_definition',section:'Our suggested itinerary',sourcePublishedDate:'2024-04-03'}),Object.freeze({cityId:'IS-reykjavik',excursionId:'reykjanes',stopId:'@services-seltun',name:'Seltún',url:'https://www.visitreykjanes.is/is/afangastadir/nattura/reykjanes/seltun',hint:'https://www.visiticeland.com/',kind:'route_service',relatedStopId:'seltun',sourceLocale:'is'})]));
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
// Dynamic candidates may only originate from the exact current, server-stored
// official route observation. They are NOT canonical corridor stops.
const discoveredBindings=new WeakSet();
const trustedBinding=b=>BINDINGS.includes(b)||discoveredBindings.has(b);
export const allowedUrl=(u,b)=>b?trustedBinding(b)&&(u===b.url||u===robotsUrl(b)):BINDINGS.some(x=>u===x.url||u===robotsUrl(x));
// Documented alias: slug variants in the same authority; do not merge towns
// with individual places. Names for two discovered links were corroborated
// against the authority's own page titles, not guessed from prose.
const officialNames=Object.freeze({
 'graenavatn':'Grænavatn',
 'stora-eldborg-next-to-geitahlid':'Stóra-Eldborg next to Geitahlíð'
});
export function routeMentionPlan(observation,now=Date.now()){
 const routeBinding=BINDINGS.find(b=>b.kind==='corridor_definition');
 const route=observation?.evidence?.fields?.routeDefinitionCandidate;
 if(!routeBinding||observation?.city_id!==routeBinding.cityId||observation?.excursion_id!==routeBinding.excursionId||observation?.stop_id!=='@circuit'||observation?.source_url!==routeBinding.url||observation?.state!=='candidate'||!Number.isFinite(now)||!Number.isFinite(Date.parse(observation.valid_until))||Date.parse(observation.valid_until)<=now||route?.kind!=='official_article_mentions'||route.publicationAuthorized!==false||route.automaticPlacementAllowed!==false||route.orderState!=='article_order_not_routing_order'||!Array.isArray(route.sourceMentions)||route.sourceMentions.length>30)return [];
 const known=new Map(BINDINGS.filter(b=>b.stopId!=='@circuit'&&b.kind!=='route_service'&&new URL(b.url).hostname==='www.visitreykjanes.is').map(b=>[new URL(b.url).pathname.split('/').filter(Boolean).at(-1),b.stopId]));
 const seen=new Set(),out=[];
 for(const m of route.sourceMentions){
  if(typeof m?.label!=='string'||!m.label.trim()||m.label.length>160||/[<>\u0000-\u001f]/.test(m.label)||m.identityReview!=='pending'||!Number.isInteger(m.articlePosition)||m.articlePosition<1||m.articlePosition>30)continue;
  let u;try{u=new URL(m.sourceUrl);}catch{continue;}
  if(u.href!==m.sourceUrl||u.origin!=='https://www.visitreykjanes.is'||u.username||u.password||u.search||u.hash||seen.has(u.href))continue;
  seen.add(u.href);
  const slug=u.pathname.split('/').filter(Boolean).at(-1);
  const entry={label:m.label,sourceUrl:u.href,articlePosition:m.articlePosition};
  if(known.has(slug)&&/^\/en\/(?:place\/|destinations\/nature\/scenic-nature\/|moya\/toy\/index\/place\/)[a-z0-9-]+$/.test(u.pathname)){out.push({...entry,state:'existing_stop_hint',stopId:known.get(slug)});continue;}
  if(!/^\/en\/place\/[a-z0-9-]{1,60}$/.test(u.pathname)){
   out.push({...entry,state:'area_or_unclassified_review'});continue;
  }
  const b=Object.freeze({cityId:routeBinding.cityId,excursionId:routeBinding.excursionId,stopId:'mention-'+slug,name:Object.hasOwn(officialNames,slug)?officialNames[slug]:m.label,url:u.href,kind:'discovered_stop',articleLabel:m.label,parentSource:routeBinding.url,parentObservedDay:observation.observed_day});
  discoveredBindings.add(b);
  out.push({...entry,state:'pending_place_research',stopId:b.stopId,binding:b});
 }
 return out;
}
const norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');
const clock=x=>typeof x==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x);
const numeric=x=>typeof x==='number'&&Number.isFinite(x);
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x);
const types=v=>Array.isArray(v)?v:[v];
const placeTypes=new Set(['Place','TouristAttraction','LandmarksOrHistoricalBuildings','Park','CivicStructure','Spa','HealthAndBeautyBusiness']);
const plain=x=>x.replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&ndash;|&#8211;|&mdash;|&#8212;/g,'–').replace(/\s+/g,' ').trim();
// Visible HTML fallback for the reviewed Visit Reykjanes template only.
// Keep original coordinates as place evidence, never as an entrance or road snap.
const decodeVisible=x=>x.replace(/&(?:nbsp|#160|#xA0);/gi,' ').replace(/&(?:deg|#176|#xB0);/gi,'°').replace(/&(?:prime|apos|#39|#8242|#x2032);/gi,"'").replace(/&(?:Prime|quot|#34|#8243|#x2033);/g,'"').replace(/&amp;/g,'&');
const visible=x=>decodeVisible(x.replace(/<!--[\s\S]*?-->/g,' ').replace(/<(?:script|style|template|noscript)\b[^>]*>[\s\S]*?<\/(?:script|style|template|noscript)>/gi,' ').replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim();
const matchesHeading=(html,level,name)=>{
 const re=new RegExp('<h'+level+'\\b[^>]*>([\\s\\S]{1,500}?)<\\/h'+level+'>','gi');
 return [...html.matchAll(re)].filter(m=>norm(visible(m[1]))===norm(name));
};
function officialPlaceCoordinates(html,binding){
 if(new URL(binding.url).hostname!=='www.visitreykjanes.is'||binding.kind==='corridor_definition')return null;
 const matches=matchesHeading(html,1,binding.name);
 if(matches.length!==1)return null;
 const start=matches[0].index+matches[0][0].length;
 const text=visible(html.slice(start,Math.min(start+100000,html.length)));
 // The coordinate pair must precede the template's direction label. Reject
 // ambiguous or multiple pairs before the primary directions, including bad DMS.
 const direction=text.match(/\bGet directions\b/i);if(!direction)return null;
 const section=text.slice(0,direction.index);
 if(section.length>20000)return null;
 const pair=/\b([NS])\s*(\d{1,2})\s*°\s*(\d{1,2})\s*['′’]\s*(\d{1,2}(?:\.\d+)?)\s*["″”]\s*([EW])\s*(\d{1,3})\s*°\s*(\d{1,2})\s*['′’]\s*(\d{1,2}(?:\.\d+)?)\s*["″”]/gi;
 const pairs=[...section.matchAll(pair)];if(pairs.length!==1)return null;
 const m=pairs[0],parts=m.slice(2,5).concat(m.slice(6,9)).map(Number);
 const [d1,m1,s1,d2,m2,s2]=parts;
 if(m1>=60||s1>=60||m2>=60||s2>=60||d1>90||d2>180||d1===90&&(m1||s1)||d2===180&&(m2||s2))return null;
 const latitude=(m[1].toUpperCase()==='N'?1:-1)*(d1+m1/60+s1/3600),longitude=(m[5].toUpperCase()==='E'?1:-1)*(d2+m2/60+s2/3600);
 // Geographic sanity for this bound Icelandic pilot, not a proof of identity.
 if(latitude<63||latitude>65||longitude< -24||longitude> -20)return null;
 return {latitude,longitude,notEntrance:true,sourceFormat:'official_visible_dms'};
}
// Ordered link mentions from a reviewed itinerary section. Article order is
// NOT a route, not a confirmed stop list, and may include alternatives.
export function extractRouteMentions(html,binding){
 if(binding?.kind!=='corridor_definition'||!BINDINGS.includes(binding)||matchesHeading(html,1,binding.name).length!==1)return null;
 const sections=matchesHeading(html,2,binding.section);if(sections.length!==1)return null;
 const start=sections[0].index+sections[0][0].length;
 const tail=html.slice(start,start+80000);
 const end=tail.search(/<h[1-3]\b|<(?:p|strong|b)\b[^>]*>\s*(?:<[^>]+>\s*){0,3}Tips for spending a day in Reykjanes/i);if(end<0)return null;
 const body=tail.slice(0,end).replace(/<!--[\s\S]*?-->/g,' ').replace(/<(?:script|style|template|noscript)\b[^>]*>[\s\S]*?<\/(?:script|style|template|noscript)>/gi,' ');
 const refs=[],seen=new Set(),base=new URL(binding.url);
 for(const m of body.matchAll(/<a\b[^>]*\s+href\s*=\s*(["'])([^"']{1,2048})\1[^>]*>([\s\S]{1,500}?)<\/a>/gi)){
  const label=visible(m[3]);if(!label||label.length>160)continue;
  let u;try{u=new URL(decodeVisible(m[2]),base);}catch{continue;}
  // Same authority and explicit place pages only; no links are fetched here.
  if(u.origin!==base.origin||u.username||u.password||u.search||u.hash||!/^\/en\/(?:place\/|destinations\/|moya\/toy\/index\/place\/)[a-z0-9/-]+$/i.test(u.pathname)||seen.has(u.href))continue;
  seen.add(u.href);refs.push({label,sourceUrl:u.href,articlePosition:refs.length+1,identityReview:'pending'});
  if(refs.length>30)return null;
 }
 if(refs.length<3)return null;
 return {kind:'official_article_mentions',sourcePublishedDate:binding.sourcePublishedDate,sourceMentions:refs,orderState:'article_order_not_routing_order',completeness:'partial_mentions_only',alternativeReview:'required',loopFeasibility:'unknown',serviceDiscovery:'pending',liveAccessConfirmed:false,automaticPlacementAllowed:false,publicationAuthorized:false};
}
// Presence evidence only, from specifically reviewed place-page statements.
function officialServiceEvidence(html,binding){
 const profile=binding.kind==='route_service'&&binding.stopId==='@services-seltun'
  ?{locale:'is',related:'seltun',direction:/Leiðarlýsing/iu,checks:[['parking',/Bílastæði við Seltún/iu],['restrooms',/þjónustu- og salernishús/iu]]}
  :binding.stopId==='seltun'?{locale:'en',related:'seltun',direction:/\bGet directions\b/i,checks:[['parking',/\bLocation:\s*Road 42,\s*parking\b/i]]}
  :binding.stopId==='brimketill'?{locale:'en',related:'brimketill',direction:/\bGet directions\b/i,checks:[['parking',/\bviewing platform overlooking Brimketill\b[^.!?]{0,100}\bparking lot\b/i]]}:null;
 if(!profile||!BINDINGS.includes(binding))return null;
 const headings=matchesHeading(html,1,binding.name);if(headings.length!==1)return null;
 const start=headings[0].index+headings[0][0].length;
 const tail=html.slice(start,start+100000);
 const nextHeading=tail.search(/<h[12]\b/i);
 const section=visible(nextHeading<0?tail:tail.slice(0,nextHeading));
 const end=section.match(profile.direction);if(!end||end.index>20000)return null;
 const body=section.slice(0,end.index);
 // Abstain on contradictory or temporary facility language anywhere in the
 // bounded place description. Presence is not availability or operating status.
 if(/\b(?:closed|no parking|no toilets|no restrooms|temporarily|not available)\b|lokað|ekki|tímabundið/iu.test(body))return null;
 const candidates=profile.checks.filter(([,pattern])=>pattern.test(body)).map(([capability])=>({capability,relatedStopId:profile.related,sourceLocale:profile.locale,presenceState:'official_mention_only',availability:'unknown',hours:'unknown',accessibility:'unknown',fee:'unknown',coordinates:null,roadAccess:'unknown',detourMinutes:null,automaticPlacementAllowed:false}));
 if(profile.locale==='is'&&!candidates.some(c=>c.capability==='parking'))return null;
 return candidates.length?{candidates,coverage:'partial',missingCapabilities:['restrooms','fuel','ev_charging','meal','parking','pharmacy','hospital'].filter(x=>!candidates.some(c=>c.capability===x)),routeFeasibility:'unknown',publicationAuthorized:false}:null;
}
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
 const base={sourceUrl:binding?.url,observedAt,method:'official_structured_v1',publicationAuthorized:false,liveAccessConfirmed:false,requiresIdentityEntranceAndDateReview:true,...(binding?.kind==='discovered_stop'?{discovery:{parentSource:binding.parentSource,parentObservedDay:binding.parentObservedDay,articleLabel:binding.articleLabel,canonicalStopAuthorized:false}}:{})};
 if(typeof html!=='string'||html.length>1000000||!trustedBinding(binding))return {...base,state:'needs_review',reason:'invalid_binding_or_body'};
 const fields={};
 if(binding.kind==='corridor_definition'){
  const route=extractRouteMentions(html,binding);if(route)fields.routeDefinitionCandidate=route;
  return Object.keys(fields).length?{...base,state:'candidate',reason:'route_mentions_require_review',fields}:{...base,state:'needs_review',reason:'no_unambiguous_route_section',fields:{}};
 }
 const service=officialServiceEvidence(html,binding);if(service)fields.routeServiceEvidenceCandidate=service;
 if(binding.kind==='route_service')return service?{...base,state:'candidate',reason:'partial_service_presence_requires_review',fields}:{...base,state:'needs_review',reason:'no_unambiguous_service_evidence',fields:{}};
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
 const visibleCoords=officialPlaceCoordinates(html,binding);
 if(visibleCoords&&fields.placeCoordinatesCandidate){
  const c=fields.placeCoordinatesCandidate;
  if(Math.abs(c.latitude-visibleCoords.latitude)>0.001||Math.abs(c.longitude-visibleCoords.longitude)>0.001){
   delete fields.placeCoordinatesCandidate;fields.coordinateConflict=true;
  }
 }else if(visibleCoords)fields.placeCoordinatesCandidate=visibleCoords;
 return Object.keys(fields).some(k=>k!=='coordinateConflict')?{...base,state:'candidate',reason:'structured_candidate_requires_review',fields}:{...base,state:'needs_review',reason:fields.coordinateConflict?'coordinate_source_conflict':'no_unambiguous_structured_fields',fields};
}
export function eligibleHistory(rows,today,now){
 if(!Array.isArray(rows)||rows.some(r=>r.observed_day===today))return false;
 if(rows[0]?.state==='candidate'&&Date.parse(rows[0].valid_until)>now)return false;
 return !(rows.length>=3&&rows.slice(0,3).every(r=>['retry','needs_review','running'].includes(r.state)));
}
