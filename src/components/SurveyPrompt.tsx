import { useCallback, useEffect, useState } from 'react';
import { Gift, Sparkles } from 'lucide-react';
import { fr } from '@/lib/fr';
import { supabase } from '@/lib/supabase';
import SurveyForm from '@/components/SurveyForm';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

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
        <Card className="mb-2 border-amber-200 bg-amber-50 p-4 shadow-none">
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600"
            >
              <Gift className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-sm font-semibold leading-snug text-amber-950">
                  {fr.survey.title}
                </p>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-200 bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                  <Sparkles aria-hidden="true" className="h-3 w-3" />
                  +3 crédits
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-amber-900/80">{fr.survey.body}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={() => setOpen(true)}>
                  {fr.survey.answer}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={dismiss}
                  className="border-amber-200 bg-white/70 text-amber-900 hover:bg-white"
                >
                  {fr.survey.later}
                </Button>
              </div>
            </div>
          </div>
        </Card>
      )}

      {open && <SurveyForm onRecorded={recorded} onClose={() => setOpen(false)} />}
    </>
  );
}
