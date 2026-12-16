import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Composer from '../components/Composer';
import CreditsBadge from '../components/CreditsBadge';
import MessageList from '../components/MessageList';
import Sidebar from '../components/Sidebar';
import SurveyPrompt from '../components/SurveyPrompt';
import { useAuth } from '../hooks/useAuth';
import { useJobs } from '../hooks/useJob';
import { refreshProfile, useProfile } from '../hooks/useProfile';
import { isTerminal, type Chapter, type ComposerPrefill } from '../lib/constants';
import { fr } from '../lib/fr';
import { supabase } from '../lib/supabase';
import type { JobStatus } from '../lib/types';

/** Carte d'exemple de l'écran d'accueil : pré-remplit le Composer. */
type ExampleCard = {
  title: string;
  description: string;
  prefill: Omit<ComposerPrefill, 'key' | 'chapters'> & { chapters: readonly Chapter[] };
};

/** Code d'erreur renvoyé par la Edge Function (dans le corps de la réponse HTTP). */
async function errorCodeFrom(error: unknown): Promise<string> {
  const context = (error as { context?: Response } | null)?.context;
  if (context && typeof context.json === 'function') {
    try {
      const body = (await context.json()) as { error?: unknown };
      if (typeof body?.error === 'string') return body.error;
    } catch {
      /* corps illisible : on garde le message générique */
    }
  }
  return 'generic';
}

function messageFor(code: string): string {
  const messages = fr.errors as unknown as Record<string, string>;
  return messages[code] ?? fr.errors.generic;
}

export default function Chat() {
  const { conversationId } = useParams<{ conversationId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { profile, loading: profileLoading, reload: reloadProfile } = useProfile(user?.id);
  const { jobs, loading, error, reload } = useJobs(conversationId);

  const [menuOpen, setMenuOpen] = useState(false);
  const [title, setTitle] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [prefill, setPrefill] = useState<ComposerPrefill | null>(null);
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const role = profile?.role ?? 'student';

  // Titre de la conversation + détection d'une conversation inconnue / étrangère.
  useEffect(() => {
    if (!conversationId) {
      setTitle(null);
      setNotFound(false);
      return;
    }
    let active = true;
    supabase
      .from('conversations')
      .select('title')
      .eq('id', conversationId)
      .maybeSingle()
      .then(({ data, error: err }) => {
        if (!active) return;
        setTitle(data?.title ?? null);
        setNotFound(!err && !data);
      });
    return () => {
      active = false;
    };
  }, [conversationId]);

  useEffect(() => {
    setPrefill(null);
  }, [conversationId]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const activeJob = jobs.some((job) => !isTerminal(job.status));

  // Enquête avec récompense : on n'ouvre la modal que sur une vraie transition
  // d'un job vers `done` (pas au chargement de la conversation).
  const previousStatuses = useRef<Record<string, JobStatus>>({});
  const [finishedTick, setFinishedTick] = useState(0);

  useEffect(() => {
    const previous = previousStatuses.current;
    const next: Record<string, JobStatus> = {};
    let justDone = false;
    for (const job of jobs) {
      next[job.id] = job.status;
      const before = previous[job.id];
      if (before && !isTerminal(before) && job.status === 'done') justDone = true;
    }
    previousStatuses.current = next;
    if (justDone) setFinishedTick((tick) => tick + 1);
  }, [jobs]);

  /**
   * Envoie un prompt à la Edge Function `generate`.
   * Le navigateur ne parle jamais à n8n : la fonction crée le job et le PDF
   * revient par Realtime / sondage.
   */
  const send = useCallback(
    async (prompt: string): Promise<boolean> => {
      setSending(true);
      try {
        const { data, error: fnError } = await supabase.functions.invoke('generate', {
          body: { prompt, conversation_id: conversationId ?? null },
        });

        if (fnError) {
          setToast(messageFor(await errorCodeFrom(fnError)));
          return false;
        }

        const payload = (data ?? {}) as { conversation_id?: string; error?: string };
        if (payload.error) {
          setToast(messageFor(payload.error));
          return false;
        }
        if (!payload.conversation_id) {
          setToast(fr.errors.generic);
          return false;
        }

        setPrefill(null);
        if (payload.conversation_id !== conversationId) {
          navigate(`/c/${payload.conversation_id}`);
        } else {
          await reload();
        }
        void reloadProfile();
        return true;
      } catch {
        setToast(fr.errors.generic);
        return false;
      } finally {
        setSending(false);
      }
    },
    [conversationId, navigate, reload, reloadProfile],
  );

  const retry = (prompt: string) => {
    void send(prompt);
  };

  const examples: readonly ExampleCard[] =
    role === 'prof' ? fr.chat.examples : fr.chat.studentExamples;

  const applyExample = (example: ExampleCard) => {
    setPrefill({
      ...example.prefill,
      chapters: [...example.prefill.chapters],
      key: Date.now(),
    });
  };

  const startNewConversation = () => {
    setMenuOpen(false);
    navigate('/');
  };

  const headerTitle = conversationId
    ? title?.trim() || fr.nav.untitledConversation
    : fr.chat.headerTitle;

  return (
    <div className="flex h-[100dvh] overflow-hidden bg-slate-50 lg:h-screen">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barre supérieure : 56 px sur mobile, inchangée sur desktop. */}
        <header className="flex h-14 shrink-0 items-center gap-1 border-b border-slate-200 bg-white px-2 lg:h-auto lg:gap-2 lg:px-3 lg:py-3">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label={fr.nav.openMenu}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-lg leading-none text-slate-600 hover:bg-slate-100 lg:hidden"
          >
            ☰
          </button>
          <h1 className="min-w-0 flex-1 truncate text-center text-sm font-semibold text-slate-900 lg:text-left">
            {headerTitle}
          </h1>
          <div className="flex shrink-0 items-center gap-1 lg:hidden">
            <CreditsBadge credits={profile?.credits ?? null} loading={profileLoading} />
            <button
              type="button"
              onClick={startNewConversation}
              aria-label={fr.chat.newConversation}
              className="flex h-11 w-11 items-center justify-center rounded-lg text-2xl font-semibold leading-none text-indigo-600 hover:bg-indigo-50"
            >
              +
            </button>
          </div>
        </header>

        <main
          data-chat-scroll
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 lg:py-6"
        >
          <div className="mx-auto w-full max-w-2xl">
            {!conversationId && (
              <>
                <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                  {fr.chat.emptyTitle}
                </h2>
                <p className="mt-2 text-sm text-slate-500">{fr.chat.emptySubtitle}</p>

                <h3 className="mt-8 hidden text-xs font-semibold uppercase tracking-wide text-slate-400 lg:block">
                  {fr.chat.examplesTitle}
                </h3>
                <ul className="mt-5 grid gap-3 lg:mt-3 lg:grid-cols-3">
                  {examples.map((example) => (
                    <li key={example.title}>
                      <button
                        type="button"
                        onClick={() => applyExample(example)}
                        className="tap h-full w-full rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-indigo-300 hover:bg-indigo-50/40 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                      >
                        <span className="block text-sm font-semibold text-slate-900">
                          {example.title}
                        </span>
                        <span className="mt-1.5 block text-xs leading-relaxed text-slate-500">
                          {example.description}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {conversationId && notFound && (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center">
                <p className="text-sm text-slate-600">{fr.chat.conversationNotFound}</p>
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="tap mt-3 text-sm font-medium text-indigo-600 hover:text-indigo-700"
                >
                  {fr.chat.newConversation}
                </button>
              </div>
            )}

            {conversationId && !notFound && (
              <MessageList
                jobs={jobs}
                loading={loading}
                error={error}
                onRetryLoad={() => void reload()}
                onRetryJob={retry}
                retryDisabled={activeJob || sending}
              />
            )}
          </div>
        </main>

        {!notFound && (
          <div className="shrink-0 border-t border-slate-200 bg-white shadow-[0_-2px_10px_rgba(15,23,42,0.05)] lg:px-3 lg:py-3 lg:shadow-none">
            <div className="mx-auto w-full max-w-2xl">
              {user && (
                <SurveyPrompt
                  userId={user.id}
                  finishedTick={finishedTick}
                  onReward={() => void refreshProfile()}
                />
              )}
              <Composer
                role={role}
                prefill={prefill}
                busy={activeJob}
                sending={sending}
                onSend={send}
              />
            </div>
          </div>
        )}
      </div>

      {toast && (
        <div
          role="alert"
          className="fixed left-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg bottom-[calc(6rem+env(safe-area-inset-bottom))] lg:bottom-28"
        >
          <div className="flex items-start gap-3">
            <p className="flex-1">{toast}</p>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label={fr.common.close}
              className="text-slate-400 hover:text-white"
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
