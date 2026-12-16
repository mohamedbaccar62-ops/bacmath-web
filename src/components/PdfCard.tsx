import { useAuth } from '../hooks/useAuth';
import { fr } from '../lib/fr';
import JobFeedback from './JobFeedback';

/**
 * Carte du PDF généré : téléchargement direct + ouverture dans un nouvel onglet.
 * Pas d'aperçu iframe : peu fiable sur mobile et en cross-origin.
 * L'avis (👍 / 👎) vit sous les boutons, dans la même carte.
 */
export default function PdfCard({ url, jobId }: { url: string; jobId: string }) {
  const { user } = useAuth();

  return (
    <div className="w-full rounded-xl border border-indigo-100 bg-indigo-50/60 p-3">
      <div className="flex items-start gap-3">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-lg shadow-sm"
          aria-hidden="true"
        >
          📄
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">{fr.jobs.pdfReady}</p>
          {/* Mobile : boutons empilés pleine largeur. Desktop : côte à côte, comme avant. */}
          <div className="mt-2 flex flex-col gap-2 lg:flex-row lg:flex-wrap">
            <a
              href={url}
              download
              target="_blank"
              rel="noreferrer"
              className="tap inline-flex w-full items-center justify-center rounded-lg bg-indigo-600 px-3 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 lg:w-auto lg:py-1.5 lg:text-xs"
            >
              {fr.jobs.download}
            </a>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="tap inline-flex w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 lg:w-auto lg:py-1.5 lg:text-xs"
            >
              {fr.jobs.open}
            </a>
          </div>
          {user && <JobFeedback jobId={jobId} userId={user.id} />}
        </div>
      </div>
    </div>
  );
}
