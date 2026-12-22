import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch, setCSRFToken } from '../lib/api';
import { applyTheme } from '../lib/theme';
import type {
  AppSettings,
  AuthMeResponse,
  ChatMessage,
  ChatPage,
  Category,
  Member,
  MotionMode,
  Preferences,
} from '../types/facet';

export interface LiveEvent {
  type: string;
  profileId?: string;
  chatId?: number;
  /** The chat message tags the viewer. */
  mentioned?: boolean;
  at: string;
}

/** False for chat and tier list events, which leave profiles, ratings and achievements untouched. */
export function changesRoster(ev: LiveEvent): boolean {
  return !ev.type.startsWith('chat_') && ev.type !== 'tiers_updated';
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
  chatUnread: boolean;
  markChatRead: () => void;
  /** Ids of messages that tag the viewer and have not been on screen yet. */
  unseenMentions: number[];
  markMentionSeen: (id: number) => void;
  /** The newest of those, until it is dismissed. */
  newTag: ChatMessage | null;
  dismissTag: () => void;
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

  const [latestChatId, setLatestChatId] = useState(0);
  const [readChatId, setReadChatId] = useState(0);
  const [unseenMentions, setUnseenMentions] = useState<number[]>([]);
  const [newTag, setNewTag] = useState<ChatMessage | null>(null);
  const announcedTagRef = useRef(0);
  /** Reported as seen, but a list requested earlier may still contain them. */
  const seenMentionsRef = useRef(new Set<number>());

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
    const title = settings.app_title || 'FACET';
    document.title = unseenMentions.length > 0 ? `(@${unseenMentions.length}) ${title}` : title;
  }, [settings.app_title, unseenMentions.length]);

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

  const chatReadKey = member ? `facet_chat_read_${member.id}` : null;

  useEffect(() => {
    if (!chatReadKey) return;
    try {
      setReadChatId(Number(localStorage.getItem(chatReadKey)) || 0);
    } catch {
      // Without storage, everything counts as unread once per visit.
    }
  }, [chatReadKey]);

  // Runs on every reconnect too, so messages sent while this device was away still show as unread.
  useEffect(() => {
    if (!sseConnected) return;
    void apiFetch<ChatPage>('/api/chat?limit=1')
      .then((page) => setLatestChatId((prev) => Math.max(prev, page.messages.at(-1)?.id ?? 0)))
      .catch(() => undefined);
    return subscribeLive((ev) => {
      const id = ev.chatId;
      if (ev.type === 'chat_message' && id) setLatestChatId((prev) => Math.max(prev, id));
    });
  }, [sseConnected, subscribeLive]);

  const markChatRead = useCallback(() => {
    if (!chatReadKey || latestChatId <= readChatId) return;
    setReadChatId(latestChatId);
    try {
      localStorage.setItem(chatReadKey, String(latestChatId));
    } catch {
      // ignore
    }
  }, [chatReadKey, latestChatId, readChatId]);

  // Reconnecting reloads the list too, so a tag sent while this device was asleep is still announced.
  useEffect(() => {
    if (!sseConnected) return;
    let request: AbortController | undefined;
    const load = async () => {
      request?.abort();
      const controller = (request = new AbortController());
      try {
        const res = await apiFetch<{ ids: number[]; latest: ChatMessage | null }>('/api/chat/mentions', {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setUnseenMentions(res.ids.filter((id) => !seenMentionsRef.current.has(id)));
        if (res.latest && res.latest.id > announcedTagRef.current) {
          announcedTagRef.current = res.latest.id;
          setNewTag(res.latest);
        }
      } catch {
        // The next event or reconnect loads it again.
      }
    };
    void load();
    const unsubscribe = subscribeLive((ev) => {
      if (ev.mentioned || ev.type === 'chat_deleted') void load();
    });
    return () => {
      unsubscribe();
      request?.abort();
    };
  }, [sseConnected, subscribeLive]);

  const markMentionSeen = useCallback((id: number) => {
    if (seenMentionsRef.current.has(id)) return;
    seenMentionsRef.current.add(id);
    setUnseenMentions((prev) => prev.filter((item) => item !== id));
    apiFetch(`/api/chat/${id}/seen`, { method: 'POST' }).catch(() => seenMentionsRef.current.delete(id));
  }, []);

  const dismissTag = useCallback(() => setNewTag(null), []);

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
    setLatestChatId(0);
    setReadChatId(0);
    setUnseenMentions([]);
    setNewTag(null);
    announcedTagRef.current = 0;
    seenMentionsRef.current.clear();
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
      chatUnread: latestChatId > readChatId,
      markChatRead,
      unseenMentions,
      markMentionSeen,
      newTag,
      dismissTag,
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
      latestChatId,
      readChatId,
      markChatRead,
      unseenMentions,
      markMentionSeen,
      newTag,
      dismissTag,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
