import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Box,
  ChartLine,
  CircleQuestionMark,
  Dices,
  Menu,
  Orbit,
  Sigma,
  SquarePen,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import Composer from '@/components/Composer';
import CreditsBadge from '@/components/CreditsBadge';
import MessageList from '@/components/MessageList';
import Sidebar from '@/components/Sidebar';
import SurveyPrompt from '@/components/SurveyPrompt';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { useJobs } from '@/hooks/useJob';
import { refreshProfile, useProfile } from '@/hooks/useProfile';
import { isTerminal, type Chapter, type ComposerPrefill } from '@/lib/constants';
import { fr } from '@/lib/fr';
import { supabase } from '@/lib/supabase';
import type { JobStatus } from '@/lib/types';

/** Carte d'exemple de l'écran d'accueil : pré-remplit le Composer. */
type ExampleCard = {
  title: string;
  description: string;
  prefill: Omit<ComposerPrefill, 'key' | 'chapters'> & { chapters: readonly Chapter[] };
};

/** Icône lucide associée au thème de l'exemple (chapitres du programme). */
function iconForExample(title: string): LucideIcon {
  if (title.includes('complexe')) return Orbit;
  if (title.includes('Suite')) return TrendingUp;
  if (title.includes('Probabilit')) return Dices;
  if (title.includes('intégral')) return Sigma;
  if (title.includes('logarithme') || title.includes('exponentielle')) return ChartLine;
  if (title.includes('espace')) return Box;
  return BookOpen;
}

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
          toast.error(messageFor(await errorCodeFrom(fnError)));
          return false;
        }

        const payload = (data ?? {}) as { conversation_id?: string; error?: string };
        if (payload.error) {
          toast.error(messageFor(payload.error));
          return false;
        }
        if (!payload.conversation_id) {
          toast.error(fr.errors.generic);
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
        toast.error(fr.errors.generic);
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
    <div className="flex h-[100dvh] w-full overflow-hidden bg-background">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />

      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* Barre supérieure discrète : menu (mobile), titre, crédits, nouvelle conversation. */}
        <header className="sticky top-0 z-20 flex min-h-14 shrink-0 items-center gap-1.5 border-b border-border bg-card px-2 pt-[env(safe-area-inset-top)] backdrop-blur-md lg:min-h-16 lg:gap-3 lg:px-6">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            id="menu-trigger"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
            aria-label={fr.nav.openMenu}
            className="shrink-0 lg:hidden"
          >
            <Menu />
          </Button>

          <h1 className="min-w-0 flex-1 truncate text-center text-sm font-semibold tracking-tight text-foreground lg:text-start lg:text-base">
            {headerTitle}
          </h1>

          <div className="flex shrink-0 items-center gap-1.5">
            <CreditsBadge credits={profile?.credits ?? null} loading={profileLoading} />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={startNewConversation}
              aria-label={fr.chat.newConversation}
              title={fr.chat.newConversation}
              className="text-primary hover:bg-secondary lg:hidden"
            >
              <SquarePen />
            </Button>
          </div>
        </header>

        <main
          data-chat-scroll
          className="scrollbar-quiet min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-8 pt-5 sm:px-6"
        >
          <div className="mx-auto w-full max-w-2xl">
            {!conversationId && (
              <>
                {/* En-tête d'accueil : seul endroit avec un dégradé, très léger. */}
                <section className="rounded-2xl border border-white/70 bg-gradient-to-b from-indigo-50/90 via-white to-white p-6 shadow-soft sm:p-8">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary"
                  >
                    <Sigma className="h-5 w-5" />
                  </span>
                  <h2 className="mt-4 text-2xl font-bold leading-tight tracking-tight text-foreground sm:text-3xl">
                    {fr.chat.emptyTitle}
                  </h2>
                  <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted-foreground">
                    {fr.chat.emptySubtitle}
                  </p>
                </section>

                <h3 className="eyebrow mt-6">{fr.chat.examplesTitle}</h3>

                <ul className="mt-3 grid gap-3 lg:grid-cols-3">
                  {examples.map((example) => {
                    const Icon = iconForExample(example.title);
                    return (
                      <li key={example.title}>
                        <button
                          type="button"
                          onClick={() => applyExample(example)}
                          className="tap group flex h-full w-full flex-col rounded-2xl border border-border bg-card p-4 text-start shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-soft-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                        >
                          <span
                            aria-hidden="true"
                            className="flex h-11 w-11 items-center justify-center rounded-xl bg-secondary text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground"
                          >
                            <Icon className="h-5 w-5" />
                          </span>
                          <span className="mt-3 block text-sm font-semibold leading-snug text-foreground">
                            {example.title}
                          </span>
                          <span className="mt-1.5 block flex-1 text-xs leading-relaxed text-muted-foreground">
                            {example.description}
                          </span>
                          <ArrowRight
                            aria-hidden="true"
                            className="mt-3 h-4 w-4 text-primary transition-transform group-hover:translate-x-0.5"
                          />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}

            {conversationId && notFound && (
              <Card className="border-dashed p-8 text-center">
                <span
                  aria-hidden="true"
                  className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground"
                >
                  <CircleQuestionMark className="h-6 w-6" />
                </span>
                <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                  {fr.chat.conversationNotFound}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate('/')}
                  className="mt-4"
                >
                  {fr.chat.newConversation}
                </Button>
              </Card>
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
          <div className="shrink-0 border-t border-border bg-background px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 lg:px-6 lg:py-4">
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
    </div>
  );
}
