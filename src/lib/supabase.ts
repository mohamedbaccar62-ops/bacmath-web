import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Vrai si les deux variables d'environnement Supabase sont présentes. */
export const isSupabaseConfigured = Boolean(url && anonKey);

// Le client est créé avec des valeurs de repli pour que l'app puisse afficher
// un message de configuration au lieu d'une page blanche.
export const supabase = createClient(
  url ?? 'http://localhost:54321',
  anonKey ?? 'anon-key-missing',
  { auth: { persistSession: true, autoRefreshToken: true } },
);
