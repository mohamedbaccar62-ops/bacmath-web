import assert from 'node:assert/strict';
import test from 'node:test';
import {checkOriginality,embeddingText} from '../supabase/functions/_shared/originality.ts';

const exercise=question=>({chapter:'Suites',question,answer:'Réponse confidentielle',points:10});
const first=exercise('Soit u₀=2 et uₙ₊₁=3uₙ+1. Prouver que cette suite est croissante.');
const other=exercise('Montrer par récurrence la croissance de la suite donnée.');
const doc=(...exercises)=>({exercises});
const library=[{id:'own',kind:'source',content:doc(first)}];
const check=(checks,items=[other],extra=[])=>checkOriginality(doc(...items),'Création originale',library,extra,checks);

test('compares only matched teacher questions and never sends answers',async()=>{
  const checks={
    embed:async texts=>{assert.deepEqual(texts,[embeddingText(other)]);return [[1,0]]},
    nearest:async()=>[
      {document_id:'foreign',exercise_no:1,score:1},
      {document_id:'own',exercise_no:1,score:0.75}],
    compare:async pairs=>{assert.deepEqual(pairs,[[other.question,first.question]]);return [true]}
  };
  await assert.rejects(check(checks),/duplicate/);
  await check({...checks,compare:async()=>[false]});
  await assert.rejects(check({...checks,compare:async()=>[]}),/originality/);
});

test('same-topic high scores need confirmation and weak matches skip the judge',async()=>{
  const checks={
    embed:async()=>[[1,0]],
    nearest:async()=>[{document_id:'own',exercise_no:1,score:0.96}],
    compare:async()=>[false]
  };
  await check(checks);
  await check({...checks,nearest:async()=>[{document_id:'own',exercise_no:1,score:0.4}],
    compare:async()=>assert.fail('irrelevant match')});
});

test('Groupe B permits changed numbers, never exact copies',async()=>{
  const altered=exercise(first.question.replace('2','7'));
  await checkOriginality(doc(altered),'Variante',library,[],{});
  await assert.rejects(checkOriginality(doc(first),'Variante',library,[],{}),/duplicate/);
  await assert.rejects(check({},[altered]),/duplicate/);
  await assert.rejects(checkOriginality(doc(altered),'Création originale',
    [{...library[0],kind:'generation'}],[],{}),/duplicate/);
});

test('compares within a paper and with unindexed references',async()=>{
  const checks={embed:async texts=>texts.map(()=>[1,0]),nearest:async()=>[],compare:async()=>[true]};
  await assert.rejects(check(checks,[other,exercise('Démontrer la croissance de cette suite.')]),/duplicate/);
  await assert.rejects(check(checks,[other],[first]),/duplicate/);
});
