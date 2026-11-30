import type { Chapter, Difficulty, DocumentType } from './constants';

export interface PromptInput {
  type: DocumentType;
  /** Un seul chapitre pour un exercice / devoir, plusieurs pour un examen complet. */
  chapters: Chapter[];
  difficulty: Difficulty;
  withSolution: boolean;
  points: number;
  /** Précisions libres de l'utilisateur (facultatif). */
  freeText: string;
}

/**
 * Construit UN prompt français à partir des contrôles du Composer.
 * C'est ce texte qui est envoyé à la Edge Function `generate`.
 */
export function buildPrompt({
  type,
  chapters,
  difficulty,
  withSolution,
  points,
  freeText,
}: PromptInput): string {
  const list = chapters.join(', ');
  const solution = withSolution;

  let intro: string;
  if (type === 'Examen complet') {
    intro = `Génère un examen complet de 4 exercices type Bac sciences expérimentales${
      list ? ` (${list})` : ''
    }, niveau ${difficulty}, barème total sur ${points} points${
      solution ? ', avec le corrigé détaillé' : ''
    }.`;
  } else if (type === 'Devoir') {
    intro = `Génère un devoir surveillé de ${list || 'mathématiques'} (${points} points), niveau ${difficulty}, type Bac sciences expérimentales${
      solution ? ', avec son corrigé détaillé' : ''
    }.`;
  } else {
    intro = `Génère un exercice de ${list || 'mathématiques'} (${points} points), niveau ${difficulty}, type Bac sciences expérimentales${
      solution ? ', avec son corrigé détaillé' : ''
    }.`;
  }

  return [intro, freeText.trim(), 'Fournis le document en PDF.']
    .filter((part) => part.length > 0)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}
