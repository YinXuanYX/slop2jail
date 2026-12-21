import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Activity,
  Award,
  Flame,
  PackageOpen,
  Plus,
  Search,
  Shuffle,
  Sparkles,
  TrendingUp,
  Trophy,
  UserPlus,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatScore } from '../lib/attributes';
import { useApp } from '../context/AppContext';
import { Avatar } from '../components/Avatar';
import { GatedNotice } from '../components/GatedNotice';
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

export function HomePage() {
  const { setQuickAddOpen, subscribeLive, effectiveMotion, member } = useApp();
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
    } catch (e: any) {
      setError(e?.message || 'Could not load dashboard.');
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

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/people?q=${encodeURIComponent(q)}` : '/people');
  };

  const activityLabel = (kind: string) => {
    switch (kind) {
      case 'rating_create':
        return 'rated';
      case 'rating_update':
        return 'updated rating for';
      case 'rating_delete':
        return 'removed rating on';
      case 'comment':
        return 'commented on';
      case 'profile_added':
        return 'added';
      default:
        return 'updated';
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-44 rounded-3xl bg-[var(--facet-surface)]" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="h-32 rounded-2xl bg-[var(--facet-surface)]" />
          <div className="h-32 rounded-2xl bg-[var(--facet-surface)]" />
          <div className="h-32 rounded-2xl bg-[var(--facet-surface)]" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="facet-glass rounded-3xl p-8 text-center space-y-3">
        <p className="text-sm text-red-300">{error || 'Unable to load home view.'}</p>
        <button type="button" onClick={() => void loadHome()} className="facet-btn-primary rounded-xl px-4 py-2 text-sm">
          Retry
        </button>
      </div>
    );
  }

  const unlockedCount = data.achievements.filter((a) => a.unlocked).length;

  return (
    <div className="space-y-8">
      {/* Command Hero: Search, Quick Add, Random */}
      <motion.section
        initial={effectiveMotion === 'reduced' ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="facet-glass facet-grid-bg relative overflow-hidden rounded-3xl p-5 sm:p-7"
      >
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight">
              Welcome back, {member?.displayName}
            </h1>
            <p className="text-sm text-[var(--facet-text-muted)]">
              <span className="font-mono-score text-[var(--facet-accent)] font-semibold">
                {data.summary.myRatedCount}
              </span>{' '}
              of{' '}
              <span className="font-mono-score text-[var(--facet-text)] font-semibold">
                {data.summary.eligibleCount}
              </span>{' '}
              eligible profiles rated ·{' '}
              <span className="font-mono-score">{data.summary.totalProfiles}</span> total in collection.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setQuickAddOpen(true)}
              className="facet-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm min-h-[44px]"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              Quick Add
            </button>
            <Link
              to="/random"
              className="facet-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold min-h-[44px]"
            >
              <Shuffle className="h-4 w-4 text-[var(--facet-secondary)]" />
              Draw Random
            </Link>
            <Link
              to="/gacha"
              className="facet-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold min-h-[44px] border-amber-400/35 hover:border-amber-400/60"
            >
              <PackageOpen className="h-4 w-4 text-amber-300" />
              Gacha Packs
            </Link>
          </div>
        </div>

        <form onSubmit={handleSearch} className="relative z-10 mt-5 flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--facet-text-muted)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search people by name, nickname, tag, or note..."
              aria-label="Search profiles"
              className="h-12 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)]/85 pl-10 pr-4 text-sm text-[var(--facet-text)] focus:border-[var(--facet-accent)]"
            />
          </div>
          <button type="submit" className="facet-btn-secondary rounded-xl px-5 h-12 text-sm font-semibold">
            Search Roster
          </button>
        </form>
      </motion.section>

      {/* Attribute Leaders (5 individual attributes — never overall!) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold flex items-center gap-2">
            <Trophy className="h-5 w-5 text-[var(--facet-accent)]" />
            Attribute Leaders
          </h2>
          <Link to="/leaderboard" className="text-xs font-semibold text-[var(--facet-accent)] hover:underline">
            Full rankings
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {data.attributeLeaders.map((ldr) => (
            <div key={ldr.attribute} className="facet-glass rounded-2xl p-3.5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--facet-text-muted)]">{ldr.label}</span>
                {ldr.score !== undefined && (
                  <span className="font-mono-score text-sm font-bold text-[var(--facet-accent)]">
                    {formatScore(ldr.score, 1)}
                  </span>
                )}
              </div>
              {ldr.profileId && ldr.displayName ? (
                <Link
                  to={`/profiles/${ldr.profileId}`}
                  className="flex items-center gap-2.5 group min-w-0"
                >
                  <Avatar
                    seed={ldr.avatarSeed || ldr.profileId}
                    name={ldr.displayName}
                    avatarUrl={ldr.avatarUrl}
                    hasAvatar={ldr.hasAvatar}
                    size="xs"
                  />
                  <div className="min-w-0">
                    <div className="truncate font-display text-sm font-semibold group-hover:text-[var(--facet-accent)]">
                      {ldr.displayName}
                    </div>
                    <div className="text-[11px] font-mono-score text-[var(--facet-text-muted)]">
                      n={ldr.ratingCount}
                    </div>
                  </div>
                </Link>
              ) : (
                <span className="text-xs text-[var(--facet-text-muted)]">No ratings yet</span>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Unrated People & Trending Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 facet-glass rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--facet-accent)]" />
              Unrated by You
            </h2>
            <Link to="/people?rated=unrated" className="text-xs font-semibold text-[var(--facet-accent)] hover:underline">
              See all
            </Link>
          </div>
          {data.unratedProfiles.length === 0 ? (
            <p className="text-sm text-[var(--facet-text-muted)] py-4">
              You have rated every eligible profile in the collection! Add someone new to keep going.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {data.unratedProfiles.map((p) => (
                <Link
                  key={p.id}
                  to={`/profiles/${p.id}?rate=1`}
                  className="flex items-center gap-3 rounded-xl bg-[var(--facet-bg)]/55 border border-[var(--facet-border)] p-2.5 hover:border-[var(--facet-accent)]/45 transition-colors"
                >
                  <Avatar seed={p.avatarSeed} name={p.displayName} avatarUrl={p.avatarUrl} hasAvatar={p.hasAvatar} size="xs" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{p.displayName}</div>
                    <div className="truncate text-[11px] text-[var(--facet-text-muted)]">
                      {p.categoryName || 'Uncategorized'}
                    </div>
                  </div>
                  <span className="rounded-lg bg-[var(--facet-accent)]/15 px-2 py-1 text-[11px] font-semibold text-[var(--facet-accent)]">
                    Rate
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-6 facet-glass rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[var(--facet-secondary)]" />
              Trending ({data.summary.trendWindowDays}d distinct raters)
            </h2>
          </div>
          {data.trendingProfiles.length === 0 ? (
            <p className="text-sm text-[var(--facet-text-muted)] py-4">
              No rating momentum yet in the current {data.summary.trendWindowDays}-day window.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {data.trendingProfiles.map((p) => (
                <Link
                  key={p.id}
                  to={`/profiles/${p.id}`}
                  className="flex items-center gap-3 rounded-xl bg-[var(--facet-bg)]/55 border border-[var(--facet-border)] p-2.5 hover:border-[var(--facet-secondary)]/50 transition-colors"
                >
                  <Avatar seed={p.avatarSeed} name={p.displayName} avatarUrl={p.avatarUrl} hasAvatar={p.hasAvatar} size="xs" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{p.displayName}</div>
                    <div className="text-[11px] font-mono-score text-[var(--facet-secondary)]">
                      <Flame className="inline h-3 w-3 mr-0.5" />
                      {p.recentDistinctRaters} recent {p.recentDistinctRaters === 1 ? 'rater' : 'raters'}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* New Profiles, Recent Activity & Achievements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 facet-glass rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-[var(--facet-accent)]" />
              Newest Profiles
            </h2>
            <Link to="/people" className="text-xs font-semibold text-[var(--facet-accent)] hover:underline">
              Browse all
            </Link>
          </div>
          {data.newProfiles.length === 0 ? (
            <p className="text-sm text-[var(--facet-text-muted)] py-4">
              No profiles yet. Click Quick Add to create the first character card.
            </p>
          ) : (
            <div className="space-y-2">
              {data.newProfiles.slice(0, 6).map((p) => (
                <Link
                  key={p.id}
                  to={`/profiles/${p.id}`}
                  className="flex items-center gap-3 rounded-xl p-2 hover:bg-[var(--facet-surface-elevated)] transition-colors"
                >
                  <Avatar seed={p.avatarSeed} name={p.displayName} avatarUrl={p.avatarUrl} hasAvatar={p.hasAvatar} size="xs" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{p.displayName}</div>
                    <div className="text-[11px] text-[var(--facet-text-muted)]">
                      {p.categoryName || 'Uncategorized'} · {p.stats?.ratingCount ?? 0} ratings
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-4 facet-glass rounded-3xl p-5 space-y-4">
          <h2 className="font-display text-base font-bold flex items-center gap-2">
            <Activity className="h-4 w-4 text-[var(--facet-secondary)]" />
            Recent Activity
          </h2>
          {data.recentActivity.length === 0 ? (
            <p className="text-sm text-[var(--facet-text-muted)] py-4">Activity will appear as friends add and rate profiles.</p>
          ) : (
            <ul className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {data.recentActivity.map((ev, idx) => (
                <li key={`${ev.profileId}-${ev.createdAt}-${idx}`} className="text-xs leading-relaxed border-b border-[var(--facet-border)]/60 pb-2 last:border-0">
                  <span className="font-semibold text-[var(--facet-text)]">
                    {ev.author.isAnonymous ? 'Anonymous' : ev.author.displayName}
                  </span>{' '}
                  <span className="text-[var(--facet-text-muted)]">{activityLabel(ev.kind)}</span>{' '}
                  <Link to={`/profiles/${ev.profileId}`} className="font-semibold text-[var(--facet-accent)] hover:underline">
                    {ev.profileName}
                  </Link>
                  <div className="text-[10px] text-[var(--facet-text-muted)] mt-0.5">
                    {new Date(ev.createdAt).toLocaleString()}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="lg:col-span-3 facet-glass rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold flex items-center gap-2">
              <Award className="h-4 w-4 text-[var(--facet-accent)]" />
              Achievements
            </h2>
            <Link to="/achievements" className="text-xs font-semibold text-[var(--facet-accent)] hover:underline">
              {unlockedCount}/{data.achievements.length}
            </Link>
          </div>
          <div className="space-y-2.5">
            {data.achievements.slice(0, 5).map((ach) => {
              const pct = ach.threshold > 0 ? Math.min(100, Math.round((ach.progress / ach.threshold) * 100)) : 0;
              return (
                <div key={ach.key} className="rounded-xl bg-[var(--facet-bg)]/50 p-2.5 border border-[var(--facet-border)]">
                  <div className="flex items-center justify-between text-xs">
                    <span className={ach.unlocked ? 'font-semibold text-[var(--facet-accent)]' : 'font-medium'}>
                      {ach.title}
                    </span>
                    <span className="font-mono-score text-[11px] text-[var(--facet-text-muted)]">
                      {ach.progress}/{ach.threshold}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-[var(--facet-surface-elevated)] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: ach.unlocked ? 'var(--facet-accent)' : 'var(--facet-secondary)',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <GatedNotice title="Overall Score & Automatic Group Tiers" />
    </div>
  );
}
