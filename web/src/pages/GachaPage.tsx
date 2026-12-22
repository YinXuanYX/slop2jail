import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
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
import { GenderIcon } from '../components/GenderIcon';
import { BoosterPack3D } from '../components/gacha/BoosterPack3D';
import { HoloTradingCard, type GachaRarity, type HoloCardData } from '../components/gacha/HoloTradingCard';
import type { PackArtworkInfo } from '../components/gacha/packTextures';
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
  thresholds?: {
    fiveStar: number;
    fourStar: number;
    threeStar: number;
    twoStar: number;
  };
  rotationWeekLabel: string;
  fallback5Star: boolean;
  fallback4Star: boolean;
  fallback3Star?: boolean;
  fallback2Star?: boolean;
  fallback1Star?: boolean;
  totalRatedCount: number;
  ownedCount: number;
  banners: Record<'featured' | 'standard', BannerInfo>;
  pools: {
    fiveStars: GachaProfileData[];
    fourStars: GachaProfileData[];
    threeStars?: GachaProfileData[];
    twoStars?: GachaProfileData[];
    oneStars?: GachaProfileData[];
    keepsakes: GachaKeepsakeData[];
  };
  rates: {
    base5Star: number;
    softPity5At: number;
    softPitySlope: number;
    hardPity5At: number;
    base4Star: number;
    hardPity4At: number;
    base3Star?: number;
    base2Star?: number;
    base1Star?: number;
  };
}

interface HistoryItem {
  id: string;
  banner: string;
  rarity: GachaRarity;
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

interface HistoryResp {
  items: HistoryItem[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

interface CollectionEntry {
  profile: GachaProfileData;
  currentRarity: GachaRarity;
  owned: boolean;
  copies: number;
  constellation: number;
}

interface CollectionResp {
  entries: CollectionEntry[];
  ownedCount: number;
  totalCount: number;
}

const HISTORY_COLOR: Record<GachaRarity, string> = {
  5: 'text-amber-300',
  4: 'text-violet-300',
  3: 'text-sky-300',
  2: 'text-emerald-300',
  1: 'text-slate-300',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase() || 'FC';
}

function collectionEntryToCard(entry: CollectionEntry, idx: number): HoloCardData {
  const p = entry.profile;
  return {
    id: p.id,
    rarity: entry.currentRarity,
    itemType: 'profile',
    profileId: p.id,
    name: p.displayName,
    gender: p.gender,
    category: p.categoryName,
    ratingCount: p.ratingCount,
    avatarSeed: p.avatarSeed || p.displayName,
    avatarUrl: p.hasAvatar ? p.avatarUrl : undefined,
    overallMarks: p.overallScore,
    attributeAverages: {
      looks: p.looks,
      competence: p.competence,
      real: p.real,
      humble: p.humble,
      normality: p.normality,
    },
    constellation: entry.constellation,
    copies: entry.copies,
    serialCode: `BINDER · #${String(idx + 1).padStart(3, '0')}`,
  };
}

export function GachaPage() {
  const { toast, effectiveMotion } = useApp();
  const isReduced = effectiveMotion === 'reduced';

  const [bannerKey, setBannerKey] = useState<'featured' | 'standard'>('featured');
  const [subTab, setSubTab] = useState<'pool' | 'collection' | 'history'>('pool');
  const [state, setState] = useState<GachaStateResp | null>(null);
  const [loading, setLoading] = useState(true);
  const [pulling, setPulling] = useState(false);
  const [activeBatch, setActiveBatch] = useState<GachaBatchResponse | null>(null);
  const [inspectedBinderCard, setInspectedBinderCard] = useState<HoloCardData | null>(null);
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem('facet_gacha_muted') === '1';
    } catch {
      return false;
    }
  });

  const [collection, setCollection] = useState<CollectionResp | null>(null);
  const [history, setHistory] = useState<HistoryResp | null>(null);
  const [historyPage, setHistoryPage] = useState(1);

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('facet_gacha_muted', next ? '1' : '0');
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  const loadState = useCallback(async () => {
    try {
      const res = await apiFetch<GachaStateResp>('/api/gacha/state');
      setState(res);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to load Gacha state.';
      toast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const loadCollection = useCallback(async () => {
    try {
      const res = await apiFetch<CollectionResp>('/api/gacha/collection');
      setCollection(res);
    } catch {
      // Non-fatal
    }
  }, []);

  const loadHistory = useCallback(async (page: number) => {
    try {
      const res = await apiFetch<HistoryResp>(`/api/gacha/history?page=${page}&pageSize=12`);
      setHistory(res);
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  useEffect(() => {
    if (subTab === 'collection') void loadCollection();
    if (subTab === 'history') void loadHistory(historyPage);
  }, [subTab, historyPage, loadCollection, loadHistory]);

  const handlePull = async (count: 1 | 10) => {
    if (pulling || !state) return;
    setPulling(true);
    try {
      const res = await apiFetch<GachaBatchResponse>('/api/gacha/pull', {
        method: 'POST',
        body: JSON.stringify({ banner: bannerKey, count }),
      });
      setActiveBatch(res);
      void loadState();
      if (subTab === 'collection') void loadCollection();
      if (subTab === 'history') void loadHistory(1);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Could not open booster pack.';
      toast(msg, 'error');
    } finally {
      setPulling(false);
    }
  };

  const currentBanner = state?.banners[bannerKey] ?? null;
  const featured5 = currentBanner?.featured5 ?? state?.pools.fiveStars[0] ?? null;

  const packArtwork: PackArtworkInfo = useMemo(() => {
    const title = currentBanner?.title || (bannerKey === 'featured' ? 'Prism Spotlight' : 'Permanent Collection');
    const heroName = featured5?.displayName || 'FACET Collection';
    return {
      bannerId: bannerKey,
      bannerTitle: title,
      featuredName: heroName,
      featuredInitials: getInitials(heroName),
      featuredOverall: featured5?.overallScore,
      cardCountLabel: activeBatch ? `${activeBatch.count} ${activeBatch.count === 1 ? 'Card' : 'Cards'}` : '10 Cards · 4★+ Guar.',
      weekLabel: bannerKey === 'featured' ? state?.rotationWeekLabel : 'Permanent Series',
    };
  }, [activeBatch, bannerKey, currentBanner?.title, featured5?.displayName, featured5?.overallScore, state?.rotationWeekLabel]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-14 rounded-2xl bg-[var(--facet-surface)]" />
        <div className="h-[460px] rounded-3xl bg-[var(--facet-surface)]" />
      </div>
    );
  }

  if (!state || !currentBanner) {
    return (
      <div className="facet-glass rounded-3xl p-8 text-center space-y-3">
        <p className="text-sm text-red-300">Unable to load FACET Booster Packs right now.</p>
        <button
          type="button"
          onClick={() => void loadState()}
          className="facet-btn-primary rounded-full px-5 py-2 text-sm font-semibold"
        >
          Retry
        </button>
      </div>
    );
  }

  const pity = currentBanner.pity;
  const pity5Pct = Math.min(100, (pity.pity5 / pity.hardPity5At) * 100);
  const pity4Pct = Math.min(100, (pity.pity4 / pity.hardPity4At) * 100);
  const inSoftPity = pity.pity5 + 1 >= pity.softPity5At;
  const isGoldBanner = bannerKey === 'featured';

  const poolTiers = [
    {
      rarity: 5 as const,
      title: '★★★★★ 5-Star Crown Gold',
      cutoff: `≥ ${state.thresholds?.fiveStar ?? 80} PTS`,
      rate: `Base ${(state.rates.base5Star * 100).toFixed(1)}% · Soft ${state.rates.softPity5At} · Hard ${state.rates.hardPity5At}`,
      items: state.pools.fiveStars,
      fallback: state.fallback5Star,
      fallbackMsg: 'Top 3 rated promoted until someone reaches 80+',
      headingCls: 'text-amber-300',
      cardCls: 'border-amber-300/25 bg-amber-400/5 hover:border-amber-300/60',
      scoreCls: 'text-amber-300',
    },
    {
      rarity: 4 as const,
      title: '★★★★ 4-Star Prism Violet',
      cutoff: `${state.thresholds?.fourStar ?? 70} – 79.9 PTS`,
      rate: `Base ${(state.rates.base4Star * 100).toFixed(1)}% · Guar. every ${state.rates.hardPity4At}`,
      items: state.pools.fourStars,
      fallback: state.fallback4Star,
      fallbackMsg: 'Auto-populated from top available profiles',
      headingCls: 'text-violet-300',
      cardCls: 'border-violet-300/20 bg-violet-400/5 hover:border-violet-300/55',
      scoreCls: 'text-violet-300',
    },
    {
      rarity: 3 as const,
      title: '★★★ 3-Star Cobalt Rare',
      cutoff: `${state.thresholds?.threeStar ?? 60} – 69.9 PTS`,
      rate: `Base ${((state.rates.base3Star ?? 0.18) * 100).toFixed(1)}%`,
      items: state.pools.threeStars ?? [],
      fallback: Boolean(state.fallback3Star),
      fallbackMsg: 'Empty tier — rolls draw 3★ FACET Keepsakes',
      headingCls: 'text-sky-300',
      cardCls: 'border-sky-300/20 bg-sky-400/5 hover:border-sky-300/55',
      scoreCls: 'text-sky-300',
    },
    {
      rarity: 2 as const,
      title: '★★ 2-Star Emerald',
      cutoff: `${state.thresholds?.twoStar ?? 45} – 59.9 PTS`,
      rate: `Base ${((state.rates.base2Star ?? 0.343) * 100).toFixed(1)}%`,
      items: state.pools.twoStars ?? [],
      fallback: Boolean(state.fallback2Star),
      fallbackMsg: 'Empty tier — rolls draw 2★ FACET Keepsakes',
      headingCls: 'text-emerald-300',
      cardCls: 'border-emerald-300/20 bg-emerald-400/5 hover:border-emerald-300/55',
      scoreCls: 'text-emerald-300',
    },
    {
      rarity: 1 as const,
      title: '★ 1-Star Slate Common',
      cutoff: `< ${state.thresholds?.twoStar ?? 45} PTS`,
      rate: `Base ${((state.rates.base1Star ?? 0.42) * 100).toFixed(1)}%`,
      items: state.pools.oneStars ?? [],
      fallback: Boolean(state.fallback1Star),
      fallbackMsg: 'Empty tier — rolls draw 1★ FACET Keepsakes',
      headingCls: 'text-slate-300',
      cardCls: 'border-slate-300/20 bg-slate-400/5 hover:border-slate-300/50',
      scoreCls: 'text-slate-300',
    },
  ];

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2.5">
            <PackageOpen className="h-6 w-6 text-amber-300" />
            FACET Gacha Packs
          </h1>
          <p className="text-xs sm:text-sm text-[var(--facet-text-muted)]">
            5-Rarity Booster Packs (<span className="text-slate-300">1★</span> →{' '}
            <span className="text-emerald-300">2★</span> →{' '}
            <span className="text-sky-300">3★</span> →{' '}
            <span className="text-violet-300">4★</span> →{' '}
            <span className="text-amber-300 font-semibold">5★ 80+</span>) · miHoYo pity & 50/50 · Free unlimited pulls.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('collection')}
            className="rounded-full border border-[var(--facet-border)] bg-[var(--facet-surface)]/80 px-3.5 py-1.5 text-xs font-mono-score text-[var(--facet-text)] hover:border-[var(--facet-accent)]/60 transition"
          >
            Binder:{' '}
            <span className="font-bold text-[var(--facet-accent)]">
              {state.ownedCount} / {state.totalRatedCount}
            </span>
          </button>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute pack SFX' : 'Mute pack SFX'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--facet-border)] bg-[var(--facet-surface)] text-[var(--facet-text-muted)] hover:text-[var(--facet-text)] transition"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {(['featured', 'standard'] as const).map((key) => {
          const b = state.banners[key];
          const active = bannerKey === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setBannerKey(key)}
              className={`group flex items-center gap-3 rounded-2xl border px-4 py-2.5 text-left transition ${
                active
                  ? key === 'featured'
                    ? 'border-amber-400/75 bg-amber-400/12 shadow-[0_0_24px_rgba(250,204,21,0.16)]'
                    : 'border-violet-400/75 bg-violet-400/12 shadow-[0_0_24px_rgba(178,154,255,0.16)]'
                  : 'border-[var(--facet-border)] bg-[var(--facet-surface)]/65 hover:border-white/25'
              }`}
            >
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                  key === 'featured'
                    ? 'border-amber-300/50 bg-amber-400/15 text-amber-300'
                    : 'border-violet-300/50 bg-violet-400/15 text-violet-300'
                }`}
              >
                <Star className={`h-4 w-4 ${active ? 'fill-current' : ''}`} />
              </div>
              <div>
                <div className="font-display text-sm font-bold text-[var(--facet-text)] leading-tight">
                  {b.title}
                </div>
                <div className="text-[11px] text-[var(--facet-text-muted)] leading-snug">
                  {b.subtitle}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <section
        className={`relative overflow-hidden rounded-[28px] border p-5 sm:p-7 transition-colors duration-300 ${
          isGoldBanner
            ? 'border-amber-400/35 bg-gradient-to-br from-[#231b0a]/90 via-[#12121c]/95 to-[#161424]/95'
            : 'border-violet-400/35 bg-gradient-to-br from-[#1b1533]/90 via-[#111322]/95 to-[#15182c]/95'
        }`}
      >
        <div className="pointer-events-none absolute inset-0 facet-grid-bg opacity-25" />

        <div
          className="pointer-events-none absolute -top-24 left-1/2 lg:left-[24%] -translate-x-1/2 h-80 w-80 rounded-full blur-3xl opacity-35"
          style={{
            background: isGoldBanner
              ? 'radial-gradient(circle, rgba(250,204,21,0.75), transparent 70%)'
              : 'radial-gradient(circle, rgba(178,154,255,0.75), transparent 70%)',
          }}
        />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-5 flex flex-col items-center justify-center relative">
            <div className="relative flex items-center justify-center w-full">
              <button
                type="button"
                onClick={() => setBannerKey(bannerKey === 'featured' ? 'standard' : 'featured')}
                aria-label="Previous booster pack"
                className="hidden sm:inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white/75 hover:text-white hover:bg-black/75 transition shrink-0"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>

              <div className="w-[250px] sm:w-[270px] h-[375px] sm:h-[395px] mx-auto">
                {!activeBatch && (
                  <BoosterPack3D
                    artwork={packArtwork}
                    mode="showcase"
                    reducedMotion={isReduced}
                    allowFlip
                    className="w-full h-full"
                  />
                )}
              </div>

              <button
                type="button"
                onClick={() => setBannerKey(bannerKey === 'featured' ? 'standard' : 'featured')}
                aria-label="Next booster pack"
                className="hidden sm:inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white/75 hover:text-white hover:bg-black/75 transition shrink-0"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full border px-3 py-1 text-[10px] font-mono-score font-bold tracking-wider uppercase ${
                  isGoldBanner
                    ? 'border-amber-300/50 bg-amber-400/15 text-amber-200'
                    : 'border-violet-300/50 bg-violet-400/15 text-violet-200'
                }`}
              >
                {isGoldBanner ? `WEEKLY RATE-UP · ${state.rotationWeekLabel}` : 'PERMANENT BOOSTER SERIES'}
              </span>
              {state.fallback5Star && (
                <span className="rounded-full border border-violet-300/40 bg-violet-500/15 px-3 py-1 text-[10px] font-mono-score text-violet-200">
                  No 80+ yet — featuring top rated
                </span>
              )}
            </div>

            {featured5 && (
              <div className="rounded-2xl border border-white/12 bg-black/35 p-4 backdrop-blur-md space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <Link to={`/profiles/${featured5.id}`} className="flex items-center gap-3.5 min-w-0 group">
                    <Avatar
                      name={featured5.displayName}
                      seed={featured5.avatarSeed || featured5.displayName}
                      avatarUrl={featured5.avatarUrl}
                      hasAvatar={featured5.hasAvatar}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-0.5 mb-0.5">
                        {[0, 1, 2, 3, 4].map((i) => (
                          <Star key={i} className="h-3.5 w-3.5 text-amber-300 fill-amber-300" />
                        ))}
                      </div>
                      <h2 className="truncate font-display text-xl sm:text-2xl font-extrabold text-white group-hover:text-amber-200 transition">
                        {featured5.displayName}{' '}<GenderIcon gender={featured5.gender} />
                      </h2>
                      <div className="text-xs text-white/55">
                        {featured5.categoryName} · {featured5.ratingCount} ratings
                      </div>
                    </div>
                  </Link>

                  <div className="shrink-0 rounded-xl border border-amber-300/55 bg-amber-400/15 px-3.5 py-2 text-right">
                    <div className="text-[9px] font-mono-score uppercase tracking-widest text-amber-200/80">
                      OVERALL
                    </div>
                    <div className="font-mono-score text-xl font-extrabold text-amber-300 leading-tight">
                      {featured5.overallScore.toFixed(1)}
                    </div>
                  </div>
                </div>

                {currentBanner.featured4.length > 0 && (
                  <div className="pt-2 border-t border-white/10">
                    <div className="text-[10px] font-mono-score uppercase tracking-widest text-white/45 mb-2">
                      Rate-Up 4★ Holo Cards
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {currentBanner.featured4.map((p) => (
                        <Link
                          key={p.id}
                          to={`/profiles/${p.id}`}
                          className="inline-flex items-center gap-2 rounded-full border border-violet-300/30 bg-violet-400/10 pl-1.5 pr-3 py-1 text-xs hover:border-violet-300/65 transition"
                        >
                          <Avatar
                            name={p.displayName}
                            seed={p.avatarSeed || p.displayName}
                            avatarUrl={p.avatarUrl}
                            hasAvatar={p.hasAvatar}
                            size="sm"
                          />
                          <span className="font-semibold text-white">{p.displayName}{' '}<GenderIcon gender={p.gender} /></span>
                          <span className="font-mono-score text-[11px] font-bold text-violet-300">
                            {p.overallScore.toFixed(1)}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="rounded-2xl border border-white/12 bg-black/40 p-4 backdrop-blur-md space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-display font-bold text-white/90">Live Pity Tracker</span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-mono-score font-bold ${
                    bannerKey === 'featured'
                      ? pity.guaranteed5
                        ? 'border-emerald-300/60 bg-emerald-400/15 text-emerald-200'
                        : 'border-violet-300/45 bg-violet-400/10 text-violet-200'
                      : 'border-white/15 bg-white/5 text-white/70'
                  }`}
                >
                  <ShieldCheck className="h-3 w-3" />
                  {bannerKey === 'featured'
                    ? pity.guaranteed5
                      ? '5★ 100% Guaranteed'
                      : '5★ 50/50 Active'
                    : 'Equal Odds Pool'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono-score">
                    <span className="text-white/65">
                      5★ Pity {inSoftPity ? '(SOFT ACTIVE!)' : `(Soft @ ${pity.softPity5At})`}
                    </span>
                    <span className="font-bold text-amber-300">
                      {pity.pity5} / {pity.hardPity5At}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${pity5Pct}%`,
                        background: inSoftPity
                          ? 'linear-gradient(90deg, #facc15, #f97316)'
                          : 'linear-gradient(90deg, var(--facet-accent), #facc15)',
                      }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] font-mono-score text-white/45">
                    <span>Next 5★ rate: {(pity.currentRate5 * 100).toFixed(1)}%</span>
                    <span>Total pulls: {pity.totalPulls}</span>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono-score">
                    <span className="text-white/65">4★ Pity (Guar. @ {pity.hardPity4At})</span>
                    <span className="font-bold text-violet-300">
                      {pity.pity4} / {pity.hardPity4At}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-400 to-sky-300 transition-all duration-300"
                      style={{ width: `${pity4Pct}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] font-mono-score text-white/45">
                    <span>5★ pulled: {pity.total5Stars}</span>
                    <span>4★ pulled: {pity.total4Stars}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={pulling || state.totalRatedCount === 0}
                onClick={() => void handlePull(1)}
                className="group relative overflow-hidden rounded-full border border-white/20 bg-white/8 hover:bg-white/14 px-5 py-3.5 text-center transition disabled:opacity-50 min-h-[54px]"
              >
                <div className="font-display text-sm font-bold text-white">Open 1× Pack</div>
                <div className="text-[11px] font-mono-score text-white/60">Single Sealed Foil</div>
              </button>

              <button
                type="button"
                disabled={pulling || state.totalRatedCount === 0}
                onClick={() => void handlePull(10)}
                className="facet-btn-primary relative overflow-hidden rounded-full px-5 py-3.5 text-center shadow-[0_0_32px_rgba(205,255,77,0.34)] hover:scale-[1.015] active:scale-[0.985] transition disabled:opacity-50 min-h-[54px]"
              >
                <div className="inline-flex items-center justify-center gap-1.5 font-display text-sm font-extrabold">
                  <Sparkles className="h-4 w-4" />
                  Open 10× Pack
                </div>
                <div className="text-[11px] font-mono-score opacity-80">4★+ Card Guaranteed</div>
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ['pool', '5-Rarity Pools & Rates', Info],
            ['collection', `Card Binder (${state.ownedCount}/${state.totalRatedCount})`, BookOpen],
            ['history', 'Wish History', History],
          ] as const
        ).map(([key, label, Icon]) => {
          const active = subTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSubTab(key)}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs sm:text-sm font-semibold transition ${
                active
                  ? 'border-[var(--facet-accent)] bg-[var(--facet-accent)] text-[#0b0b10]'
                  : 'border-[var(--facet-border)] bg-[var(--facet-surface)]/80 text-[var(--facet-text-muted)] hover:text-[var(--facet-text)]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: ALL 5 RARITY POOLS & RATES */}
      {subTab === 'pool' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {poolTiers.map((tier) => (
            <div key={tier.rarity} className="facet-glass rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className={`font-display text-sm font-bold ${tier.headingCls}`}>
                    {tier.title} ({tier.items.length})
                  </h3>
                  <span className="font-mono-score text-[11px] text-[var(--facet-text-muted)]">
                    {tier.cutoff}
                  </span>
                </div>
                <span className="font-mono-score text-[11px] text-[var(--facet-text-muted)]">
                  {tier.rate}
                </span>
              </div>

              {tier.items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 bg-black/20 px-4 py-3 text-xs text-[var(--facet-text-muted)]">
                  {tier.fallbackMsg}
                </div>
              ) : (
                <>
                  {tier.fallback && (
                    <div className="text-[11px] font-mono-score text-white/55">{tier.fallbackMsg}</div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[260px] overflow-y-auto pr-1">
                    {tier.items.map((p) => (
                      <Link
                        key={p.id}
                        to={`/profiles/${p.id}`}
                        className={`flex items-center gap-3 rounded-xl border p-2.5 transition ${tier.cardCls}`}
                      >
                        <Avatar
                          name={p.displayName}
                          seed={p.avatarSeed || p.displayName}
                          avatarUrl={p.avatarUrl}
                          hasAvatar={p.hasAvatar}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-[var(--facet-text)]">
                            {p.displayName}{' '}<GenderIcon gender={p.gender} />
                          </div>
                          <div className={`font-mono-score text-xs font-bold ${tier.scoreCls}`}>
                            {p.overallScore.toFixed(1)} PTS
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: CARD BINDER */}
      {subTab === 'collection' && (
        <div className="space-y-3">
          <p className="text-xs text-[var(--facet-text-muted)]">
            Owned cards shimmer in their true 1★–5★ rarity frame with Constellation level (C0–C6). Tap any owned card to inspect it in 3D.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
            {(collection?.entries || []).map((entry, idx) => {
              if (entry.owned) {
                const card = collectionEntryToCard(entry, idx);
                return (
                  <HoloTradingCard
                    key={entry.profile.id}
                    card={card}
                    size="compact"
                    interactiveTilt
                    reducedMotion={isReduced}
                    onClick={() => setInspectedBinderCard(card)}
                  />
                );
              }
              return (
                <div
                  key={entry.profile.id}
                  className="aspect-[2.5/3.5] rounded-[16px] border border-dashed border-white/15 bg-[var(--facet-surface)]/45 p-3 flex flex-col justify-between opacity-65"
                >
                  <div className="flex items-center justify-between text-[10px] font-mono-score text-white/40">
                    <span>{'★'.repeat(entry.currentRarity)}</span>
                    <Lock className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex flex-col items-center justify-center gap-2 grayscale opacity-55">
                    <Avatar
                      name={entry.profile.displayName}
                      seed={entry.profile.avatarSeed || entry.profile.displayName}
                      avatarUrl={entry.profile.avatarUrl}
                      hasAvatar={entry.profile.hasAvatar}
                      size="md"
                    />
                  </div>
                  <div className="text-center space-y-0.5">
                    <div className="truncate font-display text-xs font-bold text-white/65">
                      {entry.profile.displayName}{' '}<GenderIcon gender={entry.profile.gender} />
                    </div>
                    <div className="font-mono-score text-[10px] text-white/40">
                      {entry.profile.overallScore.toFixed(1)} PTS
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: WISH HISTORY */}
      {subTab === 'history' && (
        <div className="facet-glass rounded-2xl p-4 sm:p-5 space-y-4">
          {!history || history.items.length === 0 ? (
            <p className="py-10 text-center text-sm text-[var(--facet-text-muted)]">
              No packs opened yet. Slice open a booster pack above to start your Wish History!
            </p>
          ) : (
            <>
              <div className="divide-y divide-white/8">
                {history.items.map((row) => (
                  <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`font-mono-score font-bold w-14 shrink-0 ${HISTORY_COLOR[row.rarity] || 'text-slate-300'}`}>
                        {'★'.repeat(row.rarity)}
                      </span>
                      <div className="min-w-0">
                        {row.profileId ? (
                          <Link
                            to={`/profiles/${row.profileId}`}
                            className="font-semibold text-[var(--facet-text)] hover:text-[var(--facet-accent)] transition"
                          >
                            {row.itemName}
                          </Link>
                        ) : (
                          <span className="font-semibold text-[var(--facet-text)]">{row.itemName}</span>
                        )}
                        <div className="font-mono-score text-[10px] text-[var(--facet-text-muted)] flex flex-wrap items-center gap-1.5">
                          <span>{row.banner}</span>
                          <span>·</span>
                          <span>pity #{row.pity5AtPull}</span>
                          {row.overallScore !== null && (
                            <>
                              <span>·</span>
                              <span>{row.overallScore.toFixed(1)} PTS</span>
                            </>
                          )}
                          {row.itemKind === 'profile' && (
                            <>
                              <span>·</span>
                              <span>C{row.constellation}</span>
                            </>
                          )}
                          {row.wasGuaranteed && (
                            <>
                              <span>·</span>
                              <span className="text-emerald-300 font-bold">GUARANTEED</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-score text-[10px] text-[var(--facet-text-muted)]">
                      {new Date(row.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>

              {history.totalPages > 1 && (
                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <button
                    type="button"
                    disabled={historyPage <= 1}
                    onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                    className="facet-btn-secondary inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">
                    Page {history.page} / {history.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={historyPage >= history.totalPages}
                    onClick={() => setHistoryPage((p) => Math.min(history.totalPages, p + 1))}
                    className="facet-btn-secondary inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {activeBatch && (
        <FoilPackStage
          key={activeBatch.batchId}
          batch={activeBatch}
          packArtwork={packArtwork}
          muted={muted}
          pulling={pulling}
          onToggleMute={toggleMute}
          onClose={() => setActiveBatch(null)}
          onPullAgain={(count) => void handlePull(count)}
        />
      )}

      <AnimatePresence>
        {inspectedBinderCard && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setInspectedBinderCard(null)}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/80 backdrop-blur-lg p-4"
          >
            <motion.div
              initial={{ scale: 0.9, y: 16 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
            >
              <HoloTradingCard
                card={inspectedBinderCard}
                size="hero"
                interactiveTilt
                reducedMotion={isReduced}
                showProfileLink
              />
            </motion.div>
            <button
              type="button"
              onClick={() => setInspectedBinderCard(null)}
              className="rounded-full border border-white/20 bg-white/10 px-5 py-2 text-xs font-semibold text-white hover:bg-white/20 transition"
            >
              Close Inspector
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
