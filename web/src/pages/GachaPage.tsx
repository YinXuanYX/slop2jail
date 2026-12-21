import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  History,
  Info,
  Lock,
  PackageOpen,
  ShieldCheck,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Avatar } from '../components/Avatar';
import { RadarChart } from '../components/RadarChart';
import {
  FoilPackStage,
  type GachaBatchResponse,
  type GachaKeepsakeData,
  type GachaProfileData,
} from '../components/gacha/FoilPackStage';

interface PityInfo {
  banner: 'featured' | 'standard';
  pity5: number;
  pity4: number;
  guaranteed5: boolean;
  guaranteed4: boolean;
  totalPulls: number;
  total5Stars: number;
  total4Stars: number;
  softPity5At: number;
  hardPity5At: number;
  hardPity4At: number;
  currentRate5: number;
}

interface BannerInfo {
  key: 'featured' | 'standard';
  title: string;
  subtitle: string;
  featured5: GachaProfileData | null;
  featured4: GachaProfileData[];
  pity: PityInfo;
}

interface GachaStateResp {
  threshold5Star: number;
  rotationWeekLabel: string;
  fallback5Star: boolean;
  fallback4Star: boolean;
  totalRatedCount: number;
  ownedCount: number;
  banners: Record<'featured' | 'standard', BannerInfo>;
  pools: {
    fiveStars: GachaProfileData[];
    fourStars: GachaProfileData[];
    keepsakes: GachaKeepsakeData[];
  };
  rates: {
    base5Star: number;
    softPity5At: number;
    softPitySlope: number;
    hardPity5At: number;
    base4Star: number;
    hardPity4At: number;
  };
}

interface HistoryItem {
  id: string;
  banner: string;
  rarity: 3 | 4 | 5;
  itemKind: 'profile' | 'keepsake';
  profileId: string;
  itemName: string;
  overallScore: number | null;
  isFeatured: boolean;
  wasGuaranteed: boolean;
  constellation: number;
  pity5AtPull: number;
  createdAt: string;
}

interface CollectionEntry {
  profile: GachaProfileData;
  currentRarity: 4 | 5;
  owned: boolean;
  copies: number;
  constellation: number;
}

export function GachaPage() {
  const { toast, effectiveMotion } = useApp();

  const [bannerKey, setBannerKey] = useState<'featured' | 'standard'>('featured');
  const [subTab, setSubTab] = useState<'pool' | 'collection' | 'history'>('pool');
  const [state, setState] = useState<GachaStateResp | null>(null);
  const [loading, setLoading] = useState(true);
  const [pulling, setPulling] = useState(false);
  const [activeBatch, setActiveBatch] = useState<GachaBatchResponse | null>(null);
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem('facet_gacha_muted') === '1';
    } catch {
      return false;
    }
  });

  // Collection & History state
  const [collection, setCollection] = useState<{ ownedCount: number; totalCount: number; entries: CollectionEntry[] } | null>(null);
  const [history, setHistory] = useState<{ items: HistoryItem[]; page: number; totalPages: number; total: number } | null>(null);
  const [historyPage, setHistoryPage] = useState(1);

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('facet_gacha_muted', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const loadState = useCallback(async () => {
    try {
      const res = await apiFetch<GachaStateResp>('/api/gacha/state');
      setState(res);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to load gacha banner.', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const loadCollection = useCallback(async () => {
    try {
      const res = await apiFetch<{ ownedCount: number; totalCount: number; entries: CollectionEntry[] }>(
        '/api/gacha/collection',
      );
      setCollection(res);
    } catch {
      // ignore
    }
  }, []);

  const loadHistory = useCallback(async (page = 1) => {
    try {
      const res = await apiFetch<{ items: HistoryItem[]; page: number; totalPages: number; total: number }>(
        `/api/gacha/history?page=${page}&pageSize=15`,
      );
      setHistory(res);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  useEffect(() => {
    if (subTab === 'collection') void loadCollection();
    if (subTab === 'history') void loadHistory(historyPage);
  }, [subTab, historyPage, loadCollection, loadHistory]);

  const executePull = async (count: 1 | 10) => {
    if (pulling) return;
    setPulling(true);
    try {
      const res = await apiFetch<GachaBatchResponse & { pity: PityInfo }>('/api/gacha/pull', {
        method: 'POST',
        body: JSON.stringify({ banner: bannerKey, count }),
      });
      setActiveBatch(res);
      void loadState();
      if (subTab === 'collection') void loadCollection();
      if (subTab === 'history') void loadHistory(1);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Unable to open pack.', 'error');
    } finally {
      setPulling(false);
    }
  };

  if (loading) {
    return <div className="h-96 rounded-3xl bg-[var(--facet-surface)] animate-pulse" />;
  }

  if (!state) {
    return (
      <div className="facet-glass rounded-3xl p-8 text-center">
        <p className="text-sm text-red-300">Could not load FACET Gacha.</p>
      </div>
    );
  }

  const activeBanner = state.banners[bannerKey];
  const pity = activeBanner.pity;
  const inSoftPity = pity.pity5 + 1 >= pity.softPity5At;
  const featured5 = activeBanner.featured5;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
            <PackageOpen className="h-7 w-7 text-[#FACC15]" />
            FACET Gacha Packs
          </h1>
          <p className="text-xs sm:text-sm text-[var(--facet-text-muted)]">
            miHoYo pity &amp; 50/50 rules · Free unlimited pulls · Profiles scoring{' '}
            <span className="font-mono-score text-[#FACC15] font-semibold">≥ {state.threshold5Star.toFixed(0)}</span>{' '}
            overall enter the 5★ Gold pool.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="rounded-xl border border-[var(--facet-border)] bg-[var(--facet-surface)] px-3.5 py-2 text-xs font-mono-score">
            Collected:{' '}
            <span className="text-[var(--facet-accent)] font-bold">{state.ownedCount}</span> /{' '}
            {state.totalRatedCount}
          </div>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute gacha audio' : 'Mute gacha audio'}
            className="facet-btn-secondary flex h-10 w-10 items-center justify-center rounded-xl"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-[var(--facet-accent)]" />}
          </button>
        </div>
      </div>

      {/* Banner Switcher */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Gacha banner">
        {(['featured', 'standard'] as const).map((key) => {
          const b = state.banners[key];
          const active = bannerKey === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setBannerKey(key)}
              className={`rounded-2xl px-4 py-2.5 text-left border transition-colors min-h-[46px] ${
                active
                  ? 'border-[#FACC15]/70 bg-[#FACC15]/12 text-[var(--facet-text)]'
                  : 'border-[var(--facet-border)] bg-[var(--facet-surface)] text-[var(--facet-text-muted)] hover:text-[var(--facet-text)]'
              }`}
            >
              <div className="font-display text-sm font-bold flex items-center gap-1.5">
                <Star className={`h-3.5 w-3.5 ${active ? 'text-[#FACC15] fill-[#FACC15]' : ''}`} />
                {b.title}
              </div>
              <div className="text-[11px] opacity-80">{b.subtitle}</div>
            </button>
          );
        })}
      </div>

      {/* Main Banner Showcase + Pity HUD */}
      {state.totalRatedCount === 0 ? (
        <div className="facet-glass rounded-3xl p-10 text-center space-y-3">
          <h2 className="font-display text-xl font-bold">No Rated Profiles Yet</h2>
          <p className="text-sm text-[var(--facet-text-muted)] max-w-md mx-auto">
            Rate at least one profile in People so FACET can calculate Overall Marks and populate the 5★ and 4★ pools.
          </p>
          <Link to="/people" className="facet-btn-primary inline-flex rounded-xl px-5 py-2.5 text-sm">
            Go Rate Profiles
          </Link>
        </div>
      ) : (
        <section className="facet-glass facet-grid-bg relative overflow-hidden rounded-3xl p-5 sm:p-7 border-[#FACC15]/30">
          <div
            className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full opacity-20 blur-3xl"
            style={{ background: 'radial-gradient(circle, #FACC15, transparent 65%)' }}
          />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Featured 5★ Spotlight Card */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono-score">
                <span className="rounded-full bg-[#FACC15]/18 border border-[#FACC15]/45 px-3 py-1 font-bold text-[#FACC15]">
                  {bannerKey === 'featured' ? `WEEKLY RATE-UP · ${state.rotationWeekLabel}` : 'PERMANENT POOL'}
                </span>
                {state.fallback5Star && (
                  <span className="rounded-full bg-[var(--facet-secondary)]/18 px-2.5 py-1 text-[11px] text-[var(--facet-secondary)]">
                    No 80+ yet — featuring top rated
                  </span>
                )}
              </div>

              {featured5 && (
                <div className="flex flex-col sm:flex-row sm:items-center gap-5 rounded-3xl border border-[#FACC15]/40 bg-black/35 p-4 sm:p-5">
                  <Avatar
                    seed={featured5.avatarSeed}
                    name={featured5.displayName}
                    avatarUrl={featured5.avatarUrl}
                    hasAvatar={featured5.hasAvatar}
                    size="xl"
                    className="ring-2 ring-[#FACC15]/60"
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-1 text-[#FACC15]">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} className="h-4 w-4 fill-current" />
                      ))}
                    </div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold truncate">
                      {featured5.displayName}
                    </h2>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-baseline gap-1.5 rounded-xl bg-[#FACC15]/15 border border-[#FACC15]/40 px-3 py-1 font-mono-score">
                        <span className="text-[10px] uppercase text-[#FACC15]/80">Overall</span>
                        <span className="text-lg font-bold text-[#FACC15]">
                          {featured5.overallScore.toFixed(1)}
                        </span>
                      </span>
                      <span className="text-xs text-[var(--facet-text-muted)] font-mono-score">
                        {featured5.categoryName || 'Roster'} · n={featured5.ratingCount}
                      </span>
                    </div>
                  </div>
                  <div className="hidden sm:block shrink-0">
                    <RadarChart
                      compact
                      size={96}
                      groupScores={{
                        looks: featured5.looks,
                        competence: featured5.competence,
                        real: featured5.real,
                        humble: featured5.humble,
                        normality: featured5.normality,
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Featured 4★ Strip */}
              {activeBanner.featured4.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-mono-score uppercase tracking-wider text-[var(--facet-secondary)]">
                    {bannerKey === 'featured' ? 'Rate-Up 4★ Profiles' : '4★ Showcase Profiles'}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {activeBanner.featured4.map((p) => (
                      <Link
                        key={p.id}
                        to={`/profiles/${p.id}`}
                        className="inline-flex items-center gap-2 rounded-xl border border-[var(--facet-secondary)]/35 bg-[var(--facet-bg)]/70 px-3 py-1.5 text-xs hover:border-[var(--facet-secondary)]"
                      >
                        <Avatar seed={p.avatarSeed} name={p.displayName} avatarUrl={p.avatarUrl} hasAvatar={p.hasAvatar} size="xs" />
                        <span className="font-semibold">{p.displayName}</span>
                        <span className="font-mono-score text-[var(--facet-secondary)] font-bold">
                          {p.overallScore.toFixed(1)}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Live Pity HUD + Pack Pull Buttons */}
            <div className="lg:col-span-5 rounded-3xl border border-[var(--facet-border)] bg-[var(--facet-bg)]/75 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold">Live Pity Tracker</h3>
                {bannerKey === 'featured' && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-mono-score font-bold ${
                      pity.guaranteed5
                        ? 'bg-[#FACC15]/20 text-[#FACC15] border border-[#FACC15]/50'
                        : 'bg-[var(--facet-surface-elevated)] text-[var(--facet-text-muted)]'
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {pity.guaranteed5 ? '5★ 100% GUARANTEED' : '5★ 50/50'}
                  </span>
                )}
              </div>

              {/* 5★ Pity Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-mono-score">
                  <span className={inSoftPity ? 'text-[#FACC15] font-bold' : 'text-[var(--facet-text-muted)]'}>
                    5★ Pity {inSoftPity ? '(SOFT PITY ACTIVE!)' : '(Soft @ 74)'}
                  </span>
                  <span className="font-bold">
                    {pity.pity5} / {pity.hardPity5At}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[var(--facet-surface-elevated)] overflow-hidden">
                  <motion.div
                    className="h-full rounded-full"
                    initial={false}
                    animate={{ width: `${Math.min(100, (pity.pity5 / pity.hardPity5At) * 100)}%` }}
                    transition={effectiveMotion === 'reduced' ? { duration: 0 } : { type: 'spring', stiffness: 200, damping: 24 }}
                    style={{ backgroundColor: inSoftPity ? '#FACC15' : 'var(--facet-accent)' }}
                  />
                </div>
                <div className="text-[11px] font-mono-score text-[var(--facet-text-muted)] flex justify-between">
                  <span>Next pull 5★ rate: {(pity.currentRate5 * 100).toFixed(1)}%</span>
                  <span>Total pulls: {pity.totalPulls}</span>
                </div>
              </div>

              {/* 4★ Pity Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-mono-score">
                  <span className="text-[var(--facet-text-muted)]">4★ Pity (Guaranteed @ 10)</span>
                  <span className="font-bold text-[var(--facet-secondary)]">
                    {pity.pity4} / {pity.hardPity4At}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--facet-surface-elevated)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#B29AFF] transition-all duration-300"
                    style={{ width: `${Math.min(100, (pity.pity4 / pity.hardPity4At) * 100)}%` }}
                  />
                </div>
              </div>

              {/* Pull Buttons */}
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  disabled={pulling}
                  onClick={() => void executePull(1)}
                  className="facet-btn-secondary flex flex-col items-center justify-center rounded-2xl px-4 py-3.5 min-h-[60px] disabled:opacity-45"
                >
                  <span className="font-display text-sm font-bold">Open 1× Pack</span>
                  <span className="text-[10px] font-mono-score text-[var(--facet-text-muted)]">Single Foil</span>
                </button>
                <button
                  type="button"
                  disabled={pulling}
                  onClick={() => void executePull(10)}
                  className="facet-btn-primary flex flex-col items-center justify-center rounded-2xl px-4 py-3.5 min-h-[60px] disabled:opacity-45 shadow-lg"
                >
                  <span className="font-display text-sm font-bold flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4" />
                    Open 10× Pack
                  </span>
                  <span className="text-[10px] font-mono-score opacity-80">4★+ Guaranteed</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Lower Tabs: Pool & Rates | My Collection (C0-C6) | Wish History */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['pool', 'Drop Pool & Rates', Info],
            ['collection', `My Collection (${state.ownedCount}/${state.totalRatedCount})`, BookOpen],
            ['history', 'Wish History', History],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold min-h-[42px] border ${
              subTab === key
                ? 'border-[var(--facet-accent)] bg-[var(--facet-accent)] text-[var(--facet-accent-ink)]'
                : 'border-[var(--facet-border)] bg-[var(--facet-surface)] text-[var(--facet-text-muted)]'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Sub-Tab 1: Pool & Rates */}
      {subTab === 'pool' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 facet-glass rounded-3xl p-5 space-y-3 border-[#FACC15]/25">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#FACC15]">
                ★★★★★ 5-Star Pool ({state.pools.fiveStars.length})
              </h2>
              <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">
                Base 0.6% · Soft 74 · Hard 90
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {state.pools.fiveStars.map((p) => (
                <Link
                  key={p.id}
                  to={`/profiles/${p.id}`}
                  className="flex items-center gap-3 rounded-xl border border-[#FACC15]/25 bg-[var(--facet-bg)]/60 p-2.5 hover:border-[#FACC15]"
                >
                  <Avatar seed={p.avatarSeed} name={p.displayName} avatarUrl={p.avatarUrl} hasAvatar={p.hasAvatar} size="xs" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{p.displayName}</div>
                    <div className="text-[11px] font-mono-score text-[#FACC15]">{p.overallScore.toFixed(1)} PTS</div>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 facet-glass rounded-3xl p-5 space-y-3 border-[var(--facet-secondary)]/25">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[var(--facet-secondary)]">
                ★★★★ 4-Star Pool ({state.pools.fourStars.length})
              </h2>
              <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">
                Base 5.1% · Hard 10
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto pr-1">
              {state.pools.fourStars.map((p) => (
                <Link
                  key={p.id}
                  to={`/profiles/${p.id}`}
                  className="flex items-center gap-3 rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)]/60 p-2.5 hover:border-[var(--facet-secondary)]"
                >
                  <Avatar seed={p.avatarSeed} name={p.displayName} avatarUrl={p.avatarUrl} hasAvatar={p.hasAvatar} size="xs" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{p.displayName}</div>
                    <div className="text-[11px] font-mono-score text-[var(--facet-secondary)]">
                      {p.overallScore.toFixed(1)} PTS
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tab 2: Personal Collection & Constellations */}
      {subTab === 'collection' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {(collection?.entries || []).map((entry) => {
            const isFive = entry.currentRarity === 5;
            return (
              <Link
                key={entry.profile.id}
                to={`/profiles/${entry.profile.id}`}
                className={`rounded-2xl border p-3.5 flex flex-col items-center text-center gap-2 transition-all ${
                  entry.owned
                    ? isFive
                      ? 'border-[#FACC15]/55 bg-[#FACC15]/8 hover:border-[#FACC15]'
                      : 'border-[var(--facet-secondary)]/45 bg-[var(--facet-secondary)]/8 hover:border-[var(--facet-secondary)]'
                    : 'border-[var(--facet-border)] bg-[var(--facet-surface)]/50 opacity-50 grayscale'
                }`}
              >
                <div className="flex items-center justify-between w-full text-[10px] font-mono-score">
                  <span style={{ color: isFive ? '#FACC15' : '#B29AFF' }}>
                    {'★'.repeat(entry.currentRarity)}
                  </span>
                  {entry.owned ? (
                    <span className="rounded-md bg-[var(--facet-accent)]/20 px-1.5 py-0.5 font-bold text-[var(--facet-accent)]">
                      C{entry.constellation}
                    </span>
                  ) : (
                    <Lock className="h-3 w-3 text-[var(--facet-text-muted)]" />
                  )}
                </div>
                <Avatar
                  seed={entry.profile.avatarSeed}
                  name={entry.profile.displayName}
                  avatarUrl={entry.profile.avatarUrl}
                  hasAvatar={entry.profile.hasAvatar}
                  size="md"
                />
                <div className="w-full min-w-0">
                  <div className="truncate font-display text-xs sm:text-sm font-bold">
                    {entry.profile.displayName}
                  </div>
                  <div className="font-mono-score text-[11px] text-[var(--facet-text-muted)]">
                    {entry.profile.overallScore.toFixed(1)} PTS
                    {entry.owned && ` · ×${entry.copies}`}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Sub-Tab 3: Wish History */}
      {subTab === 'history' && (
        <div className="facet-glass rounded-3xl overflow-hidden">
          {!history || history.items.length === 0 ? (
            <p className="p-8 text-center text-sm text-[var(--facet-text-muted)]">
              No pulls recorded yet. Open a pack above to start your Wish History!
            </p>
          ) : (
            <>
              <div className="divide-y divide-[var(--facet-border)]">
                {history.items.map((row) => (
                  <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="font-mono-score font-bold w-14 shrink-0"
                        style={{
                          color: row.rarity === 5 ? '#FACC15' : row.rarity === 4 ? '#B29AFF' : '#60A5FA',
                        }}
                      >
                        {'★'.repeat(row.rarity)}
                      </span>
                      <div className="min-w-0">
                        {row.profileId ? (
                          <Link
                            to={`/profiles/${row.profileId}`}
                            className="font-semibold hover:text-[var(--facet-accent)]"
                          >
                            {row.itemName}
                          </Link>
                        ) : (
                          <span className="font-medium text-[var(--facet-text-muted)]">{row.itemName}</span>
                        )}
                        <div className="text-[11px] text-[var(--facet-text-muted)] font-mono-score">
                          {row.banner} · pity #{row.pity5AtPull}
                          {row.overallScore !== null && ` · ${row.overallScore.toFixed(1)} PTS`}
                          {row.itemKind === 'profile' && ` · C${row.constellation}`}
                          {row.wasGuaranteed && ' · GUARANTEED'}
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] text-[var(--facet-text-muted)] font-mono-score">
                      {new Date(row.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
              {history.totalPages > 1 && (
                <div className="flex items-center justify-center gap-3 p-3 border-t border-[var(--facet-border)]">
                  <button
                    type="button"
                    disabled={historyPage <= 1}
                    onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                    className="facet-btn-secondary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Prev
                  </button>
                  <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">
                    Page {history.page} / {history.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={historyPage >= history.totalPages}
                    onClick={() => setHistoryPage((p) => Math.min(history.totalPages, p + 1))}
                    className="facet-btn-secondary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs disabled:opacity-40"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Sealed Foil Pack Opening Overlay */}
      {activeBatch && (
        <FoilPackStage
          batch={activeBatch}
          muted={muted}
          onToggleMute={toggleMute}
          onClose={() => setActiveBatch(null)}
          onPullAgain={(count) => void executePull(count)}
        />
      )}
    </div>
  );
}
