import { useEffect, useRef, useState } from 'react';
import { Check, Flag, ThumbsDown, ThumbsUp } from 'lucide-react';
import { fr } from '@/lib/fr';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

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
      <p className="mt-3 flex items-center gap-1.5 border-t border-border pt-3 text-xs font-semibold text-emerald-700">
        <Check aria-hidden="true" className="h-3.5 w-3.5" />
        {fr.feedback.thanks}
      </p>
    );
  }

  if (!open) {
    return (
      <div className="mt-4 border-t border-border pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-full text-sm text-muted-foreground sm:w-auto">{fr.feedback.question}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={sending}
            onClick={() => void save(1, null, '')}
            aria-label={fr.feedback.helpful}
            className="gap-1.5 text-muted-foreground"
          >
            <ThumbsUp aria-hidden="true" className="h-3.5 w-3.5" />
            {fr.feedback.helpful}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={sending}
            onClick={() => {
              setOpen(true);
              setFocusComment(false);
              setError(null);
            }}
            aria-label={fr.feedback.notHelpful}
            className="gap-1.5 text-muted-foreground"
          >
            <ThumbsDown aria-hidden="true" className="h-3.5 w-3.5" />
            {fr.feedback.notHelpful}
          </Button>
        </div>
        <Button
          type="button"
          variant="link"
          size="sm"
          onClick={() => {
            setReason('wrong_math');
            setFocusComment(true);
            setError(null);
            setOpen(true);
          }}
          className="mt-1 h-auto gap-1 px-0 text-xs font-normal text-muted-foreground"
        >
          <Flag aria-hidden="true" className="h-3 w-3" />
          {fr.feedback.report}
        </Button>
        {error && (
          <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs text-red-700" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <form
      className="mt-4 border-t border-border pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!sending) void save(-1, reason, comment);
      }}
    >
      <p className="text-xs font-semibold text-foreground">{fr.feedback.reasonsTitle}</p>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {FEEDBACK_REASONS.map((key) => {
          const selected = reason === key;
          return (
            <Button
              key={key}
              type="button"
              size="sm"
              variant={selected ? 'secondary' : 'outline'}
              aria-pressed={selected}
              onClick={() => setReason(key)}
              className={cn('text-xs', selected && 'border-primary/30 font-semibold')}
            >
              {fr.feedback.reasons[key]}
            </Button>
          );
        })}
      </div>

      <div className="mt-3">
        <label htmlFor={`feedback-comment-${jobId}`} className="sr-only">
          {fr.feedback.comment}
        </label>
        <Textarea
          id={`feedback-comment-${jobId}`}
          ref={commentRef}
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          maxLength={MAX_COMMENT}
          rows={2}
          placeholder={fr.feedback.commentPlaceholder}
          className="min-h-[68px] resize-y"
        />
        <p className="mt-1 text-end text-xs tabular-nums text-muted-foreground">
          {fr.feedback.counter(comment.length, MAX_COMMENT)}
        </p>
      </div>

      {error && (
        <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs text-red-700" role="alert">
          {error}
        </p>
      )}

      <div className="mt-2 flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={sending}>
          {sending ? fr.feedback.sending : fr.feedback.send}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>
          {fr.common.cancel}
        </Button>
      </div>
    </form>
  );
}
