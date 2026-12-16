import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { LoaderPinwheel } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { fr } from '@/lib/fr';

export default function ProtectedRoute({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <LoaderPinwheel aria-hidden="true" className="h-6 w-6 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">{fr.common.loading}</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <>{children}</>;
}
