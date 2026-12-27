import test from 'node:test';
import assert from 'node:assert/strict';
import {cityQuery,attractionsQuery,candidate,research,photoEvidence,researchWithFallback} from '../scripts/smart-catalog-research.mjs';
test('queries bound and reject invalid QIDs/country',()=>{
 assert.throws(()=>cityQuery('Paris','XX }'));assert.throws(()=>attractionsQuery('Q1 }'));
 assert.match(cityQuery('Paris','FR'),/LIMIT 2/);assert.match(attractionsQuery('Q90'),/LIMIT 25/);
});
test('research candidates retain explicit translation gaps and photo review',async()=>{
 let n=0;const bindings=(k,id)=>({results:{bindings:[{[k]:{value:'https://www.wikidata.org/entity/'+id}}]}});
 const out=await research({city_name:'Paris',country_code:'FR'},{query:async()=>++n===1?bindings('city','Q90'):bindings('item','Q1'),fetchEntities:async()=>({entities:{Q1:{id:'Q1',labels:{en:{value:'Museum'}},descriptions:{en:{value:'Art museum'}}}}})});
 assert.equal(out.status,'review');assert.equal(out.candidates[0].missingLanguages.length,5);assert.equal(out.candidates[0].photoStatus,'pending');
});
test('unknown or ambiguous city never publishes or performs attraction research',async()=>{
 let n=0;const out=await research({city_name:'Paris',country_code:'FR'},{query:async()=>{n++;return {results:{bindings:[]}}}});
 assert.equal(n,1);assert.equal(out.reason,'ambiguous_or_missing_city');
});
test('photo evidence never returns data without allowed license and attribution',()=>{
 assert.equal(photoEvidence('x.jpg',{query:{pages:{1:{imageinfo:[{extmetadata:{LicenseShortName:{value:'All rights reserved'}}}]}}}}),null);
 assert.equal(photoEvidence('x.jpg',{}),null);
});
test('nearby fallback verifies city country and never publishes',async()=>{
 const {nearbyResearch}=await import('../scripts/smart-catalog-research.mjs');
 const val=id=>({mainsnak:{datavalue:{value:{id}}}});
 const api=async(_base,params)=>{
  if(params.titles)return {query:{pages:{1:{pageprops:{wikibase_item:'Q90'},coordinates:[{lat:48.85,lon:2.35}]}}}};
  if(params.ids==='Q90')return {entities:{Q90:{claims:{P17:[val('Q142')],P31:[val('Q515')]}}}};
  if(params.generator)return {query:{pages:{1:{pageprops:{wikibase_item:'Q90'}},2:{pageprops:{wikibase_item:'Q1'}}}}};
  return {entities:{Q1:{id:'Q1',labels:{en:{value:'Museum'}},descriptions:{en:{value:'Museum'}}}}};
 };
 const result=await nearbyResearch({city_name:'Paris',country_code:'FR'},{api,resolveCountry:async()=>['Q142']});
 assert.equal(result.status,'review');assert.equal(result.candidates.length,1);
 const mismatch=await nearbyResearch({city_name:'Paris',country_code:'US'},{api,resolveCountry:async()=>['Q30']});
 assert.equal(mismatch.reason,'unverified_city_identity');assert.equal(mismatch.candidates.length,0);
});

test('city query supports exact labels in all six languages',()=>{
 const query=cityQuery('München','DE');
 for(const lang of ['es','en','de','fr','pt','it'])assert.ok(query.includes('"München"@'+lang));
});
test('fallback is used for missing and empty primary results with known identity preserved',async()=>{
 let n=0;
 const out=await researchWithFallback({city_name:'Paris',country_code:'FR'},{primary:async()=>({status:'review',reason:'no_candidates',cityQid:'Q90',candidates:[]}),fallback:async(_job,{expectedCityQid})=>{n++;assert.equal(expectedCityQid,'Q90');return {status:'review',cityQid:'Q90',candidates:[{qid:'Q1'}]};}});
 assert.equal(n,1);assert.equal(out.method,'wikipedia_nearby');assert.equal(out.primaryReason,'no_candidates');assert.equal(out.status,'review');
});
test('ambiguous primary identity is never guessed, successful candidates skip fallback',async()=>{
 for(const result of [{status:'review',reason:'ambiguous_city',candidates:[]},{status:'review',cityQid:'Q90',candidates:[{qid:'Q1'}]}]){
  const out=await researchWithFallback({}, {primary:async()=>result,fallback:async()=>assert.fail('must not call fallback')});
  assert.equal(out.method,'wikidata');assert.equal(out.status,'review');
 }
});
test('conflicting city identity is rejected and failures remain retryable',async()=>{
 const conflict=await researchWithFallback({}, {primary:async()=>({status:'review',cityQid:'Q90',reason:'no_candidates',candidates:[]}),fallback:async()=>({status:'review',cityQid:'Q91',candidates:[{qid:'Q1'}]})});
 assert.equal(conflict.reason,'conflicting_city_identity');assert.deepEqual(conflict.candidates,[]);
 const fail=await researchWithFallback({}, {primary:async()=>{throw Error('Source HTTP 503')},fallback:async()=>{throw Error('private message')}});
 assert.deepEqual(fail,{status:'failed',reason:'source_unavailable',primary:'Source HTTP 503',fallback:'source_timeout_or_transport'});
});
test('nearby fallback searches image rights metadata in bounded review-only mode',async()=>{
 const {nearbyResearch}=await import('../scripts/smart-catalog-research.mjs');
 const val=id=>({mainsnak:{datavalue:{value:{id}}}}), ids=Array.from({length:8},(_,i)=>'Q'+(100+i));
 let photoCalls=0;
 const api=async(_base,params)=>{
  if(params.titles)return {query:{pages:{1:{pageprops:{wikibase_item:'Q90'},coordinates:[{lat:48.85,lon:2.35}]}}}};
  if(params.ids==='Q90')return {entities:{Q90:{claims:{P17:[val('Q142')],P31:[val('Q515')]}}}};
  if(params.generator)return {query:{pages:Object.fromEntries(ids.map((id,i)=>[i,{pageprops:{wikibase_item:id}}]))}};
  return {entities:Object.fromEntries(ids.map(id=>[id,{id,claims:{P18:[{mainsnak:{datavalue:{value:id+'.jpg'}}}]}}]))};
 };
 const out=await nearbyResearch({city_name:'Paris',country_code:'FR'},{api,resolveCountry:async()=>['Q142'],fetchPhoto:async()=>{photoCalls++;return {};},expectedCityQid:'Q90'});
 assert.equal(photoCalls,5);assert.equal(out.candidates.length,8);assert.ok(out.candidates.every(x=>x.status==='review'&&x.photoStatus==='license_review'));
 const conflict=await nearbyResearch({city_name:'Paris',country_code:'FR'},{api,resolveCountry:async()=>['Q142'],expectedCityQid:'Q91'});
 assert.equal(conflict.reason,'conflicting_city_identity');
});

test('independent photo queue requires a licensed bitmap and preserves review status',async()=>{
 const {researchCatalogPhoto}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const page={title:'File:Example.jpg',imageinfo:[{mime:'image/jpeg',thumbwidth:480,thumburl:'https://upload.wikimedia.org/example.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:Example.jpg',extmetadata:{LicenseShortName:{value:'CC BY-SA 4.0'},LicenseUrl:{value:'https://creativecommons.org/licenses/by-sa/4.0/'},Artist:{value:'Photographer'}}}]};
 const invalid=structuredClone(page);invalid.title='File:Other.jpg';invalid.imageinfo[0].extmetadata.LicenseShortName.value='All rights reserved';
 const res=await researchCatalogPhoto({subject:'Museum',city_name:'Rome',country_code:'IT'},{api:async(base,params)=>{assert.equal(params.gsrlimit,'5');assert.equal(params.gsrnamespace,'6');return {query:{pages:{valid:page,invalid}}};}});
 assert.equal(res.status,'quality_review');assert.equal(res.candidates.length,1);assert.equal(res.candidates[0].status,'review');
});
test('photo queue source outage is retryable and invalid jobs never query external sources',async()=>{
 const {researchCatalogPhoto}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const job={subject:'Museum',city_name:'Rome',country_code:'IT'};
 const outage=await researchCatalogPhoto(job,{api:async()=>{throw Error('Source HTTP 429')}});assert.equal(outage.status,'failed');
 const invalid=await researchCatalogPhoto({...job,country_code:'invalid'},{api:async()=>assert.fail('invalid job called source')});assert.equal(invalid.status,'unavailable');
});

test('photo search falls back once to the country for excursions outside the base city',async()=>{
 const {researchCatalogPhoto}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const queries=[];
 const r=await researchCatalogPhoto({subject:'Costa Brava',city_name:'Barcelona',country_code:'ES'},{api:async(base,params)=>{queries.push(params.gsrsearch);return {query:{pages:{}}};}});
 assert.equal(r.status,'unavailable');assert.equal(queries.length,2);assert.ok(queries[0].includes('Barcelona'));assert.ok(queries[1].includes('Spain'));
});

test('catalog card drafts retain source fields and mark missing planning information for review',()=>{
 const snak=value=>({mainsnak:{datavalue:{value}}});
 const result=candidate({id:'Q123',labels:{en:{value:'Museum'}},descriptions:{en:{value:'Art museum'}},claims:{P31:[snak({id:'Q33506'})],P625:[snak({latitude:48.8,longitude:2.3,globe:'http://www.wikidata.org/entity/Q2'})],P856:[snak('https://example.org/')]}}).cardDraft;
 assert.equal(result.categoryHint,'museum');assert.deepEqual(result.coordinates,{lat:48.8,lon:2.3});assert.equal(result.minutes,null);assert.equal(result.section,null);assert.equal(result.status,'review');assert.ok(result.reviewRequired.includes('translation_es'));assert.ok(result.reviewRequired.includes('booking'));
 assert.equal(candidate({id:'Q124',claims:{P31:[snak({id:'Q570116'})]}}).cardDraft.categoryHint,null);
});
test('rate-limited city query does not immediately call another Wikimedia source',async()=>{
 const out=await researchWithFallback({city_name:'Rome',country_code:'IT'},{primary:async()=>{throw Error('Source HTTP 429')},fallback:async()=>assert.fail('must not query another Wikimedia source after 429')});
 assert.equal(out.status,'failed');assert.equal(out.reason,'rate_limited');
});

test('worker and planner share the complete versioned taxonomy and explicit evidence hints',async()=>{
 const {CATEGORY_IDS,PHOTO_POLICY}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const {default:planner}=await import('../public/assets/js/itbmo-smart-journey.js');
 assert.deepEqual(CATEGORY_IDS,planner.categoryIds);
 assert.equal(CATEGORY_IDS.length,26);
 const x=candidate({id:'Q123',claims:{P31:['Q33506','Q330284','Q167346'].map(id=>({mainsnak:{datavalue:{value:{id}}}}))}}).cardDraft;
 assert.deepEqual(x.categories,['museum','shopping','nature']);assert.equal(x.categoryHint,null);assert.equal(x.status,'review');
 assert.equal(x.tourism_relevance,undefined);assert.ok(x.reviewRequired.includes('tourism_relevance'));
 assert.equal(PHOTO_POLICY.maxBytes,60000);
});
test('photo evidence rejects oversized thumbs and mismatched or insecure licenses',()=>{
 const photo={thumbwidth:480,thumburl:'https://upload.wikimedia.org/test.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:Test.jpg',extmetadata:{LicenseShortName:{value:'CC BY 4.0'},LicenseUrl:{value:'https://creativecommons.org/licenses/by/4.0/'},Artist:{value:'Photographer'}}};
 const make=x=>({query:{pages:{a:{imageinfo:[x]}}}});
 assert.equal(photoEvidence('Test.jpg',make(photo)).optimization.status,'pending');
 assert.equal(photoEvidence('Test.jpg',make({...photo,thumbwidth:1000})),null);
 const wrong=structuredClone(photo);wrong.extmetadata.LicenseUrl.value='https://creativecommons.org/licenses/by-sa/4.0/';
 assert.equal(photoEvidence('Test.jpg',make(wrong)),null);
 assert.equal(photoEvidence('Test.jpg',make({...photo,thumburl:'http://upload.wikimedia.org/test.jpg'})),null);
});

test('deterministic multilingual enrichment distinguishes canonical names and type templates from original source translations',async()=>{
 const {enrichResearchPayload}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const snak=value=>({mainsnak:{datavalue:{value}}});
 const item=candidate({id:'Q123',labels:{en:{value:'Example Museum'}},descriptions:{en:{value:'Local museum'}},claims:{P31:[snak({id:'Q33506'})],P625:[snak({latitude:48.8,longitude:2.3})],P131:[snak({id:'Q90'})],P17:[snak({id:'Q142'})]}});
 const result=enrichResearchPayload({status:'review',method:'wikipedia_nearby',cityQid:'Q90',candidates:[item]},{countryQid:'Q142',observedAt:'2026-12-21T00:00:00Z'});
 const d=result.candidates[0].cardDraft;
 assert.equal(d.description.es,'Museo.');assert.equal(d.description.en,'Local museum');
 assert.equal(d.labelByLanguage.es,'Example Museum');assert.equal(d.sourceEvidence.languageEvidence.es.name,'canonical_name_fallback');
 assert.equal(d.sourceEvidence.languageEvidence.es.description,'type_template');
 assert.equal(d.quality.location,'source_supported');assert.equal(d.quality.readyForPublication,false);
 assert.equal(d.quality.stage,'editorial_review');assert.equal(d.minutes,null);
 assert.ok(d.reviewRequired.includes('translation_es'));assert.ok(d.reviewRequired.includes('tourism_relevance'));
 assert.equal(result.qualitySummary.sixLanguageDrafts,1);assert.equal(result.qualitySummary.sourceOnlyLanguages,0);
 assert.equal(result.qualitySummary.readyForPublication,0);assert.equal(item.cardDraft.description.es,undefined);
});
test('geographic fallback cannot claim belonging to city, and conflicting country overrides source path',async()=>{
 const {enrichCandidate}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const snak=value=>({mainsnak:{datavalue:{value}}});
 const item=candidate({id:'Q123',labels:{en:{value:'Castle'}},claims:{P31:[snak({id:'Q23413'})],P625:[snak({latitude:48.8,longitude:2.3})],P17:[snak({id:'Q30'})]}});
 assert.deepEqual(item.cardDraft.categories,['architecture','history']);
 assert.equal(enrichCandidate(item,{method:'wikipedia_nearby',cityQid:'Q90'}).cardDraft.quality.location,'unverified');
 assert.equal(enrichCandidate(item,{method:'wikidata',cityQid:'Q90',countryQid:'Q142'}).cardDraft.quality.location,'country_conflict');
 assert.equal(enrichCandidate(item,{method:'wikidata',cityQid:'Q90'}).cardDraft.quality.location,'source_supported');
});
test('deprecated claims never classify, preferred ranks override normal, multiple conflicting coordinates are unknown',()=>{
 const snak=(value,rank)=>({rank,mainsnak:{datavalue:{value}}});
 const item=candidate({id:'Q123',claims:{P31:[snak({id:'Q33506'},'deprecated'),snak({id:'Q43501'},'normal'),snak({id:'Q839954'},'preferred')],P625:[snak({latitude:10,longitude:20},'normal'),snak({latitude:30,longitude:40},'normal')]}});
 assert.deepEqual(item.cardDraft.categories,['archaeology','history']);assert.equal(item.cardDraft.coordinates,null);
});
test('unclassified candidates do not get fabricated descriptions; mixed type candidates do not get generated language text',async()=>{
 const {enrichCandidate}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const snak=value=>({mainsnak:{datavalue:{value}}});
 for(const types of [['Q55488'],['Q33506','Q43501']]){
  const item=candidate({id:'Q123',labels:{en:{value:'Place'}},claims:{P31:types.map(id=>snak({id}))}});
  const d=enrichCandidate(item,{}).cardDraft;
  assert.equal(d.description.es,undefined);assert.equal(d.quality.readyForPublication,false);
  assert.ok(d.quality.missingLanguages.includes('es'));
 }
});
test('Commons license URL without slash is accepted and canonicalized, without relaxing license correspondence',()=>{
 const photo={thumbwidth:480,thumburl:'https://upload.wikimedia.org/test.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:Test.jpg',extmetadata:{LicenseShortName:{value:'CC BY-SA 3.0'},LicenseUrl:{value:'https://creativecommons.org/licenses/by-sa/3.0'},Artist:{value:'Photographer'}}};
 const make=x=>({query:{pages:{a:{imageinfo:[x]}}}});
 assert.equal(photoEvidence('Test.jpg',make(photo)).licenseUrl,'https://creativecommons.org/licenses/by-sa/3.0/');
 photo.extmetadata.LicenseUrl.value='https://creativecommons.org/licenses/by/3.0';
 assert.equal(photoEvidence('Test.jpg',make(photo)),null);
});

test('nearby hierarchy enriches source-confirmed parent classes and locality in one bounded batch',async()=>{
 const {enrichNearbyHierarchy,enrichCandidate}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const val=id=>({mainsnak:{datavalue:{value:{id}}}});
 const point={mainsnak:{datavalue:{value:{latitude:48.8,longitude:2.3}}}};
 const item=candidate({id:'Q123',labels:{en:{value:'Place'}},claims:{P31:[val('Q555')],P131:[val('Q666')],P625:[point]}});
 let calls=0;
 await enrichNearbyHierarchy([item],'Q90',async(_base,params)=>{
  calls++;assert.equal(params.props,'claims');assert.equal(params.ids,'Q666|Q555');
  return {entities:{Q555:{id:'Q555',claims:{P279:[val('Q33506')]}},Q666:{id:'Q666',claims:{P131:[val('Q90')]}}}};
 });
 assert.equal(calls,1);
 const d=enrichCandidate(item,{cityQid:'Q90',method:'wikipedia_nearby'}).cardDraft;
 assert.deepEqual(d.categories,['museum']);assert.equal(d.quality.location,'source_supported');
 assert.equal(d.sourceEvidence.locationMethod,'two_step_administrative_claim');
 assert.equal(d.description.es,'Museo.');assert.equal(d.quality.readyForPublication,false);
});
test('hierarchy source errors and wrong QID do not invent evidence',async()=>{
 const {enrichNearbyHierarchy,enrichCandidate}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const val=id=>({mainsnak:{datavalue:{value:{id}}}});
 const item=candidate({id:'Q123',claims:{P31:[val('Q555')]}});
 await enrichNearbyHierarchy([item],'Q90',async()=>({entities:{Q555:{id:'Q666',claims:{P279:[val('Q33506')]}}}}));
 assert.deepEqual(enrichCandidate(item,{}).cardDraft.categories,[]);
 await enrichNearbyHierarchy([item],'Q90',async()=>{throw Error('Source HTTP 429')});
 assert.deepEqual(enrichCandidate(item,{}).cardDraft.categories,[]);
});

test('UK city status is accepted only with current matching country; ended country claims do not validate a city',async()=>{
 const {nearbyResearch}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const val=id=>({mainsnak:{datavalue:{value:{id}}}});
 const api=async(_base,params)=>{
  if(params.titles)return {query:{pages:{1:{pageprops:{wikibase_item:'Q18125'},coordinates:[{lat:53.48,lon:-2.24}]}}}};
  if(params.ids==='Q18125')return {entities:{Q18125:{claims:{P31:[val('Q1867820')],P17:[val('Q145'),{...val('Q30'),qualifiers:{P582:[{}]}}]}}}};
  if(params.generator)return {query:{pages:{}}};
  throw Error('unexpected call');
 };
 const good=await nearbyResearch({city_name:'Manchester',country_code:'GB'},{api,resolveCountry:async()=>['Q145']});
 assert.equal(good.reason,'no_candidates');assert.equal(good.cityQid,'Q18125');
 const bad=await nearbyResearch({city_name:'Manchester',country_code:'US'},{api,resolveCountry:async()=>['Q30']});
 assert.equal(bad.reason,'unverified_city_identity');
});

test('exact identity is bound to known city, subject and country; never from search text',async()=>{
 const {verifiedIdentity,normalizeAuthor}=await import('../supabase/functions/smart-catalog-worker/photo-identity.mjs');
 const job={city_id:'ES-barcelona',item_id:'eixample',subject:'Eixample',country_code:'ES'};
 assert.equal(verifiedIdentity(job).qid,'Q64124');
 assert.equal(verifiedIdentity({...job,city_id:'ES-alella'}),null);
 assert.equal(verifiedIdentity({...job,subject:'Other'}),null);
 assert.equal(normalizeAuthor('<bdi><a href="https://commons.wikimedia.org/wiki/User:A">Ana &amp; Ben</a></bdi>'),'Ana & Ben');
 assert.equal(normalizeAuthor('<script>bad</script>'),null);
});

test('exact P18 research validates file, country, community evidence and prominent depicts without approving publication',async()=>{
 const {researchIdentityPhoto}=await import('../supabase/functions/smart-catalog-worker/photo-identity.mjs');
 const job={city_id:'PE-cusco',item_id:'saqsaywaman',subject:'Saqsaywaman',country_code:'PE'};
 const statement=(v,rank='normal')=>({rank,mainsnak:{datavalue:{value:v}}});
 const page={pageid:12,title:'File:Site.jpg',categories:[{title:'Category:Quality images'}],imageinfo:[{mime:'image/jpeg',thumbwidth:480,thumburl:'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Site.jpg/480px-Site.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:Site.jpg',extmetadata:{LicenseShortName:{value:'CC BY-SA 4.0'},LicenseUrl:{value:'https://creativecommons.org/licenses/by-sa/4.0/'},Artist:{value:'Photographer'}}}]};
 let calls=0;
 const api=async(base,params)=>{
  calls++;
  if(base.includes('wikidata.org'))return {entities:{Q828336:{id:'Q828336',claims:{P17:[statement({id:'Q419'})],P18:[statement('Site.jpg'),statement('old.jpg','deprecated')]}}}};
  if(params.titles){assert.equal(params.titles,'File:Site.jpg');return {query:{pages:{12:page}}};}
  if(params.generator){assert.match(params.gsrsearch,/haswbstatement:P180=Q828336/);return {query:{pages:{}}};}
  assert.equal(params.ids,'M12');return {entities:{M12:{id:'M12',statements:{P180:[statement({id:'Q828336'},'preferred')]}}}};
 };
 const r=await researchIdentityPhoto(job,{api,photoEvidence,checkedOn:'2026-12-21'});
 assert.equal(calls,4);assert.equal(r.status,'quality_review');assert.equal(r.candidates.length,1);assert.equal(r.candidates[0].validation.priority,'high');assert.equal(r.candidates[0].validation.visualReview,'required');assert.equal(r.candidates[0].validation.readyForPublication,false);
 const wrong=await researchIdentityPhoto(job,{photoEvidence,api:async()=>({entities:{Q828336:{id:'Q828336',claims:{P17:[statement({id:'Q29'})]}}}})});
 assert.equal(wrong.reason,'country_unverified');assert.equal(wrong.candidates.length,0);
});

test('structured search cannot approve a file without matching media depicts; restrictive attribution is blocked',async()=>{
 const {assessIdentityCandidate}=await import('../supabase/functions/smart-catalog-worker/photo-identity.mjs');
 const identity={qid:'Q828336'};
 const page={pageid:12,title:'File:Site.jpg',categories:[{title:'Category:Quality images'}],imageinfo:[{mime:'image/jpeg',extmetadata:{Restrictions:{value:'permission required'}}}]};
 const evidence={file:'Site.jpg',source:'https://commons.wikimedia.org/wiki/File:Site.jpg',authorMetadata:'Photographer'};
 const input={identity,file:'Site.jpg',page,evidence,viaP18:false,checkedOn:'2026-12-21'};
 const media=id=>({id:'M12',statements:{P180:[{rank:'preferred',mainsnak:{datavalue:{value:{id}}}}]}});
 assert.equal(assessIdentityCandidate({...input,media:media('Q123')}),null);
 const valid=assessIdentityCandidate({...input,media:media('Q828336')});
 assert.equal(valid.validation.priority,'blocked');assert.equal(valid.validation.method,'commons_depicts_exact_qid');
 assert.equal(valid.validation.readyForPublication,false);
 assert.equal(assessIdentityCandidate({...input,file:'Other.jpg',media:media('Q828336')}),null);
});

test('planning defaults are not confirmed duration and non-visit entities never enter route candidates',async()=>{
 const {enrichCandidate}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const val=id=>({mainsnak:{datavalue:{value:{id}}}});
 const point={mainsnak:{datavalue:{value:{latitude:48.8,longitude:2.3}}}};
 const make=types=>candidate({id:'Q123',labels:{en:{value:'Place'}},claims:{P31:types.map(val),P625:[point],P131:[val('Q90')],P17:[val('Q142')]}});
 const ctx={cityQid:'Q90',countryQid:'Q142',method:'wikidata'};
 const museum=enrichCandidate(make(['Q33506']),ctx).cardDraft;
 assert.deepEqual(museum.planningDraft.visitMinutesEstimate.range,[90,150]);
 assert.equal(museum.planningDraft.visitMinutesEstimate.verified,false);assert.equal(museum.minutes,null);assert.equal(museum.planningDraft.usableForLiveItinerary,false);
 assert.equal(museum.planningDraft.identity.qid,'Q123');
 const battle=enrichCandidate(make(['Q178561','Q33506']),ctx).cardDraft;
 assert.equal(battle.planningDraft.routeEligibility,'exclude_or_review');assert.equal(battle.planningDraft.visitMinutesEstimate,null);assert.ok(battle.quality.hardBlockers.includes('non_visit_type'));
 const cathedral=enrichCandidate(make(['Q56242215']),ctx).cardDraft;
 assert.deepEqual(cathedral.categories,['architecture','heritage']);assert.equal(cathedral.description.es,'Catedral católica.');
 const neighborhood=enrichCandidate(make(['Q123705']),ctx).cardDraft;
 assert.equal(neighborhood.planningDraft.sectionHint,'area_candidate');assert.equal(neighborhood.planningDraft.visitMinutesEstimate,null);
 const unlocated=enrichCandidate(make(['Q33506']),{cityQid:'Q999',method:'wikipedia_nearby'}).cardDraft;
 assert.equal(unlocated.planningDraft.visitMinutesEstimate,null);
});
test('backfill does not overwrite previously confirmed planning fields',async()=>{
 const {enrichResearchPayload}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const c=candidate({id:'Q123'});c.cardDraft.minutes=[30,60];c.cardDraft.description={es:'Verified description'};
 const out=enrichResearchPayload({status:'review',candidates:[c]});
 assert.deepEqual(out.candidates[0].cardDraft.minutes,[30,60]);assert.equal(out.candidates[0].cardDraft.description.es,'Verified description');
});

test('legacy upgrade verifies original QIDs and country, preserving old photo only as evidence',async()=>{
 const {rehydrateLegacyPayload}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const val=value=>({mainsnak:{datavalue:{value}}});
 const payload={status:'review',cityQid:'Q220',candidates:[{qid:'Q123',status:'review',source:'https://www.wikidata.org/wiki/Q123',photoCandidate:'old.jpg',photoEvidence:{file:'old.jpg'}}]};
 const api=async(_base,p)=>p.ids==='Q220|Q123'?{entities:{Q220:{id:'Q220',claims:{P17:[val({id:'Q38'})]}},Q123:{id:'Q123',labels:{en:{value:'Museum'}},claims:{P31:[val({id:'Q33506'})],P131:[val({id:'Q220'})],P17:[val({id:'Q38'})],P625:[val({latitude:41.9,longitude:12.5})],P18:[val('new.jpg')]}}}}:{entities:{Q38:{id:'Q38',claims:{P297:[val('IT')]}}}};
 const result=await rehydrateLegacyPayload(payload,'IT',{api});
 assert.equal(result.legacyUpgrade.hydrated,1);assert.equal(result.candidates[0].cardDraft.quality.location,'source_supported');assert.equal(result.candidates[0].cardDraft.quality.readyForPublication,false);
 assert.equal(result.candidates[0].legacyPhotoEvidence.file,'old.jpg');assert.equal(result.candidates[0].photoEvidence,undefined);
 assert.equal(await rehydrateLegacyPayload(payload,'ES',{api}),null);
});

test('operational evidence preserves source semantics, provenance and unknown live availability',async()=>{
 const {operationalEvidence,candidate}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const stmt=(value,extra={})=>({rank:'normal',mainsnak:{datavalue:{value}},...extra});
 const entity={id:'Q123',lastrevid:123,claims:{
  P6375:[stmt({text:'Example 1',language:'en'},{references:[{}]})],
  P2846:[stmt({id:'Q456'}),stmt({id:'Q789'},{rank:'deprecated'}),stmt({id:'Q999'},{qualifiers:{P518:[{}]}})],
  P856:[stmt('https://example.org/'),stmt('javascript:alert(1)')],
  P576:[stmt({time:'+1980-00-00T00:00:00Z',precision:9})]
 }};
 const e=operationalEvidence(entity,'2026-12-21T00:00:00Z');
 assert.equal(e.fields.address.claims[0].references,1);
 assert.deepEqual(e.fields.accessibility.claims.map(c=>c.value),['Q456']);
 assert.equal(e.fields.officialWebsite.claims.length,1);
 assert.equal(e.availability,'closure_evidence_requires_review');
 assert.equal(e.verified,false);
 const card=candidate(entity).cardDraft;
 assert.equal(card.hours,null);assert.equal(card.accessibility,null);assert.equal(card.booking,null);
});
test('operational batch matches stored identity, preserves manual fields, leaves missing entities retryable',async()=>{
 const {enrichOperationalPayload}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const a=candidate({id:'Q123'}),b=candidate({id:'Q456'}),c=candidate({id:'Q789'});
 for(const x of [a,b,c])delete x.cardDraft.operationalEvidence;
 a.cardDraft.hours='manual';c.cardDraft.approvedAt='2026-12-21';
 const result=await enrichOperationalPayload({status:'review',candidates:[a,b,c]},{api:async(_base,p)=>{
  assert.equal(p.ids,'Q123|Q456');
  return {entities:{Q123:{id:'Q123',claims:{P281:[{mainsnak:{datavalue:{value:'00100'}}}]}},Q456:{id:'Q456',missing:''}}};
 }});
 assert.equal(result.operationalSummary.checked,1);
 assert.equal(result.operationalSummary.fields.postalCode,1);
 assert.equal(result.operationalPending,1);
 assert.equal(result.candidates[0].cardDraft.hours,'manual');
 assert.equal(result.candidates[2].cardDraft.operationalEvidence,undefined);
});

test('dynamic catalog locale list retains fixed template language identity and never invents new-language descriptions',async()=>{
 const {catalogLanguages,BASE_LANGUAGES,enrichCandidate}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const languages=['it','es','en','de','fr','pt','ja'];
 const c=candidate({id:'Q123',labels:{en:{value:'Museum'},ja:{value:'博物館'}},claims:{P31:[{mainsnak:{datavalue:{value:{id:'Q33506'}}}}]}},languages);
 const draft=enrichCandidate(c,{languages}).cardDraft;
 assert.equal(draft.description.it,'Museo.');assert.equal(draft.description.de,'Museum.');
 assert.equal(draft.labelByLanguage.ja,'博物館');
 assert.equal(draft.description.ja,undefined);assert.ok(draft.quality.missingLanguages.includes('ja'));
 assert.equal(draft.sourceEvidence.languageEvidence.ja.description,'missing');
 assert.throws(()=>catalogLanguages([...BASE_LANGUAGES,'bad|query']));
 assert.throws(()=>catalogLanguages([...BASE_LANGUAGES,'en']));
});
test('future language re-enrichment fetches only new language by exact QID without changing photos, manual fields or old text',async()=>{
 const {BASE_LANGUAGES,refreshCatalogLanguages}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const c=candidate({id:'Q123',labels:{en:{value:'Museum'}},descriptions:{en:{value:'Original'}}});
 c.cardDraft.hours='manual';c.cardDraft.photo={id:'existing'};c.cardDraft.quality={missingLanguages:[],fallbackLanguages:[],planningGaps:[],hardBlockers:[],stage:'editorial_review'};
 const languages=[...BASE_LANGUAGES,'ja','nl'];
 let calls=0;
 const result=await refreshCatalogLanguages({status:'review',candidates:[c],requestedLanguages:[...BASE_LANGUAGES]},languages,{api:async(_base,p)=>{
  calls++;assert.equal(p.ids,'Q123');assert.equal(p.languages,'ja|nl');assert.equal(p.props,'labels|descriptions');
  return {entities:{Q123:{id:'Q123',labels:{ja:{value:'博物館'}},descriptions:{ja:{value:'美術館'}}}}};
 }});
 assert.equal(result.candidates.length,1);assert.equal(result.candidates[0].cardDraft.description.en,'Original');assert.equal(result.candidates[0].cardDraft.description.ja,'美術館');
 assert.equal(result.candidates[0].cardDraft.photo.id,'existing');assert.equal(result.candidates[0].cardDraft.hours,'manual');assert.ok(result.candidates[0].cardDraft.quality.missingLanguages.includes('nl'));
 assert.deepEqual(result.requestedLanguages,languages);assert.equal(calls,1);
 await refreshCatalogLanguages(result,languages,{api:async()=>{throw Error('no redundant source call');}});
 assert.equal(await refreshCatalogLanguages({status:'published',candidates:[c]},languages),null);
});

test('global discovery reserves separate bounded capacity per capability in one query',async()=>{
 const {globalDiscoveryQuery,SERVICE_LIMIT,SERVICE_TYPES}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 assert.throws(()=>globalDiscoveryQuery('Q1 }'));
 const q=globalDiscoveryQuery('Q90');
 assert.match(q,/LIMIT 25/);assert.equal((q.match(/LIMIT 2 \}/g)||[]).length,8);
 assert.equal(SERVICE_LIMIT,16);assert.ok(Object.keys(SERVICE_TYPES).every(id=>q.includes('wd:'+id)));
 assert.match(q,/BIND\("service" AS \?kind\)/);
});
const mobilityFixture=(id,type,city='Q90',country='Q142')=>({id,labels:{en:{value:id}},claims:{P31:[{mainsnak:{datavalue:{value:{id:type}}}}],P131:[{mainsnak:{datavalue:{value:{id:city}}}}],P17:[{mainsnak:{datavalue:{value:{id:country}}}}],P625:[{mainsnak:{datavalue:{value:{latitude:48.85,longitude:2.35,globe:'http://www.wikidata.org/entity/Q2'}}}}]}});
test('global services use exact class and locality only, reject wrong country and never claim availability',async()=>{
 const {candidate,serviceDiscovery,extractServices}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const scope={cityQid:'Q90',countryQid:'Q142'};
 const toilet=candidate(mobilityFixture('Q101','Q813966')),fuel=candidate(mobilityFixture('Q102','Q205495'));
 const services=extractServices([toilet,fuel,toilet,candidate(mobilityFixture('Q103','Q205495','Q90','Q30')),candidate(mobilityFixture('Q104','Q205495','Q91')),candidate(mobilityFixture('Q105','Q33506'))],scope);
 assert.deepEqual(services.map(s=>s.capabilities),[['restrooms'],['fuel']]);
 for(const x of services){assert.equal(x.verifiedOpen,false);assert.equal(x.routingAnchorReview,'pending');assert.equal(x.publicationAuthorized,false);assert.equal(x.countryEvidence,'source_supported');}
 assert.equal(serviceDiscovery(toilet,{cityQid:'Q91',countryQid:'Q142'}),null);
});
test('actual researcher separates discovery services from attraction cards, retains one city query and one discovery query',async()=>{
 const {research,enrichResearchPayload}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 let calls=0,batches=0;
 const bind=(id,kind)=>({item:{value:'http://www.wikidata.org/entity/'+id},kind:{value:kind}});
 const result=await research({city_name:'Paris',country_code:'FR'},{query:async()=>++calls===1?{results:{bindings:[{city:{value:'http://www.wikidata.org/entity/Q90'},country:{value:'http://www.wikidata.org/entity/Q142'}}]}}:{results:{bindings:[bind('Q101','attraction'),bind('Q102','service')]}},fetchEntities:async ids=>{batches++;assert.deepEqual(ids,['Q101','Q102']);return {entities:{Q101:mobilityFixture('Q101','Q33506'),Q102:mobilityFixture('Q102','Q813966')}};},fetchPhoto:async()=>{throw Error('not expected');}});
 assert.equal(calls,2);assert.equal(batches,1);assert.deepEqual(result.candidates.map(x=>x.qid),['Q101']);assert.deepEqual(result.serviceCandidates.map(x=>x.qid),['Q102']);
 const reviewed=enrichResearchPayload({...result,method:'wikidata'},{countryQid:'Q142'});assert.equal(reviewed.mobilitySummary.coordinateCandidates,1);assert.equal(reviewed.mobilitySummary.serviceCandidates,1);assert.equal(reviewed.mobilitySummary.routeAnchorsVerified,0);assert.equal(reviewed.candidates[0].cardDraft.mobilityEvidence.coordinateReview,'source_candidate');
});
test('service candidates inherit future locale refresh from existing exact-QID batch',async()=>{
 const {candidate,serviceDiscovery,refreshCatalogLanguages,BASE_LANGUAGES}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const service=serviceDiscovery(candidate(mobilityFixture('Q102','Q813966')),{cityQid:'Q90',countryQid:'Q142'});
 const payload={status:'review',candidates:[],serviceCandidates:[service],requestedLanguages:[...BASE_LANGUAGES]};
 let calls=0;const r=await refreshCatalogLanguages(payload,[...BASE_LANGUAGES,'ja'],{api:async(_,params)=>{calls++;assert.equal(params.ids,'Q102');assert.equal(params.languages,'ja');return {entities:{Q102:{id:'Q102',labels:{ja:{value:'公衆トイレ'}}}}};}});
 assert.equal(calls,1);assert.equal(r.serviceCandidates[0].labelByLanguage.ja,'公衆トイレ');assert.equal(r.serviceCandidates[0].labelByLanguage.en,'Q102');assert.equal(r.serviceCandidates[0].publicationAuthorized,false);
});

test('historical mobility backfill reuses existing data without reclassifying or touching review authority',async()=>{
 const {candidate,enrichResearchPayload,backfillMobilityPayload}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const current=enrichResearchPayload({status:'review',method:'wikidata',cityQid:'Q90',countryQid:'Q142',candidates:[candidate(mobilityFixture('Q101','Q33506')),candidate(mobilityFixture('Q102','Q813966'))]},{countryQid:'Q142'});
 const old=structuredClone(current);delete old.mobilitySummary;delete old.serviceCandidates;for(const x of old.candidates)delete x.cardDraft.mobilityEvidence;
 old.candidates[0].cardDraft.minutes=[42,57];old.candidates[0].cardDraft.photo={source:'existing'};
 const original=JSON.stringify(old);
 const r=backfillMobilityPayload(old,{observedAt:'2026-12-26T11:00:00Z'});
 assert.equal(JSON.stringify(old),original);assert.equal(r.mobilitySummary.mode,'historical_stored_evidence');assert.equal(r.mobilitySummary.serviceDiscoveryState,'targeted_discovery_pending');
 assert.equal(r.mobilitySummary.coordinateCandidates,2);assert.equal(r.mobilitySummary.serviceCandidates,1);
 assert.deepEqual(r.candidates[0].cardDraft.minutes,[42,57]);assert.deepEqual(r.candidates[0].cardDraft.photo,{source:'existing'});
 for(const [i,x] of r.candidates.entries()){const copy=structuredClone(x);delete copy.cardDraft.mobilityEvidence;assert.deepEqual(copy,old.candidates[i]);}
 assert.equal(backfillMobilityPayload(r),null);assert.equal(backfillMobilityPayload({...old,status:'published'}),null);assert.equal(backfillMobilityPayload({...old,approvedAt:'2026-12-26'}),null);
});
test('historical backfill refuses conflicting country, missing city identity and reviewed card mutations',async()=>{
 const {candidate,enrichResearchPayload,backfillMobilityPayload}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const curr=enrichResearchPayload({status:'review',method:'wikidata',cityQid:'Q90',countryQid:'Q142',candidates:[candidate(mobilityFixture('Q101','Q33506')),candidate(mobilityFixture('Q102','Q813966')),candidate(mobilityFixture('Q103','Q33506'))]},{countryQid:'Q142'});
 delete curr.mobilitySummary;delete curr.serviceCandidates;for(const x of curr.candidates)delete x.cardDraft.mobilityEvidence;
 curr.candidates[0].cardDraft.sourceEvidence.countryQids=['Q30'];
 delete curr.candidates[1].cardDraft.sourceEvidence.cityQid;delete curr.candidates[1].cardDraft.planningDraft.identity.cityQid;
 curr.candidates[2].cardDraft.reviewedAt='2026-12-26';
 const r=backfillMobilityPayload(curr);
 assert.equal(r.candidates[0].cardDraft.mobilityEvidence.locationState,'country_conflict');assert.equal(r.candidates[0].cardDraft.mobilityEvidence.coordinateReference,null);
 assert.equal(r.candidates[1].cardDraft.mobilityEvidence.locationState,'unverified');assert.equal(r.candidates[1].cardDraft.mobilityEvidence.coordinateReference,null);
 assert.deepEqual(r.candidates[2],curr.candidates[2]);assert.equal(r.mobilitySummary.unassessed,1);
});
test('bounded historical batch respects compare-and-swap result and never writes published rows',async()=>{
 const {runMobilityBackfill}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const row=(id,status='review')=>({id,status,updated_at:'2026-12-26T11:00:00Z',payload:{status,candidates:[]}});
 let calls=0;
 const r=await runMobilityBackfill({list:async limit=>{assert.equal(limit,4);return [row('FR-paris'),row('ES-madrid'),row('IS-reykjavik','published'),row('US-new-york')];},save:async(row,p)=>{calls++;assert.equal(p.mobilitySummary.publicationAuthorized,false);if(row.id==='US-new-york')throw Error('db failure');return row.id==='FR-paris';}});
 assert.equal(calls,3);assert.deepEqual(r,{status:'processed',selected:4,enriched:1,reviewChanged:1,skipped:1,errors:1});
 assert.deepEqual(await runMobilityBackfill({list:()=>{throw Error('must not run');},save:()=>true,limit:5}),{status:'invalid_configuration'});
});

test('draft photo identity must be unique, source-backed and still in review',async()=>{
 const {draftPhotoIdentity}=await import('../supabase/functions/smart-catalog-worker/photo-identity.mjs');
 const {candidate,enrichResearchPayload,researchDraftPhoto}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 const payload=enrichResearchPayload({status:'review',method:'wikidata',cityQid:'Q90',countryQid:'Q142',candidates:[candidate(mobilityFixture('Q101','Q33506'))]},{countryQid:'Q142'});
 const job={city_id:'FR-paris',item_id:'q101',country_code:'FR',city_name:'Paris',subject:payload.candidates[0].labels.en};
 assert.equal(draftPhotoIdentity(job,payload)?.qid,'Q101');
 for(const bad of [{...payload,status:'published'},{...payload,candidates:[...payload.candidates,...payload.candidates]},{...payload,approvedAt:'2026-12-26'}]){
  assert.equal(draftPhotoIdentity(job,bad),null);
  const out=await researchDraftPhoto(job,bad,{api:async()=>{throw Error('must not fetch')}});
  assert.equal(out.reason,'invalid_draft_identity');
 }
 const calls=[];const out=await researchDraftPhoto(job,payload,{api:async(url,params)=>{calls.push(params);return params.action==='wbgetentities'?{entities:{Q101:{id:'Q101',claims:{P17:[{mainsnak:{datavalue:{value:{id:'Q142'}}}}]}}}}:{};}});
 assert.equal(out.status,'unavailable');assert.equal(calls.length,2);assert.match(calls[1].gsrsearch,/haswbstatement:P180=Q101/);assert.equal(out.publicationAuthorized,false);
 const wrong=await researchDraftPhoto(job,payload,{api:async(url,params)=>{assert.equal(params.action,'wbgetentities');return {entities:{Q101:{id:'Q101',claims:{P17:[{mainsnak:{datavalue:{value:{id:'Q30'}}}}]}}}};}});
 assert.equal(wrong.reason,'country_unverified');
});

test('legacy absent language ledger researches active registry rather than assuming it is complete',async()=>{
 const {BASE_LANGUAGES,requestedCatalogLanguages,catalogLanguages,refreshCatalogLanguages}=await import('../supabase/functions/smart-catalog-worker/research.mjs');
 assert.deepEqual(requestedCatalogLanguages(undefined),[]);
 assert.deepEqual(requestedCatalogLanguages(null),[]);
 assert.deepEqual(requestedCatalogLanguages([]),[]);
 assert.throws(()=>catalogLanguages([]));
 assert.deepEqual(requestedCatalogLanguages(BASE_LANGUAGES),BASE_LANGUAGES);
 const c=candidate({id:'Q123',labels:{en:{value:'Fixture museum'}},descriptions:{en:{value:'Existing fixture text'}}});
 c.cardDraft.hours='manual';c.cardDraft.photo={id:'existing'};c.cardDraft.quality={missingLanguages:[],fallbackLanguages:[],planningGaps:[],hardBlockers:[],stage:'editorial_review'};
 const registry=[...BASE_LANGUAGES,'ja'];
 let calls=0;
 const source=async(_,params)=>{calls++;assert.equal(params.ids,'Q123');assert.equal(params.languages,registry.join('|'));return {entities:{Q123:{id:'Q123',labels:{es:{value:'Museo de prueba'}},descriptions:{es:{value:'Descripción de prueba'}}}}};};
 const r=await refreshCatalogLanguages({status:'review',candidates:[c]},registry,{api:source});
 assert.deepEqual(r.requestedLanguages,registry);assert.equal(calls,1);
 assert.equal(r.candidates[0].cardDraft.description.es,'Descripción de prueba');
 assert.equal(r.candidates[0].cardDraft.description.en,'Existing fixture text');
 assert.equal(r.candidates[0].cardDraft.hours,'manual');assert.equal(r.candidates[0].cardDraft.photo.id,'existing');
 assert.equal(r.candidates[0].cardDraft.quality.readyForPublication,false);
 await refreshCatalogLanguages(r,registry,{api:async()=>{throw Error('unexpected redundant call');}});
 const pending=await refreshCatalogLanguages({status:'review',candidates:[c]},registry,{api:async()=>({entities:{}})});
 assert.deepEqual(pending.requestedLanguages,[]);assert.equal(pending.languageRefreshResult.pending,1);
 const resumed=await refreshCatalogLanguages(pending,registry,{api:source});
 assert.deepEqual(resumed.requestedLanguages,registry);assert.equal(calls,2);
});
