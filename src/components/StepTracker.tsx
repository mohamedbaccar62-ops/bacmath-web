import { useEffect, useState } from 'react';
import { CircleCheck, LoaderPinwheel, Square } from 'lucide-react';
import { JOB_STEPS } from '@/lib/constants';
import { fr } from '@/lib/fr';
import type { JobStatus } from '@/lib/types';
import { useActiveJobCancel } from '@/hooks/useJob';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

function ElapsedTime({ createdAt }: { createdAt: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((now - Date.parse(createdAt)) / 1000));
  if (!Number.isFinite(seconds)) return null;
  return (
    <span role="timer" className="tabular-nums text-muted-foreground">
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
    </span>
  );
}

/** Les 5 étapes d'une génération, l'étape courante mise en avant. */
export default function StepTracker({ status, createdAt }: { status: JobStatus; createdAt: string }) {
  const current = (JOB_STEPS as readonly JobStatus[]).indexOf(status);
  const currentIndex = current < 0 ? 0 : current;
  const progress = (currentIndex / JOB_STEPS.length) * 100;

  // Même bouton « Arrêter » que dans le Composer.
  const { jobId, cancelling, cancel } = useActiveJobCancel();

  return (
    <div>
      <div className="mb-2 flex justify-between text-sm font-medium">
        <span>{fr.jobs.step(currentIndex + 1, JOB_STEPS.length)}</span>
        <ElapsedTime createdAt={createdAt} />
      </div>
      <Progress value={progress} aria-hidden="true" className="mb-4" />

      <ol className="space-y-3" aria-label={fr.jobs.progress}>
        {JOB_STEPS.map((step, index) => {
          const done = index < currentIndex;
          const active = index === currentIndex;
          const last = index === JOB_STEPS.length - 1;

          return (
            <li aria-current={active ? "step" : undefined} key={step} className="relative flex items-start gap-3">
              {/* Trait vertical de liaison, sauf sous la dernière étape. */}
              {!last && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute start-[11px] top-6 h-[calc(100%+0.25rem)] w-px',
                    done ? 'bg-emerald-200' : 'bg-border',
                  )}
                />
              )}

              <span className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center">
                {done && (
                  <CircleCheck aria-hidden="true" className="h-5 w-5 text-emerald-700" />
                )}
                {active && (
                  <LoaderPinwheel
                    aria-hidden="true"
                    className="h-5 w-5 animate-spin text-primary"
                  />
                )}
                {!done && !active && (
                  <span aria-hidden="true" className="h-2 w-2 rounded-full bg-border" />
                )}
              </span>

              <span
                className={cn(
                  'min-w-0 text-sm leading-6',
                  active
                    ? 'font-semibold text-foreground'
                    : done
                      ? 'text-muted-foreground'
                      : 'text-muted-foreground',
                )}
              >
                {fr.jobs.steps[step]}
              </span>
              {active && <span className="sr-only">{fr.common.loading}</span>}
            </li>
          );
        })}
      </ol>

      {jobId && (
        <Button
          type="button"
          variant="outline"
          onClick={() => void cancel()}
          disabled={cancelling}
          title={fr.composer.stopHint}
          className="mt-4 w-full gap-2 text-muted-foreground"
        >
          <Square aria-hidden="true" className="h-3.5 w-3.5" />
          {cancelling ? fr.composer.stopping : fr.composer.stop}
        </Button>
      )}
    </div>
  );
}
