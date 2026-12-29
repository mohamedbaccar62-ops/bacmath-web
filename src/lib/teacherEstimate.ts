import { levels, type Exercise, type Slot } from '../../supabase/functions/_shared/teacher.ts';

// Planning weights allocate an existing time budget. They never grade an exercise.
export function timeBudget(slots:Slot[],minutes:number) {
  const allMarked=slots.every(s=>s.points>0);
  const weights=slots.map(s=>(allMarked?s.points:1)*
    (s.level==='Difficile'?1.4:s.level==='Type Bac'?1.2:s.level==='Facile'?0.8:1));
  const sum=weights.reduce((a,b)=>a+b,0);
  let used=0,assigned=0;
  return weights.map(weight=>{
    used+=weight;
    const next=Math.round(minutes*used/sum);
    const share=next-assigned;
    assigned=next;
    return share;
  });
}

const count=(s:string,re:RegExp)=>s.match(re)?.length??0;

// Rough classroom planning estimates, not measured student completion times.
// Marks and requested difficulty intentionally do not influence text assessment.
export function estimateExercise(question:string,bac:boolean) {
  const q=question.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
    .replace(/^\s*exercice\s*\d+\s*(?:\([\d,.]+\s*(?:points?|pts?)\))?\s*[:.\-–]?/,'').trim();
  if(!q||/^\[.*(?:illisible|verifier).*\]$/.test(q)) return null;
  const proofs=count(q,/\b(?:(?:montr|demontr|prouv|justifi)(?:er|ez)|etablir|etablissez)\b/g);
  const reasoning=count(q,/\b(?:recurrence|absurde|contraposee|optimiser|modeliser|unicite|parametre|condition necessaire et suffisante)\b/g);
  const extended=count(q,/\b(?:resoudre|resolvez|(?:etudi|trac|interpret|discut|dress|determin|represent)(?:er|ez)|(?:construi|dedui)(?:re|sez))\b/g);
  const direct=count(q,/\b(?:(?:calcul|verifi|donn|simplifi|complet|precis|identifi|exprim|compar)(?:er|ez)|ecrire|ecrivez|lire|lisez)\b/g);
  const labels=count(q,/(?:^|\n)\s*(?:\d{1,2}[.)]\s*(?:[a-z]\))?|[a-z]\))(?=\s|\p{L})/gu);
  const steps=Math.max(1,labels,direct+extended+proofs,count(q,/\?/g));
  const complexity=2*proofs+extended+3*reasoning;
  const rank=complexity>=8||reasoning>=2?3:complexity>=4?2:
    complexity||steps>=4?1:0;
  const reading=Math.ceil(q.length/250);
  const minutes=reading+steps*2+extended*2+proofs*4+reasoning*4;
  return {minutes,steps,proofs,reasoning,rank,level:levels[rank===2&&!bac?3:rank]};
}

export function estimatePaper(exercises:Pick<Exercise,'question'>[],bac:boolean) {
  const items=exercises.map(e=>estimateExercise(e.question,bac));
  const known=items.filter(e=>e!==null);
  const work=known.reduce((n,e)=>n+e.minutes,0);
  const rank=work?Math.round(known.reduce((n,e)=>n+e.rank*e.minutes,0)/work):0;
  const review=Math.ceil(work/10);
  const total=work+review;
  const suggested=total<15?total:Math.round(total/5)*5;
  return {items,work,review,level:levels[rank===2&&!bac?3:rank],
    complete:work>0&&known.length===items.length,
    low:Math.floor(total*0.8),high:Math.ceil(total*1.2),suggested};
}
