import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { supabase } from '../lib/supabase';
import { fr } from '../lib/fr';

type Tab = 'signin' | 'signup';

/** Traduit les erreurs Supabase Auth en messages français. */
export function mapAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials') || m.includes('invalid_credentials'))
    return fr.auth.errors.invalidCredentials;
  if (m.includes('email not confirmed')) return fr.auth.errors.emailNotConfirmed;
  if (m.includes('already registered') || m.includes('user_already_exists'))
    return fr.auth.errors.userAlreadyExists;
  if (m.includes('password should be at least') || m.includes('weak_password'))
    return fr.auth.errors.weakPassword;
  if (m.includes('rate limit') || m.includes('too many requests'))
    return fr.auth.errors.rateLimited;
  if (m.includes('signups not allowed') || m.includes('signup is disabled'))
    return fr.auth.errors.signupDisabled;
  return fr.auth.errors.generic;
}

const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export default function Login() {
  const { session, loading } = useAuth();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  const [tab, setTab] = useState<Tab>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!loading && session) return <Navigate to={from} replace />;

  const switchTab = (next: Tab) => {
    setTab(next);
    setError(null);
    setNotice(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) return setError(fr.auth.missingFields);
    if (!isValidEmail(cleanEmail)) return setError(fr.auth.invalidEmail);
    // Longueur minimale uniquement à l'inscription : en connexion, on laisse
    // Supabase juger les identifiants (comptes créés avant cette règle inclus).
    if (tab === 'signup' && password.length < 8) return setError(fr.auth.passwordTooShort);

    setBusy(true);
    try {
      if (tab === 'signin') {
        const { error: err } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (err) setError(mapAuthError(err.message));
      } else {
        const { data, error: err } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (err) setError(mapAuthError(err.message));
        else if (!data.session) setNotice(fr.auth.signUpSuccess);
      }
    } catch {
      setError(fr.auth.errors.generic);
    } finally {
      setBusy(false);
    }
  };

  const forgotPassword = async () => {
    setError(null);
    setNotice(null);
    const cleanEmail = email.trim();
    if (!cleanEmail) return setError(fr.auth.resetNeedsEmail);
    if (!isValidEmail(cleanEmail)) return setError(fr.auth.invalidEmail);

    setBusy(true);
    const { error: err } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: window.location.origin + '/reset-password',
    });
    setBusy(false);
    if (err) setError(mapAuthError(err.message));
    else setNotice(fr.auth.forgotSent);
  };

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-slate-50 px-4 py-10 pb-[calc(2.5rem+env(safe-area-inset-bottom))] lg:pb-10">
      <div className="w-full max-w-[400px] lg:max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{fr.app.name}</h1>
          <p className="mt-1 text-sm text-slate-500">{fr.app.tagline}</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                ['signin', fr.auth.signInTab],
                ['signup', fr.auth.signUpTab],
              ] as [Tab, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => switchTab(key)}
                className={`tap rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  tab === key
                    ? 'bg-white text-indigo-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="space-y-3">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">{fr.auth.email}</span>
              <input
                type="email"
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={fr.auth.emailPlaceholder}
                disabled={busy}
                className="tap w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">
                {fr.auth.password}
              </span>
              <input
                type="password"
                autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  tab === 'signin'
                    ? fr.auth.passwordPlaceholderSignIn
                    : fr.auth.passwordPlaceholder
                }
                disabled={busy}
                className="tap w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50"
              />
            </label>

            {/* Mobile : lien juste sous le mot de passe. */}
            <button
              type="button"
              onClick={forgotPassword}
              disabled={busy}
              className="tap -mt-1 w-full text-right text-xs font-medium text-indigo-600 hover:text-indigo-700 disabled:text-slate-400 lg:hidden"
            >
              {fr.auth.forgotPassword}
            </button>

            {error && (
              <p
                role="alert"
                className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
              >
                {error}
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
              {busy
                ? tab === 'signin'
                  ? fr.auth.signingIn
                  : fr.auth.signingUp
                : tab === 'signin'
                  ? fr.auth.signIn
                  : fr.auth.signUp}
            </button>
          </form>

          <button
            type="button"
            onClick={forgotPassword}
            disabled={busy}
            className="tap mt-4 hidden w-full text-center text-sm font-medium text-indigo-600 hover:text-indigo-700 disabled:text-slate-400 lg:block"
          >
            {fr.auth.forgotPassword}
          </button>
        </div>
      </div>
    </div>
  );
}
