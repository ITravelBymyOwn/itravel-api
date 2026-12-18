import test from 'node:test';
import assert from 'node:assert/strict';
import {discoveryInput,discoveryFilters,parseDiscovery} from '../api/_lib/astra-discovery.mjs';
const response=(text,urls)=>({status:'completed',output:[{type:'web_search_call',status:'completed'},{type:'message',role:'assistant',content:[{type:'output_text',text,annotations:urls.map(url=>({type:'url_citation',url,title:'Fuente pública'}))}]}]});
test('search only accepts eligible marketplace, supported locale, channel and public brief',()=>{
 assert.deepEqual(discoveryInput({query:'  itinerarios a pie ',market:'ES',language:'es',channel:'blog',session_token:'private',note:'other'}),{purpose:'discovery_web',query:'itinerarios a pie',market:'ES',locale:'es',channel:'blog'});
 assert.throws(()=>discoveryInput({query:'abc',market:'KP',language:'es',channel:'blog'}));
 for(const query of ['foo@example.com','https://example.com','123456789'])assert.throws(()=>discoveryInput({query,market:'ES',language:'es',channel:'blog'}));
 assert.throws(()=>discoveryInput({query:'ruta',market:'ES',language:'other',channel:'blog'}));
});
test('filters platform-specific domains, independent web excludes social',()=>{
 assert.deepEqual(discoveryFilters('instagram'),{allowed_domains:['instagram.com']});
 assert.ok(discoveryFilters('blog').blocked_domains.includes('youtube.com'));
});
test('only cited candidates, source scheme and channel validated, no invented metrics fields',()=>{
 const r=parseDiscovery(response('Ruta Libre | Publica guías de viajes por libre | https://www.rutalibre.com/guias?utm_source=x\nOtro | Escribe guías de viajes por libre | https://fake-site.com\nVideo | Publica guías de viajes por libre | https://youtube.com/watch?v=abc\nPerfil | Publica rutas para viajeros por libre | https://instagram.com/rutalibre/', ['https://rutalibre.com/guias','https://youtube.com/watch?v=abc','https://www.instagram.com/rutalibre/']),'all');
 assert.equal(r.status,'ok');assert.equal(r.rows.length,2);assert.equal(r.rows[0].source_url,'https://rutalibre.com/guias');assert.equal(r.rows[1].channel,'instagram');assert.equal(r.rows[0].audience,undefined);
});
test('explicit platform prevents unrelated candidates; dedupe same blog domain',()=>{
 const r=response('A Blog | Tiene guías prácticas para viajeros | https://ablog.com/a\nA Blog | Tiene guías prácticas para viajeros | https://ablog.com/b\nB Perfil | Publica viajes independientes | https://tiktok.com/@b', ['https://ablog.com/a','https://ablog.com/b','https://www.tiktok.com/@b']);
 assert.equal(parseDiscovery(r,'all').rows.length,2);assert.equal(parseDiscovery(r,'blog').rows.length,1);assert.equal(parseDiscovery(r,'tiktok').rows[0].channel,'tiktok');
});
test('empty, private, unsafe, ambiguous links and personal data fail closed',()=>{
 const r=response('Credenciales | Publica rutas de varios países | https://user:pass@ablog.com/a\nLocal | Publica rutas para viajeros | https://127.0.0.1/a\nPersonal | Publica rutas y email foo@example.com | https://ablog.com/a\nAmbigua | Publica guías prácticas de rutas | https://ablog.com/a https://other.com/b',['https://user:pass@ablog.com/a','https://127.0.0.1/a','https://ablog.com/a','https://other.com/b']);
 assert.deepEqual(parseDiscovery(r,'all'),{status:'no_sources',rows:[]});
 assert.equal(parseDiscovery({status:'incomplete',output:[]},'all'),null);
 assert.equal(parseDiscovery({status:'completed',output:[]},'all'),null);
});
test('supports appended cited markdown URL, but not uncited links',()=>{
 const r=response('**Ruta** | Publica guías para viajar por libre | https://rutalibre.com/ ([fuente](https://rutalibre.com/))',['https://rutalibre.com/']);
 assert.equal(parseDiscovery(r,'all').rows.length,1);
});
