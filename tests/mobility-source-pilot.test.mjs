import test from 'node:test';import assert from 'node:assert/strict';import {BINDINGS,robotsUrl,allowedUrl,reviewedRobots,eligibleHistory,extractOfficial,routeMentionPlan} from '../supabase/functions/mobility-source-pilot/pilot.mjs';
const g=BINDINGS.find(x=>x.stopId==='gunnuhver'),b=BINDINGS.find(x=>x.stopId==='blue-lagoon'),at='2026-12-27T10:00:00Z';
const ld=x=>'<script type="application/ld+json">'+JSON.stringify(x)+'</script>';
test('exact URL registry and conservative robots rules',()=>{assert.equal(allowedUrl(g.url),true);assert.equal(allowedUrl(robotsUrl(g)),true);assert.equal(allowedUrl(g.url+'?x=1'),false);assert.equal(allowedUrl('https://localhost/'),false);assert.equal(reviewedRobots('User-agent: *\nDisallow: /en/place',new URL(g.url).pathname).allowed,false);assert.equal(reviewedRobots('User-agent: *\nDisallow: \nCrawl-delay: 2',new URL(g.url).pathname).delayMs,2000);assert.equal(reviewedRobots('User-agent: other\nDisallow: /',new URL(g.url).pathname).allowed,false);});
test('exact identity and geocoordinates remain candidate only; never entrance or date verification',()=>{const p={'@type':'TouristAttraction',name:'Gunnuhver',geo:{latitude:63.8,longitude:-22.6},openingHoursSpecification:[{dayOfWeek:'https://schema.org/Monday',opens:'09:00',closes:'17:00'}]};const e=extractOfficial(ld(p),g,at);assert.equal(e.state,'candidate');assert.equal(e.fields.placeCoordinatesCandidate.notEntrance,true);assert.equal(e.publicationAuthorized,false);assert.equal(e.liveAccessConfirmed,false);assert.equal(e.fields.weeklyHoursCandidate[0].days[0],'Monday');assert.equal(extractOfficial(ld({...p,name:'Another Site'}),g,at).state,'needs_review');assert.equal(extractOfficial(ld([p,p]),g,at).state,'needs_review');assert.equal(extractOfficial(ld(p),{...g},at).state,'needs_review');});
test('Blue Lagoon extraction only from the exact named section; season and exceptions need year review',()=>{const html='<h2>Blue Lagoon opening hours</h2><p>June 1-June 14, 08:00-22:00 June 15-August 20, 07:00–23:00 August 21-December 31, 08:00–22:00 January 1-May 31, 08:00–20:00 Christmas Eve, 08:00–16:00 New Years Eve, 08:00–18:00</p><h2>Other</h2>';const e=extractOfficial(html,b,at);assert.equal(e.fields.seasonalHoursCandidate.seasonal.length,4);assert.equal(e.fields.seasonalHoursCandidate.exceptions.length,2);assert.equal(e.fields.seasonalHoursCandidate.yearUnspecified,true);assert.equal(extractOfficial(html.replace('Blue Lagoon opening hours','Cafe opening hours'),b,at).state,'needs_review');assert.equal(extractOfficial(html.replace('08:00–16:00','08:00–invalid'),b,at).state,'needs_review');});
test('history limits duplicate daily requests, fresh candidate, and three misses',()=>{const now=Date.parse(at);assert.equal(eligibleHistory([],at.slice(0,10),now),true);assert.equal(eligibleHistory([{observed_day:at.slice(0,10),state:'running'}],at.slice(0,10),now),false);assert.equal(eligibleHistory([{observed_day:'2026-12-26',state:'candidate',valid_until:'2026-12-29T00:00:00Z'}],at.slice(0,10),now),false);assert.equal(eligibleHistory(['retry','needs_review','running'].map((state,i)=>({state,observed_day:'2026-12-2'+(6-i)})),at.slice(0,10),now),false);});

const route=BINDINGS.find(x=>x.stopId==='@circuit');
const visibleG='<h1>Gunnuhver</h1><p>N63&deg; 49&prime; 11.500&quot; W22&deg; 41&prime; 14.623&quot;</p><a>Get directions</a><h3>Other places</h3>';
test('official DMS visible coordinate is candidate only and bounded to exact identity and template',()=>{
 const e=extractOfficial(visibleG,g,at),c=e.fields.placeCoordinatesCandidate;
 assert.equal(e.state,'candidate');assert.equal(c.notEntrance,true);assert.equal(c.sourceFormat,'official_visible_dms');
 assert.ok(Math.abs(c.latitude-(63+49/60+11.5/3600))<1e-10);
 assert.ok(Math.abs(c.longitude-(-22-41/60-14.623/3600))<1e-10);
 assert.equal(e.liveAccessConfirmed,false);assert.equal(e.publicationAuthorized,false);
 assert.equal(extractOfficial(visibleG.replace('Gunnuhver','Other site'),g,at).state,'needs_review');
 assert.equal(extractOfficial(visibleG.replace('49&prime;','69&prime;'),g,at).state,'needs_review');
 assert.equal(extractOfficial(visibleG.replace('Get directions','Other'),g,at).state,'needs_review');
 assert.equal(extractOfficial(visibleG.replace('</p>',' N63° 12′ 15″ W22° 01′ 03″</p>'),g,at).state,'needs_review');
});
test('conflicting coordinates abstain rather than choosing a source',()=>{
 const e=extractOfficial(visibleG+ld({'@type':'TouristAttraction',name:'Gunnuhver',geo:{latitude:64.2,longitude:-22.4}}),g,at);
 assert.equal(e.state,'needs_review');assert.equal(e.reason,'coordinate_source_conflict');assert.equal(e.fields.coordinateConflict,true);assert.ok(!e.fields.placeCoordinatesCandidate);
});
const article='<h1>A day in Reykjanes</h1><p><a href="/en/place/not-in-section">Outside</a></p><h2>Our suggested itinerary</h2><p><a href="/en/place/brimketill">Brimketill</a></p><p><a href="/en/place/gunnuhver">Gunnuhver</a> <a href="/en/place/gunnuhver">Duplicate</a></p><p><a href="/en/moya/toy/index/place/reykjanes-lighthouse">Reykjanes Lighthouse</a></p><a href="https://external.example/en/place/other">External</a><p><strong>Tips for spending a day in Reykjanes</strong></p><a href="/en/place/not-in-section">Outside</a>';
test('official article links are bounded and deduplicated and never declared a navigable circuit',()=>{
 const e=extractOfficial(article,route,at),r=e.fields.routeDefinitionCandidate;
 assert.equal(e.state,'candidate');assert.deepEqual(r.sourceMentions.map(x=>x.label),['Brimketill','Gunnuhver','Reykjanes Lighthouse']);
 assert.equal(r.sourcePublishedDate,'2024-04-03');assert.equal(r.orderState,'article_order_not_routing_order');
 assert.equal(r.completeness,'partial_mentions_only');assert.equal(r.automaticPlacementAllowed,false);assert.equal(r.publicationAuthorized,false);
 assert.equal(r.loopFeasibility,'unknown');assert.equal(r.serviceDiscovery,'pending');
 assert.equal(extractOfficial(article.replace('Our suggested itinerary','Other'),route,at).state,'needs_review');
 assert.equal(extractOfficial(article.replace('A day in Reykjanes','Unrelated'),route,at).state,'needs_review');
 assert.equal(extractOfficial(article.replace('href="/en/place/gunnuhver"','data-href="/en/place/gunnuhver"').replace('href="/en/place/gunnuhver">Duplicate','data-href="/en/place/gunnuhver">Duplicate'),route,at).state,'needs_review');
});

const mention=(label,uri,articlePosition)=>({label,sourceUrl:uri,articlePosition,identityReview:'pending'});
const o={city_id:'IS-reykjavik',excursion_id:'reykjanes',stop_id:'@circuit',source_url:route.url,state:'candidate',valid_until:'2027-01-03T00:00:00Z',observed_day:'2026-12-27',evidence:{fields:{routeDefinitionCandidate:{kind:'official_article_mentions',publicationAuthorized:false,automaticPlacementAllowed:false,orderState:'article_order_not_routing_order',sourceMentions:[
 mention('Gunnuhver Hot Springs','https://www.visitreykjanes.is/en/place/gunnuhver',1),
 mention('Stampar','https://www.visitreykjanes.is/en/place/stampar',2),
 mention('Garður','https://www.visitreykjanes.is/en/destinations/munincipalities/gardur',3),
 mention('Graenesvatn','https://www.visitreykjanes.is/en/place/graenavatn',4),
 mention('Eldborg by Geitahlíð','https://www.visitreykjanes.is/en/place/stora-eldborg-next-to-geitahlid',5),
 mention('external','https://example.org/en/place/stampar',6),
 mention('query','https://www.visitreykjanes.is/en/place/test?x=1',7),
 mention('duplicates','https://www.visitreykjanes.is/en/place/stampar',8)
]}}}};
test('derive known, new and area candidates from only active scoped route evidence; no arbitrary fetch URL',()=>{
 const plan=routeMentionPlan(o,Date.parse(at));assert.deepEqual(plan.map(x=>x.state),['existing_stop_hint','pending_place_research','area_or_unclassified_review','pending_place_research','pending_place_research']);
 assert.equal(plan[0].stopId,'gunnuhver');assert.equal(plan[1].stopId,'mention-stampar');
 const b=plan[3].binding;assert.equal(b.name,'Grænavatn');assert.equal(allowedUrl(b.url,b),true);assert.equal(allowedUrl(b.url,{...b}),false);assert.equal(allowedUrl(b.url),false);
 assert.equal(allowedUrl('https://www.visitreykjanes.is/en/place/other',b),false);
 const e=extractOfficial('<h1>Grænavatn</h1><p>N63° 53′ 4.891″ W22° 3′ 16.158″</p><a>Get directions</a>',b,at);
 assert.equal(e.state,'candidate');assert.equal(e.fields.placeCoordinatesCandidate.notEntrance,true);assert.equal(e.discovery.canonicalStopAuthorized,false);assert.equal(e.discovery.parentSource,route.url);
 assert.equal(extractOfficial('<h1>Other</h1>',b,at).state,'needs_review');
});
test('stale, wrong-scope, altered or noncandidate route observations abstain',()=>{
 assert.deepEqual(routeMentionPlan(o,Date.parse('2027-01-04')),[]);
 assert.deepEqual(routeMentionPlan({...o,city_id:'IS-other'},Date.parse(at)),[]);
 assert.deepEqual(routeMentionPlan({...o,state:'needs_review'},Date.parse(at)),[]);
 assert.deepEqual(routeMentionPlan({...o,source_url:'https://example.com'},Date.parse(at)),[]);
 const corrupt=structuredClone(o);corrupt.evidence.fields.routeDefinitionCandidate.publicationAuthorized=true;
 assert.deepEqual(routeMentionPlan(corrupt,Date.parse(at)),[]);
});

const services=BINDINGS.find(x=>x.kind==='route_service');
const serviceHtml='<h1>Seltún</h1><p>Bílastæði við Seltún er búið að útbúa nýtt þjónustu- og salernishús</p><a>Leiðarlýsing</a>';
test('native-language source produces partial service evidence only',()=>{
 const e=extractOfficial(serviceHtml,services,at),s=e.fields.routeServiceEvidenceCandidate;
 assert.equal(e.state,'candidate');assert.deepEqual(s.candidates.map(c=>c.capability),['parking','restrooms']);assert.equal(s.coverage,'partial');assert.ok(s.missingCapabilities.includes('fuel'));
 assert.ok(s.candidates.every(c=>c.relatedStopId==='seltun'&&c.availability==='unknown'&&c.coordinates===null&&c.detourMinutes===null&&!c.automaticPlacementAllowed));assert.equal(s.publicationAuthorized,false);
});
test('service parser rejects wrong identity, missing direction, contradictory or hidden statements and copied binding',()=>{
 for(const html of [serviceHtml.replace('Seltún</h1>','Other</h1>'),serviceHtml.replace('Leiðarlýsing','Other'),serviceHtml.replace('salernishús','salernishús lokað'),serviceHtml.replace('<p>','<script>').replace('</p>','</script>'),serviceHtml.replace('<p>','<h2>Other</h2><p>')])assert.equal(extractOfficial(html,services,at).state,'needs_review');
 assert.equal(extractOfficial(serviceHtml,{...services},at).state,'needs_review');
});
test('ordinary English place observation adds parking only and does not invent toilets',()=>{
 const b=BINDINGS.find(x=>x.stopId==='seltun'),html='<h1>Seltún</h1><p>Location: Road 42, parking, near Kleifarvatn.</p><a>Get directions</a>';
 const s=extractOfficial(html,b,at).fields.routeServiceEvidenceCandidate;
 assert.deepEqual(s.candidates.map(c=>c.capability),['parking']);assert.ok(s.missingCapabilities.includes('restrooms'));
});
test('native service binding does not replace existing official Seltún stop identity',()=>{
 const copy=structuredClone(o);copy.evidence.fields.routeDefinitionCandidate.sourceMentions=[mention('Seltún','https://www.visitreykjanes.is/en/place/seltun',1)];
 assert.equal(routeMentionPlan(copy,Date.parse(at))[0].stopId,'seltun');
});
