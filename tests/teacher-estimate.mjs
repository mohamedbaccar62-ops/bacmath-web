import test from 'node:test';
import assert from 'node:assert/strict';
import {estimateExercise,estimatePaper,timeBudget} from '../src/lib/teacherEstimate.ts';

const simple={question:'1) Calculer 4 + 5.'};
const proof={question:'Montrer par récurrence que la suite est positive.'};

test('reasoning increases effort independent of the requested level, answer or marks',()=>{
  const direct=estimateExercise(simple.question,true);
  const advanced=estimateExercise(proof.question,true);
  assert.ok(advanced.minutes>direct.minutes);
  assert.equal(advanced.level,'Type Bac');
  assert.equal(advanced.proofs,1);
  assert.equal(estimateExercise(proof.question,false).level,'Difficile');
  assert.deepEqual(estimatePaper([{...simple,points:20,level:'Difficile',answer:proof.question}],true),
    estimatePaper([simple],true));
});

test('recognizes numbered subquestions, accents and single-line exercise headings',()=>{
  const e=estimateExercise('Exercice 1 (4 points) : Démontrer puis justifier.',true);
  assert.equal(e.proofs,2);
  assert.deepEqual(estimateExercise('Montrez par récurrence que la suite est positive.',true),estimateExercise(proof.question,true));
  assert.equal(estimateExercise('1) a) Calculer x.\nb) Calculer y.\n2) Comparer.',true).steps,3);
  assert.equal(estimateExercise('Exercice 1',true),null);
});

test('partial and illegible drafts never get a full duration recommendation in the editor',()=>{
  for(const question of ['','  ','[illisible]','[Figure à vérifier]'])
    assert.equal(estimatePaper([proof,{question}],true).complete,false);
  assert.equal(estimatePaper([],false).complete,false);
});

test('budget honors total minutes, marks, level and unmarked series',()=>{
  const slots=[{level:'Facile',points:5},{level:'Difficile',points:15}];
  const parts=timeBudget(slots,61);
  assert.equal(parts[0]+parts[1],61);
  assert.ok(parts[1]>parts[0]*3);
  assert.deepEqual(timeBudget(slots.map(x=>({...x,points:0})),55),[20,35]);
  assert.deepEqual(timeBudget([],20),[]);
});

test('paper includes review time and recommendations stay within the displayed range',()=>{
  for(let n=1;n<=30;n++){
    const result=estimatePaper(Array(n).fill(proof),true);
    assert.ok(result.complete);
    assert.equal(result.review,Math.ceil(result.work/10));
    assert.ok(result.low<=result.suggested&&result.suggested<=result.high);
  }
});
