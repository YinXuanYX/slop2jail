import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, ApiError } from '../../lib/api';
import type { ProfileDetailResponse } from '../../types/facet';

export interface AdminMemberOption {
  id: string;
  displayName: string;
  username: string;
}

type LiveSubscriber = (cb: (ev: { type: string; profileId?: string }) => void) => () => void;

export interface UseProfileDetailResult {
  data: ProfileDetailResponse | null;
  loading: boolean;
  refreshing: boolean;
  fatalError: string | null;
  refreshError: string | null;
  blindMode: boolean;
  setBlindModeAndLoad: (next: boolean) => void;
  refreshProfile: (blindOverride?: boolean) => Promise<void>;
  adminMembers: AdminMemberOption[];
}

export function useProfileDetail(
  id: string,
  defaultBlindMode: boolean,
  subscribeLive: LiveSubscriber,
  isAdmin: boolean,
): UseProfileDetailResult {
  const [blindMode, setBlindMode] = useState(defaultBlindMode);
  const [data, setData] = useState<ProfileDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [adminMembers, setAdminMembers] = useState<AdminMemberOption[]>([]);

  const activeControllerRef = useRef<AbortController | null>(null);
  const blindModeRef = useRef(defaultBlindMode);
  const hasDataRef = useRef(false);
  const defaultBlindRef = useRef(defaultBlindMode);
  defaultBlindRef.current = defaultBlindMode;

  const loadProfile = useCallback(
    async (blindOverride?: boolean, initial = false) => {
      if (!id) return;

      const nextBlind = blindOverride !== undefined ? blindOverride : blindModeRef.current;
      activeControllerRef.current?.abort();
      const controller = new AbortController();
      activeControllerRef.current = controller;

      if (initial || !hasDataRef.current) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      try {
        const res = await apiFetch<ProfileDetailResponse>(
          `/api/profiles/${encodeURIComponent(id)}${nextBlind ? '?blind=true' : ''}`,
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;

        hasDataRef.current = true;
        setData(res);
        setFatalError(null);
        setRefreshError(null);
      } catch (err) {
        if (controller.signal.aborted) return;

        const message = err instanceof ApiError ? err.message : 'Unable to load this profile.';
        if (hasDataRef.current) {
          setRefreshError(message);
        } else {
          setFatalError(message);
        }
      } finally {
        if (!controller.signal.aborted && activeControllerRef.current === controller) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [id],
  );

  useEffect(() => {
    const initialBlind = defaultBlindRef.current;
    blindModeRef.current = initialBlind;
    hasDataRef.current = false;
    setBlindMode(initialBlind);
    setData(null);
    setFatalError(null);
    setRefreshError(null);
    setLoading(true);
    void loadProfile(initialBlind, true);

    return () => {
      activeControllerRef.current?.abort();
      activeControllerRef.current = null;
    };
  }, [id, loadProfile]);

  useEffect(() => {
    return subscribeLive((ev) => {
      if (ev.profileId === id && !blindModeRef.current) {
        void loadProfile(false, false);
      }
    });
  }, [subscribeLive, id, loadProfile]);

  useEffect(() => {
    if (!isAdmin) {
      setAdminMembers([]);
      return;
    }

    const controller = new AbortController();
    apiFetch<{ members: AdminMemberOption[] }>('/api/admin/members', { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) {
          setAdminMembers(res.members || []);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setAdminMembers([]);
        }
      });

    return () => controller.abort();
  }, [isAdmin]);

  const setBlindModeAndLoad = useCallback(
    (next: boolean) => {
      blindModeRef.current = next;
      setBlindMode(next);
      void loadProfile(next, false);
    },
    [loadProfile],
  );

  const refreshProfile = useCallback(
    async (blindOverride?: boolean) => {
      await loadProfile(blindOverride, false);
    },
    [loadProfile],
  );

  return {
    data,
    loading,
    refreshing,
    fatalError,
    refreshError,
    blindMode,
    setBlindModeAndLoad,
    refreshProfile,
    adminMembers,
  };
}
