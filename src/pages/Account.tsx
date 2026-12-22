import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CircleCheck,
  CircleExclamationPoint,
  KeyRound,
  LoaderPinwheel,
  LogOut,
} from 'lucide-react';
import CreditsBadge from '@/components/CreditsBadge';
import { useAuth } from '@/hooks/useAuth';
import { useProfile } from '@/hooks/useProfile';
import { CONTACT } from '@/lib/constants';
import { fr } from '@/lib/fr';
import { supabase } from '@/lib/supabase';
import { mapAuthError } from '@/pages/Login';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-3.5 last:border-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="min-w-0 text-end text-sm font-semibold text-foreground [overflow-wrap:anywhere]">
        {children}
      </span>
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
    <div className="min-h-[100dvh] bg-background px-4 pt-[calc(2rem+env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <main className="mx-auto w-full max-w-lg">
        <Link
          to="/"
          className="tap inline-flex items-center gap-1.5 rounded-lg text-sm font-semibold text-primary transition-colors hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4 rtl:rotate-180" />
          {fr.account.backToChat}
        </Link>

        <h1 className="mt-4 text-2xl font-bold tracking-tight text-foreground">
          {fr.account.title}
        </h1>

        <Card className="mt-4 p-4 sm:p-6">
          {loading && !profile && (
            <div className="space-y-4">
              {[0, 1, 2, 3].map((index) => (
                <div key={index} className="flex items-center justify-between gap-4">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-4 w-32" />
                </div>
              ))}
              <span className="sr-only">{fr.common.loading}</span>
            </div>
          )}

          {!loading && error && (
            <div className="flex items-start gap-3">
              <CircleExclamationPoint
                aria-hidden="true"
                className="mt-0.5 h-5 w-5 shrink-0 text-red-600"
              />
              <div>
                <p className="text-sm font-semibold text-red-800">{fr.account.loadError}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void reload()}
                  className="mt-2 border-red-200 text-red-700 hover:bg-red-50"
                >
                  {fr.common.retry}
                </Button>
              </div>
            </div>
          )}

          {profile && (
            <>
              <div>
                <Row label={fr.account.email}>{user?.email ?? '—'}</Row>
                <Row label={fr.account.role}>
                  <span className="inline-flex items-center rounded-full border border-primary/20 bg-secondary px-2.5 py-0.5 text-xs font-semibold text-secondary-foreground">
                    {roleLabel}
                  </span>
                </Row>
                <Row label={fr.account.plan}>{planLabel}</Row>
                <Row label={fr.account.credits}>
                  <CreditsBadge credits={profile.credits} />
                </Row>
              </div>

              <p className="mt-4 rounded-xl border border-primary/15 bg-secondary/60 px-3.5 py-3 text-xs leading-relaxed text-foreground/80">
                {fr.account.refill.replace('{contact}', CONTACT)}
              </p>
            </>
          )}
        </Card>

        <Card className="mt-4 p-4 sm:p-6">
          {!showPasswordForm && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setShowPasswordForm(true);
                setNotice(null);
                setFormError(null);
              }}
              className="w-full gap-2"
            >
              <KeyRound aria-hidden="true" className="h-4 w-4" />
              {fr.account.changePassword}
            </Button>
          )}

          {showPasswordForm && (
            <form onSubmit={changePassword} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="account-new-password"
                  className="block text-sm font-semibold text-foreground"
                >
                  {fr.account.newPassword}
                </label>
                <Input
                  id="account-new-password"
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
                  htmlFor="account-confirm-password"
                  className="block text-sm font-semibold text-foreground"
                >
                  {fr.account.confirmPassword}
                </label>
                <Input
                  id="account-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  placeholder={fr.auth.passwordPlaceholder}
                  disabled={busy}
                />
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <Button type="submit" disabled={busy} className="w-full sm:flex-1">
                  {busy && <LoaderPinwheel aria-hidden="true" className="animate-spin" />}
                  {busy ? fr.account.savingPassword : fr.account.savePassword}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setShowPasswordForm(false);
                    setFormError(null);
                    setPassword('');
                    setConfirm('');
                  }}
                  disabled={busy}
                  className="w-full sm:w-auto"
                >
                  {fr.common.cancel}
                </Button>
              </div>
            </form>
          )}

          {formError && (
            <p
              role="alert"
              className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {formError}
            </p>
          )}
          {notice && (
            <p
              role="status"
              className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700"
            >
              <CircleCheck aria-hidden="true" className="h-4 w-4 shrink-0" />
              {notice}
            </p>
          )}
        </Card>

        <Button
          type="button"
          variant="ghost"
          onClick={() => void signOut()}
          className="mt-4 w-full gap-2 text-muted-foreground"
        >
          <LogOut aria-hidden="true" className="h-4 w-4" />
          {fr.nav.signOut}
        </Button>
      </main>
    </div>
  );
}
