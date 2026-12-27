import type { GenerationOptions } from './constants';

export interface PromptInput extends GenerationOptions {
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

// Un texte libre peut déjà préciser le corrigé ou provenir d'un ancien message.
export function wantsSolution(text: string, enabled: boolean): boolean {
  return enabled && !/(?:\bsans\s+(?:(?:le|les|de)\s+)?corrig[ée]s?(?!\p{L})|(?:^|[.,;!?])\s*sans\s+(?:la\s+)?solutions?\b)/iu.test(text);
}

export function buildPrompt({
  type,
  chapters,
  difficulty,
  withSolution,
  points,
  freeText,
}: PromptInput): string {
  const list = chapters.join(', ');
  const text = freeText.replace(/(?:Fournis le document en PDF\.?\s*)+$/i, '').trim();
  const withoutCorrection = !wantsSolution(text, true);
  const solution = withSolution && !withoutCorrection;
  const nothingChosen = list.length === 0 && difficulty === null && points === null;

  if (type === 'Exercice' && nothingChosen && text.length > 0) {
    const specified = /\bavec\s+(?:(?:son|le|la|une?)\s+)?corrig[ée]/i.test(text);
    const instruction = solution
      ? (specified ? '' : 'Avec corrigé détaillé')
      : (withoutCorrection ? '' : 'Sans corrigé');
    return joinParts([text, instruction, PDF_INSTRUCTION]);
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
  if (solution) {
    extras.push(
      type === 'Examen complet' ? 'avec le corrigé détaillé' : 'avec son corrigé détaillé',
    );
  } else {
    extras.push('sans corrigé');
  }

  const intro = extras.length > 0 ? `${base}, ${extras.join(', ')}.` : `${base}.`;

  return joinParts([intro, text, PDF_INSTRUCTION]);
}

// Résoudre la demande une seule fois pour le texte et les options envoyées.
export function resolveRequest(options: GenerationOptions, freeText: string, isProf: boolean): PromptInput {
  const document = /^(\s*(?:(?:donne[rz]?|génère|prépare|crée|je veux)(?:[- ]moi)?\s+)?(?:un\s+)?)(devoir(?: surveillé)?|examen complet|exercice)\b/i;
  const requested = freeText.match(document)?.[2].toLowerCase();
  let type = isProf ? options.type : 'Exercice';
  if (requested && isProf) {
    type = requested.startsWith('devoir') ? 'Devoir'
      : requested === 'exercice' ? 'Exercice' : 'Examen complet';
  }
  const level = freeText.match(/(?:^|\bniveau\s+|\b(?:devoir|exercice|examen|surveillé|complet)\s+)(facile|moyen|difficile|type bac)\b/i)?.[1];
  const difficulty = (['Facile', 'Moyen', 'Difficile', 'Type Bac'] as const)
    .find(value => value.toLowerCase() === level?.toLowerCase()) ?? options.difficulty;
  return {
    type, difficulty,
    chapters: type === 'Examen complet' ? options.chapters : options.chapters.slice(0, 1),
    points: type === 'Examen complet' ? 20 : options.points,
    withSolution: wantsSolution(freeText, options.withSolution),
    freeText: isProf ? freeText : freeText.replace(document, '$1exercice'),
  };
}
