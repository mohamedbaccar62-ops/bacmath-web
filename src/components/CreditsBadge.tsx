import { fr } from '../lib/fr';

export default function CreditsBadge({
  credits,
  loading = false,
}: {
  credits: number | null;
  loading?: boolean;
}) {
  if (loading) {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-400">
        {fr.common.loading}
      </span>
    );
  }

  const value = credits ?? 0;
  const empty = value < 1;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
        empty ? 'bg-red-50 text-red-700' : 'bg-indigo-50 text-indigo-700'
      }`}
      title={empty ? fr.credits.none : fr.credits.value(value)}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${empty ? 'bg-red-500' : 'bg-indigo-500'}`} />
      {empty ? fr.credits.none : fr.credits.value(value)}
    </span>
  );
}
