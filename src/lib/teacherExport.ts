import { classLabel, type Paper } from '../../supabase/functions/_shared/teacher.ts';
import { latex } from '../../supabase/functions/_shared/print.ts';

export { latex };
const utf8=new TextEncoder();

// A DOCX only needs three uncompressed ZIP entries for a plain editable document.
function zip(entries:Record<string,string>) {
  const chunks:Uint8Array[]=[],directory:Uint8Array[]=[];
  let offset=0;
  function bytes(...fields:number[]) {
    const out=new Uint8Array(fields.length*2);
    const view=new DataView(out.buffer);
    fields.forEach((field,i)=>view.setUint16(i*2,field,true));
    return out;
  }
  for(const [path,xml] of Object.entries(entries)) {
    const name=utf8.encode(path),data=utf8.encode(xml);
    let crc=-1;
    for(const b of data) {
      crc^=b;
      for(let bit=0;bit<8;bit++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    crc=~crc;
    const size=data.length;
    const info=[20,0,0,0,33,crc,crc>>>16,size,size>>>16,size,size>>>16,name.length,0];
    const head=bytes(0x4b50,0x0403,...info);
    chunks.push(head,name,data);
    directory.push(bytes(0x4b50,0x0201,20,...info,0,0,0,0,0,offset,offset>>>16),name);
    offset+=head.length+name.length+size;
  }
  const length=directory.reduce((n,v)=>n+v.length,0), count=directory.length/2;
  return new Blob([...chunks,...directory,bytes(0x4b50,0x0605,0,0,count,count,length,length>>>16,offset,offset>>>16,0)],
    {type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}

export function word(doc:Paper,heading:string,answers:boolean) {
  const xml=(s:string)=>s.replace(/[\x00-\x08\x0b-\x1f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const para=(s:string,bold=false)=>'<w:p><w:pPr><w:spacing w:after="80"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Cambria" w:hAnsi="Cambria"/>'+
    (bold?'<w:b/><w:sz w:val="26"/>':'')+'</w:rPr><w:t xml:space="preserve">'+xml(s)+'</w:t></w:r></w:p>';
  const body=(heading?para(heading):'')+para((answers?'Corrigé — ':'')+doc.title,true)+
    para(classLabel(doc.schoolClass)+' · '+doc.format+' · Trimestre '+doc.term+(doc.minutes?' · '+doc.minutes+' min':''))+
    doc.exercises.map((e,i)=>para('Exercice '+(i+1)+(e.points?' ('+e.points+' pts)':''),true)+
      (answers?e.answer:e.question).split(/\r?\n/).filter(Boolean).map(s=>para(s)).join('')).join('');
  return zip({
    '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml':'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>'
  });
}
