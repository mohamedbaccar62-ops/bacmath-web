import type { Chapter, Difficulty, DocumentType } from './constants';

export interface PromptInput {
  type: DocumentType;
  /** Vide = « Auto » : aucun chapitre n'est mentionné dans le prompt. */
  chapters: Chapter[];
  /** `null` = « Auto » : aucun niveau n'est imposé. */
  difficulty: Difficulty | null;
  withSolution: boolean;
  /** `null` = « Standard » : aucun barème n'est imposé. */
  points: number | null;
  /** Précisions libres de l'utilisateur (facultatif). */
  freeText: string;
}

/** Consigne finale toujours ajoutée : le document doit sortir en PDF. */
const PDF_INSTRUCTION = 'Fournis le document en PDF.';

/** Assemble les morceaux en phrases propres (sans coller deux phrases). */
function joinParts(parts: string[]): string {
  return parts
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .reduce((acc, part) => {
      if (acc.length === 0) return part;
      const separator = /[.!?…]$/.test(acc) ? ' ' : '. ';
      return `${acc}${separator}${part}`;
    }, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Construit UN prompt français à partir des contrôles du Composer.
 * C'est ce texte qui est envoyé à la Edge Function `generate`.
 *
 * Règle : un contrôle resté sur « Auto » / « Standard » ne produit aucune
 * mention (ni chapitre, ni niveau, ni points). Et si l'utilisateur n'a saisi
 * que du texte libre, ce texte part tel quel : c'est l'agent qui décide du
 * reste (y compris s'il s'agit de mathématiques).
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
  const text = freeText.trim();
  const nothingChosen = list.length === 0 && difficulty === null && points === null;

  if (nothingChosen && text.length > 0) {
    return joinParts([text, PDF_INSTRUCTION]);
  }

  let subject: string;
  if (type === 'Examen complet') {
    subject = `un examen complet de 4 exercices${list ? ` (${list})` : ''}`;
  } else if (type === 'Devoir') {
    subject = `un devoir surveillé${list ? ` de ${list}` : ''}`;
  } else {
    subject = `un exercice${list ? ` de ${list}` : ''}`;
  }

  const base = `Génère ${subject} type Bac sciences expérimentales`;
  const extras: string[] = [];

  if (points !== null) {
    extras.push(
      type === 'Examen complet' ? `barème total sur ${points} points` : `sur ${points} points`,
    );
  }
  if (difficulty !== null) extras.push(`niveau ${difficulty}`);
  if (withSolution) {
    extras.push(
      type === 'Examen complet' ? 'avec le corrigé détaillé' : 'avec son corrigé détaillé',
    );
  }

  const intro = extras.length > 0 ? `${base}, ${extras.join(', ')}.` : `${base}.`;

  return joinParts([intro, text, PDF_INSTRUCTION]);
}
