import { useCallback, useEffect, useState } from 'react';
import { NavLink, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { fr } from '../lib/fr';
import type { Conversation } from '../lib/types';
import { useAuth } from '../hooks/useAuth';
import { useProfile } from '../hooks/useProfile';
import CreditsBadge from './CreditsBadge';

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
}

export default function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, signOut } = useAuth();
  const { reload, profile, loading: profileLoading } = useProfile(user?.id);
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

  return (
    <>
      {/* Fond sombre en mobile : un tap ferme le tiroir. */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className={`fixed inset-0 z-30 bg-slate-900/60 lg:hidden ${
          open ? 'block' : 'hidden'
        }`}
      />

      <aside
        aria-label={fr.nav.conversations}
        className={`fixed inset-y-0 left-0 z-40 flex w-[280px] max-w-[85vw] flex-col border-r border-slate-200 bg-white pt-[env(safe-area-inset-top)] shadow-xl transition-transform duration-200 lg:static lg:z-auto lg:w-[280px] lg:max-w-none lg:translate-x-0 lg:pt-0 lg:shadow-none ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-4 pb-2 pt-4">
          <span className="text-base font-bold tracking-tight text-slate-900">{fr.app.name}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label={fr.nav.closeMenu}
            className="tap flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            ✕
          </button>
        </div>

        <div className="px-3 pb-3">
          <button
            type="button"
            onClick={newConversation}
            className="tap w-full rounded-lg bg-indigo-600 px-3 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700"
          >
            {fr.nav.newConversation}
          </button>
        </div>

        <div className="px-4 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
          {fr.nav.conversations}
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          {loading && <p className="px-2 py-3 text-sm text-slate-400">{fr.common.loading}</p>}

          {!loading && error && (
            <div className="px-2 py-3 text-sm text-red-600">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => void loadConversations()}
                className="tap mt-1 font-medium text-indigo-600 hover:text-indigo-700"
              >
                {fr.common.retry}
              </button>
            </div>
          )}

          {!loading && !error && conversations.length === 0 && (
            <p className="px-2 py-3 text-sm text-slate-400">{fr.nav.noConversations}</p>
          )}

          <ul className="space-y-0.5">
            {conversations.map((conversation) => {
              const active = conversation.id === conversationId;
              return (
                <li key={conversation.id} className="group relative">
                  <NavLink
                    to={`/c/${conversation.id}`}
                    onClick={onClose}
                    className={`tap flex items-center gap-2 rounded-lg py-2 pl-2 pr-12 text-sm transition-colors lg:pr-9 ${
                      active
                        ? 'bg-indigo-50 font-medium text-indigo-700'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="truncate">
                      {conversation.title?.trim() || fr.nav.untitledConversation}
                    </span>
                    <span className="ml-auto shrink-0 text-xs text-slate-400">
                      {formatDate(conversation.created_at)}
                    </span>
                  </NavLink>
                  {/* Toujours visible sur mobile, au survol sur desktop. */}
                  <button
                    type="button"
                    onClick={() => void remove(conversation)}
                    aria-label={fr.common.delete}
                    title={fr.common.delete}
                    className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 lg:invisible lg:h-auto lg:w-auto lg:p-1.5 lg:group-hover:visible lg:focus:visible"
                  >
                    🗑
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t border-slate-200 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:pb-3">
          <div className="mb-2 hidden px-1 lg:block">
            <CreditsBadge credits={profile?.credits ?? null} loading={profileLoading} />
          </div>
          <NavLink
            to="/account"
            onClick={onClose}
            className={({ isActive }) =>
              `tap block rounded-lg px-2 py-2 text-sm ${
                isActive ? 'bg-slate-100 font-medium text-slate-900' : 'text-slate-700 hover:bg-slate-100'
              }`
            }
          >
            {fr.nav.account}
          </NavLink>
          <button
            type="button"
            onClick={() => {
              void signOut();
              onClose();
            }}
            className="tap block w-full rounded-lg px-2 py-2 text-left text-sm text-slate-700 hover:bg-slate-100"
          >
            {fr.nav.signOut}
          </button>
        </div>
      </aside>
    </>
  );
}
