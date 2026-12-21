import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch, setCSRFToken } from '../lib/api';
import { applyTheme } from '../lib/theme';
import type {
  AppSettings,
  AuthMeResponse,
  Category,
  Member,
  MotionMode,
  Preferences,
} from '../types/facet';

export interface LiveEvent {
  type: string;
  profileId?: string;
  at: string;
}

export interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface AppContextValue {
  loading: boolean;
  authenticated: boolean;
  member: Member | null;
  preferences: Preferences;
  effectiveMotion: MotionMode;
  settings: AppSettings;
  categories: Category[];
  isOnline: boolean;
  sseConnected: boolean;
  quickAddOpen: boolean;
  setQuickAddOpen: (open: boolean) => void;
  refreshAuth: () => Promise<void>;
  refreshCategories: () => Promise<void>;
  updatePreferences: (next: Preferences) => Promise<void>;
  logout: () => Promise<void>;
  toast: (message: string, tone?: 'success' | 'error' | 'info') => void;
  toasts: ToastItem[];
  dismissToast: (id: string) => void;
  subscribeLive: (fn: (ev: LiveEvent) => void) => () => void;
}

const DEFAULT_PREFS: Preferences = {
  theme: 'charcoal',
  customAccent: '',
  motionMode: 'full',
  defaultBlindMode: false,
};

const DEFAULT_SETTINGS: AppSettings = {
  app_title: 'FACET',
  normality_description: 'Not yet defined by the group. Admins can customize this description in Settings.',
  overall_formula_status: 'undecided',
  trend_window_days: '14',
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [member, setMember] = useState<Member | null>(null);
  const [preferences, setPreferences] = useState<Preferences>(() => {
    try {
      const saved = localStorage.getItem('facet_prefs');
      if (saved) return { ...DEFAULT_PREFS, ...JSON.parse(saved) };
    } catch {
      // ignore storage errors
    }
    return DEFAULT_PREFS;
  });
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [sseConnected, setSseConnected] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [osReducedMotion, setOsReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  const listenersRef = useRef<Set<(ev: LiveEvent) => void>>(new Set());
  const committedPrefsRef = useRef<Preferences>(preferences);
  const pendingPrefsRef = useRef<{ gen: number; prefs: Preferences } | null>(null);
  const inFlightRef = useRef(false);
  const saveGenRef = useRef(0);
  const prefWaitersRef = useRef(
    new Map<number, { resolve: () => void; reject: (reason: unknown) => void }>(),
  );

  const toast = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const subscribeLive = useCallback((fn: (ev: LiveEvent) => void) => {
    listenersRef.current.add(fn);
    return () => {
      listenersRef.current.delete(fn);
    };
  }, []);

  // OS reduced motion listener
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = (e: MediaQueryListEvent) => setOsReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Online/offline detection
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Apply theme CSS vars whenever preferences change
  useEffect(() => {
    applyTheme(preferences.theme, preferences.customAccent);
    try {
      localStorage.setItem('facet_prefs', JSON.stringify(preferences));
    } catch {
      // ignore
    }
  }, [preferences]);

  useEffect(() => {
    document.title = settings.app_title || 'FACET';
  }, [settings.app_title]);

  const refreshCategories = useCallback(async () => {
    try {
      const res = await apiFetch<{ categories: Category[] }>('/api/categories');
      setCategories(res.categories || []);
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await apiFetch<AuthMeResponse>('/api/auth/me');
      setSettings(res.settings || DEFAULT_SETTINGS);
      if (res.authenticated && res.member) {
        if (res.csrfToken) setCSRFToken(res.csrfToken);
        setAuthenticated(true);
        setMember(res.member);
        if (res.preferences) {
          committedPrefsRef.current = res.preferences;
          setPreferences(res.preferences);
        }
        await refreshCategories();
      } else {
        setAuthenticated(false);
        setMember(null);
      }
    } catch {
      // Keep current state if offline
    } finally {
      setLoading(false);
    }
  }, [refreshCategories]);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  // Authenticated Server-Sent Events connection with reconnect recovery
  useEffect(() => {
    if (!authenticated || !isOnline) {
      setSseConnected(false);
      return;
    }
    let es: EventSource | null = null;
    let retryTimer: number | null = null;
    let closed = false;
    let backoff = 1500;

    const connect = () => {
      if (closed) return;
      es = new EventSource('/api/events', { withCredentials: true });
      es.addEventListener('connected', () => {
        setSseConnected(true);
        backoff = 1500;
      });
      es.addEventListener('update', (msg) => {
        try {
          const ev = JSON.parse((msg as MessageEvent).data) as LiveEvent;
          if (ev.type === 'settings_updated') {
            void refreshAuth();
          }
          listenersRef.current.forEach((fn) => fn(ev));
        } catch {
          // ignore malformed event
        }
      });
      es.onerror = () => {
        setSseConnected(false);
        es?.close();
        if (!closed) {
          retryTimer = window.setTimeout(() => {
            backoff = Math.min(backoff * 1.8, 15000);
            connect();
          }, backoff);
        }
      };
    };

    connect();
    return () => {
      closed = true;
      setSseConnected(false);
      if (retryTimer) window.clearTimeout(retryTimer);
      es?.close();
    };
  }, [authenticated, isOnline, refreshAuth]);

  // Drains the latest-pending preference target so only one PUT is ever in flight.
  const drainPreferenceWrites = useCallback(async () => {
    while (pendingPrefsRef.current) {
      const target = pendingPrefsRef.current;
      pendingPrefsRef.current = null;
      const waiter = prefWaitersRef.current.get(target.gen);
      const superseded = () => saveGenRef.current !== target.gen;
      try {
        const saved = await apiFetch<Preferences>('/api/me/preferences', {
          method: 'PUT',
          body: JSON.stringify(target.prefs),
        });
        committedPrefsRef.current = saved;
        if (!superseded()) setPreferences(saved);
        if (waiter) {
          prefWaitersRef.current.delete(target.gen);
          waiter.resolve();
        }
      } catch (err) {
        // A newer write already owns the outcome: never roll back or surface its error.
        if (!superseded()) setPreferences({ ...committedPrefsRef.current });
        if (waiter) {
          prefWaitersRef.current.delete(target.gen);
          if (superseded()) waiter.resolve();
          else waiter.reject(err);
        }
      }
    }
    inFlightRef.current = false;
  }, []);

  const updatePreferences = useCallback(
    async (next: Preferences) => {
      const gen = ++saveGenRef.current;
      setPreferences(next);

      if (!authenticated) {
        committedPrefsRef.current = next;
        return;
      }

      const supersededTarget = pendingPrefsRef.current;
      pendingPrefsRef.current = { gen, prefs: next };
      if (supersededTarget) {
        const stale = prefWaitersRef.current.get(supersededTarget.gen);
        if (stale) {
          prefWaitersRef.current.delete(supersededTarget.gen);
          stale.resolve();
        }
      }

      await new Promise<void>((resolve, reject) => {
        prefWaitersRef.current.set(gen, { resolve, reject });
        if (!inFlightRef.current) {
          inFlightRef.current = true;
          void drainPreferenceWrites();
        }
      });
    },
    [authenticated, drainPreferenceWrites],
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local state regardless
    }
    setCSRFToken('');
    setAuthenticated(false);
    setMember(null);
    setCategories([]);
    try {
      sessionStorage.clear();
      localStorage.removeItem('facet_people_state');
      localStorage.removeItem('facet_random_seen');
    } catch {
      // ignore
    }
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_PRIVATE_STATE' });
    }
    toast('Signed out and cleared local session data.', 'info');
  }, [toast]);

  const effectiveMotion: MotionMode = useMemo(() => {
    if (osReducedMotion) return 'reduced';
    return preferences.motionMode || 'full';
  }, [osReducedMotion, preferences.motionMode]);

  const value = useMemo<AppContextValue>(
    () => ({
      loading,
      authenticated,
      member,
      preferences,
      effectiveMotion,
      settings,
      categories,
      isOnline,
      sseConnected,
      quickAddOpen,
      setQuickAddOpen,
      refreshAuth,
      refreshCategories,
      updatePreferences,
      logout,
      toast,
      toasts,
      dismissToast,
      subscribeLive,
    }),
    [
      loading,
      authenticated,
      member,
      preferences,
      effectiveMotion,
      settings,
      categories,
      isOnline,
      sseConnected,
      quickAddOpen,
      refreshAuth,
      refreshCategories,
      updatePreferences,
      logout,
      toast,
      toasts,
      dismissToast,
      subscribeLive,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
