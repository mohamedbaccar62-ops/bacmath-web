import type { GenerationOptions } from '../../supabase/functions/_shared/options.ts';
export * from '../../supabase/functions/_shared/options.ts';

import type { JobStatus } from './types';

/** Longueur maximale du prompt libre (identique à la Edge Function). */
export const MAX_PROMPT_LENGTH = 1500;

/** Contact affiché sur la page "Mon compte" pour le rechargement des crédits. */
export const CONTACT = 'contact@bacmath.tn';

/** Ordre des étapes d'une génération, pour le suivi de progression. */
export const JOB_STEPS = [
  'queued',
  'searching',
  'writing',
  'reviewing',
  'compiling',
] as const;

export type JobStep = (typeof JOB_STEPS)[number];

/** Le compteur de caractères n'apparaît qu'au-delà de ce seuil (mobile). */
export const COUNTER_FROM = 1000;

/** État initial du Composer envoyé par les cartes d'exemple de l'écran d'accueil. */
export interface ComposerPrefill extends GenerationOptions {
  freeText: string;
  /** Identifiant croissant : réapplique l'exemple même s'il est cliqué deux fois. */
  key: number;
}

export const TERMINAL_STATUSES: JobStatus[] = ['done', 'error'];

export const isTerminal = (status: JobStatus): boolean =>
  TERMINAL_STATUSES.includes(status);
