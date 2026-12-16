import { fr } from '../lib/fr';
import type { Job } from '../lib/types';
import PdfCard from './PdfCard';
import StepTracker from './StepTracker';

interface AssistantBubbleProps {
  job: Job;
  onRetry: (prompt: string) => void;
  /** Bloqué quand une génération est déjà en cours (1 job actif par utilisateur). */
  retryDisabled?: boolean;
}

/** Réponse de l'application, alignée à gauche : étapes, texte ou erreur. */
export default function AssistantBubble({ job, onRetry, retryDisabled }: AssistantBubbleProps) {
  return (
    <div className="flex justify-start">
      <div className="w-full max-w-full rounded-xl rounded-bl-sm border border-slate-200 bg-white px-3 py-2.5 shadow-sm lg:max-w-[85%] lg:px-4 lg:py-3">
        {job.status === 'done' && (
          <>
            {job.chat?.trim() ? (
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                {job.chat}
              </p>
            ) : null}
            {job.pdf_url ? (
              <div className="mt-3">
                <PdfCard url={job.pdf_url} jobId={job.id} />
              </div>
            ) : (
              <p className="mt-1 text-sm text-slate-500">{fr.jobs.pdfMissing}</p>
            )}
          </>
        )}

        {job.status === 'error' && job.error === 'cancelled' && (
          <p className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
            {fr.jobs.cancelled}
          </p>
        )}

        {job.status === 'error' && job.error !== 'cancelled' && (
          <div className="w-full rounded-lg border border-red-200 bg-red-50 p-3">
            <p className="text-sm font-medium text-red-800">
              {job.error === 'no_document' ? fr.jobs.failedNoDocument : fr.jobs.failed}
            </p>
            <button
              type="button"
              onClick={() => onRetry(job.prompt)}
              disabled={retryDisabled}
              className="tap mt-2 inline-flex items-center rounded-lg bg-white px-3 py-2 text-xs font-semibold text-red-700 shadow-sm ring-1 ring-red-200 transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:text-red-300 lg:py-1.5"
            >
              {fr.common.retry}
            </button>
          </div>
        )}

        {job.status !== 'done' && job.status !== 'error' && (
          <>
            <StepTracker status={job.status} />
            <p className="mt-3 text-xs leading-relaxed text-slate-500">
              {fr.jobs.estimated} {fr.jobs.canLeave}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
