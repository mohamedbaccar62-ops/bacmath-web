import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CircleCheck,
  CircleExclamationPoint,
  LoaderPinwheel,
  Sigma,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { fr } from '@/lib/fr';
import { supabase } from '@/lib/supabase';
import { mapAuthError } from '@/pages/Login';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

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
          <h2 className="text-base font-semibold text-foreground">{fr.account.changePassword}</h2>

          {loading && (
            <div className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderPinwheel aria-hidden="true" className="h-4 w-4 animate-spin" />
              {fr.common.loading}
            </div>
          )}

          {!loading && !session && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <div className="flex items-start gap-2">
                <CircleExclamationPoint
                  aria-hidden="true"
                  className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                />
                <p role="alert">{fr.errors.unauthorized}</p>
              </div>
              <Link
                to="/login"
                className="mt-2 inline-flex text-sm font-semibold text-red-700 underline-offset-4 hover:underline"
              >
                {fr.auth.signIn}
              </Link>
            </div>
          )}

          {!loading && session && (
            <form onSubmit={submit} className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="reset-new-password"
                  className="block text-sm font-medium text-foreground"
                >
                  {fr.account.newPassword}
                </label>
                <Input
                  id="reset-new-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={fr.auth.passwordPlaceholder}
                  disabled={busy}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="reset-confirm-password"
                  className="block text-sm font-medium text-foreground"
                >
                  {fr.account.confirmPassword}
                </label>
                <Input
                  id="reset-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  placeholder={fr.auth.passwordPlaceholder}
                  disabled={busy}
                />
              </div>

              {formError && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                >
                  {formError}
                </p>
              )}
              {notice && (
                <p
                  role="status"
                  className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700"
                >
                  <CircleCheck aria-hidden="true" className="h-4 w-4 shrink-0" />
                  {notice}
                </p>
              )}

              <Button type="submit" disabled={busy} className="w-full">
                {busy && <LoaderPinwheel aria-hidden="true" className="animate-spin" />}
                {busy ? fr.account.savingPassword : fr.account.savePassword}
              </Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
