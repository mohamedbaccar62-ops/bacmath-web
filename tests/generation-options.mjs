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

test('written difficulty and document requests respect the account type', async () => {
  const { resolveRequest } = await import('../src/lib/promptBuilder.ts');
  const text = 'donner moi un devoir facile';
  const settings = { ...options, difficulty: 'Difficile' };
  const student = resolveRequest(settings, text, false);
  assert.equal(student.type, 'Exercice');
  assert.equal(student.difficulty, 'Facile');
  assert.doesNotMatch(buildPrompt(student), /devoir|Difficile/);
  const teacher = resolveRequest(settings, text, true);
  assert.equal(teacher.type, 'Devoir');
  assert.match(buildPrompt(teacher), /un devoir surveillé.*niveau Facile/);
  assert.equal(resolveRequest(settings, 'un exercice pour préparer un devoir', true).type, 'Exercice');
  assert.equal(resolveRequest(settings, 'pas facile', false).difficulty, 'Difficile');
});

test('job failures describe the stage without exposing provider messages', async () => {
  const { jobErrorMessage } = await import('../src/lib/fr.ts');
  assert.match(jobErrorMessage('review_failed:difficulty_mismatch:regenerated'), /niveau/);
  assert.match(jobErrorMessage('review_failed:numbering_mismatch'), /vérification/);
  assert.match(jobErrorMessage('compile_failed:http_429'), /PDF/);
  assert.match(jobErrorMessage('generation_failed:timeout'), /générateur/);
  assert.doesNotMatch(jobErrorMessage('compile_failed:private detail'), /private/);
  assert.equal(jobErrorMessage(null), fr.jobs.failed);
});
