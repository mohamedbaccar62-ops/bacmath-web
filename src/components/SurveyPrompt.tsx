import { useCallback, useEffect, useState } from 'react';
import { fr } from '../lib/fr';
import { supabase } from '../lib/supabase';
import SurveyForm from './SurveyForm';

/** Nombre de « Plus tard » avant de ne plus montrer la carte. */
const MAX_DISMISSALS = 3;
/** Documents terminés nécessaires pour être éligible. */
const MIN_DONE_JOBS = 2;
const DISMISS_KEY = 'feedback_survey_dismissed';

function readDismissals(): number {
  try {
    const raw = window.localStorage.getItem(DISMISS_KEY);
    const value = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function writeDismissals(value: number) {
  try {
    window.localStorage.setItem(DISMISS_KEY, String(value));
  } catch {
    /* navigation privée : le compteur ne persiste pas, la carte reste utilisable */
  }
}

interface SurveyPromptProps {
  userId: string;
  /** Incrémenté chaque fois qu'un job de la conversation passe à `done`. */
  finishedTick: number;
  /** Recharge le profil pour que le badge de crédits suive tout de suite. */
  onReward: () => void;
}

/**
 * Enquête avec récompense : carte au-dessus du Composer, et une seule fois en
 * modal quand un document vient de se terminer.
 * Éligible si l'utilisateur a ≥ 2 jobs `done`, aucune ligne dans `feedback`,
 * et moins de 3 refus enregistrés localement.
 */
export default function SurveyPrompt({ userId, finishedTick, onReward }: SurveyPromptProps) {
  const [eligible, setEligible] = useState(false);
  const [dismissed, setDismissed] = useState(readDismissals);
  const [hideCard, setHideCard] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [doneRes, ownRes] = await Promise.all([
        supabase
          .from('jobs')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId)
          .eq('status', 'done'),
        supabase.from('feedback').select('id').eq('user_id', userId).limit(1),
      ]);
      if (!active) return;
      if (doneRes.error || ownRes.error) {
        setEligible(false);
        return;
      }
      setEligible((doneRes.count ?? 0) >= MIN_DONE_JOBS && (ownRes.data ?? []).length === 0);
    })();
    return () => {
      active = false;
    };
  }, [userId, finishedTick]);

  const showCard = eligible && !hideCard && dismissed < MAX_DISMISSALS;

  // Modal : uniquement quand un document vient de se terminer, et pas à l'ouverture.
  useEffect(() => {
    if (finishedTick > 0 && showCard) setOpen(true);
  }, [finishedTick, showCard]);

  const dismiss = useCallback(() => {
    const next = Math.min(dismissed + 1, MAX_DISMISSALS);
    setDismissed(next);
    writeDismissals(next);
    setOpen(false);
  }, [dismissed]);

  const recorded = () => {
    setHideCard(true);
    onReward();
  };

  return (
    <>
      {showCard && (
        <div className="mx-3 mt-2 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 lg:mx-0 lg:mb-2 lg:mt-0">
          <p className="text-sm font-semibold text-slate-900">{fr.survey.title}</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">{fr.survey.body}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="tap inline-flex items-center justify-center rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 lg:min-h-0 lg:py-1.5"
            >
              {fr.survey.answer}
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="tap inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 lg:min-h-0 lg:py-1.5"
            >
              {fr.survey.later}
            </button>
          </div>
        </div>
      )}

      {open && (
        <SurveyForm onRecorded={recorded} onClose={() => setOpen(false)} />
      )}
    </>
  );
}
