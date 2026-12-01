import type { JobStatus } from './types';

/** Longueur maximale du prompt libre (identique à la Edge Function). */
export const MAX_PROMPT_LENGTH = 1500;

/** Contact affiché sur la page "Mon compte" pour le rechargement des crédits. */
export const CONTACT = 'contact@bacmath.tn';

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

/** Ordre des étapes d'une génération, pour le suivi de progression. */
export const JOB_STEPS = [
  'queued',
  'searching',
  'writing',
  'reviewing',
  'compiling',
] as const;

export type JobStep = (typeof JOB_STEPS)[number];

/** Barèmes proposés dans le Composer. `null` = « Auto » : aucun barème imposé. */
export const POINTS_OPTIONS = [2, 3, 4, 5, 6, 8, 10, 20] as const;

/** Le compteur de caractères n'apparaît qu'au-delà de ce seuil (mobile). */
export const COUNTER_FROM = 1000;

/** État initial du Composer envoyé par les cartes d'exemple de l'écran d'accueil. */
export interface ComposerPrefill {
  type: DocumentType;
  chapters: Chapter[];
  /** `null` = « Auto ». */
  difficulty: Difficulty | null;
  withSolution: boolean;
  /** `null` = « Auto » : aucun barème imposé. */
  points: number | null;
  freeText: string;
  /** Identifiant croissant : réapplique l'exemple même s'il est cliqué deux fois. */
  key: number;
}

export const TERMINAL_STATUSES: JobStatus[] = ['done', 'error'];

export const isTerminal = (status: JobStatus): boolean =>
  TERMINAL_STATUSES.includes(status);
