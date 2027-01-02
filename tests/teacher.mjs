import * as photo from '../supabase/functions/_shared/photoPages.ts';
import {checkOriginality,embeddingText} from '../supabase/functions/_shared/originality.ts';
import {curriculumFor} from '../supabase/functions/_shared/curriculum.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as rules from '../supabase/functions/_shared/teacher.ts';

const exercise={chapter:'Suites',question:'Calculer u₁.',answer:'u₁ = 3',points:20};
const doc={title:'Test',format:'Devoir de contrôle',minutes:60,term:2,exercises:[exercise]};
const spec=rules.plan({...doc,instructions:'Groupe B',level:'Type Bac',count:1});
const id='12345678-1234-1234-1234-123456789012';

test('review strips untrusted fields and rejects invalid marks',()=>{
  assert.deepEqual(rules.paper({...doc,owner_id:'another'}),doc);
  for(const points of [-1,1.3,Infinity,21,'5']) {
    assert.throws(()=>rules.paper({...doc,exercises:[{...exercise,points}]}));
  }
  assert.throws(()=>rules.plan({...spec,count:9}));
  assert.throws(()=>rules.plan({...spec,level:'unknown'}));
});

test('variants require original questions, solutions, correct counts and total',()=>{
  assert.deepEqual(rules.validateGeneration(doc,spec,[]),doc);
  assert.throws(()=>rules.validateGeneration(doc,spec,[doc]),/duplicate/);
  for(const change of [{answer:''},{points:19}]) {
    assert.throws(()=>rules.validateGeneration({...doc,exercises:[{...exercise,...change}]},spec,[]));
  }
  assert.throws(()=>rules.validateGeneration(doc,{...spec,count:2},[]));
});

// Run the actual Edge handler with local fakes for Deno, Supabase and n8n.
const source=readFileSync('supabase/functions/teacher/index.ts','utf8').replace(/^import .*$/gm,'');
const js=ts.transpile(source,{target:ts.ScriptTarget.ES2022});
function harness(role='prof', approve=true, matches=[], flags=[], secondPass=true, outages=[]) {
  const rows=[],calls=[];
  let handler;
  const db={
    auth:{getUser:()=>({data:{user:{id:'teacher'}}})},
    storage:{from:()=>({upload:()=>({}),createSignedUrl:()=>({data:{signedUrl:'temporary'}})})},
    rpc(name,args) {
      assert.equal(name,'teacher_matches');
      assert.equal(args.p_owner,'teacher');
      return {abortSignal:()=>({data:matches})};
    },
    from(table) {
      if(table==='profiles') return {select(){return this},eq(){return this},single:()=>({data:{role}})};
      let filtered=rows,patch;
      return {
        select(){return this},order(){return this},limit(){return this},
        eq(k,v){filtered=filtered.filter(r=>r[k]===v);return this},
        in(k,v){filtered=filtered.filter(r=>v.includes(r[k]));return this},
        is(k,v){filtered=filtered.filter(r=>r[k]===v);return this},
        lt(k,v){filtered=filtered.filter(r=>r[k]<v);return this},
        insert(row){filtered=[{...row,id}];rows.push(...filtered);return this},
        update(change){patch=change;return this},
        single(){if(patch) filtered.forEach(r=>Object.assign(r,patch));return {data:filtered[0]}},
        maybeSingle(){return this.single()},
        then(resolve){if(patch) filtered.forEach(r=>Object.assign(r,patch));resolve({data:filtered,count:filtered.length})}
      };
    }
  };
  const deno={env:{get:()=> 'https://example.invalid'},serve:f=>{handler=f}};
  const invoke=async(_,options)=>{
    const body=JSON.parse(options.body);
    calls.push(body);
    if(outages[0]===body.action) {
      outages.shift();
      return new Response(null,{status:503});
    }
    if(body.action==='photoCheck'&&!secondPass) throw Error('timeout');
    if(['photo','photoCheck'].includes(body.action)) return Response.json({...doc,printed:{duration:'3h',coefficient:3,total:4,pages:[1]},schoolClass:body.action==='photo'?'2e Sciences':'3e Mathématiques',exercises:[
      {...exercise,question:'Calculer ⟦u₀ ou u₁⟧.',answer:'',page:1,zone:[5,10,90,75]}
    ]});
    if(body.action==='originality') return Response.json({duplicates:body.pairs.map(()=>flags.shift()??false)});
    if(body.action==='review') return Response.json({approved:approve});
    if(body.action==='embed') return Response.json({vectors:body.input.map(()=>Array(1024).fill(1))});
    return Response.json(doc);
  };
  Function('Deno','createClient','fetch','curriculumFor','checkOriginality','embeddingText',...Object.keys(photo),...Object.keys(rules),js)(deno,()=>db,invoke,curriculumFor,checkOriginality,embeddingText,...Object.values(photo),...Object.values(rules));
  const send=body=>handler(new Request('https://example.invalid',{method:'POST',headers:{Authorization:'Bearer test'},
    body:body instanceof FormData?body:JSON.stringify(body)}));
  return {send,rows,calls};
}

test('students, foreign sources and unreviewed documents cannot trigger generation',async()=>{
  const request={action:'generate',plan:spec,ids:[id]};
  assert.equal((await harness('student').send(request)).status,403);
  const {send,rows,calls}=harness();
  rows.push({id,owner_id:'other',state:'ready',content:doc});
  assert.equal((await send(request)).status,404);
  assert.equal((await send({action:'open',id})).status,404);
  rows[0].owner_id='teacher';
  rows[0].state='review';
  assert.equal((await send(request)).status,404);
  assert.equal(calls.length,0);
});

test('upload, review, duplicate detection and private generation',async()=>{
  const {send,rows,calls}=harness();
  const form=new FormData();
  form.set('file',new File(['%PDF-sample'],'series.pdf',{type:'application/pdf'}));
  assert.equal((await send(form)).status,200);
  assert.equal(rows[0].state,'review');
  assert.deepEqual(calls,[{action:'ingest',url:'temporary',schoolClass:rules.defaultClass,classes:rules.classes.flat()}]);
  assert.equal((await send(form)).status,409);
  const content={...doc,exercises:[{...exercise,question:'Autre exercice'}]};
  assert.equal((await send({action:'save',id,content})).status,200);
  assert.equal(rows[0].state,'ready');
  assert.equal((await send({action:'generate',plan:spec,ids:[id]})).status,200);
  assert.equal(calls[1].action,'embed');
  assert.equal(rows[0].embeddings[0][0],1/32);
  assert.deepEqual(calls[2],{action:'generate',plan:{...spec,curriculum:curriculumFor(spec)},sources:[content],style:rules.teachingStyle([content]),reason:''});
  assert.equal(calls[3].action,'review');
  assert.deepEqual(calls[3].plan.curriculum,curriculumFor(spec));
  assert.equal(rows[1].state,'review');
});

test('reject incomplete or invalid embedding batches',()=>{
  for(const v of [[],[[0]], [Array(1024).fill(0)], [Array(1024).fill(NaN)]])
    assert.throws(()=>rules.normalizeVectors(v,1));
  assert.equal(rules.teachingStyle([]),null);
  assert.deepEqual(rules.teachingStyle([doc]).verbesFréquents,['calculer']);
});

test('rejected drafts get one fresh attempt and cannot become ready',async()=>{
  const {send,rows,calls}=harness('prof',false);
  rows.push({id,owner_id:'teacher',kind:'source',state:'ready',content:{...doc,exercises:[{...exercise,question:'Source'}]}});
  const r=await send({action:'generate',plan:spec,ids:[id]});
  assert.equal(r.status,502);
  assert.deepEqual(calls.map(c=>c.action),['generate','review','generate','review']);
  assert.equal(rows[1].state,'failed');
});

test('mode and structure constraints',()=>{
  const source={...doc,exercises:[{...exercise,question:'1) Calculer 2 + 3.'}]};
  const variant={...doc,exercises:[{...exercise,question:'1) Calculer 4 + 5.'}]};
  assert.throws(()=>rules.validateGeneration(variant,spec,[source]),/duplicate/);
  assert.throws(()=>rules.validateGeneration(doc,{...spec,preserve:true},[source]),/structure/);
  assert.throws(()=>rules.plan({...spec,mode:'unknown'}));
  assert.equal(rules.validateGeneration(variant,{...spec,mode:'Variante',preserve:true},[source]).title,doc.title);
});

const slot={chapter:'Suites',level:'Moyen',points:20};
test('a custom assessment plan enforces slots, chapters, level and marks',()=>{
  const custom=rules.plan({...spec,slots:[slot]});
  assert.equal(rules.validateGeneration(doc,custom,[]).exercises[0].level,'Moyen');
  for(const slots of [[],[{...slot,points:10}],[{...slot,level:'unknown'}],[{...slot,chapter:' '}]])
    assert.throws(()=>rules.plan({...spec,slots}));
  assert.throws(()=>rules.validateGeneration(doc,{...custom,slots:[{...slot,chapter:'Probabilités'}]},[]),/structure/);
  assert.throws(()=>rules.validateGeneration(doc,{...custom,slots:[{...slot,points:17}]},[]),/structure/);
});
test('only unlocked exercises are sent, and replacements keep the original order',()=>{
  const locked={...exercise,question:'Privé',locked:true};
  const full={...doc,exercises:[locked,exercise,{...exercise,question:'Autre'}]};
  const change=rules.replacement(full,'unlocked','Moyen','Groupe B');
  assert.deepEqual(change.source.exercises,full.exercises.slice(1));
  assert.equal(change.spec.count,2);
  assert.throws(()=>rules.replacement(full,0,'Moyen',''));
  assert.throws(()=>rules.replacement(full,4,'Moyen',''));
  const next=[{...exercise,question:'B1'},{...exercise,question:'B2'}];
  assert.deepEqual(change.merge({...doc,exercises:next}).exercises,[locked,...next]);
  assert.throws(()=>change.merge({...doc,exercises:[locked,next[1]]}),/duplicate/);
});
test('replacement creates a separately reviewed copy and excludes all other questions',async()=>{
  const {send,rows,calls}=harness();
  const oldId='22222222-2222-2222-2222-222222222222';
  const fixed={...exercise,question:'Ne pas transmettre',locked:true,points:0};
  const original={...doc,exercises:[fixed,{...exercise,question:'Autre suite'}]};
  rows.push({id:oldId,owner_id:'teacher',kind:'generation',state:'review',content:original});
  const req={action:'replace',target:1,id:oldId,content:original,level:'Moyen',instructions:''};
  assert.equal((await send({...req,target:0})).status,400);
  assert.equal((await send({...req,id})).status,404);
  assert.equal((await send(req)).status,200);
  assert.deepEqual(calls.map(c=>c.action),['generate','review','embed','embed','originality']);
  assert.ok(!JSON.stringify(calls).includes('Ne pas transmettre'));
  assert.deepEqual(rows[0].content,original);
  assert.equal(rows[1].state,'review');
  assert.deepEqual(rows[1].content.exercises[0],fixed);
  assert.equal(rows[1].content.exercises[1].question,exercise.question);
});

test('secondary classes survive generation, review, editing and replacement',()=>{
  assert.equal(new Set(rules.classes.flat()).size,21);
  for(const schoolClass of rules.classes.flat()){
    const target=rules.plan({...spec,schoolClass,level:'Moyen'});
    const output=rules.validateGeneration({...doc,schoolClass:'4e Lettres'},target,[]);
    assert.equal(output.schoolClass,schoolClass);
    const edited=rules.paper(output);
    assert.equal(rules.replacement(edited,0,'Moyen','').spec.schoolClass,schoolClass);
  }
  assert.throws(()=>rules.plan({...spec,schoolClass:'1re Sciences expérimentales'}));
  assert.throws(()=>rules.paper({...doc,schoolClass:'2e Mathématiques'}));
  assert.equal(rules.schoolClass(doc.schoolClass),'4e Sciences expérimentales');
});

test('cross-class sources do not leak into the automatic style profile',async()=>{
  const {send,rows,calls}=harness();
  rows.push({id,owner_id:'teacher',kind:'source',state:'ready',content:{...doc,exercises:[{...exercise,question:'Exemple'}]}});
  const target={...spec,level:'Moyen',schoolClass:'2e Sciences'};
  assert.equal((await send({action:'generate',plan:target,ids:[id]})).status,200);
  assert.equal(calls[0].style,null);
  assert.equal(calls[1].draft.schoolClass,target.schoolClass);
  assert.equal(rows[1].content.schoolClass,target.schoolClass);
});

test('semantic rejection retries once with a duplicate hint, then fails closed',async()=>{
  for(const twice of [false,true]) {
    const {rows,calls,send}=harness('prof',true,[{document_id:id,exercise_no:1,score:0.91}],[true,twice]);
    rows.push({id,owner_id:'teacher',kind:'source',state:'ready',content:{...doc,exercises:[{...exercise,question:'Trouver le terme de rang un.'}]}});
    const r=await send({action:'generate',ids:[id],plan:spec});
    assert.deepEqual(calls.filter(c=>c.action==='generate').map(c=>c.reason),['','duplicate']);
    assert.equal(r.status,twice?502:200);
    assert.equal(rows.at(-1).state,twice?'failed':'review');
    if(twice) assert.equal((await r.json()).error,'similar');
  }
});

test('photo review requires explicit confirmation, handles second-pass failure and preserves the question when solving',async()=>{
  for(const second of [false,true]){
    const {send,rows,calls}=harness('prof',true,[],[],second);
    const form=new FormData();
    form.set('file',photo.scanPdf([{image:new Blob([Uint8Array.of(255,216,255,217)]),kind:'Sujet',width:500,height:800}]),'photos.pdf');
    assert.equal((await send(form)).status,200);
    assert.deepEqual(calls.map(c=>c.action),['photo','photoCheck']);
    assert.equal(rows[0].state,'review');
    assert.equal(rows[0].content.scan.verified,second);
    assert.equal(rows[0].content.schoolClass,rules.defaultClass);
    const content=structuredClone(rows[0].content);
    assert.equal(content.minutes,180);
    content.scan.printed.coefficient=8;
    const save={action:'save',id,content};
    assert.equal((await send({...save,confirmed:true})).status,400);
    content.exercises[0].question='Calculer le terme de rang 1.';
    assert.equal((await send(save)).status,400);
    const result=await send({...save,action:'photoAnswers',confirmed:true});
    assert.deepEqual((await result.json()).answers,[exercise.answer]);
    assert.equal(calls.at(-1).draft.exercises[0].question,content.exercises[0].question);
    assert.equal(rows[0].state,'review');
    assert.equal((await send({...save,confirmed:true})).status,200);
    assert.equal(rows[0].state,'ready');
    assert.equal(rows[0].content.scan.count,1);
    assert.equal(rows[0].content.scan.printed.coefficient,3);
  }
});

test('temporary outages retry only the affected generation stage',async()=>{
  for(const stage of ['generate','review','embed','originality']) {
    const {send,rows,calls}=harness('prof',true,[{document_id:id,exercise_no:1,score:.9}],[],true,[stage]);
    rows.push({id,owner_id:'teacher',kind:'source',state:'ready',content:{...doc,exercises:[{...exercise,question:'Source'}]}});
    const response=await send({action:'generate',plan:spec,ids:[id]});
    assert.equal(response.status,200,stage);
    assert.deepEqual(calls.map(c=>c.action),['generate','review','embed','originality'].flatMap(a=>a===stage?[a,a]:[a]));
    assert.equal(rows.length,2);
    assert.equal(rows[1].state,'review');
  }
});

test('persistent service outage stops without publishing an unchecked exercise',async()=>{
  const {send,rows,calls}=harness('prof',true,[],[],true,Array(6).fill('review'));
  rows.push({id,owner_id:'teacher',kind:'source',state:'ready',content:{...doc,exercises:[{...exercise,question:'Source'}]}});
  const response=await send({action:'generate',plan:spec,ids:[id]});
  assert.equal(response.status,502);
  assert.equal((await response.json()).error,'unavailable');
  assert.deepEqual(calls.map(c=>c.action),['generate','review','review']);
  assert.equal(rows[1].state,'failed');
});
