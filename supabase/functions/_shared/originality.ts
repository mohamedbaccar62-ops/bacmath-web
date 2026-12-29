import { modes, type Exercise, type Paper } from './teacher.ts';

type Match = {document_id:string; exercise_no:number; score:number};
type Reference = {id:string; kind:string; content:Paper};
type Checks = {
  embed:(input:string[])=>Promise<number[][]>;
  nearest:(vector:number[])=>Promise<Match[]>;
  compare:(pairs:string[][])=>Promise<boolean[]>;
};

// Keep the exact input format used when indexing imported papers.
export const embeddingText=(e:Exercise)=>(e.chapter+' — '+e.question).slice(0,3000);
const textKey=(q:string)=>q.toLowerCase().replace(/^\s*exercice\s*\d+\s*(?:\([\d,.]+\s*(?:points?|pts?)\))?\s*[:.\-–]?\s*/i,'')
  .replace(/[−–]/g,'-').replace(/\s/g,'').replace(/[.;]+$/,'');
const pattern=(key:string)=>key.replace(/[\p{N}]+/gu,'#');
const cosine=(a:number[],b:number[])=>a.reduce((sum,x,i)=>sum+x*b[i],0);

// A cosine score only selects candidates. Similar setups can ask different questions.
export async function checkOriginality(doc:Paper, mode:string|undefined, library:Reference[],
  extra:Exercise[], checks:Checks) {
  const variant=mode===modes[0];
  const current=doc.exercises;
  const keys=current.map(e=>textKey(e.question));
  const shapes=keys.map(pattern);
  const repeated=(key:string)=>keys.includes(key)||(!variant&&shapes.includes(pattern(key)));
  if(new Set(shapes).size!==current.length) throw Error('duplicate');
  for(const row of library) {
    if(row.content.exercises.some(e=>repeated(textKey(e.question)))) throw Error('duplicate');
  }
  // Groupe B deliberately preserves the reasoning of the original paper.
  if(variant) return;

  const vectors=await checks.embed(current.map(embeddingText));
  const sources=new Map(library.filter(r=>r.kind==='source').map(r=>[r.id,r.content.exercises]));
  const candidates=current.map(()=>new Map<string,number>());
  function consider(i:number,e:Exercise,score:number) {
    if(score>=0.72) candidates[i].set(e.question,score);
  }
  if(sources.size) {
    await Promise.all(vectors.map(async(v,i)=>{
      for(const m of await checks.nearest(v)) {
        const e=sources.get(m.document_id)?.[m.exercise_no-1];
        if(e) consider(i,e,m.score);
      }
    }));
  }
  // Generated references and unsaved replacement targets have no stored vectors.
  for(let start=0;start<extra.length;start+=30) {
    const batch=extra.slice(start,start+30);
    const refs=await checks.embed(batch.map(embeddingText));
    vectors.forEach((v,i)=>refs.forEach((ref,j)=>consider(i,batch[j],cosine(v,ref))));
  }
  const pairs:string[][]=[];
  current.forEach((e,i)=>{
    for(let j=0;j<i;j++) {
      if(cosine(vectors[i],vectors[j])>=0.72) pairs.push([e.question,current[j].question]);
    }
    for(const [question] of [...candidates[i]].sort((a,b)=>b[1]-a[1]).slice(0,3))
      pairs.push([e.question,question]);
  });
  // Bound the evaluator context. Never include solutions or teacher identifiers.
  for(let i=0;i<pairs.length;) {
    const batch:string[][]=[];
    let size=0;
    while(i<pairs.length && batch.length<12 && size+pairs[i][0].length+pairs[i][1].length<=36000) {
      const pair=pairs[i++];
      size+=pair[0].length+pair[1].length;
      batch.push(pair);
    }
    if(!batch.length) throw Error("originality");
    const verdict=await checks.compare(batch);
    if(!Array.isArray(verdict)||verdict.length!==batch.length||verdict.some(x=>typeof x!=='boolean'))
      throw Error('originality');
    if(verdict.some(Boolean)) throw Error('duplicate');
  }
}
