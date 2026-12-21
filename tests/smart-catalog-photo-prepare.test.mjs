import test from 'node:test';
import assert from 'node:assert/strict';
import {approvedInput,downloadJpeg,jpegDimensions,webpMetadata} from '../supabase/functions/smart-catalog-photo-prepare/policy.mjs';
import {execFileSync} from 'node:child_process';
const row={status:'ready',subject:'Place',evidence:{status:'ready',photo:{url:'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Place.jpg/960px-Place.jpg',source:'https://commons.wikimedia.org/wiki/File:Place.jpg',license:'CC BY-SA 4.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/',author:'Author',title:'Place.jpg',subject:'Place',checkedOn:'2026-12-20'}}};
const image=(format,width,height)=>new Uint8Array(execFileSync('python',['-c',`from PIL import Image; import sys; Image.new("RGB",(${width},${height}),(120,150,170)).save(sys.stdout.buffer,format="${format}")`]));
test('only approved, matching Commons thumbnail and license accepted',()=>{
 assert.equal(approvedInput(row).author,'Author');
 for(const patch of [{url:'https://example.com/Place.jpg'},{url:'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Other.jpg/960px-Other.jpg'},{licenseUrl:'https://creativecommons.org/licenses/by/4.0/'},{subject:'Other'},{author:'<a>Author</a>'}]){
  const bad=structuredClone(row);Object.assign(bad.evidence.photo,patch);assert.throws(()=>approvedInput(bad));
 }
 assert.throws(()=>approvedInput({...row,status:'quality_review'}));
});
test('bounded JPEG and real WebP validation',()=>{
 const jpeg=image('JPEG',960,640);assert.deepEqual(jpegDimensions(jpeg),{width:960,height:640});
 assert.throws(()=>jpegDimensions(image('JPEG',1600,800)));
 const out=image('WEBP',480,320);const meta=webpMetadata(out);assert.equal(meta.width,480);assert.equal(meta.height,320);assert.equal(meta.format,'webp');
 assert.throws(()=>webpMetadata(image('WEBP',481,320)));assert.throws(()=>webpMetadata(jpeg));
 const broken=out.slice();broken[4]^=1;assert.throws(()=>webpMetadata(broken));
});
test('download rejects redirects, type mismatches and over-budget payloads',async()=>{
 const jpeg=image('JPEG',960,640);
 const result=await downloadJpeg(row.evidence.photo.url,async(_url,opts)=>{assert.equal(opts.redirect,'error');return new Response(jpeg,{headers:{'Content-Type':'image/jpeg'}})});
 assert.deepEqual(result,jpeg);
 await assert.rejects(downloadJpeg(row.evidence.photo.url,async()=>new Response(jpeg,{headers:{'Content-Type':'text/html'}})));
 await assert.rejects(downloadJpeg(row.evidence.photo.url,async()=>new Response(new Uint8Array(1000001),{headers:{'Content-Type':'image/jpeg'}})));
});

test('private storage pilot cannot target production, unapproved entity or a different binary',async()=>{
 const {persistPilot}=await import('../supabase/functions/smart-catalog-photo-prepare/storage.mjs');
 const base={projectUrl:'https://gpfoqnnznncqisunmrlc.supabase.co',key:'test-only',bytes:image('WEBP',480,320),photo:approvedInput(row),cityId:'ES-barcelona',itemId:'boqueria'};
 const never=()=>assert.fail('no external request permitted for rejected input');
 await assert.rejects(persistPilot({...base,projectUrl:'https://not-qa.supabase.co'},never),/storage_pilot_guard/);
 await assert.rejects(persistPilot({...base,itemId:'other'},never),/storage_pilot_guard/);
 await assert.rejects(persistPilot(base,never),/storage_pilot_hash_mismatch/);
});
