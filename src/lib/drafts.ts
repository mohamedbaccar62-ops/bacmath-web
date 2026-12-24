import { parseOptions } from '../../supabase/functions/_shared/options.ts';
import type { PromptInput } from './promptBuilder';

export function draftKey(userId: string, conversationId?: string) {
  return `bacmath:draft:${userId}:${conversationId ?? 'new'}`;
}

export function readDraft(key: string): PromptInput | null {
  try {
    const draft = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    const options = parseOptions(draft);
    return options && typeof draft.freeText === 'string'
      ? { ...options, freeText: draft.freeText }
      : null;
  } catch {
    return null;
  }
}

export function saveDraft(key: string, draft: PromptInput) {
  try {
    if (!draft.freeText && draft.type === 'Exercice' && !draft.chapters.length &&
        draft.difficulty === null && draft.points === null && draft.withSolution) {
      sessionStorage.removeItem(key);
    } else {
      sessionStorage.setItem(key, JSON.stringify(draft));
    }
  } catch {
    // Le formulaire reste utilisable si le navigateur bloque le stockage.
  }
}

export function clearSentDraft(key: string, sent: PromptInput) {
  // L’élève peut déjà avoir commencé sa prochaine demande.
  const current = readDraft(key);
  if (current && JSON.stringify(current) === JSON.stringify(sent)) {
    try {
      sessionStorage.removeItem(key);
    } catch {
      // Stockage indisponible.
    }
  }
}
