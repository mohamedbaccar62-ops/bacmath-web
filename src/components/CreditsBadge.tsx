import { Coins } from 'lucide-react';
import { fr } from '@/lib/fr';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from './ui/dialog';

/** Badge de crédits : accent ambre, discret, présent dans la barre supérieure. */
export default function CreditsBadge({
  credits,
  loading = false,
}: {
  credits: number | null;
  loading?: boolean;
}) {
  if (loading) {
    return <Skeleton className="h-8 w-24 rounded-full" aria-hidden="true" />;
  }

  if (credits === null) return <span title={fr.credits.unknown} aria-label={fr.credits.unknown} role="img">—</span>;

  const badge = (
    <span className="inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-3 text-xs font-semibold tabular-nums text-amber-900">
      <Coins aria-hidden="true" className="size-4" />
      {credits > 0 ? fr.credits.value(credits) : fr.credits.plans}
    </span>
  );

  if (credits > 0) return badge;
  return (
    <Dialog>
      <DialogTrigger className="flex items-center gap-1 rounded-xl text-xs font-semibold">
        <span className="hidden sm:inline">{fr.credits.none}</span>
        <span className="sm:hidden">{credits}</span>
        {badge}
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="pe-10">{fr.credits.none}</DialogTitle>
        <DialogDescription>{fr.credits.upcoming}</DialogDescription>
      </DialogContent>
    </Dialog>
  );
}
