import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Composer from '../components/Composer';
import MessageList from '../components/MessageList';
import Sidebar from '../components/Sidebar';
import { useAuth } from '../hooks/useAuth';
import { useJobs } from '../hooks/useJob';
import { useProfile } from '../hooks/useProfile';
import { isTerminal, type Chapter, type ComposerPrefill } from '../lib/constants';
import { fr } from '../lib/fr';
import { supabase } from '../lib/supabase';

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
  const { profile, reload: reloadProfile } = useProfile(user?.id);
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

  const headerTitle = conversationId
    ? title?.trim() || fr.nav.untitledConversation
    : fr.chat.headerTitle;

  return (
    <div className="flex h-screen bg-slate-50">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-2 border-b border-slate-200 bg-white px-3 py-3">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label={fr.nav.openMenu}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
          >
            ☰
          </button>
          <h1 className="truncate text-sm font-semibold text-slate-900">{headerTitle}</h1>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto px-3 py-6">
          <div className="mx-auto w-full max-w-2xl">
            {!conversationId && (
              <>
                <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                  {fr.chat.emptyTitle}
                </h2>
                <p className="mt-2 text-sm text-slate-500">{fr.chat.emptySubtitle}</p>

                <h3 className="mt-8 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  {fr.chat.examplesTitle}
                </h3>
                <ul className="mt-3 grid gap-3 sm:grid-cols-3">
                  {examples.map((example) => (
                    <li key={example.title}>
                      <button
                        type="button"
                        onClick={() => applyExample(example)}
                        className="h-full w-full rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-indigo-300 hover:bg-indigo-50/40 focus:outline-none focus:ring-2 focus:ring-indigo-200"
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
                  className="mt-3 text-sm font-medium text-indigo-600 hover:text-indigo-700"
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
          <div className="border-t border-slate-200 bg-white px-3 py-3">
            <div className="mx-auto w-full max-w-2xl">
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
          className="fixed bottom-28 left-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg"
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
