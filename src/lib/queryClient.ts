import { QueryClient } from '@tanstack/react-query';

/** Client unique partagé par l'app et par les rafraîchissements hors composants. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});
