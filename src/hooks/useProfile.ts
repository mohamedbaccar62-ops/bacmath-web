import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { supabase } from '../lib/supabase';
import { fr } from '../lib/fr';
import type { Profile } from '../lib/types';

export interface ProfileState {
  profile: Profile | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

interface Store {
  profile: Profile | null;
  loading: boolean;
  error: string | null;
}

const PROFILE_FIELDS = 'id, role, plan, credits, created_at';

// Store partagé : le badge de crédits (sidebar), la page compte et le Chat
// lisent le même profil. Un job terminé rafraîchit donc tous les affichages.
let state: Store = { profile: null, loading: false, error: null };
let activeUserId: string | undefined;
let inFlight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function publish(next: Partial<Store>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const getSnapshot = () => state;

async function fetchProfile(userId: string, showLoading: boolean): Promise<void> {
  activeUserId = userId;
  if (showLoading) publish({ loading: true });

  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_FIELDS)
    .eq('id', userId)
    .maybeSingle();

  if (error) publish({ profile: null, error: fr.common.error, loading: false });
  else publish({ profile: (data as Profile | null) ?? null, error: null, loading: false });
}

export function loadProfile(userId: string, showLoading = true): Promise<void> {
  if (inFlight) return inFlight;
  inFlight = fetchProfile(userId, showLoading).finally(() => {
    inFlight = null;
  });
  return inFlight;
}

/**
 * Recharge les crédits sans afficher d'état de chargement.
 * Appelé quand un job atteint un état terminal (done / error) : le crédit a
 * été consommé ou remboursé côté base.
 */
export async function refreshProfile(): Promise<void> {
  if (activeUserId) await loadProfile(activeUserId, false);
}

/** Profil (rôle, formule, crédits) de l'utilisateur connecté. */
export function useProfile(userId: string | undefined): ProfileState {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot);

  useEffect(() => {
    if (!userId) return;
    void loadProfile(userId);
  }, [userId]);

  const reload = useCallback(async () => {
    if (userId) await loadProfile(userId);
  }, [userId]);

  return { profile: snapshot.profile, loading: snapshot.loading, error: snapshot.error, reload };
}
