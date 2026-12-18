import test from 'node:test';
import assert from 'node:assert/strict';
import {assessmentInput,validateAssessment,summarizeAssessment,ASSESSMENT_KEYS} from '../api/_lib/astra-assessment.mjs';
const all=rating=>({...Object.fromEntries(ASSESSMENT_KEYS.map(k=>[k,{rating,reason:'Evidencia aportada por el administrador.'}])),next_step:'Revisar fuentes.'});
test('weighted score and coverage',()=>{
 assert.equal(summarizeAssessment(all(3)).observed,100);
 assert.equal(summarizeAssessment(all(0)).observed,0);
 const partial=all(null);partial.travel_fit.rating=3;partial.content_quality.rating=2;
 const result=summarizeAssessment(partial);
 assert.equal(result.coverage,40);assert.equal(result.observed,88);assert.equal(result.comparable,false);assert.equal(result.recommendation,'research');
});
test('missing data is not zero or high confidence',()=>{
 const unknown=summarizeAssessment(all(null));assert.equal(unknown.observed,null);assert.equal(unknown.coverage,0);
 const noAudience=all(3);noAudience.audience_quality.rating=null;assert.equal(summarizeAssessment(noAudience).comparable,false);
});
test('schema rejects invalid values and missing reasons',()=>{
 for(const rating of [4,-1,'3',undefined])assert.equal(validateAssessment(all(rating)),null);
 const malformed=all(2);malformed.market_fit.reason='';assert.equal(validateAssessment(malformed),null);
});
test('source confirmation and six-language market validation required',()=>{
 const input={market:'CR',locale:'es',evidence:'El blog describe viajes por cuenta propia.',sources:['https://example.com/guia#section'],sources_confirmed:true};
 assert.deepEqual(assessmentInput(input).sources,['https://example.com/guia']);
 for(const patch of [{market:'NI'},{locale:'other'},{sources:[]},{sources_confirmed:false},{sources:['http://example.com']},{sources:['https://127.0.0.1']},{sources:['https://test.internal/']}])assert.throws(()=>assessmentInput({...input,...patch}));
});
