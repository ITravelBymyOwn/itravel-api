import {test} from 'node:test';
import assert from 'node:assert/strict';
import {structuredProfile} from './structured-profile.mjs';
const lang=['es','en','de','fr','pt','it'];
const now='2026-12-24T12:00:00Z';
const identity={qid:'Q1',cityQid:'Q2',countryQid:'Q3'};
const time=(year,precision=9)=>({time:'+'+year+'-00-00T00:00:00Z',precision,before:0,after:0,calendarmodel:'http://www.wikidata.org/entity/Q1985786'});
const statement=(value,rank='normal',qualifiers={})=>({id:'Q1$abc',rank,qualifiers,mainsnak:{snaktype:'value',datavalue:{value}}});
const label=v=>Object.fromEntries(lang.map(l=>[l,{value:v+'-'+l}]));
const sample=()=>({identity,languages:lang,now,entities:{Q1:{id:'Q1',lastrevid:101,labels:label('Site'),claims:{P17:[statement({id:'Q3'})],P131:[statement({id:'Q2'})],P31:[statement({id:'Q16970'}),statement({id:'Q114768'})],P149:[statement({id:'Q176483'})],P571:[statement(time(1337))]}},Q2:{id:'Q2',lastrevid:102,labels:label('City')},Q3:{id:'Q3',lastrevid:103,labels:label('Country')}}});
test('one profile uses shared facts; all six localized candidates distinct, not approved',()=>{let r=structuredProfile(sample());assert.equal(r.state,'candidate');assert.equal(r.publication_authorized,false);assert.equal(Object.keys(r.facts).length,5);assert.deepEqual(Object.keys(r.candidates),lang);for(let c of Object.values(r.candidates)){assert.equal(c.validated,false);assert.match(c.description,/1337/);assert.equal(c.license,'CC0-1.0');assert.doesNotMatch(c.description,/granary|granero/)}});
test('new registry language stays pending without fallback or new card',()=>{let s=sample();s.languages=[...lang,'ja'];const r=structuredProfile(s);assert.equal(r.candidates.ja.reason,'lexicon_missing');assert.equal(r.source_qid,'Q1')});
test('wrong qid country blocked',()=>{let s=sample();s.entities.Q1.claims.P17=[statement({id:'Q4'})];assert.equal(structuredProfile(s).reason,'country_or_city_mismatch')});
test('wrong administrative city blocked',()=>{let s=sample();s.entities.Q1.claims.P131=[statement({id:'Q5'})];assert.equal(structuredProfile(s).reason,'country_or_city_mismatch')});
test('conflicting style blocks description',()=>{let s=sample();s.entities.Q1.claims.P149.push(statement({id:'Q999'}));assert.equal(structuredProfile(s).candidates.es.state,'pending')});
test('conflicting dates never infer',()=>{let s=sample();s.entities.Q1.claims.P571.push(statement(time(1338)));assert.equal(structuredProfile(s).candidates.es.state,'pending')});
test('century precision not year',()=>{let s=sample();s.entities.Q1.claims.P571=[statement(time(1300,7))];assert.equal(structuredProfile(s).candidates.en.state,'pending')});
test('deprecated statements ignored',()=>{let s=sample();s.entities.Q1.claims.P571.push(statement(time(1400),'deprecated'));assert.equal(structuredProfile(s).candidates.es.state,'structured_template_candidate')});
test('type with end qualifier is not current',()=>{let s=sample();s.entities.Q1.claims.P31=[statement({id:'Q16970'},'normal',{P582:[{datavalue:{value:time(1400)}}]})];assert.equal(structuredProfile(s).candidates.es.state,'pending')});
test('type with start in future not used',()=>{let s=sample();s.entities.Q1.claims.P31=[statement({id:'Q16970'},'normal',{P580:[{datavalue:{value:time(2030)}}]})];assert.equal(structuredProfile(s).candidates.es.state,'pending')});
test('missing language does not masquerade as valid translation',()=>{let s=sample();delete s.entities.Q1.labels.pt;assert.equal(structuredProfile(s).candidates.pt.state,'pending')});
test('missing source revision blocks',()=>{let s=sample();delete s.entities.Q1.lastrevid;assert.equal(structuredProfile(s).reason,'identity_revision_missing')});
test('source statement/ref preserved; no copyrighted source prose',()=>{let s=sample();s.entities.Q1.claims.P149[0].references=[{hash:'a'}];const r=structuredProfile(s);assert.equal(r.facts.style.reference_count,1);assert.match(r.facts.style.source,/oldid=101/);assert.equal(r.facts.style.statement,'Q1$abc')});
test('unsafe label is not rendered',()=>{let s=sample();s.entities.Q2.labels.es={value:'<script>'};assert.equal(structuredProfile(s).candidates.es.state,'pending')});
test('duplicate languages rejected',()=>{let s=sample();s.languages=['es','es'];assert.equal(structuredProfile(s).reason,'invalid_identity_or_registry')});
test('preferred type supersedes normal type and unknown style is not allowed',()=>{let s=sample();s.entities.Q1.claims.P31.push(statement({id:'Q999'},'preferred'));assert.equal(structuredProfile(s).candidates.es.state,'pending')});
test('a future inception year is not rendered',()=>{let s=sample();s.entities.Q1.claims.P571=[statement(time(2099))];assert.equal(structuredProfile(s).candidates.es.state,'pending')});

const supportedTypes=['Q16970','Q2977','Q23413','Q16560'];
const supportedStyles=['Q176483','Q840829','Q46261','Q236122','Q54111'];
for(const type of supportedTypes)for(const style of supportedStyles){
 test('architecture matrix '+type+' / '+style+' across all six locales',()=>{
  let s=sample();s.entities.Q1.claims.P31=[statement({id:type})];s.entities.Q1.claims.P149=[statement({id:style})];
  const r=structuredProfile(s);assert.equal(r.state,'candidate');assert.equal(r.facts.type.value,type);assert.equal(r.facts.style.value,style);
  assert.equal(r.publication_authorized,false);assert.equal(Object.keys(r.candidates).length,6);
  for(const [l,c] of Object.entries(r.candidates)){assert.equal(c.validated,false);assert.equal(c.method,'structured-v1');assert.equal(c.renderer_version,'architecture-v2');assert.match(c.description,/1337/);assert.ok(c.description.includes('City-'+l));assert.equal(c.name,'Site-'+l);assert.equal(c.license,'CC0-1.0');assert.doesNotMatch(c.description,/undefined|null/);}
  assert.equal(new Set(Object.values(r.candidates).map(c=>c.description)).size,6);
 });
}
test('new templates use expected exact translated terms',()=>{let s=sample();s.entities.Q1.claims.P31=[statement({id:'Q2977'})];s.entities.Q1.claims.P149=[statement({id:'Q840829'})];const r=structuredProfile(s);assert.match(r.candidates.es.description,/Catedral.*arquitectura barroca/);assert.match(r.candidates.en.description,/Cathedral.*Baroque architecture/);assert.match(r.candidates.de.description,/Kathedrale.*Barockarchitektur/);assert.match(r.candidates.fr.description,/Cathédrale.*architecture baroque/);assert.match(r.candidates.pt.description,/Catedral.*arquitetura barroca/);assert.match(r.candidates.it.description,/Cattedrale.*architettura barocca/);});
test('unknown style cannot be silently assigned a known style',()=>{let s=sample();s.entities.Q1.claims.P149=[statement({id:'Q999'})];assert.equal(structuredProfile(s).candidates.es.state,'pending');});
test('two supported but incompatible types require review',()=>{let s=sample();s.entities.Q1.claims.P31=[statement({id:'Q23413'}),statement({id:'Q16560'})];assert.equal(structuredProfile(s).candidates.es.state,'pending');});
test('two supported styles require review rather than picking one',()=>{let s=sample();s.entities.Q1.claims.P149=[statement({id:'Q176483'}),statement({id:'Q840829'})];assert.equal(structuredProfile(s).candidates.es.state,'pending');});
test('pilot template remains exactly reproducible',()=>{const r=structuredProfile(sample());assert.equal(r.candidates.es.description,'Iglesia de arquitectura gótica en City-es, con fecha de origen registrada en 1337.');assert.equal(r.candidates.en.description,'A Gothic church in City-en, with a recorded date of origin of 1337.');});

test('unresolved type exposes actionable reason',()=>{let s=sample();s.entities.Q1.claims.P31=[statement({id:'Q999'})];const r=structuredProfile(s);assert.equal(r.reason,'type_unsupported_or_ambiguous');assert.equal(r.candidates.es.reason,r.reason);});
test('unresolved style exposes actionable reason',()=>{let s=sample();s.entities.Q1.claims.P149=[];const r=structuredProfile(s);assert.equal(r.reason,'style_unsupported_or_ambiguous');});
test('missing origin year exposes actionable reason',()=>{let s=sample();s.entities.Q1.claims.P571=[];const r=structuredProfile(s);assert.equal(r.reason,'origin_year_missing_or_ambiguous');});
test('missing exact locale label distinguishes entity from city',()=>{let s=sample();delete s.entities.Q1.labels.es;delete s.entities.Q2.labels.fr;const r=structuredProfile(s);assert.equal(r.candidates.es.reason,'exact_name_label_missing');assert.equal(r.candidates.fr.reason,'exact_city_label_missing');assert.equal(r.candidates.en.state,'structured_template_candidate');});
test('malformed second style statement prevents false uniqueness',()=>{let s=sample();s.entities.Q1.claims.P149.push({rank:'normal',id:'Q1$bad',mainsnak:{snaktype:'value'}});assert.equal(structuredProfile(s).candidates.es.reason,'style_unsupported_or_ambiguous');});
test('malformed type statement prevents type selection',()=>{let s=sample();s.entities.Q1.claims.P31.push({rank:'normal',id:'Q1$bad',mainsnak:{snaktype:'value'}});assert.equal(structuredProfile(s).candidates.es.reason,'type_unsupported_or_ambiguous');});

const generalTypes=['Q33506','Q207694','Q22698','Q167346','Q43501','Q839954','Q40080','Q34038'];
for(const type of generalTypes)test('general type '+type+' works without style or date across six locales',()=>{
 const s=sample();s.entities.Q1.claims.P31=[statement({id:type})];delete s.entities.Q1.claims.P149;delete s.entities.Q1.claims.P571;
 const r=structuredProfile(s);assert.equal(r.state,'candidate');assert.equal(r.facts.type.value,type);assert.equal(r.facts.style,undefined);assert.equal(r.facts.inception,undefined);assert.equal(r.publication_authorized,false);
 for(const [l,c] of Object.entries(r.candidates)){assert.equal(c.validated,false);assert.equal(c.renderer_version,'type-location-v1');assert.deepEqual(c.fact_keys,['type','city']);assert.ok(c.description.includes('City-'+l));assert.doesNotMatch(c.description,/1337|undefined|open|free/);}
});
test('museum can include supported exact origin year without needing style',()=>{let s=sample();s.entities.Q1.claims.P31=[statement({id:'Q33506'})];const r=structuredProfile(s);assert.equal(r.facts.style,undefined);assert.equal(r.facts.inception.value,1337);assert.deepEqual(r.candidates.en.fact_keys,['type','city','inception']);assert.match(r.candidates.en.description,/1337/);});
test('natural type never claims inception or architectural style even if claims supplied',()=>{let s=sample();s.entities.Q1.claims.P31=[statement({id:'Q34038'})];const r=structuredProfile(s);assert.equal(r.facts.inception,undefined);assert.equal(r.facts.style,undefined);assert.doesNotMatch(r.candidates.en.description,/1337|Gothic/);});
test('generic and specific museum pair prefers explicit art museum',()=>{let s=sample();s.entities.Q1.claims.P31=[statement({id:'Q33506'}),statement({id:'Q207694'})];const r=structuredProfile(s);assert.equal(r.facts.type.value,'Q207694');assert.match(r.candidates.en.description,/Art museum/);});
test('architecture and museum use retain existing architectural profile',()=>{let s=sample();s.entities.Q1.claims.P31=[statement({id:'Q16970'}),statement({id:'Q33506'})];const r=structuredProfile(s);assert.equal(r.facts.type.value,'Q16970');assert.equal(r.candidates.en.renderer_version,'architecture-v2');});
test('unrelated general types remain unresolved',()=>{let s=sample();s.entities.Q1.claims.P31=[statement({id:'Q40080'}),statement({id:'Q43501'})];assert.equal(structuredProfile(s).reason,'type_unsupported_or_ambiguous');});
test('general family still requires location and exact language',()=>{let s=sample();s.entities.Q1.claims.P31=[statement({id:'Q22698'})];delete s.entities.Q2.labels.fr;const r=structuredProfile(s);assert.equal(r.candidates.fr.reason,'exact_city_label_missing');assert.equal(r.candidates.es.state,'structured_template_candidate');assert.equal(r.publication_authorized,false);});
test('conflicting institution inception is omitted, never selected',()=>{let s=sample();s.entities.Q1.claims.P31=[statement({id:'Q33506'})];s.entities.Q1.claims.P571.push(statement(time(1400)));const r=structuredProfile(s);assert.equal(r.facts.inception,undefined);assert.doesNotMatch(r.candidates.en.description,/1337|1400/);});
