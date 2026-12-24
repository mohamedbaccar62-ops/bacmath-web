/** Chapitres du programme — Sciences Expérimentales. Liste éditable. */
export const CHAPTERS = [
  'Nombres complexes',
  'Suites numériques',
  'Fonction logarithme',
  'Fonction exponentielle',
  'Calcul intégral',
  'Probabilités',
  'Géométrie dans l’espace',
] as const;

export type Chapter = (typeof CHAPTERS)[number];

export const DIFFICULTIES = ['Facile', 'Moyen', 'Type Bac', 'Difficile'] as const;

export type Difficulty = (typeof DIFFICULTIES)[number];

/** Types de document demandés. "Exercice" est le seul autorisé pour un étudiant. */
export const DOCUMENT_TYPES = ['Exercice', 'Devoir', 'Examen complet'] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number];

/** Barèmes proposés dans le Composer. `null` = « Auto » : aucun barème imposé. */
export const POINTS_OPTIONS = [2, 3, 4, 5, 6, 8, 10, 20] as const;

export interface GenerationOptions {
  type: DocumentType;
  chapters: Chapter[];
  difficulty: Difficulty | null;
  withSolution: boolean;
  points: number | null;
}

// Ne transmettre au workflow que les champs et valeurs reconnus.
export function parseOptions(input: unknown): GenerationOptions | null {
  if (!input || typeof input !== 'object') return null;
  const { type, chapters, difficulty, withSolution, points } = input as GenerationOptions;
  if (!DOCUMENT_TYPES.includes(type) || !Array.isArray(chapters) ||
      chapters.length > (type === 'Examen complet' ? CHAPTERS.length : 1) ||
      !chapters.every((chapter) => CHAPTERS.includes(chapter)) ||
      (difficulty !== null && !DIFFICULTIES.includes(difficulty)) ||
      typeof withSolution !== 'boolean' ||
      (points !== null && !(POINTS_OPTIONS as readonly number[]).includes(points)) ||
      (type === 'Examen complet' && points !== null && points !== 20)) return null;
  return { type, chapters, difficulty, withSolution, points };
}
