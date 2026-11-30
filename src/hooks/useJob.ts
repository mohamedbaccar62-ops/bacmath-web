import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { fr } from '../lib/fr';
import { isTerminal } from '../lib/constants';
import type { Job } from '../lib/types';
import { refreshProfile } from './useProfile';

const JOB_FIELDS =
  'id, user_id, conversation_id, prompt, status, chat, pdf_url, error, created_at, finished_at';

/** Intervalle du sondage de secours (Realtime peut décrocher). */
const POLL_INTERVAL_MS = 5000;

export interface JobsState {
  jobs: Job[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

/**
 * Jobs d'une conversation, du plus ancien au plus récent.
 * Chaque message du chat = un job : rien à stocker en plus.
 * Pour chaque job non terminal : abonnement Realtime + sondage toutes les 5 s.
 * Les deux s'arrêtent quand le job passe à `done` / `error`.
 */
export function useJobs(conversationId: string | undefined): JobsState {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(Boolean(conversationId));
  const [error, setError] = useState<string | null>(null);
  const jobsRef = useRef<Job[]>([]);

  const setJobsSafe = useCallback((next: Job[]) => {
    jobsRef.current = next;
    setJobs(next);
  }, []);

  /** Fusionne une version à jour d'un job et rafraîchit les crédits s'il se termine. */
  const applyJob = useCallback((next: Job) => {
    const before = jobsRef.current.find((job) => job.id === next.id);
    const finished = Boolean(before && !isTerminal(before.status) && isTerminal(next.status));

    setJobsSafe(
      jobsRef.current.map((job) => (job.id === next.id ? { ...job, ...next } : job)),
    );

    if (finished) void refreshProfile();
  }, [setJobsSafe]);

  const load = useCallback(async () => {
    if (!conversationId) {
      setJobsSafe([]);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const { data, error: err } = await supabase
      .from('jobs')
      .select(JOB_FIELDS)
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });

    if (err) {
      setError(fr.common.error);
    } else {
      setError(null);
      setJobsSafe((data as Job[] | null) ?? []);
    }
    setLoading(false);
  }, [conversationId, setJobsSafe]);

  useEffect(() => {
    void load();
  }, [load]);

  const pendingKey = jobs
    .filter((job) => !isTerminal(job.status))
    .map((job) => job.id)
    .join(',');

  useEffect(() => {
    if (!pendingKey) return;

    const ids = pendingKey.split(',');
    const channels: RealtimeChannel[] = ids.map((id) =>
      supabase
        .channel(`job-${id}`)
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'jobs', filter: `id=eq.${id}` },
          (payload) => {
            if (payload.new) applyJob(payload.new as Job);
          },
        )
        .subscribe(),
    );

    // Filet de sécurité : si un UPDATE est perdu, le sondage le rattrape.
    const timer = window.setInterval(() => {
      void (async () => {
        const { data, error: err } = await supabase.from('jobs').select(JOB_FIELDS).in('id', ids);
        if (err || !data) return;
        (data as Job[]).forEach(applyJob);
      })();
    }, POLL_INTERVAL_MS);

    return () => {
      channels.forEach((channel) => {
        void supabase.removeChannel(channel);
      });
      window.clearInterval(timer);
    };
  }, [pendingKey, applyJob]);

  return { jobs, loading, error, reload: load };
}
