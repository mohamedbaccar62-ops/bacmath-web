import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Gift } from 'lucide-react';
import { fr } from '@/lib/fr';
import { supabase } from '@/lib/supabase';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

/** Nombre de « Plus tard » avant de ne plus montrer la carte. */
const SurveyForm = lazy(() => import('./SurveyForm'));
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
        <Card className="mb-2 border-amber-200 bg-amber-50 p-3 shadow-none">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-amber-950">
            <Gift aria-hidden="true" className="size-5" />
            <div className="min-w-0 flex-1 basis-48">
              <p className="text-sm font-semibold">{fr.survey.title}</p>
              <p className="text-xs leading-5">{fr.survey.reward}</p>
            </div>
            <div className="ms-auto flex gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={dismiss}>
                {fr.survey.later}
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
                {fr.survey.answer}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {open && (
        <Suspense fallback={<p role="status">{fr.common.loading}</p>}>
          <SurveyForm onRecorded={recorded} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
