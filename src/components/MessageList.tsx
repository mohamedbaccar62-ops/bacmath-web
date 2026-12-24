import { useEffect, useRef } from 'react';
import { CircleExclamationPoint, MessageSquare } from 'lucide-react';
import { fr } from '@/lib/fr';
import type { Job } from '@/lib/types';
import AssistantBubble from '@/components/AssistantBubble';
import UserBubble from '@/components/UserBubble';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

interface MessageListProps {
  jobs: Job[];
  loading: boolean;
  error: string | null;
  onRetryLoad: () => void;
  onRetryJob: (prompt: string) => void;
  retryDisabled?: boolean;
}

/** Liste des messages d'une conversation : chaque job = une demande + sa réponse. */
export default function MessageList({
  jobs,
  loading,
  error,
  onRetryLoad,
  onRetryJob,
  retryDisabled,
}: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const last = jobs[jobs.length - 1];

  const following = useRef(true);

  // Un nouveau message ouvre le bas du fil. Une étape seule respecte la lecture.
  useEffect(() => {
    const scroller = bottomRef.current?.closest('[data-chat-scroll]');
    if (!scroller) return;
    following.current = true;
    const onScroll = () => {
      following.current = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <= 64;
    };
    scroller.addEventListener('scroll', onScroll);
    return () => scroller.removeEventListener('scroll', onScroll);
  }, [last?.id, loading, error]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const anchor = bottomRef.current;
      if (!anchor || !following.current) return;
      const scroller = anchor.closest('[data-chat-scroll]');
      if (scroller) scroller.scrollTop = scroller.scrollHeight;
      else anchor.scrollIntoView({ block: 'end' });
    });
    return () => cancelAnimationFrame(frame);
  }, [last?.id, last?.status, last?.pdf_url, loading, error]);

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true">
        {[0, 1, 2].map((index) => (
          <div key={index} className="space-y-2">
            <div className="flex justify-end">
              <Skeleton className="h-11 w-3/5 rounded-2xl" />
            </div>
            <Skeleton className="h-28 w-full rounded-2xl" />
          </div>
        ))}
        <span className="sr-only">{fr.common.loading}</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <CircleExclamationPoint aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
        <div>
          <p role="alert">{error}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetryLoad}
            className="mt-2 border-red-200 bg-white text-red-700 hover:bg-red-100 hover:text-red-800"
          >
            {fr.common.retry}
          </Button>
        </div>
      </div>
    );
  }

  if (jobs.length === 0) {
    return (
      <div className="flex flex-col items-center py-10 text-center">
        <span
          aria-hidden="true"
          className="flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground"
        >
          <MessageSquare className="h-5 w-5" />
        </span>
        <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted-foreground">
          {fr.chat.conversationEmpty}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <p role="status" className="sr-only" aria-atomic="true">
        {last.status === 'done'
          ? last.pdf_url ? fr.jobs.pdfReady : fr.jobs.pdfMissing
          : last.status === 'error'
            ? last.error === 'cancelled' ? fr.jobs.cancelled
              : last.error === 'no_document' ? fr.jobs.failedNoDocument : fr.jobs.failed
            : fr.jobs.steps[last.status]}
      </p>
      {jobs.map((job) => (
        <div key={job.id} className="space-y-2">
          <UserBubble prompt={job.prompt} />
          <AssistantBubble job={job} onRetry={onRetryJob} retryDisabled={retryDisabled} />
        </div>
      ))}
      <div ref={bottomRef} />
    </div>
  );
}
