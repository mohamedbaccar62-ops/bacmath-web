import { useEffect, useRef } from 'react';
import { fr } from '../lib/fr';
import type { Job } from '../lib/types';
import AssistantBubble from './AssistantBubble';
import UserBubble from './UserBubble';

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

  // Suit la progression : nouveau message ou changement de statut du dernier job.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [jobs.length, last?.status]);

  if (loading) {
    return <p className="py-6 text-center text-sm text-slate-400">{fr.common.loading}</p>;
  }

  if (error) {
    return (
      <div className="py-6 text-center text-sm text-red-600">
        <p>{error}</p>
        <button
          type="button"
          onClick={onRetryLoad}
          className="mt-2 font-medium text-indigo-600 hover:text-indigo-700"
        >
          {fr.common.retry}
        </button>
      </div>
    );
  }

  if (jobs.length === 0) {
    return <p className="py-6 text-center text-sm text-slate-500">{fr.chat.conversationEmpty}</p>;
  }

  return (
    <div className="space-y-4">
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
