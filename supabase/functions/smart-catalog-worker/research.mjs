import {researchIdentityPhoto} from './photo-identity.mjs';
// Shared QA researcher: no paid AI, only review candidates.
export const CATEGORY_IDS=Object.freeze(["architecture", "culture", "museum", "wildlife", "nature", "history", "food", "imperdibles", "heritage", "art", "urban", "adventure", "family", "shopping", "unique", "seasonal", "hidden", "rural", "archaeology", "science", "sport", "industrial", "eco", "craft", "excursion", "lodging"]);
export const PHOTO_POLICY=Object.freeze({researchWidth:480,minimumWidth:330,cardWidth:480,format:'webp',targetBytes:40000,maxBytes:60000});
export const BASE_LANGUAGES=Object.freeze(['es','en','de','fr','pt','it']);
export function catalogLanguages(value=BASE_LANGUAGES){
 if(!Array.isArray(value)||value.length<1||value.length>30||!value.includes('en')||new Set(value).size!==value.length||value.some(x=>typeof x!=='string'||!/^([a-z]{2,3})(-[a-z0-9]{2,8}){0,2}$/.test(x)))throw Error('invalid_catalog_languages');
 return [...value];
}
// The active registry must be valid; absence of a historical requested-language
// ledger is not evidence that any language was previously researched.
export function requestedCatalogLanguages(value){
 if(value==null||(Array.isArray(value)&&value.length===0))return [];
 return catalogLanguages(value);
}
// Capability taxonomy is separate from the attraction taxonomy and locale.
// Exact Wikidata classes only: these are discovery hints, not operating facts.
export const SERVICE_TYPES=Object.freeze({
 Q813966:'restrooms',Q205495:'fuel',Q6501349:'parking',Q2140665:'ev_charging',
 Q11707:'meal',Q30022:'meal',Q212198:'meal',Q13107184:'pharmacy',
 Q16917:'hospital',Q55488:'railway_station'
});
export const SERVICE_LIMIT=16;
const LANGS=BASE_LANGUAGES;
const qid=x=>/^Q[1-9][0-9]*$/.test(x||'');
const literal=x=>JSON.stringify(String(x));
const USER_AGENT='ITBMO-Catalog/0.1 (https://itravelbymyown.com; affiliates@itravelbymyown.com)';
const wikidata='https://query.wikidata.org/sparql';
// Exact source classes; broad tourism relevance and family suitability are
// separate checks. A generic tourist attraction has no category inferred.
const TYPE_RULES=Object.freeze({
 Q33506:{categories:['museum'],text:['Museo.','Museum.','Museum.','Musée.','Museu.','Museo.']},
 Q22698:{categories:['nature'],text:['Parque.','Park.','Park.','Parc.','Parque.','Parco.']},
 Q330284:{categories:['shopping'],text:['Mercado.','Marketplace.','Marktplatz.','Marché.','Mercado.','Mercato.']},
 Q167346:{categories:['nature'],text:['Jardín botánico.','Botanical garden.','Botanischer Garten.','Jardin botanique.','Jardim botânico.','Orto botanico.']},
 Q194195:{categories:['family'],text:['Parque de atracciones.','Amusement park.','Freizeitpark.','Parc d’attractions.','Parque de diversões.','Parco divertimenti.']},
 Q4989906:{categories:['heritage'],text:['Monumento.','Monument.','Denkmal.','Monument.','Monumento.','Monumento.']},
 Q1081138:{categories:['history','heritage'],text:['Sitio histórico.','Historic site.','Historische Stätte.','Site historique.','Local histórico.','Sito storico.']},
 Q179700:{categories:['art'],text:['Estatua.','Statue.','Statue.','Statue.','Estátua.','Statua.']},
 Q23413:{categories:['architecture','history'],text:['Castillo.','Castle.','Burg.','Château.','Castelo.','Castello.']},
 Q839954:{categories:['archaeology','history'],text:['Sitio arqueológico.','Archaeological site.','Archäologische Stätte.','Site archéologique.','Sítio arqueológico.','Sito archeologico.']},
 Q43501:{categories:['wildlife'],text:['Zoológico.','Zoo.','Zoo.','Zoo.','Jardim zoológico.','Zoo.']},
 Q207694:{categories:['museum','art'],text:['Museo de arte.','Art museum.','Kunstmuseum.','Musée d’art.','Museu de arte.','Museo d’arte.']},
 Q16970:{categories:['architecture'],text:['Iglesia.','Church building.','Kirchengebäude.','Église.','Igreja.','Chiesa.']},
 Q174782:{categories:['urban'],text:['Plaza.','Public square.','Öffentlicher Platz.','Place publique.','Praça pública.','Piazza pubblica.']},
 Q24354:{categories:['culture','architecture'],text:['Teatro.','Theatre building.','Theatergebäude.','Théâtre.','Teatro.','Teatro.']},
 Q153562:{categories:['culture','architecture'],text:['Teatro de ópera.','Opera house.','Opernhaus.','Opéra.','Casa de ópera.','Teatro d’opera.']},
 Q56242215:{categories:['architecture','heritage'],text:['Catedral católica.','Catholic cathedral.','Katholische Kathedrale.','Cathédrale catholique.','Catedral católica.','Cattedrale cattolica.']},
 Q24699794:{categories:['museum','architecture'],text:['Edificio de museo.','Museum building.','Museumsgebäude.','Bâtiment de musée.','Edifício de museu.','Edificio museale.']},
 Q21000333:{categories:['shopping','urban'],text:['Calle comercial.','Shopping street.','Einkaufsstraße.','Rue commerçante.','Rua comercial.','Via commerciale.']},
 Q11315:{categories:['shopping'],text:['Centro comercial.','Shopping centre.','Einkaufszentrum.','Centre commercial.','Centro comercial.','Centro commerciale.']},
 Q212198:{categories:['food'],text:['Pub.','Pub.','Pub.','Pub.','Pub.','Pub.']},
 Q123705:{categories:['urban'],text:['Barrio.','Neighborhood.','Stadtviertel.','Quartier.','Bairro.','Quartiere.']}
});
// Budgeting defaults, NOT facts about a specific venue. Used only in internal
// review; never populate confirmed minutes or availability.
const DRAFT_MINUTES=Object.freeze({
 Q33506:[90,150],Q22698:[45,90],Q330284:[30,60],Q167346:[60,120],Q194195:[180,360],
 Q4989906:[20,45],Q1081138:[45,90],Q179700:[10,25],Q23413:[60,120],Q839954:[60,120],
 Q43501:[120,180],Q207694:[90,150],Q16970:[30,60],Q174782:[15,30],Q56242215:[30,60],
 Q24699794:[90,150],Q21000333:[30,90],Q11315:[60,120]
});
// Non-visit entities are retained for audit, not silently deleted. A battle
// isn't a museum; a hotel isn't a lodging area; a demolished building isn't an
// available attraction. If combined with an actual venue class, force review.
const NON_VISIT_TYPES=Object.freeze({
 Q184188:'administrative_entity',Q194203:'administrative_entity',Q19953632:'former_administrative_entity',
 Q3024240:'historical_country',Q178561:'historical_event',Q188055:'historical_event',
 Q19860854:'destroyed_structure',Q27686:'individual_lodging_business',
 Q55488:'transport_facility',Q22808403:'transport_facility'
});
export function planningDraft({rules,typeQids,location,coordinates,qid:entityQid,cityQid,countryQid}){
 const exclusions=[...new Set(typeQids.map(t=>NON_VISIT_TYPES[t]).filter(Boolean))];
 const known=rules.filter(t=>Object.hasOwn(DRAFT_MINUTES,t));
 const ranges=known.map(t=>DRAFT_MINUTES[t]);
 // Multiple compatible ranges can still differ; do not choose one silently.
 const range=ranges.length&&ranges.every(r=>r[0]===ranges[0][0]&&r[1]===ranges[0][1])?ranges[0]:null;
 const supported=location==='source_supported'&&validCoordinates(coordinates);
 return {version:1,identity:{namespace:'wikidata',qid:entityQid,source:'https://www.wikidata.org/wiki/'+entityQid,cityQid:qid(cityQid)?cityQid:null,countryQid:qid(countryQid)?countryQid:null,locationStatus:location},
 routeEligibility:exclusions.length?'exclude_or_review':supported&&rules.length?'review_candidate':'needs_evidence',
 exclusionReasons:exclusions,
 sectionHint:!exclusions.length&&supported&&rules.length?(rules.includes('Q123705')?'area_candidate':'attraction_candidate'):null,
 visitMinutesEstimate:supported&&!exclusions.length&&range&&!rules.includes('Q123705')?{range,method:'type_budget_default',types:known,verified:false}:null,
 availability:'unknown',requiresEditorialReview:true,usableForLiveItinerary:false};
}
// Always exclude deprecated claims; preferred claims override normal ones.
function rankedClaims(entity,property){
 const rows=(Array.isArray(entity?.claims?.[property])?entity.claims[property]:[]).filter(c=>c?.rank!=='deprecated'&&!c?.qualifiers?.P582?.length&&c?.mainsnak?.datavalue?.value!==undefined);
 return (rows.some(c=>c.rank==='preferred')?rows.filter(c=>c.rank==='preferred'):rows).map(c=>c.mainsnak.datavalue.value);
}
const uniqueIds=(entity,property)=>[...new Set(rankedClaims(entity,property).map(v=>v?.id).filter(qid))];
const validText=(x,max=500)=>typeof x==='string'&&!!x.trim()&&x.length<=max&&!/[<>\u0000-\u001f]/.test(x);
const validCoordinates=c=>Number.isFinite(c?.lat)&&Number.isFinite(c?.lon)&&Math.abs(c.lat)<=90&&Math.abs(c.lon)<=180;
export function cityQuery(city,country,languages=LANGS){
 if(!/^[A-Z]{2}$/.test(country)||typeof city!=='string'||!city.trim()||city.length>120)throw Error('invalid city');
 return `SELECT DISTINCT ?city ?country WHERE { ?country wdt:P297 ${literal(country)}. ?city wdt:P17 ?country; wdt:P31/wdt:P279* wd:Q515; rdfs:label ?name. VALUES ?name { ${catalogLanguages(languages).map(lang=>literal(city)+"@"+lang).join(" ")} } } LIMIT 2`;
}
export function attractionsQuery(city){
 if(!qid(city))throw Error('invalid QID');
 return `SELECT DISTINCT ?item ?sitelinks WHERE { VALUES ?type { wd:Q570116 ${Object.keys(TYPE_RULES).map(x=>'wd:'+x).join(' ')} } ?item wdt:P131+ wd:${city}; wdt:P31/wdt:P279* ?type; wdt:P625 ?coord; wikibase:sitelinks ?sitelinks. } ORDER BY DESC(?sitelinks) ?item LIMIT 25`;
}
// One SPARQL request, reserved independent capacity: 25 attractions plus
// two direct-administrative service candidates per capability (<=16). Exact
// classes keep this branch bounded; no radius, recursive class or live search.
export function globalDiscoveryQuery(city){
 if(!qid(city))throw Error('invalid QID');
 const groups=[...new Set(Object.values(SERVICE_TYPES))];
 const branches=groups.map(capability=>{
  const classes=Object.entries(SERVICE_TYPES).filter(([,v])=>v===capability).map(([id])=>'wd:'+id).join(' ');
  return `{ SELECT DISTINCT ?item WHERE { VALUES ?type { ${classes} } ?item wdt:P131 wd:${city}; wdt:P31 ?type; wdt:P625 ?coord. } ORDER BY ?item LIMIT 2 }`;
 });
 return `SELECT ?item ?kind WHERE { { { ${attractionsQuery(city)} } BIND("attraction" AS ?kind) } UNION { { ${branches.join(' UNION ')} } BIND("service" AS ?kind) } }`;
}
export function serviceDiscovery(item,{cityQid,countryQid,observedAt=null}={}){
 const d=item?.cardDraft;if(!qid(item?.qid)||!d||d.id!==item.qid.toLowerCase()||item.source!=='https://www.wikidata.org/wiki/'+item.qid)return null;
 const types=[...new Set((Array.isArray(d.typeQids)?d.typeQids:[]).filter(t=>Object.hasOwn(SERVICE_TYPES,t)))];
 if(!types.length||!validCoordinates(d.coordinates)||(d.coordinates.lat===0&&d.coordinates.lon===0))return null;
 const admin=Array.isArray(d.sourceEvidence?.administrativeQids)?d.sourceEvidence.administrativeQids:[],countries=Array.isArray(d.sourceEvidence?.countryQids)?d.sourceEvidence.countryQids:[];
 const inCity=qid(cityQid)&&(admin.includes(cityQid)||(Array.isArray(d.sourceEvidence?.administrativePaths)?d.sourceEvidence.administrativePaths:[]).some(x=>admin.includes(x?.via)&&x?.city===cityQid));
 const countryConflict=qid(countryQid)&&countries.length>0&&(!countries.includes(countryQid)||countries.some(q=>q!==countryQid));
 if(!inCity||countryConflict)return null;
 const closed=Boolean(d.operationalEvidence?.fields?.dissolutionOrDemolition?.claims?.length);
 return {version:1,id:d.id,qid:item.qid,source:item.source,cityQid,countryQid:qid(countryQid)?countryQid:null,countryEvidence:qid(countryQid)&&countries.includes(countryQid)?'source_supported':'unverified',typeQids:types,capabilities:[...new Set(types.map(t=>SERVICE_TYPES[t]))],labelByLanguage:{...d.labelByLanguage},coordinateReference:{lat:d.coordinates.lat,lon:d.coordinates.lon},coordinateReview:'source_candidate',routingAnchorReview:'pending',officialWebsite:d.officialWebsite||null,observedAt:observedAt||d.sourceEvidence?.observedAt||null,availabilityState:closed?'closure_evidence_requires_review':'date_check_required',verifiedOpen:false,verifiedOnRoute:false,automaticPlacementAllowed:false,publicationAuthorized:false};
}
export function extractServices(pool,context){
 const out=[],seen=new Set(),counts=new Map();
 for(const x of pool||[]){
  const service=serviceDiscovery(x,context);if(!service||seen.has(service.qid)||!service.capabilities.some(k=>(counts.get(k)||0)<2))continue;
  seen.add(service.qid);out.push(service);for(const cap of service.capabilities)counts.set(cap,(counts.get(cap)||0)+1);
  if(out.length>=SERVICE_LIMIT)break;
 }
 return out;
}
// Compact, claim-level evidence. Wikidata is a discovery source, not live venue
// confirmation. None of these claims fill customer-facing operational fields.
export function operationalEvidence(entity, observedAt=new Date().toISOString()){
 if(!qid(entity?.id))return null;
 const evidence={};
 const fields={P6375:'address',P281:'postalCode',P856:'officialWebsite',P1435:'heritage',P2846:'accessibility',P576:'dissolutionOrDemolition'};
 for(const [property,name] of Object.entries(fields)){
  const raw=(Array.isArray(entity.claims?.[property])?entity.claims[property]:[]).filter(c=>c?.rank!=='deprecated'&&!c?.qualifiers?.P582?.length&&!c?.qualifiers?.P518?.length&&c?.mainsnak?.datavalue?.value!==undefined);
  const rows=raw.some(c=>c.rank==='preferred')?raw.filter(c=>c.rank==='preferred'):raw;
  const claims=[];
  for(const c of rows.slice(0,5)){
   const v=c.mainsnak.datavalue.value;let value=null;
   if(property==='P1435'||property==='P2846'){if(qid(v?.id))value=v.id;}
   else if(property==='P6375'){if(validText(v?.text,250)&&/^[a-zA-Z-]{2,15}$/.test(v?.language||''))value={text:v.text,language:v.language};}
   else if(property==='P281'){if(validText(v,30))value=v;}
   else if(property==='P856'){try{const u=new URL(v);if(u.protocol==='https:'&&!u.username&&!u.password&&validText(v,500))value=v;}catch(_){}}
   else if(property==='P576'){if(typeof v?.time==='string'&&/^[+-]\d{4,16}-\d{2}-\d{2}T00:00:00Z$/.test(v.time)&&Number.isInteger(v.precision))value={time:v.time,precision:v.precision};}
   if(value!==null)claims.push({value,references:Array.isArray(c.references)?c.references.length:0,qualified:!!Object.keys(c.qualifiers||{}).length});
  }
  if(claims.length)evidence[name]={property,claims};
 }
 return {version:1,source:'https://www.wikidata.org/wiki/'+entity.id,observedAt,revision:Number.isSafeInteger(entity.lastrevid)?entity.lastrevid:null,authority:'community_source_unverified',fields:evidence,availability:evidence.dissolutionOrDemolition?'closure_evidence_requires_review':'unknown',verified:false};
}
export function operationalSummary(candidates){
 const fields={address:0,postalCode:0,officialWebsite:0,heritage:0,accessibility:0,dissolutionOrDemolition:0};
 let checked=0,withEvidence=0;
 for(const x of candidates){
  const e=x?.cardDraft?.operationalEvidence;if(e?.version!==1)continue;
  checked++;if(Object.keys(e.fields||{}).length)withEvidence++;
  for(const k of Object.keys(fields))if(e.fields?.[k]?.claims?.length)fields[k]++;
 }
 return {version:1,checked,withEvidence,fields,confirmedOperationalFields:0};
}
export async function enrichOperationalPayload(payload,{api=getApi,observedAt=new Date().toISOString()}={}){
 if(payload?.status!=='review'||!Array.isArray(payload.candidates)||payload.candidates.length>25||payload.approvedAt||payload.reviewedAt)return null;
 const eligible=x=>x?.status==='review'&&x.cardDraft?.status==='review'&&!x.cardDraft.reviewedAt&&!x.cardDraft.approvedAt&&qid(x.qid)&&x.source==='https://www.wikidata.org/wiki/'+x.qid&&x.cardDraft.id===x.qid.toLowerCase()&&!x.cardDraft.operationalEvidence;
 const ids=[...new Set(payload.candidates.filter(eligible).map(x=>x.qid))];
 if(!ids.length)return {...payload,operationalSummary:operationalSummary(payload.candidates),operationalPending:0};
 const data=await api(wdApi,{action:'wbgetentities',ids:ids.join('|'),props:'claims|info'});
 const candidates=payload.candidates.map(x=>{
  if(!eligible(x))return x;
  const entity=data?.entities?.[x.qid];
  if(entity?.id!==x.qid||entity.missing!==undefined||!entity.claims)return x;
  const e=operationalEvidence(entity,observedAt);
  return {...x,cardDraft:{...x.cardDraft,operationalEvidence:e}};
 });
 return {...payload,candidates,operationalSummary:operationalSummary(candidates),operationalPending:candidates.filter(eligible).length};
}
export function candidate(entity,languages=LANGS){
 languages=catalogLanguages(languages);
 if(!qid(entity?.id))return null;
 const labels={},descriptions={};for(const lang of languages){const l=entity.labels?.[lang]?.value,d=entity.descriptions?.[lang]?.value;if(validText(l,250))labels[lang]=l.trim();if(validText(d))descriptions[lang]=d.trim();}
 const photo=rankedClaims(entity,'P18')[0];
 const types=uniqueIds(entity,'P31');
 const categoryHints=[...new Set(types.flatMap(t=>TYPE_RULES[t]?.categories||[]))];
 const rawCoordinates=rankedClaims(entity,'P625');
 const coordinate=rawCoordinates.length===1?rawCoordinates[0]:null;
 const coordinates=Number.isFinite(coordinate?.latitude)&&Number.isFinite(coordinate?.longitude)&&Math.abs(coordinate.latitude)<=90&&Math.abs(coordinate.longitude)<=180&&(!coordinate.globe||coordinate.globe.endsWith('/Q2'))?{lat:coordinate.latitude,lon:coordinate.longitude}:null;
 const websites=[...new Set(rankedClaims(entity,'P856'))];
 const website=websites.length===1?websites[0]:null;
 let officialWebsite=null;try{if(typeof website==='string'){const u=new URL(website);if(u.protocol==='https:'&&!u.username&&!u.password)officialWebsite=website;}}catch(_){}
 const missingLanguages=languages.filter(l=>!labels[l]||!descriptions[l]);
 const cardDraft={operationalEvidence:operationalEvidence(entity),id:entity.id.toLowerCase(),labelByLanguage:labels,description:descriptions,categoryHint:categoryHints.length===1?categoryHints[0]:null,categories:categoryHints,taxonomyVersion:2,typeQids:types,coordinates,officialWebsite,minutes:null,season:null,booking:null,accessibility:null,section:null,photo:null,hours:null,transport:null,physicalDifficulty:null,familySuitability:null,excursionType:null,sourceEvidence:{identity:'https://www.wikidata.org/wiki/'+entity.id,categoryTypes:types,administrativeQids:uniqueIds(entity,'P131'),countryQids:uniqueIds(entity,'P17')},reviewRequired:['tourism_relevance','location','category','section','duration','season','booking','accessibility','hours','transport','physical_difficulty','family_suitability','photo_subject_and_license',...missingLanguages.map(l=>'translation_'+l)],status:'review'};
 return {qid:entity.id,source:`https://www.wikidata.org/wiki/${entity.id}`,license:'CC0',labels,descriptions,missingLanguages,photoCandidate:typeof photo==='string'?photo:null,photoStatus:typeof photo==='string'?'license_review':'pending',cardDraft,status:'review'};
}
// No tokens and no external requests: derive only what the existing evidence
// supports. A template is a draft classification description, not a translation
// of arbitrary source prose. Never infer availability or promote a record.
export function enrichCandidate(item,{cityQid=null,method=null,countryQid=null,observedAt=null,languages=LANGS}={}){
 languages=catalogLanguages(languages);
 const d=item?.cardDraft;
 if(!d||!qid(item?.qid)||d.id!==item.qid.toLowerCase())return item;
 const typeQids=[...new Set((Array.isArray(d.typeQids)?d.typeQids:[]).filter(qid))];
 const ancestorQids=Array.isArray(d.sourceEvidence?.categoryAncestors)?d.sourceEvidence.categoryAncestors.map(x=>x?.ancestor).filter(qid):[];
 const rules=[...new Set([...typeQids,...ancestorQids])].filter(t=>Object.hasOwn(TYPE_RULES,t));
 const categories=[...new Set(rules.flatMap(t=>TYPE_RULES[t].categories))];
 const admin=Array.isArray(d.sourceEvidence?.administrativeQids)?d.sourceEvidence.administrativeQids:[];
 const countries=Array.isArray(d.sourceEvidence?.countryQids)?d.sourceEvidence.countryQids:[];
 const indirect=Array.isArray(d.sourceEvidence?.administrativePaths)&&d.sourceEvidence.administrativePaths.some(x=>admin.includes(x?.via)&&x?.city===cityQid);
 const conflict=qid(countryQid)&&countries.length>0&&!countries.includes(countryQid);
 const location=!conflict&&qid(cityQid)&&validCoordinates(d.coordinates)&&
  (admin.includes(cityQid)||indirect||method==='wikidata')?'source_supported':conflict?'country_conflict':'unverified';
 const labels={},description={},languageEvidence={};
 const canonical=languages.find(l=>validText(item.labels?.[l],250));
 // Multiple classes can be contradictory. Only synthesize wording with exactly one known type.
 const template=rules.length===1?TYPE_RULES[rules[0]].text:null;
 for(const l of languages){
  const templateText=template?.[BASE_LANGUAGES.indexOf(l)];
  const actualName=validText(item.labels?.[l],250),actualDescription=validText(item.descriptions?.[l]);
  if(actualName)labels[l]=item.labels[l];
  else if(canonical)labels[l]=item.labels[canonical];
  if(actualDescription)description[l]=item.descriptions[l];
  else if(templateText)description[l]=templateText;
  languageEvidence[l]={name:actualName?'source':canonical?'canonical_name_fallback':'missing',description:actualDescription?'source':templateText?'type_template':'missing'};
 }
 const missingLanguages=languages.filter(l=>!labels[l]||!description[l]);
 const fallbackLanguages=languages.filter(l=>languageEvidence[l].name!=='source'||languageEvidence[l].description!=='source');
 const gaps=['tourism_relevance','section','duration','season','booking','accessibility','hours','transport','physical_difficulty','family_suitability','photo_subject_and_license'];
 if(location!=='source_supported')gaps.push('location');
 if(!categories.length)gaps.push('category');
 for(const l of fallbackLanguages)gaps.push('translation_'+l);
 const hardBlockers=['tourism_relevance','section',...(!canonical?['identity_name']:[]),...(location!=='source_supported'?['location']:[]),...(!categories.length?['category']:[]),...missingLanguages.map(l=>'translation_'+l)];
 const planning=planningDraft({rules,typeQids,location,coordinates:d.coordinates,qid:item.qid,cityQid,countryQid});
 const geo=location==='source_supported'&&validCoordinates(d.coordinates)&&!(d.coordinates.lat===0&&d.coordinates.lon===0);
 const mobilityEvidence={version:1,identity:item.qid,source:item.source,locationState:location,coordinateReference:geo?{lat:d.coordinates.lat,lon:d.coordinates.lon}:null,coordinateReview:geo?'source_candidate':'pending',routingAnchorReview:'pending',availabilityState:'date_check_required',automaticPlacementAllowed:false,publicationAuthorized:false};
 if(planning.exclusionReasons.length){hardBlockers.push('non_visit_type');gaps.push('non_visit_type');}
 const quality={version:2,location,classification:categories.length?'source_type_hint':'unclassified',missingLanguages,fallbackLanguages,hardBlockers,planningGaps:gaps,readyForPublication:false,stage:planning.exclusionReasons.length?'exclude_or_review':hardBlockers.length>2?'needs_enrichment':'editorial_review'};
 return {...item,cardDraft:{...d,categories,categoryHint:categories.length===1?categories[0]:null,labelByLanguage:labels,description,reviewRequired:gaps,quality,planningDraft:planning,mobilityEvidence,sourceEvidence:{...d.sourceEvidence,locationMethod:location==='source_supported'?(admin.includes(cityQid)?'direct_administrative_claim':indirect?'two_step_administrative_claim':'wikidata_query_path'):null,cityQid,observedAt:observedAt||d.sourceEvidence?.observedAt||null,languageEvidence},status:'review'}};
}
export function enrichResearchPayload(payload,{countryQid=null,observedAt=null,languages=LANGS}={}){
 languages=catalogLanguages(languages);
 if(payload?.status!=='review'||!Array.isArray(payload.candidates))return payload;
 const context={cityQid:payload.cityQid,method:payload.method,countryQid,observedAt,languages};
 const candidates=payload.candidates.map(x=>x?.status==='review'&&x?.cardDraft?.status==='review'&&!x.cardDraft.reviewedAt&&!x.cardDraft.approvedAt&&!['minutes','season','booking','accessibility','hours','photo'].some(k=>x.cardDraft[k]!=null)?enrichCandidate(x,context):x);
 return summarizeReviewPayload({...payload,candidates},{countryQid,observedAt,languages});
}
// Recompute aggregate fields without changing existing card evidence.
export function summarizeReviewPayload(payload,{countryQid=null,observedAt=null,languages=LANGS}={}){
 languages=catalogLanguages(languages);
 const candidates=payload.candidates;
 const qualities=candidates.map(x=>x.cardDraft?.quality).filter(Boolean);
 const derived=extractServices(candidates,{cityQid:payload.cityQid,countryQid:countryQid||payload.countryQid,observedAt});
 const carried=Array.isArray(payload.serviceCandidates)?payload.serviceCandidates:[];
 const serviceCandidates=[...new Map([...derived,...carried].filter(x=>x?.version===1&&qid(x.qid)&&x.publicationAuthorized===false&&x.automaticPlacementAllowed===false).map(x=>[x.qid,x])).values()].slice(0,SERVICE_LIMIT);
 return {...payload,requestedLanguages:languages,candidates,serviceCandidates,mobilitySummary:{version:1,mode:'natural_research',serviceDiscoveryState:payload.method==='wikidata'?'bounded_city_query':'nearby_pool_only',coordinateCandidates:candidates.filter(x=>x.cardDraft?.mobilityEvidence?.coordinateReference).length,serviceCandidates:serviceCandidates.length,routeAnchorsVerified:0,publicationAuthorized:false},operationalSummary:operationalSummary(candidates),qualitySummary:{version:2,assessed:qualities.length,classified:qualities.filter(x=>x.classification==='source_type_hint').length,locationSupported:qualities.filter(x=>x.location==='source_supported').length,sixLanguageDrafts:qualities.filter(x=>!x.missingLanguages.some(l=>BASE_LANGUAGES.includes(l))).length,configuredLanguageDrafts:qualities.filter(x=>!x.missingLanguages.length).length,requestedLanguages:languages,sourceOnlyLanguages:qualities.filter(x=>!x.fallbackLanguages.length).length,needsEnrichment:qualities.filter(x=>x.stage==='needs_enrichment').length,editorialReview:qualities.filter(x=>x.stage==='editorial_review').length,readyForPublication:0,planningDrafts:candidates.filter(x=>x.cardDraft?.planningDraft?.visitMinutesEstimate).length,excludedOrReview:candidates.filter(x=>x.cardDraft?.planningDraft?.exclusionReasons?.length).length,routeReviewCandidates:candidates.filter(x=>x.cardDraft?.planningDraft?.routeEligibility==='review_candidate').length}};
}
// Historical mobility-only backfill: never re-run research or reclassify,
// translate, replace, or approve any existing card. Existing source evidence
// is reused; missing new service discovery remains explicitly pending.
export function backfillMobilityPayload(payload,{observedAt=new Date().toISOString()}={}){
 if(payload?.status!=='review'||payload.approvedAt||payload.reviewedAt||payload.mobilitySummary?.version===1||!Array.isArray(payload.candidates)||payload.candidates.length>25)return null;
 let examined=0,unassessed=0;
 const candidates=payload.candidates.map(item=>{
  const d=item?.cardDraft,source='https://www.wikidata.org/wiki/'+item?.qid;
  if(item?.status!=='review'||!d||d.status!=='review'||d.approvedAt||d.reviewedAt||!qid(item.qid)||item.source!==source||d.id!==item.qid.toLowerCase()||d.mobilityEvidence){unassessed++;return item;}
  const prior=d.quality?.location||d.planningDraft?.identity?.locationStatus||'unverified';
  const identityMatches=qid(payload.cityQid)&&(d.sourceEvidence?.cityQid===payload.cityQid||d.planningDraft?.identity?.cityQid===payload.cityQid);
  const countries=Array.isArray(d.sourceEvidence?.countryQids)?d.sourceEvidence.countryQids:[];
  const conflict=prior==='country_conflict'||(qid(payload.countryQid)&&countries.length>0&&countries.some(q=>q!==payload.countryQid));
  const location=conflict?'country_conflict':prior==='source_supported'&&identityMatches?'source_supported':'unverified';
  const geo=location==='source_supported'&&validCoordinates(d.coordinates)&&!(d.coordinates.lat===0&&d.coordinates.lon===0);
  examined++;
  return {...item,cardDraft:{...d,mobilityEvidence:{version:1,identity:item.qid,source,locationState:location,coordinateReference:geo?{lat:d.coordinates.lat,lon:d.coordinates.lon}:null,coordinateReview:geo?'source_candidate':'pending',routingAnchorReview:'pending',availabilityState:'date_check_required',automaticPlacementAllowed:false,publicationAuthorized:false}}};
 });
 const discovered=extractServices(candidates.filter(x=>x?.status==='review'&&x.cardDraft?.status==='review'&&!x.cardDraft?.approvedAt&&!x.cardDraft?.reviewedAt),{cityQid:payload.cityQid,countryQid:payload.countryQid,observedAt});
 const carried=Array.isArray(payload.serviceCandidates)?payload.serviceCandidates:[];
 const serviceCandidates=[...new Map([...discovered,...carried].filter(x=>x?.version===1&&qid(x.qid)&&x.publicationAuthorized===false&&x.automaticPlacementAllowed===false).map(x=>[x.qid,x])).values()].slice(0,SERVICE_LIMIT);
 return {...payload,candidates,serviceCandidates,mobilitySummary:{version:1,mode:'historical_stored_evidence',serviceDiscoveryState:'targeted_discovery_pending',examined,unassessed,coordinateCandidates:candidates.filter(x=>x.cardDraft?.mobilityEvidence?.coordinateReference).length,serviceCandidates:serviceCandidates.length,routeAnchorsVerified:0,publicationAuthorized:false,backfilledAt:observedAt}};
}
export const MOBILITY_BACKFILL_LIMIT=4;
// Dependency-injected bounded batch; caller authenticates before invoking and
// implements compare-and-swap on the original reviewed row.
export async function runMobilityBackfill({list,save,limit=MOBILITY_BACKFILL_LIMIT}={}){
 if(typeof list!=='function'||typeof save!=='function'||!Number.isInteger(limit)||limit<1||limit>MOBILITY_BACKFILL_LIMIT)return {status:'invalid_configuration'};
 const rows=await list(limit);
 if(!Array.isArray(rows)||rows.length>limit)return {status:'invalid_batch'};
 const results=await Promise.allSettled(rows.map(async row=>{
  if(row?.status!=='review'||typeof row.id!=='string'||!/^[A-Za-z0-9-]{1,120}$/.test(row.id)||typeof row.updated_at!=='string'||!Number.isFinite(Date.parse(row.updated_at)))return 'skip';
  const payload=backfillMobilityPayload(row.payload);
  if(!payload||JSON.stringify(payload).length>950000)return 'skip';
  return await save(row,payload)===true?'enriched':'review_changed';
 }));
 const count=x=>results.filter(r=>r.status==='fulfilled'&&r.value===x).length;
 return {status:rows.length?'processed':'idle',selected:rows.length,enriched:count('enriched'),reviewChanged:count('review_changed'),skipped:count('skip'),errors:results.filter(r=>r.status==='rejected').length};
}
async function json(url,opts={}){const r=await fetch(url,{...opts,signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error(`Source HTTP ${r.status}`);return r.json();}
export function photoEvidence(file,data){
 const page=Object.values(data?.query?.pages||{})[0],info=page?.imageinfo?.[0],m=info?.extmetadata||{};
 const license=m.LicenseShortName?.value,licenseUrl=m.LicenseUrl?.value,author=m.Artist?.value;
 if(!file||!info||!author||!['CC0','CC0 1.0','CC BY 4.0','CC BY-SA 4.0','CC BY-SA 3.0'].includes(license))return null;
 try{
 const l=new URL(licenseUrl),t=new URL(info.thumburl),d=new URL(info.descriptionurl);
 const paths={'CC0':'/publicdomain/zero/1.0/','CC0 1.0':'/publicdomain/zero/1.0/','CC BY 4.0':'/licenses/by/4.0/','CC BY-SA 4.0':'/licenses/by-sa/4.0/','CC BY-SA 3.0':'/licenses/by-sa/3.0/'};
 if([l,t,d].some(u=>u.protocol!=='https:'||u.username||u.password)||l.hostname!=='creativecommons.org'||l.pathname.replace(/\/?$/,'/')!==paths[license]||!['upload.wikimedia.org','thumb.wikimedia.org'].includes(t.hostname)||d.hostname!=='commons.wikimedia.org'||!d.pathname.startsWith('/wiki/File:')||!Number.isFinite(Number(info.thumbwidth))||Number(info.thumbwidth)<PHOTO_POLICY.minimumWidth||Number(info.thumbwidth)>PHOTO_POLICY.researchWidth)return null;
 }catch(_){return null;}
 return {file,license,licenseUrl:'https://creativecommons.org'+({'CC0':'/publicdomain/zero/1.0/','CC0 1.0':'/publicdomain/zero/1.0/','CC BY 4.0':'/licenses/by/4.0/','CC BY-SA 4.0':'/licenses/by-sa/4.0/','CC BY-SA 3.0':'/licenses/by-sa/3.0/'})[license],authorMetadata:author,thumbUrl:info.thumburl,source:info.descriptionurl,thumbWidth:info.thumbwidth,optimization:{format:PHOTO_POLICY.format,targetBytes:PHOTO_POLICY.targetBytes,maxBytes:PHOTO_POLICY.maxBytes,status:'pending'},status:'review'};
}
async function commons(file){return json('https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url%7Cextmetadata&iiurlwidth='+PHOTO_POLICY.researchWidth+'&titles='+encodeURIComponent('File:'+file),{headers:{'User-Agent':USER_AGENT}});}
async function sparql(query){return json(wikidata+'?format=json&query='+encodeURIComponent(query),{headers:{'User-Agent':USER_AGENT,Accept:'application/sparql-results+json'}});}
const ids=(r,k)=>[...new Set((r?.results?.bindings||[]).map(x=>x[k]?.value?.split('/').at(-1)).filter(qid))];
const wdApi='https://www.wikidata.org/w/api.php?';
const wikiApi='https://en.wikipedia.org/w/api.php?';
const getApi=(base,params)=>json(base+new URLSearchParams({format:'json',...params}),{headers:{'User-Agent':USER_AGENT}});
const countryIds=async code=>{
 const name=new Intl.DisplayNames(['en'],{type:'region'}).of(code);
 const hit=await getApi(wikiApi,{action:'query',titles:name,redirects:'1',prop:'pageprops',ppprop:'wikibase_item'});
 const id=Object.values(hit?.query?.pages||{})[0]?.pageprops?.wikibase_item;
 if(!qid(id))return [];
 const entities=await getApi(wdApi,{action:'wbgetentities',ids:id,props:'claims'});
 return claimValues(entities?.entities?.[id],'P297').includes(code)?[id]:[];
};
const claimValues=(entity,property)=>(entity?.claims?.[property]||[]).map(c=>c?.mainsnak?.datavalue?.value).filter(Boolean);
// A single shared lookup for unresolved class and administrative parents.
 // Do not recursively traverse unknown graphs; absence/failure is only a gap.
export async function enrichNearbyHierarchy(candidates,cityQid,api=getApi){
 if(!qid(cityQid))return;
 const distinct=[...new Set(candidates.flatMap(item=>(item.cardDraft?.typeQids||[]).filter(t=>qid(t)&&!Object.hasOwn(TYPE_RULES,t))))];
 const admin=[...new Set(candidates.flatMap(item=>(item.cardDraft?.sourceEvidence?.administrativeQids||[]).filter(t=>qid(t)&&t!==cityQid)))];
 const idsToFetch=[...new Set([...admin.slice(0,20),...distinct])].slice(0,50);
 if(!idsToFetch.length)return;
 let data;
 try{data=await api(wdApi,{action:'wbgetentities',ids:idsToFetch.join('|'),props:'claims'});}catch(e){return sourceError(e)==='Source HTTP 429'?'rate_limited':'unavailable';}
 for(const item of candidates){
  const d=item.cardDraft;if(!d)continue;
  const ancestors=[];
  for(const type of d.typeQids||[]){
   const source=data?.entities?.[type];if(!idsToFetch.includes(type)||source?.id!==type)continue;
   for(const ancestor of uniqueIds(source,'P279'))if(Object.hasOwn(TYPE_RULES,ancestor))ancestors.push({type,ancestor});
  }
  const paths=[];
  for(const via of d.sourceEvidence?.administrativeQids||[]){
   const source=data?.entities?.[via];if(!idsToFetch.includes(via)||source?.id!==via)continue;
   if(uniqueIds(source,'P131').includes(cityQid))paths.push({via,city:cityQid});
  }
  d.sourceEvidence.categoryAncestors=ancestors;
  d.sourceEvidence.administrativePaths=paths;
  d.categories=[...new Set([...d.categories,...ancestors.flatMap(x=>TYPE_RULES[x.ancestor].categories)])];
  d.categoryHint=d.categories.length===1?d.categories[0]:null;
 }
}
// A seeded job has an explicit, source-derived identity. Names are display labels,
// not lookup keys. Verify the exact entity, current country/ISO and Earth coordinate.
// No redirect, alias-based replacement, new publication authority or unbounded traversal.
export async function resolveSeedCityIdentity(job,{api=getApi}={}){
 const id=job?.seed_qid, code=job?.country_code;
 if(!qid(id)||!(/^[A-Z]{2}$/).test(code||''))return null;
 const data=await api(wdApi,{action:'wbgetentities',ids:id,props:'claims'});
 const entity=data?.entities?.[id];
 if(entity?.id!==id||entity.missing!==undefined||!uniqueIds(entity,'P31').length)return null;
 const countries=uniqueIds(entity,'P17');
 const coordinates=rankedClaims(entity,'P625').filter(x=>x&&(!x.globe||x.globe.endsWith('/Q2'))).map(x=>({lat:x.latitude,lon:x.longitude})).filter(validCoordinates);
 const points=[...new Map(coordinates.map(x=>[x.lat+'|'+x.lon,x])).values()];
 if(countries.length!==1||points.length!==1)return null;
 const countryId=countries[0];
 const countryData=await api(wdApi,{action:'wbgetentities',ids:countryId,props:'claims'});
 const country=countryData?.entities?.[countryId];
 const codes=rankedClaims(country,'P297');
 if(country?.id!==countryId||country.missing!==undefined||codes.length!==1||codes[0]!==code)return null;
 return {cityQid:id,countryQid:countryId,coordinates:points[0],source:'https://www.wikidata.org/wiki/'+id,countryCode:code,method:'seed_qid_country_coordinate',publicationAuthorized:false};
}
export async function nearbyResearch(job,{api=getApi,resolveCountry=countryIds,fetchPhoto=commons,expectedCityQid=null,languages=LANGS,seedIdentity=null}={}){
 languages=catalogLanguages(languages);
 let id,coord,country;
 if(seedIdentity){
  if(seedIdentity.cityQid!==job.seed_qid||seedIdentity.countryCode!==job.country_code||!qid(seedIdentity.countryQid)||!validCoordinates(seedIdentity.coordinates))return {status:'review',reason:'unverified_seed_identity',candidates:[]};
  id=seedIdentity.cityQid;coord=seedIdentity.coordinates;country=[seedIdentity.countryQid];
 }else{
 const hits=await api(wikiApi,{action:'query',titles:job.city_name,redirects:'1',prop:'pageprops|coordinates',ppprop:'wikibase_item',colimit:'1'});
 const page=Object.values(hits?.query?.pages||{})[0];id=page?.pageprops?.wikibase_item;coord=page?.coordinates?.[0];
 if(!qid(id)||!Number.isFinite(coord?.lat)||!Number.isFinite(coord?.lon))return {status:'review',reason:'ambiguous_or_missing_city',candidates:[]};
 if(expectedCityQid&&id!==expectedCityQid)return {status:'review',reason:'conflicting_city_identity',candidates:[]};
 const [resolvedCountry,cityData]=await Promise.all([resolveCountry(job.country_code),api(wdApi,{action:'wbgetentities',ids:id,props:'claims|labels',languages:'en|es'})]);country=resolvedCountry;
 const entity=cityData?.entities?.[id],types=uniqueIds(entity,'P31');
 const cityTypes=['Q515','Q1549591','Q3957','Q15284','Q486972','Q174844','Q2983893','Q200250','Q1867820'];
 if(country.length!==1||!uniqueIds(entity,'P17').includes(country[0])||!types.some(t=>cityTypes.includes(t)))return {status:'review',reason:'unverified_city_identity',candidates:[]};
 }
 const nearby=await api(wikiApi,{action:'query',generator:'geosearch',ggscoord:coord.lat+'|'+coord.lon,ggsradius:'10000',ggslimit:'50',prop:'pageprops',ppprop:'wikibase_item'});
 const places=[...new Set(Object.values(nearby?.query?.pages||{}).map(p=>p?.pageprops?.wikibase_item).filter(p=>qid(p)&&p!==id))].slice(0,50);
 if(!places.length)return {status:'review',reason:'no_candidates',cityQid:id,countryQid:country[0],candidates:[]};
 const data=await api(wdApi,{action:'wbgetentities',ids:places.join('|'),props:'labels|descriptions|claims',languages:languages.join('|')});
 const pool=places.map(p=>candidate(data?.entities?.[p],languages)).filter(Boolean);
 const hierarchyStatus=await enrichNearbyHierarchy(pool,id,api);
 const serviceCandidates=extractServices(pool,{cityQid:id,countryQid:country[0]});
 const serviceOnly=x=>x.cardDraft?.typeQids?.some(t=>Object.hasOwn(SERVICE_TYPES,t))&&!x.cardDraft?.categories?.length;
 const candidates=pool.filter(x=>!serviceOnly(x)).sort((a,b)=>Number(!!b.cardDraft?.categories?.length)-Number(!!a.cardDraft?.categories?.length)).slice(0,25);
 if(hierarchyStatus!=='rate_limited')await enrichPhotos(candidates,fetchPhoto);
 return {status:'review',cityQid:id,countryQid:country[0],reason:'nearby_candidates_need_tourism_review',...(hierarchyStatus?{hierarchyStatus}:{}),candidates,serviceCandidates};
}
export async function research(job,{query=sparql,fetchPhoto=commons,languages=LANGS,seedIdentity=null,fetchEntities=async (ids,langs)=>getApi(wdApi,{action:'wbgetentities',props:'labels|descriptions|claims',languages:langs.join('|'),ids:ids.join('|')})}={}){
 languages=catalogLanguages(languages);
 const cityResult=seedIdentity?null:await query(cityQuery(job.city_name,job.country_code,languages));
 const resolved=seedIdentity?[seedIdentity.cityQid]:ids(cityResult,'city'),countries=seedIdentity?[seedIdentity.countryQid]:ids(cityResult,'country');
 if(resolved.length!==1||countries.length>1)return {status:'review',reason:resolved.length>1||countries.length>1?'ambiguous_city':'ambiguous_or_missing_city',candidates:[]};
 const discovery=await query(globalDiscoveryQuery(resolved[0]));
 const rows=discovery?.results?.bindings||[];
 const places=ids({results:{bindings:rows.filter(r=>r.kind?.value!=='service')}},'item').slice(0,25);
 const serviceIds=ids({results:{bindings:rows.filter(r=>r.kind?.value==='service')}},'item').slice(0,SERVICE_LIMIT);
 const combined=[...new Set([...places,...serviceIds])];
 if(!combined.length)return {status:'review',reason:'no_candidates',cityQid:resolved[0],...(countries.length===1?{countryQid:countries[0]}:{}),candidates:[]};
 const data=await fetchEntities(combined,languages);
 const candidates=places.map(id=>candidate(data.entities?.[id],languages)).filter(Boolean);
 const services=serviceIds.map(id=>candidate(data.entities?.[id],languages)).filter(Boolean);
 const serviceCandidates=extractServices([...services,...candidates],{cityQid:resolved[0],countryQid:countries[0]});
 await enrichPhotos(candidates,fetchPhoto);
 return {status:'review',cityQid:resolved[0],...(countries.length===1?{countryQid:countries[0]}:{}),candidates,serviceCandidates};
}

// Shared, bounded photo evidence collection; never promotes an image to published.
async function enrichPhotos(candidates,fetchPhoto){
 const selected=candidates.filter(x=>x.photoCandidate).sort((a,b)=>Number(!!b.cardDraft?.categories?.length)-Number(!!a.cardDraft?.categories?.length)).slice(0,5);
 for(let i=0;i<selected.length;i+=2){
  await Promise.all(selected.slice(i,i+2).map(async item=>{
   try{item.photoEvidence=photoEvidence(item.photoCandidate,await fetchPhoto(item.photoCandidate));}catch(_){item.photoEvidence=null;}
  }));
 }
}
const sourceError=x=>x instanceof Error&&/^Source HTTP [0-9]{3}$/.test(x.message)?x.message:'source_timeout_or_transport';
// A transport failure or empty result gets one fallback, but a known QID must match.
export async function researchWithFallback(job,{primary=research,fallback=nearbyResearch,seedResolver=resolveSeedCityIdentity,languages=LANGS}={}){
 let result,primaryError,seedIdentity=null;
 const seeded=job?.seed_qid!=null;
 if(seeded){
  try{seedIdentity=await seedResolver(job);}catch(e){return {status:'failed',reason:sourceError(e)==='Source HTTP 429'?'rate_limited':'seed_source_unavailable',primary:sourceError(e),candidates:[]};}
  if(!seedIdentity||seedIdentity.cityQid!==job.seed_qid||seedIdentity.countryCode!==job.country_code||!qid(seedIdentity.countryQid)||!validCoordinates(seedIdentity.coordinates))return {status:'review',reason:'unverified_seed_identity',candidates:[]};
 }
 const conflict=()=>({status:'review',reason:'conflicting_city_identity',candidates:[]});
 const matches=x=>!seeded||x?.cityQid===seedIdentity.cityQid&&x?.countryQid===seedIdentity.countryQid;
 const attach=x=>seeded?{...x,cityIdentityEvidence:seedIdentity}:x;
 try{result=await primary(job,{languages,seedIdentity});}catch(e){primaryError=sourceError(e);}
 if(result?.candidates?.length)return matches(result)?attach({...result,method:'wikidata'}):conflict();
 if(primaryError==='Source HTTP 429')return {status:'failed',reason:'rate_limited',primary:primaryError,candidates:[]};
 // An ambiguous lookup can mean multiple same-name cities in one country. Keep
 // that ambiguity visible rather than allowing a secondary provider to pick one.
 if(result?.reason==='ambiguous_city')return {...result,method:'wikidata'};
 try{
  const secondary=await fallback(job,{expectedCityQid:seedIdentity?.cityQid||result?.cityQid||null,languages,seedIdentity});
  if(seeded&&!matches(secondary))return conflict();
  if(result?.cityQid&&secondary?.cityQid&&result.cityQid!==secondary.cityQid)return {status:'review',reason:'conflicting_city_identity',candidates:[]};
  const same=result?.cityQid&&secondary?.cityQid===result.cityQid;const combined=same?[...new Map([...(result.serviceCandidates||[]),...(secondary.serviceCandidates||[])].map(x=>[x.qid,x])).values()].slice(0,SERVICE_LIMIT):secondary.serviceCandidates;return attach({...secondary,...(combined?{serviceCandidates:combined}:{}),method:'wikipedia_nearby',primaryReason:result?.reason||primaryError});
 }catch(e){
  return {status:'failed',reason:'source_unavailable',primary:result?.reason||primaryError,fallback:sourceError(e)};
 }
}

/** Independent, bounded Commons research for published catalog items. Search
 * hits are candidates only: license evidence does not establish subject match. */
export async function validateCatalogPhotoIdentity(job,{api=getApi}={}){return researchIdentityPhoto(job,{api,photoEvidence});}
// Draft photos use only exact source-backed identity; no free-text fallback.
export async function researchDraftPhoto(job,payload,{api=getApi}={}){
 try{
  const result=await researchIdentityPhoto(job,{api,photoEvidence,draftPayload:payload});
  if(!result)return {status:'unavailable',reason:'invalid_draft_identity',candidates:[]};
  return result.candidates?.length?{...result,subject:job.subject,city:job.city_name,publicationAuthorized:false}:{...result,status:'unavailable',publicationAuthorized:false};
 }catch(e){return {status:'failed',reason:sourceError(e),candidates:[]};}
}
export async function researchCatalogPhoto(job,{api=getApi}={}){
 const clean=x=>String(x||'').normalize('NFKC').replace(/[^\p{L}\p{N} .'-]+/gu,' ').replace(/\s+/g,' ').trim().slice(0,120);
 const subject=clean(job?.subject),city=clean(job?.city_name);
 if(!subject||!city||!(/^[A-Z]{2}$/.test(job?.country_code||'')))return {status:'unavailable',reason:'invalid_subject',candidates:[]};
 try{
  const exact=await researchIdentityPhoto(job,{api,photoEvidence});
  if(exact?.candidates?.length)return {...exact,subject,city};
  const region=clean(new Intl.DisplayNames(['en'],{type:'region'}).of(job.country_code));
  const search=async scope=>api('https://commons.wikimedia.org/w/api.php?',{action:'query',generator:'search',gsrnamespace:'6',gsrlimit:'5',gsrsearch:'"'+subject+'" "'+scope+'" filetype:bitmap',prop:'imageinfo',iiprop:'url|extmetadata|mime',iiurlwidth:String(PHOTO_POLICY.researchWidth)});
  const candidates=[];
  const collect=data=>{
   for(const page of Object.values(data?.query?.pages||{}).slice(0,5)){
    const info=page?.imageinfo?.[0],title=page?.title;
    if(typeof title!=='string'||!title.startsWith('File:')||!['image/jpeg','image/png','image/webp'].includes(info?.mime)||!Number.isFinite(Number(info?.thumbwidth))||Number(info?.thumbwidth)<PHOTO_POLICY.minimumWidth||Number(info?.thumbwidth)>PHOTO_POLICY.researchWidth)continue;
    const evidence=photoEvidence(title.slice(5),{query:{pages:{single:page}}});
    if(evidence&&!candidates.some(x=>x.source===evidence.source))candidates.push(evidence);
   }
  };
  collect(await search(city));
  // An excursion may be outside its parent city. One country-scoped fallback
  // is allowed; all matches still require human/independent visual review.
  if(!candidates.length&&region&&region.toLowerCase()!==city.toLowerCase())collect(await search(region));
  return candidates.length?{status:'quality_review',subject,city,candidates}:{status:'unavailable',reason:'no_verified_license_candidates',candidates:[]};
 }catch(e){return {status:'failed',reason:sourceError(e),candidates:[]};}
}

// Upgrade old review records from exact saved QIDs, without a fresh discovery
// search or replacing any approved/editorially structured card.
export async function rehydrateLegacyPayload(payload,countryCode,{api=getApi,observedAt=new Date().toISOString(),languages=LANGS}={}){
 languages=catalogLanguages(languages);
 if(payload?.status!=='review'||!qid(payload.cityQid)||!Array.isArray(payload.candidates)||payload.candidates.length>25||!(/^[A-Z]{2}$/).test(countryCode))return null;
 const old=payload.candidates.filter(x=>x?.status==='review'&&!x.cardDraft&&qid(x.qid)&&x.source==='https://www.wikidata.org/wiki/'+x.qid);
 if(!old.length)return null;
 const ids=[...new Set([payload.cityQid,...old.map(x=>x.qid)])];
 const data=await api(wdApi,{action:'wbgetentities',ids:ids.join('|'),props:'labels|descriptions|claims',languages:languages.join('|')});
 const city=data?.entities?.[payload.cityQid];
 if(city?.id!==payload.cityQid)return null;
 const countries=uniqueIds(city,'P17');
 if(countries.length!==1)return null;
 const check=await api(wdApi,{action:'wbgetentities',ids:countries[0],props:'claims'});
 const country=check?.entities?.[countries[0]];
 if(country?.id!==countries[0]||!rankedClaims(country,'P297').includes(countryCode))return null;
 let hydrated=0;
 const candidates=payload.candidates.map(x=>{
  if(!old.includes(x))return x;
  const entity=data?.entities?.[x.qid];if(entity?.id!==x.qid)return x;
  const fresh=candidate(entity,languages);if(!fresh)return x;
  hydrated++;
  // Previous photo evidence stays historical; never assign an old license to a
  // different image, or imply prior visual approval.
  const same=x.photoCandidate===fresh.photoCandidate;
  return {...fresh,...(same&&x.photoEvidence?{photoEvidence:x.photoEvidence}:x.photoEvidence?{legacyPhotoEvidence:x.photoEvidence}:{}),rehydratedFromLegacy:true};
 });
 if(!hydrated)return null;
 return enrichResearchPayload({...payload,candidates,countryQid:countries[0],method:'wikipedia_nearby',legacyUpgrade:{version:1,hydrated,checkedOn:observedAt}}, {countryQid:countries[0],observedAt,languages});
}

export async function refreshCatalogLanguages(payload,configured,{api=getApi}={}){
 const languages=catalogLanguages(configured);
 if(payload?.status!=='review'||!Array.isArray(payload.candidates)||payload.candidates.length>25||payload.approvedAt||payload.reviewedAt)return null;
 const previous=requestedCatalogLanguages(payload.requestedLanguages);
 const added=languages.filter(l=>!previous.includes(l));
 if(!added.length)return {...payload,requestedLanguages:[...new Set([...previous,...languages])]};
 const eligible=x=>x?.status==='review'&&x.cardDraft?.status==='review'&&!x.cardDraft.reviewedAt&&!x.cardDraft.approvedAt&&qid(x.qid)&&x.source==='https://www.wikidata.org/wiki/'+x.qid&&x.cardDraft.id===x.qid.toLowerCase();
 const serviceEligible=x=>x?.version===1&&qid(x.qid)&&x.id===x.qid.toLowerCase()&&x.source==='https://www.wikidata.org/wiki/'+x.qid&&x.publicationAuthorized===false&&x.automaticPlacementAllowed===false;
 const services=Array.isArray(payload.serviceCandidates)?payload.serviceCandidates.slice(0,SERVICE_LIMIT):[];
 const ids=[...new Set([...payload.candidates.filter(eligible).map(x=>x.qid),...services.filter(serviceEligible).map(x=>x.qid)])];
 const result=ids.length?await api(wdApi,{action:'wbgetentities',ids:ids.join('|'),props:'labels|descriptions',languages:added.join('|')}):{entities:{}};
 let checked=0;
 let pending=0;
 const candidates=payload.candidates.map(x=>{
  if(!eligible(x)){pending++;return x;}
  const e=result?.entities?.[x.qid];
  if(e?.id!==x.qid||e.missing!==undefined){pending++;return x;}
  checked++;
  const d=x.cardDraft,labels={...x.labels},descriptions={...x.descriptions},name={...d.labelByLanguage},description={...d.description},languageEvidence={...d.sourceEvidence?.languageEvidence},missing=new Set(d.quality?.missingLanguages||[]),fallback=new Set(d.quality?.fallbackLanguages||[]),gaps=new Set(d.quality?.planningGaps||d.reviewRequired||[]),blockers=new Set(d.quality?.hardBlockers||[]);
  for(const l of added){
   const n=e.labels?.[l]?.value,t=e.descriptions?.[l]?.value;
   if(!validText(name[l],250)&&validText(n,250)){name[l]=n;labels[l]=n;}
   if(!validText(description[l])&&validText(t)){description[l]=t;descriptions[l]=t;}
   languageEvidence[l]=languageEvidence[l]||{name:validText(name[l],250)?(name[l]===n?'source':'existing_unverified'):'missing',description:validText(description[l])?(description[l]===t?'source':'existing_unverified'):'missing'};
   if(!validText(name[l],250)||!validText(description[l])){missing.add(l);blockers.add('translation_'+l);}
   if(languageEvidence[l].name!=='source'||languageEvidence[l].description!=='source'){fallback.add(l);gaps.add('translation_'+l);}
  }
  return {...x,labels,descriptions,missingLanguages:[...new Set([...(x.missingLanguages||[]),...added.filter(l=>!labels[l]||!descriptions[l])])],cardDraft:{...d,labelByLanguage:name,description,sourceEvidence:{...d.sourceEvidence,languageEvidence},reviewRequired:[...gaps],quality:d.quality?{...d.quality,missingLanguages:[...missing],fallbackLanguages:[...fallback],planningGaps:[...gaps],hardBlockers:[...blockers],readyForPublication:false,stage:blockers.size>2&&d.quality.stage!=='exclude_or_review'?'needs_enrichment':d.quality.stage}:d.quality}};
 });
 const serviceCandidates=services.map(x=>{
  if(!serviceEligible(x)){pending++;return x;}
  const e=result?.entities?.[x.qid];if(e?.id!==x.qid||e.missing!==undefined){pending++;return x;}
  const labels={...x.labelByLanguage};for(const l of added){const name=e.labels?.[l]?.value;if(!validText(labels[l],250)&&validText(name,250))labels[l]=name;}
  return {...x,labelByLanguage:labels};
 });
 const allChecked=pending===0;
 const qualities=candidates.map(x=>x.cardDraft?.quality).filter(Boolean);
 return {...payload,candidates,...(Array.isArray(payload.serviceCandidates)?{serviceCandidates}:{}),requestedLanguages:allChecked?[...new Set([...previous,...languages])]:previous,languageRefreshResult:{checked,pending,added},qualitySummary:{...payload.qualitySummary,configuredLanguageDrafts:qualities.filter(x=>languages.every(l=>!x.missingLanguages.includes(l))).length,requestedLanguages:languages}};
}
