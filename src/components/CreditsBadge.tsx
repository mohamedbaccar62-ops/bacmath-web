import { Coins } from 'lucide-react';
import { fr } from '@/lib/fr';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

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

  const value = credits ?? 0;
  const empty = value < 1;

  return (
    <span
      className={cn(
        'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold tabular-nums',
        empty
          ? 'border-amber-200 bg-amber-50 text-amber-700'
          : 'border-amber-200 bg-amber-50 text-amber-800',
      )}
      title={empty ? fr.credits.none : fr.credits.value(value)}
    >
      <Coins aria-hidden="true" className="h-3.5 w-3.5 text-amber-600" />
      <span className="whitespace-nowrap">
        {empty ? fr.credits.none : fr.credits.value(value)}
      </span>
    </span>
  );
}
