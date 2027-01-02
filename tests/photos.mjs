import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {scanPages,scanPdf,visionPages,photoInfo} from '../supabase/functions/_shared/photoPages.ts';
import {projection,fullPage} from '../src/lib/scan.ts';

const makePage=(kind,size)=>({kind,width:800,height:1200,image:new Blob([Uint8Array.of(255,216,255),new Uint8Array(size),Uint8Array.of(255,217)])});
test('private PDF restores page order, roles and exact JPEG bytes',async()=>{
  const pages=[makePage('Sujet',27000),makePage('Corrigé',70000),makePage('Mixte',80),makePage('Sujet',70)];
  const pdf=scanPdf(pages);
  assert.equal(pdf.type,'application/pdf');
  const recovered=await scanPages(pdf);
  const images=await visionPages(recovered);
  for(const [i,p] of pages.entries()){
    assert.equal(images[i].kind,p.kind);
    assert.equal(images[i].data,Buffer.from(await p.image.arrayBuffer()).toString('base64'));
  }
  assert.throws(()=>scanPdf([...pages,pages[0]]));
  assert.deepEqual(await scanPages(new Blob(['%PDF-1.4\nregular'])),[]);
  await assert.rejects(scanPages(pdf.slice(0,-500)));
  await assert.rejects(scanPages(scanPdf([{...pages[0],width:999999}])));
});
test('nonrectangular crop maps the four corners and rejects crossed edges',()=>{
  const points=[{x:.1,y:.02},{x:.93,y:.1},{x:.96,y:.85},{x:.05,y:.9}];
  const [a,b,c,d,e,f,g,h]=projection(points);
  fullPage().forEach(({x,y},i)=>{
    const w=g*x+h*y+1;
    assert.ok(Math.abs((a*x+b*y+c)/w-points[i].x)<1e-8);
    assert.ok(Math.abs((d*x+e*y+f)/w-points[i].y)<1e-8);
  });
  assert.throws(()=>projection(points.reverse()));
});
test('out of range photo coordinates fall back to the whole page',()=>{
  assert.deepEqual(photoInfo([{page:8,zone:[1,-20,4,20]}],2,false).locations,[{page:1,zone:[0,0,100,100]}]);
});
test('both vision calls attach each image, verification includes draft, no remote URLs',async()=>{
  const prepare=new Function('$json',JSON.parse(readFileSync('workflows/teacher.sdk.ts','utf8').match(/"jsCode": (".*")/)[1]));
  const pages=await visionPages([makePage('Sujet',25),makePage('Corrigé',14)]);
  for(const action of ['photo','photoCheck']){
    const request=prepare({body:{action,pages,transcription:{title:'PROBE'}}})[0].json;
    const content=request.messages[1].content;
    assert.match(JSON.stringify(request.messages),/titlePrinted/);
    assert.match(JSON.stringify(request.messages),/continues/);
    assert.equal(content.filter(x=>x.image_url?.url.startsWith('data:image/jpeg;base64,')).length,2);
    assert.equal(JSON.stringify(content).includes('PROBE'),action==='photoCheck');
  }
  assert.throws(()=>prepare({body:{action:'photo',pages:[{kind:'Sujet',data:'https://example.com'}]}}));
});

test('figure regions are bounded and bad rectangles are ignored',()=>{
  const figures=[[10,5,70,90],[30,30,1,2],[25,25,90,120]];
  assert.deepEqual(photoInfo([{page:2,zone:[5,5,90,95],figures}],2,true).locations[0].figures,[figures[0]]);
});

test('real two-pass photo transcription of an explicitly supplied private scan',
  {skip:!process.env.TEACHER_TEST_SCAN},async()=>{
    const key=process.env.TEACHER_WEBHOOK_SECRET;
    assert.ok(key);
    const pages=await visionPages(await scanPages(new Blob([readFileSync(process.env.TEACHER_TEST_SCAN)])));
    assert.ok(pages.length);
    async function read(action,transcription) {
      const r=await fetch('https://13-48-246-182.sslip.io/webhook/bacmath-teacher-v1',{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(65000),
        headers:{'X-Teacher-Secret':key,'Content-Type':'application/json'},
        body:JSON.stringify({action,pages,transcription,schoolClass:'4e Sciences expérimentales'})
      });
      assert.equal(r.status,200);
      const result=await r.json();
      assert.ok(result.exercises?.length);
      return result;
    }
    const draft=await read('photo');
    const checked=await read('photoCheck',draft);
    assert.equal(checked.exercises.length,draft.exercises.length);
    for(const exercise of checked.exercises) assert.ok(exercise.question?.trim());
  });

import {photoReading,partialScan} from '../supabase/functions/_shared/photoPages.ts';
const sample={
  title:'N° d’inscription — Le sujet comporte 4 pages numérotées',minutes:0,format:'Série',term:1,
  printed:{duration:'Durée : 3h',coefficient:3,total:4,pages:[1]},
  exercises:[{chapter:'Complexes',question:'Exercice 1 (5 points) :\nCalculer z_A.',continues:false},
    {chapter:'Espace',question:'Exercice 2 (5 points) : Calculer AB→ ∧ AC→.'}]
};
test('cropped phone exam separates page numbers, duration and defaults',()=>{
  const {values,scan}=photoReading(sample,1,'Classe cible',sample);
  assert.equal(values.minutes,180);
  assert.equal(values.title,'Mathématiques');
  assert.equal(values.schoolClass,'Classe cible');
  assert.equal(values.exercises[0].question,'Calculer z_A.');
  assert.equal(scan.printed.coefficient,3);
  assert.deepEqual(scan.printed.pages,[1]);
  assert.equal(scan.locations[0].continues,false);
  assert.equal(scan.locations[1].continues,true);
  assert.equal(partialScan(scan),true);
  assert.deepEqual(scan.printed.defaults,['classe','trimestre','document','titre']);
});
test('duplicate page numbers do not complete the paper, conflicting durations require confirmation',()=>{
  const full={...sample,printed:{...sample.printed,pages:[1,2,3,4],duration:'2 h 30 min',session:'principale',year:2025}};
  const {values,scan}=photoReading(full,4,'Classe cible',full);
  assert.equal(values.minutes,150);
  assert.equal(scan.printed.year,2025);
  assert.equal(scan.printed.session,'principale');
  assert.equal(partialScan(scan),false);
  const repeated={...full,printed:{...full.printed,pages:[1,1,3,4]}};
  assert.equal(partialScan(photoReading(repeated,4,'Classe cible').scan),true);
  const clash=photoReading(sample,1,'Classe cible',full);
  assert.equal(clash.values.minutes,0);
  assert.ok(clash.scan.printed.conflicts.includes('durée'));
});

test('mixed printed and handwritten pages preserve the handwriting flag through both readings',async()=>{
  const pdf=scanPdf([makePage('Sujet',23),{...makePage('Corrigé',31),handwritten:true}]);
  const pages=await visionPages(await scanPages(pdf));
  assert.equal(pages[0].handwritten,undefined);
  assert.equal(pages[1].handwritten,true);
  const prepare=new Function('$json',JSON.parse(readFileSync('workflows/teacher.sdk.ts','utf8').match(/"jsCode": (".*")/)[1]));
  for(const action of ['photo','photoCheck']){
    const messages=prepare({body:{action,pages,transcription:{exercises:[]}}})[0].json.messages;
    assert.match(messages[0].content,/rature/);
    assert.equal(messages[1].content[0].text,'Photo 1 : Sujet');
    assert.equal(messages[1].content[2].text,'Photo 2 : Corrigé · manuscrit');
  }
});

test('ink enhancement makes faint strokes visible on shaded paper',async()=>{
  const {enhanceInk}=await import('../src/lib/scan.ts');
  const pixels=new Uint8ClampedArray(40*40*4);
  for(let y=0;y<40;y++)for(let x=0;x<40;x++){
    const paper=150+x;
    pixels.set([paper-(x===20?25:0),paper,paper,255],4*(y*40+x));
  }
  enhanceInk(pixels,40,40);
  const i=4*(20*40+20);
  assert.ok(pixels[i-4]-pixels[i]>100);
  assert.equal(pixels[i+3],255);
});

test('handwritten probability readings flag inconsistent combinations without inventing a replacement',async()=>{
  const {flagCombinationMismatch:check}=await import('../supabase/functions/_shared/photoPages.ts');
  for(const s of ['(C³₃ · C²₄)/C³₇ = 4/35','(C_2^1 × C_5^2)/(C_7^3) = 14/35']){
    assert.equal(check(s),'⟦'+s+'⟧');
    assert.equal(check(check(s)),check(s));
    assert.equal(check('⟦raturé⟧ = '+s+' ⟦signe⟧'),'⟦raturé⟧ = ⟦'+s+'⟧ ⟦signe⟧');
  }
  for(const s of ['(C¹₂ · C²₅)/C³₇ = 4/7','(C_2^1 × C_5^2)/(C_7^3) = 20/35','p(C) = p(A) + p(B) − p(A∩B)'])
    assert.equal(check(s),s);
});
