// Local, dependency-free exports: editable OOXML workbook and paginated PDF.
// No report data leaves the authenticated browser.
const enc = new TextEncoder();
const xml = value => String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function crc32(bytes) {
  let crc=0xffffffff;
  for(const b of bytes){crc^=b;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  return (crc^0xffffffff)>>>0;
}
function zip(files) {
  const parts=[],directory=[];let offset=0,dirSize=0;
  for(const [name,source] of Object.entries(files)){
    const n=enc.encode(name),data=enc.encode(source),crc=crc32(data);
    const local=new Uint8Array(30+n.length),l=new DataView(local.buffer);
    l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint32(14,crc,true);
    l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,n.length,true);local.set(n,30);
    const central=new Uint8Array(46+n.length),c=new DataView(central.buffer);
    c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);
    c.setUint32(16,crc,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);c.setUint16(28,n.length,true);c.setUint32(42,offset,true);central.set(n,46);
    parts.push(local,data);directory.push(central);offset+=local.length+data.length;dirSize+=central.length;
  }
  const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,directory.length,true);e.setUint16(10,directory.length,true);e.setUint32(12,dirSize,true);e.setUint32(16,offset,true);
  return new Blob([...parts,...directory,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const pkg='http://schemas.openxmlformats.org/package/2006/relationships';
function col(i){let s='';for(i++;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;}
export function makeWorkbook(report) {
  const rows=[[report.title],...report.notes.map(x=>[x]),[]];
  for(const table of report.tables){rows.push([table.title],table.headers,...table.rows,[]);}
  const sheet=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>{
    const ref=col(j)+(i+1);
    // Only explicitly numeric values become cells of numeric type; formulas never emitted.
    return typeof v==='number'&&Number.isFinite(v)?'<c r="'+ref+'" s="1"><v>'+v+'</v></c>':'<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';
  }).join('')+'</row>').join('');
  return zip({
    '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    '_rels/.rels':'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml':'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="Informe" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>',
    'xl/styles.xml':'<styleSheet xmlns="'+ns+'"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf numFmtId="2" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
    'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+ns+'"><cols><col min="1" max="1" width="42" customWidth="1"/><col min="2" max="30" width="24" customWidth="1"/></cols><sheetData>'+sheet+'</sheetData></worksheet>'
  });
}
// PDF 1.4, base Helvetica WinAnsi: octal bytes keep stream offsets exact.
const pdfText=s=>String(s??'').replace(/–|—/g,'-').replace(/…/g,'...').replace(/[^\x20-\xff]/g,'?').replace(/[\\()\x7f-\xff]/g,c=>'\\'+c.charCodeAt(0).toString(8).padStart(3,'0'));
function wrap(v,max){const words=String(v??'').split(/\s+/),lines=[];let line='';for(const w of words){let q=w;while(q.length>max){if(line){lines.push(line);line='';}lines.push(q.slice(0,max));q=q.slice(max);}if(line&&line.length+q.length+1>max){lines.push(line);line='';}line+=(line?' ':'')+q;}lines.push(line);return lines;}
export function makePdf(report){
  const pages=[];let content='',y=0;
  const draw=(x,at,s,size=10,bold=false)=>{content+='BT /'+(bold?'F2':'F1')+' '+size+' Tf 1 0 0 1 '+x+' '+at+' Tm ('+pdfText(s)+') Tj ET\n';};
  function page(){if(content)pages.push(content);content='0.06 0.24 0.40 rg\n';draw(36,557,'ITBMO Business Center',16,true);draw(36,536,report.title,13,true);content+='0 0 0 rg\n';draw(36,18,'Documento interno | Página '+(pages.length+1),9);y=512;}
  function line(s,bold=false){if(y<48)page();draw(36,y,s,10,bold);y-=14;}
  page();for(const note of report.notes)for(const l of wrap(note,115))line(l);
  for(const t of report.tables){
    y-=12;line(t.title,true);
    const n=t.headers.length||1,width=770/n,max=Math.max(8,Math.floor(width/5.7));
    function row(values,bold=false){const lines=values.map(v=>wrap(v,max));const height=Math.max(...lines.map(a=>a.length),1)*12+8;
      if(y-height<40){page();if(!bold)row(t.headers,true);}
      if(bold)content+='0.90 0.95 0.98 rg 36 '+(y-height+3)+' 770 '+height+' re f 0 0 0 rg\n';
      lines.forEach((ls,k)=>ls.forEach((l,i)=>draw(39+k*width,y-i*12,l,9,bold)));y-=height;
    }
    row(t.headers,true);for(const r of t.rows)row(r);
  }
  pages.push(content);
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids ['+pages.map((_,i)=>(5+i*2)+' 0 R').join(' ')+'] /Count '+pages.length+' >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
  pages.forEach((p,i)=>{objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(6+i*2)+' 0 R >>','<< /Length '+p.length+' >>\nstream\n'+p+'endstream');});
  let out='%PDF-1.4\n',offsets=[0];objects.forEach((s,i)=>{offsets.push(out.length);out+=(i+1)+' 0 obj\n'+s+'\nendobj\n';});
  const start=out.length;out+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(v=>String(v).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';
  return new Blob([out],{type:'application/pdf'});
}
export function makeCsv(report){
  const quote=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  const safe=v=>typeof v==='string'&&/^[=+@\-\t\r]/.test(v)?"'"+v:v;
  const rows=[[report.title],...report.notes.map(n=>[n])];
  for(const t of report.tables)rows.push([], [t.title],t.headers,...t.rows);
  return new Blob(['\uFEFF',rows.map(r=>r.map(v=>quote(safe(v))).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
}
export function reportExportButtons(report,filename){
  const bar=document.createElement('div');bar.className='actions report-export-actions';
  for(const [label,ext,generate] of [['Descargar PDF','pdf',makePdf],['Descargar Excel editable','xlsx',makeWorkbook],['CSV','csv',makeCsv]]){
    const b=document.createElement('button');b.type='button';b.className='g-button';b.textContent=label;
    b.addEventListener('click',()=>{const url=URL.createObjectURL(generate(report));const a=document.createElement('a');a.href=url;a.download=filename+'.'+ext;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);});bar.append(b);
  }return bar;
}
export const numericCell=v=>/^-?\d{1,13}(?:\.\d{1,5})?$/.test(String(v))&&String(v).replace(/[^0-9]/g,'').length<=15?Number(v):String(v??'');
