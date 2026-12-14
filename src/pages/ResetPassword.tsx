import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { fr } from '../lib/fr';
import { supabase } from '../lib/supabase';
import { mapAuthError } from './Login';

const inputClass =
  'tap w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50';

export default function ResetPassword() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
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

    setPassword('');
    setConfirm('');
    setNotice(fr.account.passwordChanged);
    navigate('/', { replace: true });
  };

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-slate-50 px-4 py-10 pb-[calc(2.5rem+env(safe-area-inset-bottom))] lg:pb-10">
      <div className="w-full max-w-[400px] lg:max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{fr.app.name}</h1>
          <p className="mt-1 text-sm text-slate-500">{fr.app.tagline}</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-base font-semibold text-slate-900">
            {fr.account.changePassword}
          </h2>

          {loading && <p className="text-sm text-slate-400">{fr.common.loading}</p>}

          {!loading && !session && (
            <div className="text-sm text-red-600">
              <p role="alert">{fr.errors.unauthorized}</p>
              <Link
                to="/login"
                className="mt-2 inline-block font-medium text-indigo-600 hover:text-indigo-700"
              >
                {fr.auth.signIn}
              </Link>
            </div>
          )}

          {!loading && session && (
            <form onSubmit={submit} className="space-y-3">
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

              {formError && (
                <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                  {formError}
                </p>
              )}
              {notice && (
                <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                  {notice}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="tap w-full rounded-lg bg-indigo-600 px-3 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-indigo-300"
              >
                {busy ? fr.account.savingPassword : fr.account.savePassword}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
