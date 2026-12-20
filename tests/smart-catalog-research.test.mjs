import test from 'node:test';
import assert from 'node:assert/strict';
import {cityQuery,attractionsQuery,candidate,research,photoEvidence} from '../scripts/smart-catalog-research.mjs';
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
