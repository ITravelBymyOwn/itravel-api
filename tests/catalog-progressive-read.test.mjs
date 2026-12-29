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
  assert.equal(parsed.searchParams.get('select'),'card');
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
