import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';
import { GatedNotice } from '../components/GatedNotice';
import { StatusBanner } from '../components/ui/StatusBanner';
import { DashboardTelemetry } from '../components/dashboard/DashboardTelemetry';
import { UnratedQueue } from '../components/dashboard/UnratedQueue';
import { RosterPulse } from '../components/dashboard/RosterPulse';
import { AttributeLeadersStrip } from '../components/dashboard/AttributeLeadersStrip';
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
    <div aria-busy="true" aria-label="Loading dashboard" className={`mx-auto w-full max-w-[1120px] space-y-8 ${pulse}`}>
      <div>
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2.5">
            <div className="h-8 w-64 rounded-lg bg-[var(--facet-surface-elevated)]" />
            <div className="h-4 w-52 rounded bg-[var(--facet-surface)]" />
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-5">
            <div className="w-full space-y-2 sm:w-[228px]">
              <div className="h-5 w-24 rounded bg-[var(--facet-surface-elevated)]" />
              <div className="h-3 w-full rounded bg-[var(--facet-surface)]" />
            </div>
            <div className="h-10 w-32 rounded-[10px] bg-[var(--facet-surface)]" />
          </div>
        </div>
        <div className="mt-5 h-11 w-full rounded-[10px] bg-[var(--facet-surface)]" />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          <div className="h-5 w-36 rounded bg-[var(--facet-surface-elevated)]" />
          <div className="app-panel divide-y divide-[var(--app-edge)] overflow-hidden">
            {Array.from({ length: 5 }, (_, index) => (
              <div key={index} className="flex items-center gap-3.5 px-5 py-3.5">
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

        <div className="space-y-3 lg:col-span-5">
          <div className="h-5 w-28 rounded bg-[var(--facet-surface-elevated)]" />
          <div className="app-panel overflow-hidden">
            <div className="border-b border-[var(--app-edge)] px-4 py-3">
              <div className="h-10 w-60 rounded-xl bg-[var(--facet-surface-elevated)]" />
            </div>
            <div className="space-y-4 px-5 py-4">
              {Array.from({ length: 5 }, (_, index) => (
                <div key={index} className="space-y-1.5 pl-5">
                  <div className="h-3.5 w-5/6 rounded bg-[var(--facet-surface-elevated)]" />
                  <div className="h-3 w-16 rounded bg-[var(--facet-surface-elevated)]/60" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div className="h-5 w-36 rounded bg-[var(--facet-surface-elevated)]" />
        <div className="app-panel overflow-hidden">
          <div className="grid grid-cols-1 gap-px bg-[var(--app-edge)] sm:grid-cols-2 lg:grid-cols-5">
            {Array.from({ length: 5 }, (_, index) => (
              <div key={index} className="space-y-4 bg-[var(--facet-surface)] p-4">
                <div className="space-y-2">
                  <div className="h-3 w-16 rounded bg-[var(--facet-surface-elevated)]" />
                  <div className="h-7 w-14 rounded bg-[var(--facet-surface-elevated)]" />
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="size-8 rounded-lg bg-[var(--facet-surface-elevated)]" />
                  <div className="h-3.5 w-24 rounded bg-[var(--facet-surface-elevated)]" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="app-panel h-44 lg:col-span-7" />
        <div className="app-panel-subtle h-28 lg:col-span-5" />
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
      <div className="mx-auto w-full max-w-[1120px]">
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
      </div>
    );
  }

  const remainingCount = Math.max(0, data.summary.eligibleCount - data.summary.myRatedCount);

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      className="mx-auto w-full max-w-[1120px] space-y-8"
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

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <UnratedQueue profiles={data.unratedProfiles} remainingCount={remainingCount} />
        </div>
        <div className="lg:col-span-5">
          <RosterPulse
            recentActivity={data.recentActivity}
            trendingProfiles={data.trendingProfiles}
            newProfiles={data.newProfiles}
            trendWindowDays={data.summary.trendWindowDays}
          />
        </div>
      </div>

      <AttributeLeadersStrip leaders={data.attributeLeaders} />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <AchievementSummary achievements={data.achievements} />
        </div>
        <div className="lg:col-span-5">
          <GatedNotice compact title="Overall Score & Automatic Group Tiers" />
        </div>
      </div>
    </motion.div>
  );
}
