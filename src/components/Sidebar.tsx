import * as Panel from '@radix-ui/react-dialog';
import Mark from './Mark';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useCallback, useEffect, useState } from 'react';
import { NavLink, useNavigate, useParams } from 'react-router-dom';
import { LogOut, MessageSquare, Plus, Trash, User, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fr } from '@/lib/fr';
import type { Conversation } from '@/lib/types';
import { useAuth } from '@/hooks/useAuth';
import { useProfile } from '@/hooks/useProfile';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
}

export default function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, signOut } = useAuth();
  // Le profil reste rechargé à chaque changement de route pour suivre les crédits.
  const { reload } = useProfile(user?.id);
  const navigate = useNavigate();
  const { conversationId } = useParams<{ conversationId: string }>();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadConversations = useCallback(async () => {
    if (!user) {
      setConversations([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error: err } = await supabase
      .from('conversations')
      .select('id, user_id, title, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(100);

    if (err) setError(fr.nav.loadConversationsError);
    else {
      setError(null);
      setConversations((data as Conversation[] | null) ?? []);
    }
    setLoading(false);
  }, [user]);

  // Recharge aussi quand on change de route (une nouvelle conversation est créée côté serveur).
  useEffect(() => {
    void loadConversations();
    void reload();
  }, [loadConversations, reload, conversationId]);

  const remove = async (conversation: Conversation) => {
    if (!window.confirm(fr.nav.deleteConversation)) return;
    setConversations((prev) => prev.filter((c) => c.id !== conversation.id));
    const { error: err } = await supabase.from('conversations').delete().eq('id', conversation.id);
    if (err) {
      setError(fr.common.error);
      void loadConversations();
      return;
    }
    if (conversation.id === conversationId) navigate('/', { replace: true });
  };

  const newConversation = () => {
    navigate('/');
    onClose();
  };

  const desktop = useMediaQuery('(min-width: 1024px)');
  const contents = (
    <aside aria-label={fr.nav.conversations} className="flex h-full w-full flex-col border-e bg-card pt-[env(safe-area-inset-top)] lg:w-72 lg:shrink-0">
        <div className="flex items-center justify-between gap-2 px-4 pb-3 pt-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <Mark />
            <div className="min-w-0">
              <p className="truncate text-lg font-bold tracking-tight text-foreground">
                {fr.app.name}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label={fr.nav.closeMenu}
            className="lg:hidden"
          >
            <X />
          </Button>
        </div>

        <div className="px-3 pb-3">
          <Button
            type="button"
            variant="secondary"
            onClick={newConversation}
            className="w-full justify-start gap-2 px-3"
            aria-label={fr.nav.newConversation}
          >
            <Plus />
            {fr.nav.newConversation}
          </Button>
        </div>

        <div className="flex items-center justify-between px-4 pb-1.5">
          <span className="eyebrow">{fr.nav.conversations}</span>
          {conversations.length > 0 && (
            <span className="text-[11px] font-semibold tabular-nums text-muted-foreground">
              {conversations.length}
            </span>
          )}
        </div>

        <nav className="scrollbar-quiet min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          {loading && (
            <div className="space-y-1.5 px-1 py-1">
              {[0, 1, 2, 3, 4].map((index) => (
                <Skeleton key={index} className="h-11 w-full rounded-lg" />
              ))}
            </div>
          )}

          {!loading && error && (
            <div className="mx-1 mt-1 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <p>{error}</p>
              <Button
                type="button"
                variant="link"
                onClick={() => void loadConversations()}
                className="mt-1 h-auto p-0 text-xs text-red-700"
              >
                {fr.common.retry}
              </Button>
            </div>
          )}

          {!loading && !error && conversations.length === 0 && (
            <p className="px-2 py-3 text-sm leading-relaxed text-muted-foreground">
              {fr.nav.noConversations}
            </p>
          )}

          <ul className="space-y-0.5">
            {conversations.map((conversation) => {
              const active = conversation.id === conversationId;
              return (
                <li key={conversation.id} className="group relative">
                  <NavLink
                    to={`/c/${conversation.id}`}
                    onClick={onClose}
                    className={cn(
                      'tap flex items-center gap-2.5 rounded-lg py-2 ps-2.5 pe-12 text-sm transition-colors ',
                      active
                        ? 'bg-secondary font-semibold text-primary'
                        : 'text-foreground/80 hover:bg-muted hover:text-foreground',
                    )}
                  >
                    <MessageSquare
                      aria-hidden="true"
                      className={cn(
                        'h-4 w-4 shrink-0',
                        active ? 'text-primary' : 'text-muted-foreground',
                      )}
                    />
                    <span className="truncate">
                      {conversation.title?.trim() || fr.nav.untitledConversation}
                    </span>
                    <span className="ms-auto shrink-0 text-[11px] tabular-nums text-muted-foreground">
                      {formatDate(conversation.created_at)}
                    </span>
                  </NavLink>
                  {/* Toujours visible sur mobile, au survol sur desktop. */}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => void remove(conversation)}
                    aria-label={`${fr.common.delete} ${conversation.title || fr.nav.untitledConversation}`}
                    title={fr.common.delete}
                    className="absolute end-1 top-1/2 h-11 w-11 -translate-y-1/2 text-muted-foreground hover:bg-red-50 hover:text-red-600 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100"
                  >
                    <Trash className="h-4 w-4" />
                  </Button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t border-border p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:pb-3">
          <NavLink
            to="/account"
            onClick={onClose}
            className={({ isActive }) =>
              cn(
                'tap flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors',
                isActive
                  ? 'bg-secondary font-semibold text-primary'
                  : 'text-foreground/80 hover:bg-muted hover:text-foreground',
              )
            }
          >
            <User aria-hidden="true" className="h-4 w-4 shrink-0" />
            {fr.nav.account}
          </NavLink>
          <button
            type="button"
            onClick={() => {
              void signOut();
              onClose();
            }}
            className="tap flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-sm text-foreground/80 transition-colors hover:bg-muted hover:text-foreground"
          >
            <LogOut aria-hidden="true" className="h-4 w-4 shrink-0" />
            {fr.nav.signOut}
          </button>
        </div>
    </aside>
  );

  if (desktop) return contents;
  return (
    <Panel.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Panel.Portal>
        <Panel.Overlay className="fixed inset-0 z-40 bg-foreground/40 animate-in fade-in duration-200" />
        <Panel.Content
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            document.getElementById('menu-trigger')?.focus();
          }}
          className="fixed inset-y-0 start-0 z-50 w-80 max-w-[88vw] shadow-soft-lg nav-panel"
        >
          <Panel.Title className="sr-only">{fr.nav.conversations}</Panel.Title>
          {contents}
        </Panel.Content>
      </Panel.Portal>
    </Panel.Root>
  );
}
