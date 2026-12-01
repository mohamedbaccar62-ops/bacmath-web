import { JOB_STEPS } from '../lib/constants';
import { fr } from '../lib/fr';
import type { JobStatus } from '../lib/types';
import { useActiveJobCancel } from '../hooks/useJob';

/** Trois points animés pour l'étape en cours. */
function AnimatedDots() {
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <span
          key={index}
          className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-500"
          style={{ animationDelay: `${index * 150}ms` }}
        />
      ))}
    </span>
  );
}

/** Les 5 étapes d'une génération, l'étape courante mise en avant. */
export default function StepTracker({ status }: { status: JobStatus }) {
  const current = (JOB_STEPS as readonly JobStatus[]).indexOf(status);
  const currentIndex = current < 0 ? 0 : current;

  // Même bouton « Arrêter » que dans le Composer.
  const { jobId, cancelling, cancel } = useActiveJobCancel();

  return (
    <>
      <ol className="space-y-2.5" aria-label={fr.jobs.estimated}>
        {JOB_STEPS.map((step, index) => {
          const done = index < currentIndex;
          const active = index === currentIndex;

          return (
            <li key={step} className="flex items-center gap-2.5 text-sm">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                {done && (
                  <span className="text-xs font-bold text-indigo-600" aria-hidden="true">
                    ✓
                  </span>
                )}
                {active && <AnimatedDots />}
                {!done && !active && (
                  <span className="h-2 w-2 rounded-full bg-slate-300" aria-hidden="true" />
                )}
              </span>
              <span className={active ? 'font-medium text-slate-900' : 'text-slate-400'}>
                {fr.jobs.steps[step]}
              </span>
              {active && <span className="sr-only">{fr.common.loading}</span>}
            </li>
          );
        })}
      </ol>

      {jobId && (
        <div className="mt-3 border-t border-slate-100 pt-2">
          <button
            type="button"
            onClick={() => void cancel()}
            disabled={cancelling}
            title={fr.composer.stopHint}
            className="text-xs font-medium text-slate-500 underline-offset-2 transition-colors hover:text-slate-900 hover:underline disabled:cursor-not-allowed disabled:text-slate-300"
          >
            {cancelling ? fr.composer.stopping : fr.composer.stop}
          </button>
        </div>
      )}
    </>
  );
}
