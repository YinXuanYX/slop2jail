import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Avatar } from '../components/Avatar';
import { GatedNotice } from '../components/GatedNotice';
import { StatusBanner } from '../components/ui/StatusBanner';
import { DashboardTelemetry } from '../components/dashboard/DashboardTelemetry';
import { UnratedQueue } from '../components/dashboard/UnratedQueue';
import { AttributeLeadersStrip } from '../components/dashboard/AttributeLeadersStrip';
import { ActivityFeed } from '../components/dashboard/ActivityFeed';
import { AchievementSummary } from '../components/dashboard/AchievementSummary';
import type { MemberAchievement, ProfileSummary } from '../types/facet';

export interface HomeData {
  summary: {
    totalProfiles: number;
    myRatedCount: number;
    eligibleCount: number;
    trendWindowDays: number;
    overallFormulaStatus: string;
  };
  newProfiles: ProfileSummary[];
  unratedProfiles: ProfileSummary[];
  trendingProfiles: ProfileSummary[];
  attributeLeaders: {
    attribute: string;
    label: string;
    profileId?: string;
    displayName?: string;
    avatarSeed?: string;
    hasAvatar?: boolean;
    avatarUrl?: string;
    score?: number;
    ratingCount?: number;
  }[];
  recentActivity: {
    kind: string;
    profileId: string;
    profileName: string;
    author: { displayName: string; isAnonymous: boolean; isMine: boolean };
    createdAt: string;
  }[];
  achievements: MemberAchievement[];
}

function DashboardSkeleton({ reducedMotion }: { reducedMotion: boolean }) {
  const pulse = reducedMotion ? '' : 'animate-pulse';
  return (
    <div aria-busy="true" aria-label="Loading dashboard" className={`space-y-8 ${pulse}`}>
      <div className="space-y-4">
        <div className="flex flex-col gap-5 border-b border-[var(--app-edge)] pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2.5">
            <div className="h-3 w-36 rounded bg-[var(--facet-surface-elevated)]" />
            <div className="h-8 w-64 rounded-lg bg-[var(--facet-surface-elevated)]" />
            <div className="h-4 w-48 rounded bg-[var(--facet-surface)]" />
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-5">
            <div className="w-full space-y-2.5 sm:w-[236px]">
              <div className="h-6 w-28 rounded bg-[var(--facet-surface-elevated)]" />
              <div className="h-4 w-full rounded bg-[var(--facet-surface)]" />
            </div>
            <div className="h-10 w-32 rounded-[10px] bg-[var(--facet-surface)]" />
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="h-11 flex-1 rounded-[10px] bg-[var(--facet-surface)]" />
          <div className="h-11 w-24 rounded-[10px] bg-[var(--facet-surface)]" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-8 lg:col-span-8">
          <div className="space-y-3">
            <div className="h-4 w-40 rounded bg-[var(--facet-surface-elevated)]" />
            <div className="app-panel divide-y divide-[var(--app-edge)] overflow-hidden">
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="flex items-center gap-3.5 px-4 py-3">
                  <div className="size-10 shrink-0 rounded-[10px] bg-[var(--facet-surface-elevated)]" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-36 rounded bg-[var(--facet-surface-elevated)]" />
                    <div className="h-3 w-28 rounded bg-[var(--facet-surface-elevated)]/60" />
                  </div>
                  <div className="h-8 w-16 rounded-lg bg-[var(--facet-surface-elevated)]" />
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div className="h-4 w-44 rounded bg-[var(--facet-surface-elevated)]" />
            <div className="app-panel h-28" />
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="app-panel h-56" />
            <div className="app-panel h-56" />
          </div>
        </div>

        <div className="space-y-8 lg:col-span-4 lg:border-l lg:border-[var(--app-edge)] lg:pl-7">
          <div className="space-y-3">
            <div className="h-4 w-36 rounded bg-[var(--facet-surface-elevated)]" />
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="space-y-1.5 pl-5">
                <div className="h-3.5 w-5/6 rounded bg-[var(--facet-surface)]" />
                <div className="h-3 w-20 rounded bg-[var(--facet-surface)]" />
              </div>
            ))}
          </div>
          <div className="space-y-3 border-t border-[var(--app-edge)] pt-7">
            <div className="h-4 w-32 rounded bg-[var(--facet-surface-elevated)]" />
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="space-y-1.5">
                <div className="h-3 w-2/3 rounded bg-[var(--facet-surface)]" />
                <div className="h-1.5 w-full rounded-full bg-[var(--facet-surface)]" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function HomePage() {
  const { subscribeLive, effectiveMotion, member } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState<HomeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const loadHome = useCallback(async () => {
    try {
      const res = await apiFetch<HomeData>('/api/home');
      setData(res);
      setError(null);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not load dashboard.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHome();
    return subscribeLive(() => {
      void loadHome();
    });
  }, [loadHome, subscribeLive]);

  const handleRetry = () => {
    if (!data) setLoading(true);
    setError(null);
    void loadHome();
  };

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/people?q=${encodeURIComponent(q)}` : '/people');
  };

  const reducedMotion = effectiveMotion === 'reduced';

  if (loading) {
    return <DashboardSkeleton reducedMotion={reducedMotion} />;
  }

  if (!data) {
    return (
      <StatusBanner
        tone="danger"
        title="Dashboard unavailable"
        action={(
          <button
            type="button"
            onClick={handleRetry}
            className="app-btn-secondary min-h-9 shrink-0 px-3.5 text-xs"
          >
            Retry
          </button>
        )}
      >
        {error || 'Unable to load dashboard.'}
      </StatusBanner>
    );
  }

  const remainingCount = Math.max(0, data.summary.eligibleCount - data.summary.myRatedCount);

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      className="space-y-8"
    >
      {error && (
        <StatusBanner
          tone="danger"
          compact
          action={(
            <button
              type="button"
              onClick={handleRetry}
              className="app-btn-secondary min-h-8 shrink-0 px-3 text-xs"
            >
              Retry
            </button>
          )}
        >
          {error}
        </StatusBanner>
      )}

      <DashboardTelemetry
        displayName={member?.displayName}
        totalProfiles={data.summary.totalProfiles}
        myRatedCount={data.summary.myRatedCount}
        eligibleCount={data.summary.eligibleCount}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        onSearchSubmit={handleSearch}
      />

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-8 lg:col-span-8">
          <UnratedQueue profiles={data.unratedProfiles} remainingCount={remainingCount} />

          <AttributeLeadersStrip leaders={data.attributeLeaders} />

          <section aria-labelledby="dashboard-momentum-heading" className="space-y-3">
            <h2 id="dashboard-momentum-heading" className="flex items-baseline gap-2">
              <span className="font-mono-score text-xs font-semibold text-[var(--app-accent-fg)]">03</span>
              <span aria-hidden="true" className="font-mono-score text-xs text-[var(--facet-text-muted)]">/</span>
              <span className="font-display text-sm font-bold tracking-[0.06em] uppercase">
                Momentum &amp; Newest
              </span>
            </h2>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="app-panel overflow-hidden">
                <div className="flex items-baseline justify-between gap-2 border-b border-[var(--app-edge)] px-4 py-3">
                  <h3 className="font-display text-sm font-semibold">
                    Trending ({data.summary.trendWindowDays}d)
                  </h3>
                  <span className="font-mono-score text-[11px] text-[var(--facet-text-muted)]">
                    distinct raters
                  </span>
                </div>

                {data.trendingProfiles.length === 0 ? (
                  <p className="px-4 py-6 text-xs text-[var(--facet-text-muted)]">
                    No rating momentum in the last {data.summary.trendWindowDays} days.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--app-edge)]">
                    {data.trendingProfiles.slice(0, 6).map((profile) => {
                      const raters = profile.recentDistinctRaters ?? 0;
                      return (
                        <Link
                          key={profile.id}
                          to={`/profiles/${profile.id}`}
                          className="group flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[var(--facet-surface-elevated)]/70 focus-visible:bg-[var(--facet-surface-elevated)]/70 focus-visible:ring-2 focus-visible:ring-[var(--app-accent-fg)] focus-visible:outline-none focus-visible:ring-inset"
                        >
                          <Avatar
                            decorative
                            size="xs"
                            seed={profile.avatarSeed}
                            name={profile.displayName}
                            avatarUrl={profile.avatarUrl}
                            hasAvatar={profile.hasAvatar}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-semibold text-[var(--facet-text)] transition-colors group-hover:text-[var(--app-accent-fg)]">
                              {profile.displayName}
                            </div>
                            <div className="truncate text-xs text-[var(--facet-text-muted)]">
                              {profile.categoryName || 'Uncategorized'}
                            </div>
                          </div>
                          <span className="font-mono-score shrink-0 text-xs font-medium text-[var(--app-secondary-fg)]">
                            {raters} {raters === 1 ? 'rater' : 'raters'}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="app-panel overflow-hidden">
                <div className="flex items-baseline justify-between gap-2 border-b border-[var(--app-edge)] px-4 py-3">
                  <h3 className="font-display text-sm font-semibold">Newest Profiles</h3>
                  <Link
                    to="/people"
                    className="rounded text-xs font-semibold text-[var(--app-accent-fg)] underline-offset-4 hover:underline focus-visible:outline-[var(--app-accent-fg)]"
                  >
                    Browse all
                  </Link>
                </div>

                {data.newProfiles.length === 0 ? (
                  <p className="px-4 py-6 text-xs text-[var(--facet-text-muted)]">
                    No profiles yet. Use Quick Add to create the first entry.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--app-edge)]">
                    {data.newProfiles.slice(0, 6).map((profile) => {
                      const ratingCount = profile.stats?.ratingCount ?? profile.ratingCount ?? 0;
                      return (
                        <Link
                          key={profile.id}
                          to={`/profiles/${profile.id}`}
                          className="group flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[var(--facet-surface-elevated)]/70 focus-visible:bg-[var(--facet-surface-elevated)]/70 focus-visible:ring-2 focus-visible:ring-[var(--app-accent-fg)] focus-visible:outline-none focus-visible:ring-inset"
                        >
                          <Avatar
                            decorative
                            size="xs"
                            seed={profile.avatarSeed}
                            name={profile.displayName}
                            avatarUrl={profile.avatarUrl}
                            hasAvatar={profile.hasAvatar}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-semibold text-[var(--facet-text)] transition-colors group-hover:text-[var(--app-accent-fg)]">
                              {profile.displayName}
                            </div>
                            <div className="truncate text-xs text-[var(--facet-text-muted)]">
                              {profile.categoryName || 'Uncategorized'}
                            </div>
                          </div>
                          <span className="font-mono-score shrink-0 text-xs text-[var(--facet-text-muted)]">
                            {ratingCount} {ratingCount === 1 ? 'rating' : 'ratings'}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>

        <aside
          aria-label="Activity and achievements"
          className="space-y-7 lg:col-span-4 lg:border-l lg:border-[var(--app-edge)] lg:pl-7"
        >
          <ActivityFeed items={data.recentActivity} />

          <div className="border-t border-[var(--app-edge)] pt-7">
            <AchievementSummary achievements={data.achievements} />
          </div>

          <div className="border-t border-[var(--app-edge)] pt-7">
            <GatedNotice compact title="Overall Score & Automatic Group Tiers" />
          </div>
        </aside>
      </div>
    </motion.div>
  );
}
