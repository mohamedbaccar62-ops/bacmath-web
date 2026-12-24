import test from 'node:test';
import assert from 'node:assert/strict';
import { draftKey, readDraft, saveDraft, clearSentDraft } from '../src/lib/drafts.ts';

const key = draftKey('student', 'a');
const draft = { type: 'Exercice', chapters: ['Probabilités'], difficulty: 'Moyen',
  withSolution: false, points: 5, freeText: 'Arbre pondéré' };

test('restore text and choices only for the same account and conversation', () => {
  const storage = new Map();
  globalThis.sessionStorage = {
    setItem: (k, v) => storage.set(k, v),
    getItem: (k) => storage.get(k),
    removeItem: (k) => storage.delete(k),
  };
  saveDraft(key, draft);
  assert.deepEqual(readDraft(key), draft);
  assert.equal(readDraft(draftKey('student', 'b')), null);
  assert.equal(readDraft(draftKey('student')), null);
  assert.equal(readDraft(draftKey('other', 'a')), null);
  const next = { ...draft, freeText: 'Autre question' };
  saveDraft(key, next);
  clearSentDraft(key, draft);
  assert.deepEqual(readDraft(key), next);
  clearSentDraft(key, next);
  assert.equal(readDraft(key), null);
  storage.set(key, '{');
  assert.equal(readDraft(key), null);
  storage.set(key, JSON.stringify({ ...draft, points: '5' }));
  assert.equal(readDraft(key), null);
  delete globalThis.sessionStorage;
});

test('blocked storage does not prevent typing or submitting', () => {
  saveDraft(key, draft);
  assert.equal(readDraft(key), null);
  clearSentDraft(key, draft);
});
