import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { changesRoster, useApp } from '../context/AppContext';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusBanner } from '../components/ui/StatusBanner';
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

function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard" className="space-y-10">
      <div className="h-[196px]" />
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="h-[380px] rounded-md bg-[var(--facet-surface)]/60 lg:col-span-7" />
        <div className="h-[380px] rounded-md bg-[var(--facet-surface)]/60 lg:col-span-5" />
      </div>
    </div>
  );
}

export function HomePage() {
  const { subscribeLive, member } = useApp();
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
    return subscribeLive((ev) => {
      if (changesRoster(ev)) void loadHome();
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

  if (loading) {
    return <DashboardSkeleton />;
  }

  if (!data) {
    return (
      <div>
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
    <div className="space-y-14">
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

      <PageHeader
        title={member ? `Welcome back, ${member.displayName}` : 'Welcome back'}
        object="/dashboard"
        objectStats={data}
        description={
          remainingCount > 0
            ? `You have rated ${data.summary.myRatedCount} of ${data.summary.eligibleCount} people. ${remainingCount} to go.`
            : `You have rated all ${data.summary.eligibleCount} people. Nothing left in your hand.`
        }
      >
        <form onSubmit={handleSearch} className="relative mt-6 max-w-xl">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-[var(--facet-text-muted)]"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Find someone by name, tag, or note"
            aria-label="Search roster"
            className="app-input h-12 w-full pr-24 pl-11 text-base placeholder:text-[var(--facet-text-muted)]"
          />
          <button type="submit" className="app-btn-secondary absolute inset-y-1.5 right-1.5 px-4 text-sm">
            Search
          </button>
        </form>
      </PageHeader>

      <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12 lg:gap-10">
        <div className="min-w-0 lg:col-span-7">
          <UnratedQueue profiles={data.unratedProfiles} remainingCount={remainingCount} />
        </div>
        <div className="min-w-0 lg:col-span-5">
          <RosterPulse
            recentActivity={data.recentActivity}
            trendingProfiles={data.trendingProfiles}
            newProfiles={data.newProfiles}
            trendWindowDays={data.summary.trendWindowDays}
          />
        </div>
      </div>

      <AttributeLeadersStrip leaders={data.attributeLeaders} />

      <AchievementSummary achievements={data.achievements} />
    </div>
  );
}
