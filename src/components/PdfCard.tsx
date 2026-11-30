import { fr } from '../lib/fr';

/**
 * Carte du PDF généré : téléchargement direct + ouverture dans un nouvel onglet.
 * Pas d'aperçu iframe : peu fiable sur mobile et en cross-origin.
 */
export default function PdfCard({ url }: { url: string }) {
  return (
    <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3">
      <div className="flex items-start gap-3">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-lg shadow-sm"
          aria-hidden="true"
        >
          📄
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">{fr.jobs.pdfReady}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <a
              href={url}
              download
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700"
            >
              {fr.jobs.download}
            </a>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              {fr.jobs.open}
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
