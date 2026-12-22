import { Fragment, useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Volume2, VolumeX } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { changesRoster, useApp } from '../context/AppContext';
import { Avatar } from '../components/Avatar';
import { PageHeader } from '../components/ui/PageHeader';
import { SegmentedControl } from '../components/ui/SegmentedControl';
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

const RARITY_INK: Record<GachaRarity, string> = {
  5: 'var(--rarity-5)',
  4: 'var(--rarity-4)',
  3: 'var(--rarity-3)',
  2: 'var(--rarity-2)',
  1: 'var(--rarity-1)',
};

function Stars({ rarity, className = '' }: { rarity: GachaRarity; className?: string }) {
  return (
    <span aria-label={`${rarity} star`} className={`tracking-[-0.04em] ${className}`} style={{ color: RARITY_INK[rarity] }}>
      {'★'.repeat(rarity)}
    </span>
  );
}

function PityMeter({
  label,
  value,
  max,
  color,
  note,
}: {
  label: string;
  value: number;
  max: number;
  color: string;
  note: string;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-base font-semibold">{label}</span>
        <span className="font-mono-score text-2xl leading-none font-bold">
          {value}
          <span className="text-base text-[var(--facet-text-muted)]"> of {max}</span>
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
        className="scale mt-2"
      >
        <i style={{ width: `${Math.min(100, (value / max) * 100)}%`, '--fill': color } as CSSProperties} />
      </div>
      <p className="mt-2 text-sm text-[var(--facet-text-muted)]">{note}</p>
    </div>
  );
}

export function GachaPage() {
  const { toast, effectiveMotion, subscribeLive } = useApp();
  const isReduced = effectiveMotion === 'reduced';

  const [bannerKey, setBannerKey] = useState<'featured' | 'standard'>('featured');
  const [subTab, setSubTab] = useState<'pool' | 'collection' | 'history'>('pool');
  const [state, setState] = useState<GachaStateResp | null>(null);
  const [loading, setLoading] = useState(true);
  const [pulling, setPulling] = useState(false);
  const [activeBatch, setActiveBatch] = useState<GachaBatchResponse | null>(null);
  const [inspectedBinderId, setInspectedBinderId] = useState<string | null>(null);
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

  // Card scores are live group averages, so a new rating anywhere changes them.
  useEffect(
    () =>
      subscribeLive((ev) => {
        if (!changesRoster(ev)) return;
        void loadState();
        if (subTab === 'collection') void loadCollection();
      }),
    [subscribeLive, subTab, loadState, loadCollection],
  );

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

  // Looked up on every render so an open card follows live rating updates.
  const inspectedIndex = collection?.entries.findIndex((e) => e.owned && e.profile.id === inspectedBinderId) ?? -1;
  const inspectedBinderCard =
    collection && inspectedIndex >= 0 ? collectionEntryToCard(collection.entries[inspectedIndex], inspectedIndex) : null;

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
      <div className="tray p-10 text-center space-y-4">
        <p className="text-base">Unable to load FACET Booster Packs right now.</p>
        <button
          type="button"
          onClick={() => void loadState()}
          className="app-btn-primary min-h-11 px-5 text-[15px]"
        >
          Retry
        </button>
      </div>
    );
  }

  const pity = currentBanner.pity;
  const inSoftPity = pity.pity5 + 1 >= pity.softPity5At;
  // In a small group the stand-in on the cover can top the 4-star list as well.
  const rateUp4 = currentBanner.featured4.filter((p) => p.id !== featured5?.id);
  const isGoldBanner = bannerKey === 'featured';

  const poolTiers = [
    {
      rarity: 5 as const,
      title: 'Crown Gold',
      cutoff: `${state.thresholds?.fiveStar ?? 80} and up`,
      rate: `${(state.rates.base5Star * 100).toFixed(1)}%, certain by pull ${state.rates.hardPity5At}`,
      items: state.pools.fiveStars,
      fallback: state.fallback5Star,
      fallbackMsg: 'Nobody has reached 80 yet, so the top three stand in.',
    },
    {
      rarity: 4 as const,
      title: 'Prism Violet',
      cutoff: `${state.thresholds?.fourStar ?? 70} to 79.9`,
      rate: `${(state.rates.base4Star * 100).toFixed(1)}%, certain by pull ${state.rates.hardPity4At}`,
      items: state.pools.fourStars,
      fallback: state.fallback4Star,
      fallbackMsg: 'Filled from the next best people.',
    },
    {
      rarity: 3 as const,
      title: 'Cobalt Rare',
      cutoff: `${state.thresholds?.threeStar ?? 60} to 69.9`,
      rate: `${((state.rates.base3Star ?? 0.18) * 100).toFixed(1)}%`,
      items: state.pools.threeStars ?? [],
      fallback: Boolean(state.fallback3Star),
      fallbackMsg: 'Nobody here. Pulls give a 3-star keepsake.',
    },
    {
      rarity: 2 as const,
      title: 'Emerald',
      cutoff: `${state.thresholds?.twoStar ?? 45} to 59.9`,
      rate: `${((state.rates.base2Star ?? 0.343) * 100).toFixed(1)}%`,
      items: state.pools.twoStars ?? [],
      fallback: Boolean(state.fallback2Star),
      fallbackMsg: 'Nobody here. Pulls give a 2-star keepsake.',
    },
    {
      rarity: 1 as const,
      title: 'Slate Common',
      cutoff: `under ${state.thresholds?.twoStar ?? 45}`,
      rate: `${((state.rates.base1Star ?? 0.42) * 100).toFixed(1)}%`,
      items: state.pools.oneStars ?? [],
      fallback: Boolean(state.fallback1Star),
      fallbackMsg: 'Nobody here. Pulls give a 1-star keepsake.',
    },
  ];

  return (
    <div className="space-y-12">
      <PageHeader
        title="Gacha"
        description="Tear open a foil pack and see which of your friends falls out. Pulls are free and unlimited."
        actions={
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute pack SFX' : 'Mute pack SFX'}
            className="app-btn-secondary inline-flex min-h-11 items-center gap-2 px-4 text-sm"
          >
            {muted ? <VolumeX aria-hidden="true" className="size-4" /> : <Volume2 aria-hidden="true" className="size-4" />}
            Sound {muted ? 'off' : 'on'}
          </button>
        }
      />

      <section
        aria-label={currentBanner.title}
        className="grid grid-cols-1 items-center gap-x-12 gap-y-8 lg:grid-cols-12"
      >
        <div
          className="relative flex items-center justify-center rounded-2xl lg:col-span-5"
          style={{
            background: `radial-gradient(closest-side, ${isGoldBanner ? 'rgb(250 204 21 / 0.2)' : 'rgb(178 154 255 / 0.24)'}, transparent)`,
          }}
        >
          <div className="h-[430px] w-[290px] sm:h-[500px] sm:w-[340px]">
            {!activeBatch && (
              <BoosterPack3D
                artwork={packArtwork}
                mode="showcase"
                reducedMotion={isReduced}
                allowFlip
                className="h-full w-full"
              />
            )}
          </div>
        </div>

        <div className="lg:col-span-7">
          <SegmentedControl<'featured' | 'standard'>
            mode="radio"
            ariaLabel="Booster pack"
            value={bannerKey}
            onChange={setBannerKey}
            options={[
              { value: 'featured', label: state.banners.featured.title },
              { value: 'standard', label: state.banners.standard.title },
            ]}
          />

          {featured5 && (
            <div className="mt-7">
              <p className="text-base text-[var(--facet-text-muted)]">
                {isGoldBanner
                  ? `On the cover this week${state.fallback5Star ? ', standing in until someone reaches 80' : ''}`
                  : 'Everyone has the same odds. Best rated right now'}
              </p>
              <Link to={`/profiles/${featured5.id}`} className="group mt-2 flex items-end justify-between gap-6">
                <h2 className="font-display text-[clamp(2.2rem,5vw,4rem)] leading-[0.95] font-extrabold tracking-[-0.04em] group-hover:underline group-hover:decoration-4 group-hover:underline-offset-8">
                  {featured5.displayName} <GenderIcon gender={featured5.gender} />
                </h2>
                <span
                  aria-label={`Overall ${featured5.overallScore.toFixed(1)}`}
                  className="font-mono-score shrink-0 text-[56px] leading-[0.85] font-extrabold tracking-[-0.03em] sm:text-[76px]"
                  style={{ color: RARITY_INK[5] }}
                >
                  {featured5.overallScore.toFixed(1)}
                </span>
              </Link>
              {rateUp4.length > 0 && (
                <p className="mt-4 text-base text-[var(--facet-text-muted)]">
                  Better odds on{' '}
                  {rateUp4.map((p, idx) => (
                    <Fragment key={p.id}>
                      {idx > 0 && ', '}
                      <Link
                        to={`/profiles/${p.id}`}
                        className="font-semibold text-[var(--facet-text)] underline-offset-4 hover:underline"
                      >
                        {p.displayName}
                      </Link>
                    </Fragment>
                  ))}
                </p>
              )}
            </div>
          )}

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              disabled={pulling || state.totalRatedCount === 0}
              onClick={() => void handlePull(10)}
              className="app-btn-primary min-h-16 flex-1 px-6 text-lg"
            >
              Open 10 packs
              <span className="block text-sm font-medium">at least one 4-star inside</span>
            </button>
            <button
              type="button"
              disabled={pulling || state.totalRatedCount === 0}
              onClick={() => void handlePull(1)}
              className="app-btn-secondary min-h-16 flex-1 px-6 text-lg"
            >
              Open 1 pack
            </button>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-x-10 gap-y-5 sm:grid-cols-2">
            <PityMeter
              label="Next 5-star"
              value={pity.pity5}
              max={pity.hardPity5At}
              color={RARITY_INK[5]}
              note={
                inSoftPity
                  ? `Odds are climbing: ${(pity.currentRate5 * 100).toFixed(1)}% on the next pull`
                  : isGoldBanner && pity.guaranteed5
                    ? 'The next one is guaranteed to be the cover'
                    : `${(pity.currentRate5 * 100).toFixed(1)}% now, climbing after ${pity.softPity5At}`
              }
            />
            <PityMeter
              label="Next 4-star"
              value={pity.pity4}
              max={pity.hardPity4At}
              color={RARITY_INK[4]}
              note={`${pity.totalPulls} opened so far: ${pity.total5Stars} five-star, ${pity.total4Stars} four-star`}
            />
          </div>
        </div>
      </section>

      <section className="space-y-7">
        <SegmentedControl<typeof subTab>
          ariaLabel="Gacha details"
          idPrefix="gacha"
          value={subTab}
          onChange={setSubTab}
          options={[
            { value: 'pool', label: 'Who is inside' },
            { value: 'collection', label: 'Card binder', count: `${state.ownedCount}/${state.totalRatedCount}` },
            { value: 'history', label: 'Pull history' },
          ]}
        />

        {subTab === 'pool' && (
          <div role="tabpanel" id="gacha-panel-pool" aria-labelledby="gacha-tab-pool">
            {poolTiers.map((tier) => (
              <div
                key={tier.rarity}
                className="grid grid-cols-1 gap-x-8 gap-y-4 border-t-2 border-[var(--app-edge-strong)] py-6 lg:grid-cols-[260px_minmax(0,1fr)]"
              >
                <div>
                  <Stars rarity={tier.rarity} className="text-lg" />
                  <h3 className="font-display mt-1 text-xl font-extrabold tracking-[-0.03em]">{tier.title}</h3>
                  <p className="mt-1 text-[15px] text-[var(--facet-text-muted)]">
                    Scored {tier.cutoff}
                    <br />
                    {tier.rate}
                  </p>
                </div>
                <div>
                  {(tier.fallback || tier.items.length === 0) && (
                    <p className="mb-3 text-[15px] text-[var(--facet-text-muted)]">{tier.fallbackMsg}</p>
                  )}
                  <div className="flex max-h-[320px] flex-wrap gap-3 overflow-y-auto p-1">
                    {tier.items.map((p) => (
                      <Link
                        key={p.id}
                        to={`/profiles/${p.id}`}
                        className="paper sheet w-[104px] p-1.5 pb-2 transition-transform hover:-translate-y-1 hover:rotate-[-1.5deg]"
                      >
                        <Avatar
                          decorative
                          name={p.displayName}
                          seed={p.avatarSeed || p.displayName}
                          avatarUrl={p.avatarUrl}
                          hasAvatar={p.hasAvatar}
                          className="!aspect-square !h-auto !w-full"
                        />
                        <span className="mt-1.5 block truncate text-center text-[13px] leading-tight font-bold">
                          {p.displayName}
                        </span>
                        <span className="font-mono-score block text-center text-xl leading-tight font-extrabold">
                          {p.overallScore.toFixed(1)}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {subTab === 'collection' && (
          <div role="tabpanel" id="gacha-panel-collection" aria-labelledby="gacha-tab-collection" className="tray p-5 sm:p-8">
            <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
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
                      onClick={() => setInspectedBinderId(card.id)}
                    />
                  );
                }
                return (
                  <div
                    key={entry.profile.id}
                    className="flex aspect-[2.5/3.5] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[var(--app-edge-strong)] p-3 text-center"
                  >
                    <Avatar
                      decorative
                      name={entry.profile.displayName}
                      seed={entry.profile.avatarSeed || entry.profile.displayName}
                      avatarUrl={entry.profile.avatarUrl}
                      hasAvatar={entry.profile.hasAvatar}
                      size="md"
                      className="opacity-45 grayscale"
                    />
                    <span className="w-full truncate text-sm font-semibold text-[var(--facet-text-muted)]">
                      {entry.profile.displayName}
                    </span>
                    <span className="sr-only">Not collected yet</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {subTab === 'history' && (
          <div role="tabpanel" id="gacha-panel-history" aria-labelledby="gacha-tab-history" className="paper sheet px-5 py-4 sm:px-8 sm:py-6">
            {!history || history.items.length === 0 ? (
              <p className="py-10 text-center text-base text-[var(--facet-text-muted)]">
                No packs opened yet. The first one is up there.
              </p>
            ) : (
              <>
                <ol className="divide-y divide-[var(--app-edge)]">
                  {history.items.map((row) => (
                    <li key={row.id} className="flex flex-wrap items-baseline gap-x-5 gap-y-0.5 py-3">
                      <span className="w-20 shrink-0 text-[15px] tracking-[-0.05em]" aria-label={`${row.rarity} star`}>
                        {'★'.repeat(row.rarity)}
                      </span>
                      <span className="min-w-0 flex-1 text-base font-bold">
                        {row.profileId ? (
                          <Link to={`/profiles/${row.profileId}`} className="hover:underline">
                            {row.itemName}
                          </Link>
                        ) : (
                          row.itemName
                        )}
                        <span className="ml-2 text-sm font-normal text-[var(--facet-text-muted)]">
                          {[
                            row.overallScore !== null ? row.overallScore.toFixed(1) : '',
                            row.itemKind === 'profile' && row.constellation > 0 ? `copy ${row.constellation + 1}` : '',
                            `pull ${row.pity5AtPull}`,
                            row.wasGuaranteed ? 'guaranteed' : '',
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </span>
                      </span>
                      <time dateTime={row.createdAt} className="text-sm text-[var(--facet-text-muted)]">
                        {new Date(row.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                      </time>
                    </li>
                  ))}
                </ol>

                {history.totalPages > 1 && (
                  <div className="flex items-center justify-between border-t-2 border-[var(--facet-text)] pt-4 text-sm">
                    <button
                      type="button"
                      disabled={historyPage <= 1}
                      onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                      className="app-btn-secondary inline-flex min-h-10 items-center gap-1 px-3.5"
                    >
                      <ChevronLeft aria-hidden="true" className="size-4" />
                      Prev
                    </button>
                    <span>
                      Page {history.page} of {history.totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={historyPage >= history.totalPages}
                      onClick={() => setHistoryPage((p) => Math.min(history.totalPages, p + 1))}
                      className="app-btn-secondary inline-flex min-h-10 items-center gap-1 px-3.5"
                    >
                      Next
                      <ChevronRight aria-hidden="true" className="size-4" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </section>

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
            onClick={() => setInspectedBinderId(null)}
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
              onClick={() => setInspectedBinderId(null)}
              className="app-btn-secondary min-h-11 px-6 text-[15px]"
            >
              Close Inspector
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
