import { useEffect, useRef, useState } from 'react';
import { fr } from '../lib/fr';
import { supabase } from '../lib/supabase';

/** Motifs proposés quand l'utilisateur met 👎. Ordre d'affichage. */
export const FEEDBACK_REASONS = [
  'wrong_math',
  'unclear_correction',
  'correction_too_short',
  'correction_too_long',
  'too_easy',
  'too_hard',
  'bad_figure',
  'other',
] as const;

export type FeedbackReason = (typeof FEEDBACK_REASONS)[number];

const MAX_COMMENT = 1000;

const chipBase =
  'tap rounded-full border px-3 py-1.5 text-xs font-medium transition-colors lg:min-h-0 lg:py-1';
const chipOff = 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50';
const chipOn = 'border-indigo-500 bg-indigo-50 text-indigo-700';

interface JobFeedbackProps {
  jobId: string;
  userId: string;
}

/**
 * Avis sur un PDF généré : 👍 / 👎, avec motifs et commentaire facultatif.
 * Un seul avis par job et par utilisateur (`job_feedback`), d'où l'état
 * « Merci pour ton avis » au lieu des boutons quand une ligne existe déjà.
 */
export default function JobFeedback({ jobId, userId }: JobFeedbackProps) {
  /** `null` = chargement (ou table indisponible) : on n'affiche rien. */
  const [saved, setSaved] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<FeedbackReason | null>(null);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Le lien « Signaler une erreur » met le focus dans la zone de texte. */
  const [focusComment, setFocusComment] = useState(false);
  const commentRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    let active = true;
    void supabase
      .from('job_feedback')
      .select('id')
      .eq('job_id', jobId)
      .eq('user_id', userId)
      .limit(1)
      .then(({ data, error: loadError }) => {
        if (!active) return;
        setSaved(loadError ? null : (data ?? []).length > 0);
      });
    return () => {
      active = false;
    };
  }, [jobId, userId]);

  useEffect(() => {
    if (open && focusComment) commentRef.current?.focus();
  }, [open, focusComment]);

  const save = async (rating: 1 | -1, chosen: FeedbackReason | null, text: string) => {
    setSending(true);
    setError(null);
    const { error: insertError } = await supabase.from('job_feedback').insert({
      job_id: jobId,
      user_id: userId,
      rating,
      reason: chosen,
      comment: text.trim() ? text.trim() : null,
    });
    setSending(false);
    if (insertError) {
      // Ligne déjà créée (double clic / autre onglet) : l'avis est bien là.
      if (insertError.code === '23505') {
        setSaved(true);
        setOpen(false);
        return;
      }
      setError(fr.feedback.error);
      return;
    }
    setSaved(true);
    setOpen(false);
  };

  if (saved === null) return null;

  if (saved) {
    return (
      <p className="mt-2 border-t border-indigo-100 pt-2 text-xs font-medium text-emerald-700">
        {fr.feedback.thanks}
      </p>
    );
  }

  if (!open) {
    return (
      <div className="mt-2 border-t border-indigo-100 pt-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">{fr.feedback.question}</span>
          <button
            type="button"
            disabled={sending}
            onClick={() => void save(1, null, '')}
            aria-label={fr.feedback.helpful}
            className="tap inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm leading-none transition-colors hover:bg-slate-50 disabled:opacity-50 lg:min-h-0 lg:py-1"
          >
            <span aria-hidden="true">👍</span>
            <span className="text-xs font-medium text-slate-600">{fr.feedback.helpful}</span>
          </button>
          <button
            type="button"
            disabled={sending}
            onClick={() => {
              setOpen(true);
              setFocusComment(false);
              setError(null);
            }}
            aria-label={fr.feedback.notHelpful}
            className="tap inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm leading-none transition-colors hover:bg-slate-50 disabled:opacity-50 lg:min-h-0 lg:py-1"
          >
            <span aria-hidden="true">👎</span>
            <span className="text-xs font-medium text-slate-600">{fr.feedback.notHelpful}</span>
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            setReason('wrong_math');
            setFocusComment(true);
            setError(null);
            setOpen(true);
          }}
          className="mt-1 text-[11px] text-slate-500 underline underline-offset-2 hover:text-slate-700"
        >
          {fr.feedback.report}
        </button>
        {error && (
          <p className="mt-1 text-xs text-red-600" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <form
      className="mt-2 border-t border-indigo-100 pt-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!sending) void save(-1, reason, comment);
      }}
    >
      <p className="text-xs font-medium text-slate-600">{fr.feedback.reasonsTitle}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {FEEDBACK_REASONS.map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={reason === key}
            onClick={() => setReason(key)}
            className={`${chipBase} ${reason === key ? chipOn : chipOff}`}
          >
            {fr.feedback.reasons[key]}
          </button>
        ))}
      </div>

      <label className="mt-2 block">
        <span className="sr-only">{fr.feedback.comment}</span>
        <textarea
          ref={commentRef}
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          maxLength={MAX_COMMENT}
          rows={2}
          placeholder={fr.feedback.commentPlaceholder}
          className="w-full resize-y rounded-lg border border-slate-300 px-2.5 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
        />
      </label>
      <p className="mt-1 text-right text-[11px] text-slate-400">
        {fr.feedback.counter(comment.length, MAX_COMMENT)}
      </p>

      {error && (
        <p className="mt-1 text-xs text-red-600" role="alert">
          {error}
        </p>
      )}

      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={sending}
          className="tap inline-flex items-center justify-center rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-indigo-300 lg:min-h-0 lg:py-1.5"
        >
          {sending ? fr.feedback.sending : fr.feedback.send}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="tap inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 lg:min-h-0 lg:py-1.5"
        >
          {fr.common.cancel}
        </button>
      </div>
    </form>
  );
}
