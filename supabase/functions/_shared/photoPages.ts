// Private scans stay in the existing PDF bucket. JPEG offsets let us reopen the
// exact prepared pages without running a PDF parser or rasterizer on the phone.
export type PageKind='Sujet'|'Corrigé'|'Mixte';
export type ScanPage={image:Blob;width:number;height:number;kind:PageKind;handwritten?:boolean};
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
  if(pages.some(p=>p.handwritten))add('%Handwriting '+pages.map(p=>p.handwritten?'1':'0').join('')+'\n');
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
  const handwriting=tail.match(/%Handwriting ([01]{1,4})\n%ScanIndex /)?.[1];
  if(handwriting&&handwriting.length!==index.length)throw Error('pages');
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
    pages.push({image,width,height,kind:kinds[k] as PageKind,...(handwriting?.[pages.length]==='1'?{handwritten:true}:{})});
  }
  return pages;
}

export async function visionPages(pages:ScanPage[]) {
  return Promise.all(pages.map(async({image,kind,handwritten})=>{
    const bytes=new Uint8Array(await image.arrayBuffer());
    let data='';
    for(let i=0;i<bytes.length;i+=24576) data+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)));
    return {kind,data,...(handwritten?{handwritten:true}:{})};
  }));
}

export type ScanInfo={count:number;verified:boolean;printed?:{
  pages:number[];total:number;minutes:number;coefficient?:number;session?:string;year?:number;
  defaults:string[];conflicts:string[];
};locations:{page:number;continues?:boolean;zone:number[];figures?:number[][]}[]};
export const uncertain=/[⟦⟧]|\[(?:illisible|incertain|à vérifier)[^\]]*\]/iu;
export function photoInfo(raw:unknown,count:number,verified:boolean):ScanInfo {
  if(!Array.isArray(raw)||!raw.length||raw.length>30) throw Error('invalid');
  function valid(zone:unknown):zone is number[] {
    return Array.isArray(zone)&&zone.length===4&&zone.every(n=>Number.isFinite(n)&&n>=0&&n<=100)
      &&zone[2]-zone[0]>2&&zone[3]-zone[1]>2;
  }
  const locations=raw.map(({page,zone,figures,continues})=>{
    const regions=Array.isArray(figures)?figures.filter(valid).slice(0,6):[];
    return {...(typeof continues==='boolean'?{continues}:{}),page:Number.isInteger(page)&&page>0&&page<=count?page:1,zone:valid(zone)?zone:[0,0,100,100],
      ...(regions.length?{figures:regions}:{})};
  });
  return {count,verified,locations};
}

type Reading=import('./teacher.ts').Paper & {classPrinted?:boolean;
  printed?:Record<string,unknown>};

function duration(text:unknown) {
  const m=typeof text==='string'&&text.match(/^(?:durée\s*:?\s*)?(?:(\d)\s*h(?:eures?)?\s*([0-5]?\d)?|(\d{1,3}))\s*(?:min(?:utes?)?)?$/i);
  if(!m)return 0;
  const n=Number(m[1]||0)*60+Number(m[2]||m[3]||0);
  return n<=300?n:0;
}

export function photoReading(first:Reading,count:number,target:string,second?:Reading) {
  const raw=second??first;
  const scan=photoInfo(raw.exercises,count,!!second);
  const defaults:string[]=[], conflicts:string[]=[];
  function field<T>(key:string,label:string,parse:(value:unknown)=>T|undefined) {
    const a=parse(first.printed?.[key]), b=parse(second?.printed?.[key]);
    if(second&&JSON.stringify(a)!==JSON.stringify(b)) {
      conflicts.push(label);
      if(a!==undefined&&b!==undefined)return undefined;
    }
    return b??a;
  }
  const positive=(v:unknown)=>typeof v==='number'&&Number.isInteger(v)&&v>0&&v<=100?v:undefined;
  const total=field('total','pagination',positive)??0;
  const pages=field('pages','numéros de page',v=>Array.isArray(v)?v.slice(0,count).map(positive).filter((n):n is number=>!!n&&(!total||n<=total)):undefined)??[];
  const coefficient=field('coefficient','coefficient',v=>typeof v==='number'&&v>0&&v<=20?v:undefined);
  const year=field('year','année',v=>typeof v==='number'&&Number.isInteger(v)&&v>=1900&&v<=2100?v:undefined);
  const session=field('session','session',v=>typeof v==='string'&&/^(?:session )?(?:principale|(?:de )?contrôle|rattrapage)$/i.test(v.trim())?v.trim():undefined);
  const minutes=field('duration','durée',v=>duration(v)||undefined)??(!first.printed&&!second?.printed?duration(String(raw.minutes)):0);
  const printedClass=first.classPrinted===true&&second?.classPrinted===true&&first.schoolClass===second.schoolClass;
  if(!printedClass)defaults.push('classe');
  if(!minutes)defaults.push('durée');
  for(const [key,label] of [['term','trimestre'],['format','document'],['title','titre']] as const)
    if(raw.printed?.[key+'Printed']!==true||second&&(first[key]!==second[key]||first.printed?.[key+'Printed']!==true))defaults.push(label);
  const title=typeof raw.title==='string'?raw.title.trim():'';
  const bad=!title||/inscription|pages?\s+(?:numérotées|\d)|à rendre|comporte\s+\d+\s+pages/i.test(title);
  if(bad&&!defaults.includes('titre'))defaults.push('titre');
  scan.printed={total,pages:[...new Set(pages)],minutes,coefficient,session,year,defaults,conflicts};
  const photoFirst=second?photoInfo(first.exercises,count,false):undefined;
  const exercises=raw.exercises.map((e,i)=>{
    const question=e.question.replace(/^\s*exercice\s+\d+\b\s*(?:\(\s*[\d,.]+\s*(?:points?|pts?)\s*\))?\s*[:.–-]?\s*/i,'');
    const loc=scan.locations[i];
    if(second&&photoFirst?.locations[i]?.continues===true)loc.continues=true;
    if(i===scan.locations.length-1&&total>(pages.length||count)&&loc.continues===undefined&&pages.length&&Math.max(...pages)<total)
      loc.continues=true;
    return {...e,question:question||e.question,answer:flagCombinationMismatch(e.answer??"")};
  });
  return {scan,values:{...raw,minutes,exercises,schoolClass:printedClass?raw.schoolClass:target,
    title:bad?['Mathématiques',session,year].filter(Boolean).join(' · '):title.slice(0,160)}};
}

export function partialScan(scan?:ScanInfo) {
  if(!scan)return false;
  const p=scan.printed;
  return !!(p&&p.total>(p.pages.length||scan.count))||scan.locations.some(l=>l.continues);
}

// Flag a contradictory reading without substituting a guessed digit.
export function flagCombinationMismatch(text:string) {
  const digits=(s:string)=>Number([...s].map(c=>{
    const i='₀₁₂₃₄₅₆₇₈₉'.indexOf(c);
    return i>=0?i:'⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c);
  }).join(''));
  function choose(token:string) {
    const n=token.match(/_(\d+)/),k=token.match(/\^(\d+)/);
    const a=n?Number(n[1]):digits(token.match(/[₀-₉]+/)![0]);
    const b=k?Number(k[1]):digits(token.match(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/)![0]);
    if(a>30||b>a)return NaN;
    let value=1;
    for(let i=1;i<=b;i++)value=value*(a-i+1)/i;
    return value;
  }
  const c='(C(?:_[0-9]{1,2}\\^[0-9]{1,2}|[₀-₉]{1,2}[⁰¹²³⁴⁵⁶⁷⁸⁹]{1,2}|[⁰¹²³⁴⁵⁶⁷⁸⁹]{1,2}[₀-₉]{1,2}))';
  const formula=new RegExp(String.raw`\(\s*${c}\s*[·×*]\s*${c}\s*\)\s*\/\s*\(?${c}\)?\s*=\s*(\d{1,5})\s*\/\s*(\d{1,5})(?![\d.,]\d|\d)`, 'g');
  return text.split(/(⟦[^⟧]*⟧|\[(?:illisible|incertain|à vérifier)[^\]]*\]|\n)/giu).map((part,i)=>i%2?part:part.replace(formula,(match,a,b,d,p,q)=>{
    const left=choose(a)*choose(b)*Number(q),right=choose(d)*Number(p);
    return Number(q)>0&&Number.isSafeInteger(left)&&Number.isSafeInteger(right)&&left===right?match:'⟦'+match+'⟧';
  })).join('');
}
