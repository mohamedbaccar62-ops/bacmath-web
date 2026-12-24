// node --experimental-strip-types --test tests/generation-options.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPrompt, wantsSolution } from '../src/lib/promptBuilder.ts';
import { parseOptions } from '../supabase/functions/_shared/options.ts';
import { fr } from '../src/lib/fr.ts';

const options = { type: 'Exercice', chapters: [], difficulty: null, withSolution: true, points: null };

test('free text keeps correction and document preferences', () => {
  const input = { ...options, freeText: 'Probabilités. Fournis le document en PDF. Fournis le document en PDF.' };
  assert.equal(buildPrompt(input), 'Probabilités. Avec corrigé détaillé. Fournis le document en PDF.');
  assert.match(buildPrompt({ ...input, withSolution: false }), /Sans corrigé/);
  assert.match(buildPrompt({ ...input, type: 'Devoir' }), /devoir surveillé/);
  assert.equal(wantsSolution('Exercice sans corrigé', true), false);
  assert.equal(wantsSolution('Une équation sans solution', true), true);
  assert.equal(wantsSolution('Probabilités. Sans solution.', true), false);
});

test('all presets pass server validation, with only form fields forwarded', () => {
  for (const { prefill } of [...fr.chat.examples, ...fr.chat.studentExamples]) {
    const { freeText, ...expected } = prefill;
    assert.deepEqual(parseOptions({ ...prefill, role: 'prof' }), expected);
    assert.ok(buildPrompt({ ...expected, freeText }).endsWith('Fournis le document en PDF.'));
  }
});

test('reject invalid choices before creating a job', () => {
  for (const change of [
    { type: 'Examen complet', points: 5 }, { points: '5' }, { chapters: ['unknown'] },
    { difficulty: 'unknown' }, { withSolution: 'false' }, { type: 'other' },
  ]) assert.equal(parseOptions({ ...options, ...change }), null);
});
