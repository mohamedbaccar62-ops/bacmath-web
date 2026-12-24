import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { toast } from 'sonner';
import { supabase } from '../lib/supabase';
import { fr } from '../lib/fr';
import { isTerminal, JOB_STEPS } from '../lib/constants';
import type { Job } from '../lib/types';
import { refreshProfile } from './useProfile';

const JOB_FIELDS =
  'id, user_id, conversation_id, prompt, status, chat, pdf_url, error, created_at, finished_at';

/** Intervalle du sondage de secours (Realtime peut décrocher). */
const POLL_INTERVAL_MS = 5000;

// Un sondage lancé avant une notification Realtime peut finir après celle-ci.
function latestJob(before: Job | undefined, next: Job): Job {
  if (!before || before.status === next.status) return next;
  if (isTerminal(before.status)) return before;
  if (isTerminal(next.status)) return next;
  const rank = (job: Job) => JOB_STEPS.findIndex((step) => step === job.status);
  return rank(next) < rank(before) ? before : next;
}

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

/** Toast de remboursement quand un job se termine en erreur (ou est annulé). */
function notifyRefund(job: Job) {
  if (job.status !== 'error') return;
  toast.error(
    job.error === 'cancelled'
      ? fr.jobs.cancelled
      : job.error === 'no_document'
        ? fr.jobs.failedNoDocument
        : fr.jobs.failed,
  );
}

/**
 * Jobs d'une conversation, du plus ancien au plus récent.
 * Chaque message du chat = un job : rien à stocker en plus.
 * Pour chaque job non terminal : abonnement Realtime + sondage toutes les 5 s.
 * Les deux s'arrêtent quand le job passe à `done` / `error`.
 */
export function useJobs(conversationId: string | undefined): JobsState {
  const [jobs, setJobs] = useState<Job[]>([]);
  const jobsRef = useRef<Job[]>([]);

  const setJobsSafe = useCallback((next: Job[]) => {
    jobsRef.current = next;
    setJobs(next);
  }, []);

  /** Fusionne une version à jour d'un job et rafraîchit les crédits s'il se termine. */
  const applyJob = useCallback((next: Job) => {
    const before = jobsRef.current.find((job) => job.id === next.id);
    if (!before || latestJob(before, next) === before) return;
    const finished = !isTerminal(before.status) && isTerminal(next.status);

    setJobsSafe(
      jobsRef.current.map((job) => (job.id === next.id ? { ...job, ...next } : job)),
    );

    if (finished) {
      notifyRefund(next);
      void refreshProfile();
    }
  }, [setJobsSafe]);

  // Même requête Supabase que l'ancien `load`, mise en cache et rejouée à la demande.
  const query = useQuery({
    queryKey: ['jobs', conversationId ?? 'none'],
    queryFn: async (): Promise<Job[]> => {
      if (!conversationId) return [];
      const { data, error: err } = await supabase
        .from('jobs')
        .select(JOB_FIELDS)
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true });
      if (err) throw err;
      return (data as Job[] | null) ?? [];
    },
    enabled: Boolean(conversationId),
    staleTime: 0,
  });

  // Chaque résultat de requête remplace la liste locale (chargement / rechargement).
  useEffect(() => {
    if (!conversationId || !query.data) return;
    const before = jobsRef.current;
    const previousById = new Map(before.map((job) => [job.id, job]));
    const next = query.data.map((job) => latestJob(previousById.get(job.id), job));
    // Un rechargement peut aussi faire apparaître la fin d'un job
    // (annulation, Realtime perdu) : les crédits doivent suivre.
    const finished = justFinished(before, next);
    setJobsSafe(next);
    if (finished) {
      next.forEach((job) => {
        const previous = before.find((item) => item.id === job.id);
        if (previous && !isTerminal(previous.status) && isTerminal(job.status)) {
          notifyRefund(job);
        }
      });
      void refreshProfile();
    }
  }, [conversationId, query.data, setJobsSafe]);

  // Conversation absente : liste vide, comme l'ancien `load`.
  useEffect(() => {
    if (!conversationId) setJobsSafe([]);
  }, [conversationId, setJobsSafe]);

  const { refetch } = query;

  const reload = useCallback(async () => {
    if (!conversationId) {
      setJobsSafe([]);
      return;
    }
    await refetch();
  }, [conversationId, refetch, setJobsSafe]);

  const loading = Boolean(conversationId) && query.isLoading;
  const error = query.error ? fr.common.error : null;

  const activeJobId = jobs.find((job) => !isTerminal(job.status))?.id ?? null;

  // Le job actif et le rechargement courant sont exposés aux boutons « Arrêter ».
  useEffect(() => {
    reloadActive = reload;
    publishCancel({ jobId: activeJobId });
  }, [activeJobId, reload]);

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

  return { jobs, loading, error, reload };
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
