import { useCallback, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { fr } from '@/lib/fr';
import { queryClient } from '@/lib/queryClient';
import type { Profile } from '@/lib/types';

const PROFILE_FIELDS = 'id, role, plan, credits, created_at';

// L'utilisateur courant, pour que `refreshProfile()` (appelé depuis useJob et
// les boutons « Arrêter ») sache quelle requête rafraîchir.
let activeUserId: string | undefined;

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_FIELDS)
    .eq('id', userId)
    .maybeSingle();

  if (error) throw error;
  return (data as Profile | null) ?? null;
}

/**
 * Recharge les crédits immédiatement.
 * Appelé quand un job atteint un état terminal (done / error) : le crédit a
 * été consommé ou remboursé côté base.
 */
export async function refreshProfile(): Promise<void> {
  if (!activeUserId) return;
  await queryClient.fetchQuery({
    queryKey: ['profile', activeUserId],
    queryFn: () => fetchProfile(activeUserId as string),
    staleTime: 0,
  });
}

/** Charge le profil sans passer par le cache (compatibilité avec l'ancien store). */
export async function loadProfile(userId: string): Promise<void> {
  activeUserId = userId;
  await queryClient.fetchQuery({
    queryKey: ['profile', userId],
    queryFn: () => fetchProfile(userId),
    staleTime: 0,
  });
}

export interface ProfileState {
  profile: Profile | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

/** Profil (rôle, formule, crédits) de l'utilisateur connecté. */
export function useProfile(userId: string | undefined): ProfileState {
  useEffect(() => {
    if (userId) activeUserId = userId;
  }, [userId]);

  const query = useQuery({
    queryKey: ['profile', userId ?? 'anonymous'],
    queryFn: () => fetchProfile(userId as string),
    enabled: Boolean(userId),
  });

  const reload = useCallback(async () => {
    if (!userId) return;
    await queryClient.fetchQuery({
      queryKey: ['profile', userId],
      queryFn: () => fetchProfile(userId),
      staleTime: 0,
    });
  }, [userId]);

  return {
    profile: query.data ?? null,
    loading: query.isLoading,
    error: query.error ? fr.common.error : null,
    reload,
  };
}
