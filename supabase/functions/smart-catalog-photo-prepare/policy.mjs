// QA photographic preparation, no rights approval or publication here.
export const LIMITS=Object.freeze({maxDownload:1000000,maxInputSide:1200,maxOutputSide:480,minInputSide:330,targetBytes:40000,maxBytes:60000});
const LICENSES={'CC0 1.0':'/publicdomain/zero/1.0/','CC BY 4.0':'/licenses/by/4.0/','CC BY-SA 4.0':'/licenses/by-sa/4.0/','CC BY-SA 3.0':'/licenses/by-sa/3.0/'};
const text=(v,max=300)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[<>\u0000-\u001f]/.test(v);
export function approvedInput(row){
 const p=row?.evidence?.photo;
 if(row?.status!=='ready'||row.evidence?.status!=='ready'||!p||!text(row.subject)||p.subject!==row.subject||!text(p.author)||!text(p.title)||!/^\d{4}-\d{2}-\d{2}$/.test(p.checkedOn)||!LICENSES[p.license])throw Error('unapproved_photo');
 const url=new URL(p.url),source=new URL(p.source),license=new URL(p.licenseUrl);
 if([url,source,license].some(x=>x.protocol!=='https:'||x.username||x.password||x.port||x.hash)||!['upload.wikimedia.org','thumb.wikimedia.org'].includes(url.hostname)||!url.pathname.startsWith('/wikipedia/commons/thumb/')||!/(?:^|\/)\d{2,4}px-[^/]+$/i.test(url.pathname)||Number(url.pathname.match(/\/(\d{2,4})px-[^/]+$/)?.[1])>LIMITS.maxInputSide||source.hostname!=='commons.wikimedia.org'||!source.pathname.startsWith('/wiki/File:')||license.hostname!=='creativecommons.org'||license.pathname!==LICENSES[p.license])throw Error('untrusted_photo_source');
 const file=decodeURIComponent(source.pathname.slice('/wiki/File:'.length)).replaceAll('_',' ');
 const named=decodeURIComponent(url.pathname.split('/').at(-2)).replaceAll('_',' ');
 if(file!==named||file!==p.title)throw Error('photo_identity_mismatch');
 return {url:url.href,source:source.href,license:p.license,licenseUrl:license.href,author:p.author,title:p.title,subject:p.subject,checkedOn:p.checkedOn};
}
export async function downloadJpeg(url,fetcher=fetch){
 const r=await fetcher(url,{redirect:'error',signal:AbortSignal.timeout(10000),headers:{'User-Agent':'ITBMO-Catalog/0.1 (https://itravelbymyown.com; affiliates@itravelbymyown.com)','Accept':'image/jpeg'}});
 if(!r.ok||r.headers.get('content-type')?.split(';')[0]!=='image/jpeg'||Number(r.headers.get('content-length')||0)>LIMITS.maxDownload||!r.body)throw Error('download_rejected');
 const reader=r.body.getReader(),chunks=[];let size=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>LIMITS.maxDownload)throw Error('download_limit');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 jpegDimensions(bytes);return bytes;
}
export function jpegDimensions(b){
 if(!(b instanceof Uint8Array)||b.length<12||b.length>LIMITS.maxDownload||b[0]!==255||b[1]!==216)throw Error('invalid_jpeg');
 for(let i=2;i+3<b.length;){
  if(b[i++]!==255)throw Error('invalid_jpeg');
  while(b[i]===255)i++;
  const marker=b[i++];if(marker===0xda||marker===0xd9)break;
  const n=(b[i]<<8)|b[i+1];if(n<2||i+n>b.length)throw Error('invalid_jpeg');
  if([0xc0,0xc1,0xc2].includes(marker)){
   if(n<8||b[i+2]!==8)throw Error('invalid_jpeg');
   const height=(b[i+3]<<8)|b[i+4],width=(b[i+5]<<8)|b[i+6];
   if(!width||!height||Math.max(width,height)>LIMITS.maxInputSide||Math.max(width,height)<LIMITS.minInputSide)throw Error('jpeg_dimensions');
   return {width,height};
  }i+=n;
 }throw Error('invalid_jpeg');
}
const tag=(b,i)=>String.fromCharCode(...b.subarray(i,i+4));
export function webpMetadata(b){
 if(!(b instanceof Uint8Array)||b.length<30||b.length>LIMITS.maxBytes||tag(b,0)!=='RIFF'||tag(b,8)!=='WEBP')throw Error('invalid_webp');
 const view=new DataView(b.buffer,b.byteOffset,b.byteLength);
 if(view.getUint32(4,true)!==b.length-8)throw Error('invalid_webp');
 let width=0,height=0,images=0;
 for(let i=12;i<b.length;){
  if(i+8>b.length)throw Error('invalid_webp');
  const t=tag(b,i),n=view.getUint32(i+4,true),p=i+8;if(p+n+(n%2)>b.length)throw Error('invalid_webp');
  if(!['VP8 ','VP8L','VP8X'].includes(t))throw Error('unsupported_webp_chunk');
  if(t==='VP8X'){if(n!==10||b[p]!==0)throw Error('unsupported_webp_flags');}
  if(t==='VP8 '){if(n<10||b[p+3]!==0x9d||b[p+4]!==1||b[p+5]!==0x2a)throw Error('invalid_webp');width=view.getUint16(p+6,true)&0x3fff;height=view.getUint16(p+8,true)&0x3fff;images++;}
  if(t==='VP8L'){if(n<5||b[p]!==0x2f)throw Error('invalid_webp');const bits=view.getUint32(p+1,true);if(bits>>>28)throw Error('unsupported_webp_flags');width=(bits&0x3fff)+1;height=((bits>>>14)&0x3fff)+1;images++;}
  i=p+n+(n%2);
 }
 if(images!==1||!width||!height||Math.max(width,height)>LIMITS.maxOutputSide)throw Error('webp_dimensions');
 return {format:'webp',bytes:b.length,width,height,targetMet:b.length<=LIMITS.targetBytes};
}
