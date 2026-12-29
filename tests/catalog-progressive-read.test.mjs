import test from 'node:test';
import assert from 'node:assert/strict';
import {readProgressiveCatalogCards} from '../api/_lib/catalog-progressive-read.mjs';
const args={baseUrl:'https://example.test',headers:{apikey:'server-only'},cityId:'IT-rome'};
test('reads the scoped service projection, not raw candidates',async()=>{
 const good={id:'Q42',status:'provisional',source:'https://www.wikidata.org/wiki/Q42'};
 const result=await readProgressiveCatalogCards({...args,fetchImpl:async(url,options)=>{
  const parsed=new URL(url);
  assert.equal(parsed.pathname,'/rest/v1/smart_catalog_progressive_cards_v1');
  assert.equal(parsed.searchParams.get('city_id'),'eq.IT-rome');
  assert.equal(parsed.searchParams.get('select'),'card,source_updated_at');
  assert.equal(parsed.searchParams.get('limit'),'30');
  assert.equal(options.headers.apikey,'server-only');
  return {ok:true,json:async()=>[{card:good},{card:{...good,status:'published'}},{card:{...good,source:'https://invalid.test'}}]};
 }});
 assert.deepEqual(result,[good]);
});
test('fails closed on unavailable or malformed projection',async()=>{
 await assert.rejects(readProgressiveCatalogCards({...args,fetchImpl:async()=>({ok:false})}));
 await assert.rejects(readProgressiveCatalogCards({...args,fetchImpl:async()=>({ok:true,json:async()=>({})})}));
});


test('source point is visible only with exact snapshot, identity and coordinate agreement',async()=>{
 const id='Q42',source='https://www.wikidata.org/wiki/Q42',card={id,source,status:'provisional'};
 const point={lat:41.9,lon:12.5},stamp='2026-12-29T03:00:00+00:00';
 const c={qid:id,source,cardDraft:{coordinates:point,planningDraft:{identity:{qid:id,source,namespace:'wikidata',cityQid:'Q1',countryQid:'Q2',locationStatus:'source_supported'}},mobilityEvidence:{version:1,identity:id,source,locationState:'source_supported',coordinateReference:point,coordinateReview:'source_candidate',routingAnchorReview:'pending',automaticPlacementAllowed:false,publicationAuthorized:false}}};
 const cityPayload={cityQid:'Q1',countryQid:'Q2',candidates:[c]};
 const read=(payload=cityPayload,at=stamp)=>readProgressiveCatalogCards({...args,cityPayload:payload,sourceUpdatedAt:at,fetchImpl:async()=>({ok:true,json:async()=>[{card,source_updated_at:stamp}]})});
 const [good]=await read();assert.deepEqual(good.coordinateReference,point);assert.equal(good.fieldStates.coordinate,'source_candidate');assert.equal(good.automaticPlacementAllowed,undefined);
 assert.equal((await read(cityPayload,'older'))[0].coordinateReference,undefined);
 for(const change of [x=>x.cardDraft.mobilityEvidence.identity='Q99',x=>x.cardDraft.mobilityEvidence.routingAnchorReview='verified',x=>x.cardDraft.mobilityEvidence.coordinateReference={lat:0,lon:0},x=>x.cardDraft.coordinates={lat:43,lon:12}]){
  const bad=structuredClone(c);change(bad);assert.equal((await read({...cityPayload,candidates:[bad]}))[0].coordinateReference,undefined);
 }
 const conflict=structuredClone(c);conflict.cardDraft.coordinates=conflict.cardDraft.mobilityEvidence.coordinateReference={lat:41.8,lon:12.5};
 assert.equal((await read({...cityPayload,candidates:[c,conflict]}))[0].coordinateReference,undefined);
});
