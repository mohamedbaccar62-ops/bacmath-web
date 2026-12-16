import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { CircleCheck, CircleExclamationPoint, Sigma } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { fr } from '@/lib/fr';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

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
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-background px-4 py-10 pb-[calc(2.5rem+env(safe-area-inset-bottom))]">
      <div className="w-full max-w-[400px]">
        <div className="mb-6 text-center">
          <span
            aria-hidden="true"
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-soft"
          >
            <Sigma className="h-7 w-7" />
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-foreground">
            {fr.app.name}
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{fr.app.tagline}</p>
        </div>

        <Card className="p-5 shadow-soft sm:p-6">
          <Tabs value={tab} onValueChange={(value) => switchTab(value as Tab)}>
            <TabsList className="!grid w-full grid-cols-2">
              <TabsTrigger value="signin">{fr.auth.signInTab}</TabsTrigger>
              <TabsTrigger value="signup">{fr.auth.signUpTab}</TabsTrigger>
            </TabsList>
          </Tabs>

          <form onSubmit={submit} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block text-sm font-medium text-foreground">
                {fr.auth.email}
              </label>
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={fr.auth.emailPlaceholder}
                disabled={busy}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login-password" className="block text-sm font-medium text-foreground">
                {fr.auth.password}
              </label>
              <Input
                id="login-password"
                type="password"
                autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={
                  tab === 'signin'
                    ? fr.auth.passwordPlaceholderSignIn
                    : fr.auth.passwordPlaceholder
                }
                disabled={busy}
              />
            </div>

            <div className="flex justify-end">
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={forgotPassword}
                disabled={busy}
                className="h-auto p-0 text-xs"
              >
                {fr.auth.forgotPassword}
              </Button>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                <CircleExclamationPoint
                  aria-hidden="true"
                  className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                />
                <p role="alert">{error}</p>
              </div>
            )}
            {notice && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
              >
                <CircleCheck
                  aria-hidden="true"
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                />
                <p>{notice}</p>
              </div>
            )}

            <Button type="submit" disabled={busy} className="w-full">
              {busy
                ? tab === 'signin'
                  ? fr.auth.signingIn
                  : fr.auth.signingUp
                : tab === 'signin'
                  ? fr.auth.signIn
                  : fr.auth.signUp}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
