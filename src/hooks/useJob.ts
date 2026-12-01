import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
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

/** Résultat de l'annulation renvoyé par la base. */
export type CancelResult = 'cancelled' | 'not_active';

/**
 * Demande l'annulation d'un job (RPC `cancel_job`).
 * La base passe le job à `error` / `cancelled` et rembourse le crédit.
 * Lève une erreur réseau/serveur ; l'appelant rafraîchit dans tous les cas.
 */
export async function cancelJob(jobId: string): Promise<CancelResult> {
  const { data, error } = await supabase.rpc('cancel_job', { p_job: jobId });
  if (error) throw error;
  return data === 'cancelled' ? 'cancelled' : 'not_active';
}

export interface JobsState {
  jobs: Job[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

// --- Job actif de la conversation affichée, partagé avec les boutons « Arrêter »
// (Composer et StepTracker sont loin du Chat : un petit store évite de faire
// descendre un callback à travers MessageList / AssistantBubble).

interface CancelState {
  jobId: string | null;
  cancelling: boolean;
}

let cancelState: CancelState = { jobId: null, cancelling: false };
let reloadActive: () => Promise<void> = async () => {};
const cancelListeners = new Set<() => void>();

function publishCancel(next: Partial<CancelState>) {
  cancelState = { ...cancelState, ...next };
  cancelListeners.forEach((listener) => listener());
}

const subscribeCancel = (listener: () => void) => {
  cancelListeners.add(listener);
  return () => {
    cancelListeners.delete(listener);
  };
};

const getCancelSnapshot = () => cancelState;

/** `true` si un job est passé d'un état actif à `done` / `error`. */
function justFinished(before: Job[], next: Job[]): boolean {
  return next.some((job) => {
    const previous = before.find((item) => item.id === job.id);
    return Boolean(previous && !isTerminal(previous.status) && isTerminal(job.status));
  });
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
      const next = (data as Job[] | null) ?? [];
      // Un rechargement peut aussi faire apparaître la fin d'un job
      // (annulation, Realtime perdu) : les crédits doivent suivre.
      const finished = justFinished(jobsRef.current, next);
      setError(null);
      setJobsSafe(next);
      if (finished) void refreshProfile();
    }
    setLoading(false);
  }, [conversationId, setJobsSafe]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeJobId = jobs.find((job) => !isTerminal(job.status))?.id ?? null;

  // Le job actif et le rechargement courant sont exposés aux boutons « Arrêter ».
  useEffect(() => {
    reloadActive = load;
    publishCancel({ jobId: activeJobId });
  }, [activeJobId, load]);

  useEffect(
    () => () => {
      publishCancel({ jobId: null, cancelling: false });
    },
    [],
  );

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

export interface ActiveJobCancel {
  /** Job actif de la conversation affichée, `null` s'il n'y en a pas. */
  jobId: string | null;
  /** Annulation en cours (réseau). */
  cancelling: boolean;
  /** Annule le job actif puis recharge les jobs (et les crédits remboursés). */
  cancel: () => Promise<void>;
}

/**
 * Bouton « Arrêter » partagé par le Composer et le StepTracker :
 * même comportement des deux côtés, sans état dupliqué.
 */
export function useActiveJobCancel(): ActiveJobCancel {
  const snapshot = useSyncExternalStore(subscribeCancel, getCancelSnapshot);

  const cancel = useCallback(async () => {
    const jobId = snapshot.jobId;
    if (!jobId || snapshot.cancelling) return;

    publishCancel({ cancelling: true });
    try {
      // `cancelled` comme `not_active` : on recharge l'état réel de la base.
      await cancelJob(jobId);
    } catch {
      /* réseau : le rafraîchissement ci-dessous dit ce qu'il en est vraiment */
    } finally {
      publishCancel({ cancelling: false });
      await reloadActive();
      void refreshProfile();
    }
  }, [snapshot.jobId, snapshot.cancelling]);

  return { jobId: snapshot.jobId, cancelling: snapshot.cancelling, cancel };
}
