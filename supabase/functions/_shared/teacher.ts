const upper=['Mathématiques','Sciences expérimentales','Sciences techniques','Sciences de l’informatique','Économie et gestion','Lettres','Sport'];
export const tracks=[
  ['Tronc commun','Sport'],
  ['Sciences','Technologies de l’informatique','Économie et services','Lettres','Sport'],
  upper,upper
];
export const classes=tracks.map((sections,i)=>sections.map(s=>(i===0?'1re':(i+1)+'e')+' '+s));
export const defaultClass='4e Sciences expérimentales';
export function schoolClass(value:unknown):string {
  if(value===undefined) return defaultClass;
  if(typeof value!=='string'||!classes.some(group=>group.includes(value))) throw Error('invalid class');
  return value;
}
export function classLabel(value?:string) {
  return schoolClass(value).replace(/^1re /,'1ʳᵉ ').replace(/^([234])e /,'$1ᵉ ');
}
export const formats = ['Devoir de contrôle','Devoir de synthèse','Série','Examen blanc','Corrigé'] as const;
export const levels = ['Facile','Moyen','Type Bac','Difficile'] as const;
export type Slot = {chapter:string; level:string; points:number};
export type Exercise = {level?:string; locked?:boolean; chapter:string; question:string; answer:string; points:number};
export type Paper = {scan?:import('./photoPages.ts').ScanInfo;schoolClass?:string; title:string; format:string; term:number; minutes:number; exercises:Exercise[]};
export const modes=['Variante','Inspiré de mon style','Création originale'] as const;
export type Plan = {schoolClass?:string; slots?:Slot[]; mode?:string; preserve?:boolean;format:string; term:number; minutes:number; level:string; count:number; instructions:string};
export const maxBytes = 5 * 1024 * 1024;
export function uuid(value:unknown): value is string {
  return typeof value==='string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
}
function line(v:unknown,max:number,optional=false) {
  if(typeof v!=='string'||v.length>max||(!optional&&!v.trim())) throw Error('invalid');
  return v.trim();
}
function number(v:unknown,max:number,min=0) {
  if(typeof v!=='number'||!Number.isInteger(v)||v<min||v>max) throw Error('invalid');
  return v;
}
function metadata(v:Paper|Plan) {
  if(!formats.some(x=>x===v?.format)) throw Error('invalid');
  return {...(v.schoolClass!==undefined?{schoolClass:schoolClass(v.schoolClass)}:{}),format:v.format,term:number(v.term,3,1),minutes:number(v.minutes,300)};
}
export function plan(v:Plan):Plan {
  if(!levels.some(x=>x===v?.level)||v.format==='Corrigé') throw Error('invalid');
  const mode=v.mode??modes[1];
  if(!modes.some(x=>x===mode)) throw Error('invalid');
  const count=number(v.count,8,1);
  const settings={...metadata(v),mode,preserve:v.preserve===true,level:v.level,count,instructions:line(v.instructions,600,true)};
  if(v.slots===undefined) return settings;
  if(!Array.isArray(v.slots)||v.slots.length!==count) throw Error('invalid');
  const slots=v.slots.map(slot=>{
    if(!levels.some(level=>level===slot?.level)) throw Error('invalid');
    return {chapter:line(slot.chapter,120),level:slot.level,points:marks(slot.points)};
  });
  if(v.format!=='Série' && (slots.some(x=>!x.points)||slots.reduce((n,x)=>n+x.points,0)!==20)) throw Error('marks');
  return {...settings,slots};
}
function marks(points:number) {
  return number(typeof points==='number'?points*4:NaN,80)/4;
}
export function paper(v:Paper):Paper {
  const meta=metadata(v);
  if(!Array.isArray(v.exercises)||!v.exercises.length||v.exercises.length>30) throw Error('invalid');
  const exercises=v.exercises.map(e=>({
    chapter:line(e?.chapter,120),question:line(e?.question,6000),answer:line(e?.answer,8000,true),
    points:marks(e.points),
    ...(e.locked===true?{locked:true}:{}),
    ...(levels.some(level=>level===e.level)?{level:e.level}:{})
  }));
  return {...meta,title:line(v.title,160),exercises};
}
export function validateGeneration(v:Paper,p:Plan,sources:Paper[]) {
  const doc=paper({...v,schoolClass:p.schoolClass});
  if(doc.exercises.length!==p.count||doc.exercises.some(e=>!e.answer)) throw Error('invalid');
  doc.exercises=doc.exercises.map(({chapter,question,answer,points},i)=>{
    const slot=p.slots?.[i];
    if(slot && (slot.points!==points||slot.chapter.toLowerCase()!==chapter.toLowerCase())) throw Error('structure');
    return {chapter,question,answer,points,...(slot?{level:slot.level}:{})};
  });
  if(p.format!=='Série' && doc.exercises.reduce((sum,e)=>sum+e.points,0)!==20) throw Error('invalid');
  const key=(s:string)=>s.toLowerCase().replace(/\s/g,'');
  if(p.preserve) {
    const template=sources[0];
    const labels=(s:string)=>Array.from(s.matchAll(/^\s*((?:\d+[.)]\s*)?(?:[a-z]\))|\d+[.)])/gmi),m=>m[1].replace(/\s/g,'').replace(/\./g,')')).join(',');
    if(!template||template.exercises.length!==doc.exercises.length||template.exercises.some((e,i)=>
      labels(e.question)!==labels(doc.exercises[i].question))) throw Error('structure');
  }
  const shape=(s:string)=>key(s).replace(/[0-9₀-₉⁰¹²³⁴⁵⁶⁷⁸⁹]+/g,'#');
  const shapes=new Set(sources.flatMap(s=>s.exercises.map(e=>shape(e.question))));
  const seen=new Set(sources.flatMap(s=>s.exercises.map(e=>key(e.question))));
  for(const e of doc.exercises) {
    if(p.mode!==modes[0]&&shapes.has(shape(e.question))) throw Error('duplicate');
    shapes.add(shape(e.question));
    if(seen.has(key(e.question))) throw Error('duplicate');
    seen.add(key(e.question));
  }
  return {...doc,...metadata(p)};
}

// Keep the style summary descriptive. Explicit choices in the plan take precedence.
export function teachingStyle(papers:Paper[]) {
  const exercises=papers.flatMap(p=>p.exercises);
  if(!exercises.length) return null;
  const verbs=['calculer','montrer','déterminer','justifier','déduire','résoudre','étudier','tracer'];
  const counts=verbs.map(verb=>({verb,count:exercises.filter(e=>e.question.toLowerCase().includes(verb)).length}));
  const answers=exercises.filter(e=>e.answer.trim());
  return {
    documents: papers.length,
    exercicesParSujet: Math.round(exercises.length/papers.length),
    verbesFréquents: counts.filter(x=>x.count).sort((a,b)=>b.count-a.count).slice(0,4).map(x=>x.verb),
    caractèresParCorrigé: answers.length?Math.round(answers.reduce((n,e)=>n+e.answer.length,0)/answers.length):null,
    barèmes: papers.slice(0,4).map(p=>p.exercises.map(e=>e.points))
  };
}

export function normalizeVectors(raw:unknown,expected:number) {
  if(!Array.isArray(raw)||raw.length!==expected) throw Error('embedding');
  return raw.map((v:unknown)=>{
    if(!Array.isArray(v)||v.length!==1024||!v.every(Number.isFinite)) throw Error('embedding');
    const norm=Math.hypot(...v);
    if(!Number.isFinite(norm)||!norm) throw Error('embedding');
    return v.map(n=>n/norm);
  });
}


// Only selected exercises are sent to the model. Restore untouched exercises locally.
export function replacement(doc:Paper,target:unknown,level:string,instructions:string) {
  const indexes=doc.exercises.flatMap((e,i)=>!e.locked&&(target==='unlocked'||target===i)?[i]:[]);
  if(!indexes.length||indexes.length>8) throw Error('invalid');
  const exercises=indexes.map(i=>doc.exercises[i]);
  const slots=exercises.map(e=>({chapter:e.chapter,level:e.level??level,points:e.points}));
  const spec=plan({schoolClass:doc.schoolClass,format:'Série',term:doc.term,minutes:doc.minutes,mode:modes[1],count:slots.length,level,instructions,slots});
  return {spec,source:{...doc,exercises},merge(fresh:Paper):Paper {
    if(fresh.exercises.length!==indexes.length) throw Error('invalid');
    const result=[...doc.exercises];
    indexes.forEach((index,j)=>{result[index]=fresh.exercises[j];});
    const key=(s:string)=>s.toLowerCase().replace(/\s/g,'');
    if(indexes.some(i=>result.some((e,j)=>i!==j&&key(e.question)===key(result[i].question)))) throw Error('duplicate');
    return {...doc,exercises:result};
  }};
}
