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
