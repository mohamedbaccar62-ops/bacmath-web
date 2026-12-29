// Private scans stay in the existing PDF bucket. JPEG offsets let us reopen the
// exact prepared pages without running a PDF parser or rasterizer on the phone.
export type PageKind='Sujet'|'Corrigé'|'Mixte';
export type ScanPage={image:Blob;width:number;height:number;kind:PageKind};
export const pageLimit=4;
const marker='%PDF-1.4\n%BacMathScan1 ';
const kinds=['Sujet','Corrigé','Mixte'];
export function scanPdf(pages:ScanPage[]) {
  if(!pages.length||pages.length>pageLimit) throw Error('pages');
  const chunks:BlobPart[]=[];
  const offsets:number[]=[];
  let position=0;
  function add(value:string|Blob) {
    chunks.push(value);
    position+=typeof value==='string'?value.length:value.size;
  }
  function obj(content:string) {
    offsets.push(position);
    add(offsets.length+' 0 obj\n'+content+'\nendobj\n');
  }
  add(marker+pages.length+'\n');
  obj('<< /Type /Catalog /Pages 2 0 R >>');
  obj('<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+3*i)+' 0 R').join(' ')+'] >>');
  const index=[];
  for(const {image,width,height,kind} of pages) {
    const id=offsets.length+1;
    const h=Math.round(595*height/width);
    obj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 ${h}] /Resources << /XObject << /Photo ${id+2} 0 R >> >> /Contents ${id+1} 0 R >>`);
    const draw=`q 595 0 0 ${h} 0 0 cm /Photo Do Q\n`;
    obj(`<< /Length ${draw.length} >>\nstream\n${draw}endstream`);
    offsets.push(position);
    add(`${id+2} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.size} >>\nstream\n`);
    index.push([position,image.size,width,height,kinds.indexOf(kind)]);
    add(image);
    add('\nendstream\nendobj\n');
  }
  add('%ScanIndex '+JSON.stringify(index)+'\n');
  const start=position;
  add(`xref\n0 ${offsets.length+1}\n0000000000 65535 f \n`);
  for(const offset of offsets) add(String(offset).padStart(10,'0')+' 00000 n \n');
  add(`trailer\n<< /Root 1 0 R /Size ${offsets.length+1} >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(chunks,{type:'application/pdf'});
}

export async function scanPages(file:Blob):Promise<ScanPage[]> {
  const start=await file.slice(0,marker.length+1).text();
  if(!start.startsWith(marker)) return [];
  const tail=await file.slice(-1024).text();
  const index=JSON.parse(tail.match(/%ScanIndex (\[[0-9,\[\]]+\])\nxref/)?.[1]??'null');
  if(!Array.isArray(index)||index.length<1||index.length>pageLimit||index.length!==Number(start[start.length-1])) throw Error('pages');
  const pages:ScanPage[]=[];
  let end=0;
  for(const row of index) {
    if(!Array.isArray(row)||row.length!==5||!row.every(Number.isSafeInteger)) throw Error('pages');
    const [offset,size,width,height,k]=row;
    if(offset<end||size<4||offset+size>file.size||Math.min(width,height)<1||Math.max(width,height)>2048||!kinds[k]) throw Error('pages');
    end=offset+size;
    const image=file.slice(offset,end,'image/jpeg');
    const bytes=new Uint8Array(await image.slice(0,3).arrayBuffer());
    if(bytes[0]!==255||bytes[1]!==216||bytes[2]!==255) throw Error('pages');
    pages.push({image,width,height,kind:kinds[k] as PageKind});
  }
  return pages;
}

export async function visionPages(pages:ScanPage[]) {
  return Promise.all(pages.map(async({image,kind})=>{
    const bytes=new Uint8Array(await image.arrayBuffer());
    let data='';
    for(let i=0;i<bytes.length;i+=24576) data+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)));
    return {kind,data};
  }));
}

export type ScanInfo={count:number;verified:boolean;locations:{page:number;zone:number[];figures?:number[][]}[]};
export const uncertain=/[⟦⟧]|\[(?:illisible|incertain|à vérifier)[^\]]*\]/iu;
export function photoInfo(raw:unknown,count:number,verified:boolean):ScanInfo {
  if(!Array.isArray(raw)||!raw.length||raw.length>30) throw Error('invalid');
  function valid(zone:unknown):zone is number[] {
    return Array.isArray(zone)&&zone.length===4&&zone.every(n=>Number.isFinite(n)&&n>=0&&n<=100)
      &&zone[2]-zone[0]>2&&zone[3]-zone[1]>2;
  }
  const locations=raw.map(({page,zone,figures})=>{
    const regions=Array.isArray(figures)?figures.filter(valid).slice(0,6):[];
    return {page:Number.isInteger(page)&&page>0&&page<=count?page:1,zone:valid(zone)?zone:[0,0,100,100],
      ...(regions.length?{figures:regions}:{})};
  });
  return {count,verified,locations};
}
