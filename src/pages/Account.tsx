import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import CreditsBadge from '../components/CreditsBadge';
import { useAuth } from '../hooks/useAuth';
import { useProfile } from '../hooks/useProfile';
import { CONTACT } from '../lib/constants';
import { fr } from '../lib/fr';
import { supabase } from '../lib/supabase';
import { mapAuthError } from './Login';

const inputClass =
  'tap w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50';

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-3 last:border-0">
      <span className="text-sm text-slate-500">{label}</span>
      <span className="min-w-0 text-right text-sm font-medium text-slate-900 [overflow-wrap:anywhere]">{children}</span>
    </div>
  );
}

export default function Account() {
  const { user, signOut } = useAuth();
  const { profile, loading, error, reload } = useProfile(user?.id);

  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const roleLabel = profile ? fr.account.roles[profile.role] : '—';
  const planLabel = profile
    ? ((fr.account.plans as Record<string, string>)[profile.plan] ?? profile.plan)
    : '—';

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    setNotice(null);
    setFormError(null);

    if (password.length < 8) return setFormError(fr.auth.passwordTooShort);
    if (password !== confirm) return setFormError(fr.account.passwordMismatch);

    setBusy(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);

    if (err) {
      const message = err.message.toLowerCase();
      setFormError(
        message.includes('different') || message.includes('same password')
          ? fr.account.passwordSame
          : mapAuthError(err.message),
      );
      return;
    }

    setNotice(fr.account.passwordChanged);
    setPassword('');
    setConfirm('');
    setShowPasswordForm(false);
  };

  return (
    <div className="min-h-[100dvh] bg-slate-50 px-4 py-8 pb-[calc(2rem+env(safe-area-inset-bottom))] lg:pb-8">
      <div className="mx-auto w-full max-w-md">
        <Link
          to="/"
          className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
        >
          ← {fr.account.backToChat}
        </Link>

        <h1 className="mt-3 text-xl font-bold tracking-tight text-slate-900">
          {fr.account.title}
        </h1>

        <div className="mt-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          {loading && !profile && (
            <p className="text-sm text-slate-400">{fr.common.loading}</p>
          )}

          {!loading && error && (
            <div className="text-sm text-red-600">
              <p>{fr.account.loadError}</p>
              <button
                type="button"
                onClick={() => void reload()}
                className="mt-1 font-medium text-indigo-600 hover:text-indigo-700"
              >
                {fr.common.retry}
              </button>
            </div>
          )}

          {profile && (
            <>
              <Row label={fr.account.email}>{user?.email ?? '—'}</Row>
              <Row label={fr.account.role}>
                <span className="inline-flex items-center rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                  {roleLabel}
                </span>
              </Row>
              <Row label={fr.account.plan}>{planLabel}</Row>
              <Row label={fr.account.credits}>
                <CreditsBadge credits={profile.credits} />
              </Row>

              <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-600">
                {fr.account.refill.replace('{contact}', CONTACT)}
              </p>
            </>
          )}
        </div>

        <div className="mt-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          {!showPasswordForm && (
            <button
              type="button"
              onClick={() => {
                setShowPasswordForm(true);
                setNotice(null);
                setFormError(null);
              }}
              className="tap w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              {fr.account.changePassword}
            </button>
          )}

          {showPasswordForm && (
            <form onSubmit={changePassword} className="space-y-3">
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-slate-700">
                  {fr.account.newPassword}
                </span>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={fr.auth.passwordPlaceholder}
                  disabled={busy}
                  className={inputClass}
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-sm font-medium text-slate-700">
                  {fr.account.confirmPassword}
                </span>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  placeholder={fr.auth.passwordPlaceholder}
                  disabled={busy}
                  className={inputClass}
                />
              </label>

              <div className="flex flex-col gap-2 lg:flex-row">
                <button
                  type="submit"
                  disabled={busy}
                  className="tap w-full rounded-lg bg-indigo-600 px-3 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:bg-indigo-300 lg:flex-1"
                >
                  {busy ? fr.account.savingPassword : fr.account.savePassword}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowPasswordForm(false);
                    setFormError(null);
                    setPassword('');
                    setConfirm('');
                  }}
                  disabled={busy}
                  className="tap w-full rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 lg:w-auto"
                >
                  {fr.common.cancel}
                </button>
              </div>
            </form>
          )}

          {formError && (
            <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {formError}
            </p>
          )}
          {notice && (
            <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              {notice}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => void signOut()}
          className="tap mt-4 w-full rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100"
        >
          {fr.nav.signOut}
        </button>
      </div>
    </div>
  );
}
