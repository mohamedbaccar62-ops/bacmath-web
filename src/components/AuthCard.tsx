import type { ReactNode } from 'react';
import { fr } from '@/lib/fr';
import Mark from './Mark';
import { Card } from './ui/card';

export default function AuthCard({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-[100dvh] place-items-center px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-[calc(2rem+env(safe-area-inset-top))]">
      <Card className="w-full max-w-md p-5 shadow-soft-lg sm:p-8">
        <header className="mb-6 flex flex-col items-center text-center">
          <Mark />
          <h1 className="mt-3 text-2xl font-bold tracking-tight">{fr.app.name}</h1>
          <p className="mt-2 max-w-72 text-sm leading-6 text-muted-foreground">{fr.app.tagline}</p>
        </header>
        {children}
      </Card>
    </main>
  );
}
