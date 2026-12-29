import { classLabel, type Paper } from '../../supabase/functions/_shared/teacher.ts';
import { examHeader, latex, printTemplate, type PrintTemplate } from '../../supabase/functions/_shared/print.ts';

export { latex };
const utf8=new TextEncoder();

// Uncompressed ZIP entries for editable text and optional logo.
function zip(entries:Record<string,string|Uint8Array>) {
  const chunks:Uint8Array[]=[],directory:Uint8Array[]=[];
  let offset=0;
  function bytes(...fields:number[]) {
    const out=new Uint8Array(fields.length*2);
    const view=new DataView(out.buffer);
    fields.forEach((field,i)=>view.setUint16(i*2,field,true));
    return out;
  }
  for(const [path,xml] of Object.entries(entries)) {
    const name=utf8.encode(path),data=typeof xml==='string'?utf8.encode(xml):xml;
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

export function word(doc:Paper,heading:string|PrintTemplate,answers:boolean) {
  const t=printTemplate(heading);
  const classic=t.layout!=='modern';
  const image=t.logo?'<w:p><w:pPr>'+(classic?'<w:jc w:val="center"/>':'')+'</w:pPr><w:r><w:drawing>'+
    '<wp:inline><wp:extent cx="576000" cy="576000"/><wp:docPr id="1" name="Logo"/>'+
    '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'+
    '<pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="Logo"/><pic:cNvPicPr/></pic:nvPicPr>'+
    '<pic:blipFill><a:blip r:embed="rLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'+
    '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="576000" cy="576000"/></a:xfrm>'+
    '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>'+
    '</wp:inline></w:drawing></w:r></w:p>':'';
  const xml=(s:string)=>s.replace(/[\x00-\x08\x0b-\x1f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const para=(s:string,bold=false,header=false)=>'<w:p><w:pPr><w:spacing w:after="80"/>'+(header&&classic?'<w:jc w:val="center"/>':'')+'</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Cambria" w:hAnsi="Cambria"/>'+
    (bold?'<w:b/><w:color w:val="'+(classic?'111111':'006F6B')+'"/><w:sz w:val="26"/>':'')+'</w:rPr><w:t xml:space="preserve">'+xml(s)+'</w:t></w:r></w:p>';
  function examTable() {
    const h=examHeader(doc,t,answers);
    const run=(text:string,size:number,bold=true)=>
      '<w:r><w:rPr><w:rFonts w:ascii="'+(bold?'Times New Roman':'Arial')+'" w:hAnsi="'+(bold?'Times New Roman':'Arial')+'"/>'+
      (bold?'<w:b/>':'')+'<w:sz w:val="'+size+'"/></w:rPr><w:t xml:space="preserve">'+xml(text)+'</w:t></w:r>';
    const widths=[2910,3110,3830];
    const p=(text:string)=>'<w:p><w:pPr><w:spacing w:before="20" w:after="20"/><w:jc w:val="center"/></w:pPr>'+text+'</w:p>';
    const borders=['top','bottom','left','right','insideH','insideV']
      .map(side=>'<w:'+side+' w:val="double" w:sz="5" w:color="111111"/>').join('');
    const cell=(col:number,row:number,content:string)=>'<w:tc><w:tcPr><w:tcW w:w="'+widths[col]+'" w:type="dxa"/>'+
      (col===0?'<w:vMerge w:val="'+(row?'continue':'restart')+'"/>':'')+
      '<w:vAlign w:val="center"/></w:tcPr>'+content+'</w:tc>';
    const rows=[[run(h.title,20),run(h.session,26)],...h.rows.map(row=>row.map(({label,value})=>run(label+' : ',17,false)+run(value,21)))];
    return '<w:tbl><w:tblPr><w:tblW w:w="9850" w:type="dxa"/><w:tblBorders>'+borders+
      '</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>'+
      widths.map(w=>'<w:gridCol w:w="'+w+'"/>').join('')+'</w:tblGrid>'+
      rows.map(([left,right],i)=>'<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="420" w:hRule="atLeast"/></w:trPr>'+
        cell(0,i,i?'<w:p/>':image+h.institution.map(line=>p(run(line.toUpperCase(),19))).join(''))+
        cell(1,i,p(left))+cell(2,i,p(right))+'</w:tr>').join('')+'</w:tbl><w:p/>';
  }
  const header=t.layout==='bac'?examTable():image+[t.school,t.teacher,t.heading].filter(Boolean).map(v=>para(v,false,true)).join('')+para((answers?'Corrigé — ':'')+doc.title,true,true)+
    para(classLabel(doc.schoolClass)+' · '+doc.format+' · Trimestre '+doc.term+(doc.minutes?' · '+doc.minutes+' min':''),false,true);
  const body=header+doc.exercises.map((e,i)=>para('Exercice '+(i+1)+(e.points?' ('+e.points+' pts)':''),true)+
      (answers?e.answer:e.question).split(/\r?\n/).filter(Boolean).map(s=>para(s)).join('')).join('');
  return zip({
    ...(t.logo?{
      'word/media/logo.jpg':Uint8Array.from(atob(t.logo.split(',')[1]),c=>c.charCodeAt(0)),
      'word/_rels/document.xml.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.jpg"/></Relationships>'
    }:{}),
    '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml':'<w:document xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1020" w:right="1020" w:bottom="1020" w:left="1020" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr></w:body></w:document>'
  });
}
