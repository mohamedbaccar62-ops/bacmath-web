import { Download, ExternalLink, FileText } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { fr } from '@/lib/fr';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import JobFeedback from '@/components/JobFeedback';
import { cn } from '@/lib/utils';

/**
 * Carte du PDF généré : téléchargement direct + ouverture dans un nouvel onglet.
 * Pas d'aperçu iframe : peu fiable sur mobile et en cross-origin.
 * L'avis (👍 / 👎) vit sous les boutons, dans la même carte.
 */
export default function PdfCard({
  url,
  jobId,
  chapter,
  points,
}: {
  url: string;
  jobId: string;
  chapter?: string;
  points?: number;
}) {
  const { user } = useAuth();

  return (
    <div
      className={cn(
        'w-full animate-in rounded-xl border border-border bg-card p-3.5 shadow-sm',
        'fade-in-0 zoom-in-95 duration-300',
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary"
          aria-hidden="true"
        >
          <FileText className="h-5 w-5" />
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">{fr.jobs.pdfReady}</p>

          {(chapter || points !== undefined) && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {chapter && <Badge variant="secondary">{chapter}</Badge>}
              {points !== undefined && <Badge variant="outline">{points} pts</Badge>}
            </div>
          )}

          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Button asChild size="sm" className="w-full sm:w-auto">
              <a href={url} download target="_blank" rel="noreferrer">
                <Download aria-hidden="true" className="h-4 w-4" />
                {fr.jobs.download}
              </a>
            </Button>
            <Button asChild variant="outline" size="sm" className="w-full sm:w-auto">
              <a href={url} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden="true" className="h-4 w-4" />
                {fr.jobs.open}
              </a>
            </Button>
          </div>

          {user && <JobFeedback jobId={jobId} userId={user.id} />}
        </div>
      </div>
    </div>
  );
}
