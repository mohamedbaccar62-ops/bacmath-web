import { CircleExclamationPoint, CircleX, BookOpen, RotateCcw } from 'lucide-react';
import { fr, jobErrorMessage } from '@/lib/fr';
import type { Job } from '@/lib/types';
import { CHAPTERS } from '@/lib/constants';
import PdfCard from '@/components/PdfCard';
import StepTracker from '@/components/StepTracker';
import { Button } from '@/components/ui/button';

interface AssistantBubbleProps {
  job: Job;
  onRetry: (prompt: string) => void;
  /** Bloqué quand une génération est déjà en cours (1 job actif par utilisateur). */
  retryDisabled?: boolean;
}

/** Chapitre et barème visibles dans le prompt, pour les badges du PdfCard. */
function badgesFromPrompt(prompt: string): { chapter?: string; points?: number } {
  const chapter = CHAPTERS.find((item) => prompt.includes(item));
  const match = prompt.match(/\bsur\s+(\d+)\s+points\b/i);
  const points = match ? Number(match[1]) : undefined;
  return { chapter, points: Number.isFinite(points) ? points : undefined };
}

/** Réponse de l'application, alignée en début de ligne : étapes, texte ou erreur. */
export default function AssistantBubble({ job, onRetry, retryDisabled }: AssistantBubbleProps) {
  const { chapter, points } = badgesFromPrompt(job.prompt);

  return (
    <div className="flex justify-start">
      <div className="w-full min-w-0 lg:max-w-[92%]">
        {job.status === 'done' && (
          <>
            {job.chat?.trim() ? (
              <p className="whitespace-pre-wrap text-base leading-relaxed text-foreground/90">
                {job.chat}
              </p>
            ) : null}
            {job.pdf_url ? (
              <div className={job.chat?.trim() ? 'mt-3' : ''}>
                <PdfCard
                  url={job.pdf_url}
                  jobId={job.id}
                  chapter={chapter}
                  points={points}
                />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{fr.jobs.pdfMissing}</p>
            )}
          </>
        )}

        {job.status === 'error' && job.error === 'cancelled' && (
          <div className="flex items-start gap-3 rounded-xl border border-border bg-muted p-4">
            <CircleX aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
            <p className="text-sm leading-relaxed text-muted-foreground">{fr.jobs.cancelled}</p>
          </div>
        )}

        {job.status === 'error' && job.error === 'no_document' && (
          <div className="flex items-start gap-3 rounded-2xl bg-highlight p-4 text-sm leading-6">
            <BookOpen aria-hidden="true" className="mt-1 size-5 shrink-0 text-primary" />
            <div>
              <p>{fr.jobs.failedNoDocument}</p>
              <Button variant="outline" disabled={retryDisabled} className="mt-3" onClick={() => onRetry(job.prompt)}>
                <RotateCcw />{fr.common.retry}
              </Button>
            </div>
          </div>
        )}

        {job.status === 'error' && job.error !== 'cancelled' && job.error !== 'no_document' && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4">
            <div className="flex items-start gap-3">
              <CircleExclamationPoint
                aria-hidden="true"
                className="mt-0.5 h-5 w-5 shrink-0 text-red-600"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-relaxed text-red-800">
                  {jobErrorMessage(job.error)}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onRetry(job.prompt)}
                  disabled={retryDisabled}
                  className="mt-3 border-red-200 bg-white text-red-700 hover:bg-red-100 hover:text-red-800"
                >
                  <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                  {fr.common.retry}
                </Button>
              </div>
            </div>
          </div>
        )}

        {job.status !== 'done' && job.status !== 'error' && (
          <div className="surface p-4 sm:p-6">
            <StepTracker status={job.status} createdAt={job.created_at} />
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              {fr.jobs.canLeave}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
