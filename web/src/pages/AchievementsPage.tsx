import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Lock, RefreshCw, Sparkles, Target } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { useApp } from '../context/AppContext';
import { GatedNotice } from '../components/GatedNotice';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusBanner } from '../components/ui/StatusBanner';
import type { MemberAchievement } from '../types/facet';

interface ProfileBadgeDef {
  key: string;
  title: string;
  description: string;
  ruleType: string;
  threshold: number;
  minSampleSize: number;
  gatedByFormula: boolean;
  enabled: boolean;
}

interface AchievementsResponse {
  memberAchievements: MemberAchievement[];
  profileBadges: ProfileBadgeDef[];
}

function progressPercent(progress: number, threshold: number): number {
  if (threshold <= 0) return 0;
  return Math.min(100, Math.round((progress / threshold) * 100));
}

function remainingLabel(achievement: MemberAchievement): string {
  const remaining = Math.max(0, achievement.threshold - achievement.progress);
  if (remaining === 0) return 'In progress';
  if (achievement.ruleType === 'tenure_days') {
    return `${remaining} ${remaining === 1 ? 'day' : 'days'} remaining`;
  }
  return `${remaining} more to unlock`;
}

function AchievementsSkeleton({ reducedMotion }: { reducedMotion: boolean }) {
  const pulse = reducedMotion ? '' : 'animate-pulse';
  return (
    <div
      aria-busy="true"
      aria-label="Loading achievements"
      className={`mx-auto w-full max-w-[1120px] space-y-8 ${pulse}`}
    >
      <div className="flex flex-col gap-3 border-b border-[var(--app-edge)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2.5">
          <div className="h-3 w-36 rounded bg-[var(--facet-surface-elevated)]" />
          <div className="h-8 w-64 rounded-lg bg-[var(--facet-surface-elevated)]" />
          <div className="h-4 w-80 max-w-full rounded bg-[var(--facet-surface)]" />
        </div>
        <div className="h-10 w-36 rounded-xl bg-[var(--facet-surface)]" />
      </div>

      <div className="app-panel h-28 p-5" />

      <div className="space-y-3">
        <div className="h-4 w-44 rounded bg-[var(--facet-surface-elevated)]" />
        <div className="app-panel divide-y divide-[var(--app-edge)] overflow-hidden">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="space-y-2.5 px-5 py-4">
              <div className="flex items-center justify-between gap-4">
                <div className="h-4 w-40 rounded bg-[var(--facet-surface-elevated)]" />
                <div className="h-4 w-16 rounded bg-[var(--facet-surface-elevated)]" />
              </div>
              <div className="h-3 w-72 max-w-full rounded bg-[var(--facet-surface-elevated)]/60" />
              <div className="h-2 w-full rounded-full bg-[var(--facet-surface-elevated)]" />
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div className="h-4 w-48 rounded bg-[var(--facet-surface-elevated)]" />
        <div className="app-panel divide-y divide-[var(--app-edge)] overflow-hidden">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex items-center justify-between gap-4 px-5 py-4">
              <div className="flex-1 space-y-2">
                <div className="h-4 w-36 rounded bg-[var(--facet-surface-elevated)]" />
                <div className="h-3 w-80 max-w-full rounded bg-[var(--facet-surface-elevated)]/60" />
              </div>
              <div className="h-6 w-20 rounded-md bg-[var(--facet-surface-elevated)]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AchievementsPage() {
  const { effectiveMotion, subscribeLive } = useApp();
  const [memberAch, setMemberAch] = useState<MemberAchievement[]>([]);
  const [profileBadges, setProfileBadges] = useState<ProfileBadgeDef[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAchievements = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await apiFetch<AchievementsResponse>('/api/achievements', { signal });
      if (signal?.aborted) return;
      setMemberAch(res.memberAchievements || []);
      setProfileBadges(res.profileBadges || []);
      setLoadedOnce(true);
      setError(null);
    } catch (err) {
      if (signal?.aborted) return;
      setError(err instanceof ApiError ? err.message : 'Unable to load achievements.');
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadAchievements(controller.signal);
    const unsubscribe = subscribeLive(() => {
      void loadAchievements();
    });
    return () => {
      controller.abort();
      unsubscribe();
    };
  }, [loadAchievements, subscribeLive]);

  const handleRetry = () => {
    if (!loadedOnce) setLoading(true);
    setError(null);
    void loadAchievements();
  };

  const { earned, pending, nearestSpotlight } = useMemo(() => {
    const unlockedList: MemberAchievement[] = [];
    const pendingList: MemberAchievement[] = [];

    for (const item of memberAch) {
      if (item.unlocked) unlockedList.push(item);
      else pendingList.push(item);
    }

    const candidates = pendingList.filter((item) => !item.gatedByFormula && item.threshold > 0);
    let nearest: MemberAchievement | null = null;
    for (const candidate of candidates) {
      if (!nearest) {
        nearest = candidate;
        continue;
      }
      const candidateRatio = Math.min(1, candidate.progress / candidate.threshold);
      const nearestRatio = Math.min(1, nearest.progress / nearest.threshold);
      const candidateRemaining = Math.max(0, candidate.threshold - candidate.progress);
      const nearestRemaining = Math.max(0, nearest.threshold - nearest.progress);
      if (
        candidateRatio > nearestRatio ||
        (candidateRatio === nearestRatio && candidateRemaining < nearestRemaining)
      ) {
        nearest = candidate;
      }
    }

    return { earned: unlockedList, pending: pendingList, nearestSpotlight: nearest };
  }, [memberAch]);

  const visibleProfileBadges = useMemo(() => {
    const enabled = profileBadges.filter((badge) => badge.enabled !== false);
    const active = enabled.filter((badge) => !badge.gatedByFormula);
    const gated = enabled.filter((badge) => badge.gatedByFormula);
    return [...active, ...gated];
  }, [profileBadges]);

  const reducedMotion = effectiveMotion === 'reduced';
  const totalMilestones = memberAch.length;
  const unlockedPct = totalMilestones > 0 ? Math.round((earned.length / totalMilestones) * 100) : 0;

  if (loading) {
    return <AchievementsSkeleton reducedMotion={reducedMotion} />;
  }

  if (!loadedOnce && error) {
    return (
      <div className="mx-auto w-full max-w-[1120px] space-y-6">
        <PageHeader
          title="Achievements & Badges"
          description="Positive milestones with transparent rules and sample-size minimums."
        />
        <StatusBanner
          tone="danger"
          title="Achievements unavailable"
          action={(
            <button
              type="button"
              onClick={handleRetry}
              className="app-btn-secondary inline-flex min-h-9 shrink-0 items-center gap-1.5 px-3.5 text-xs"
            >
              <RefreshCw aria-hidden="true" className="size-3.5" />
              Retry
            </button>
          )}
        >
          {error}
        </StatusBanner>
      </div>
    );
  }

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

      <PageHeader
        title="Achievements & Badges"
        description="Positive milestones with transparent rules and sample-size minimums. Editing a rating never double-counts distinct profiles."
        actions={(
          <div className="app-panel-subtle flex items-center gap-3 px-3.5 py-2">
            <div>
              <div className="font-mono-score text-[10px] tracking-[0.08em] text-[var(--facet-text-muted)] uppercase">
                Unlocked
              </div>
              <div className="font-mono-score text-sm font-bold text-[var(--facet-text)]">
                <span className="text-[var(--app-accent-fg)]">{earned.length}</span>
                <span className="text-[var(--facet-text-muted)]"> / {totalMilestones}</span>
              </div>
            </div>
            <div className="h-6 w-px bg-[var(--app-edge)]" aria-hidden="true" />
            <span className="font-mono-score text-xs font-semibold text-[var(--facet-text-muted)]">
              {unlockedPct}%
            </span>
          </div>
        )}
      />

      {nearestSpotlight && (() => {
        const clamped = Math.min(nearestSpotlight.progress, nearestSpotlight.threshold);
        const pct = progressPercent(nearestSpotlight.progress, nearestSpotlight.threshold);
        return (
          <section
            aria-labelledby="nearest-milestone-heading"
            className="app-panel border-l-2 border-l-[var(--app-accent-fg)] p-5"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="font-mono-score flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.08em] text-[var(--app-accent-fg)] uppercase">
                  <Target aria-hidden="true" className="size-3.5 shrink-0" />
                  <span>Nearest Milestone</span>
                </div>
                <h2 id="nearest-milestone-heading" className="font-display text-lg font-bold">
                  {nearestSpotlight.title}
                </h2>
                <p className="text-sm text-[var(--facet-text-muted)]">
                  {nearestSpotlight.description}
                </p>
              </div>
              <div className="flex shrink-0 items-baseline gap-3 sm:flex-col sm:items-end sm:gap-0.5">
                <span className="font-mono-score text-lg font-bold text-[var(--app-accent-fg)]">
                  {nearestSpotlight.progress}/{nearestSpotlight.threshold}
                </span>
                <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">
                  {remainingLabel(nearestSpotlight)}
                </span>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-3">
              <div
                role="progressbar"
                aria-label={`${nearestSpotlight.title} progress`}
                aria-valuenow={clamped}
                aria-valuemin={0}
                aria-valuemax={Math.max(1, nearestSpotlight.threshold)}
                className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--facet-surface-elevated)]"
              >
                <div
                  className="h-full rounded-full bg-[var(--app-accent-fg)] transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="font-mono-score w-10 text-right text-xs font-semibold text-[var(--facet-text-muted)]">
                {pct}%
              </span>
            </div>
          </section>
        );
      })()}

      <section aria-labelledby="member-milestones-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="member-milestones-heading" className="flex items-baseline gap-2">
            <span className="font-mono-score text-xs font-semibold text-[var(--app-accent-fg)]">01</span>
            <span aria-hidden="true" className="font-mono-score text-xs text-[var(--facet-text-muted)]">/</span>
            <span className="font-display text-sm font-bold tracking-[0.06em] uppercase">
              Member Milestones
            </span>
          </h2>
          <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">
            {earned.length} earned · {pending.length} remaining
          </span>
        </div>

        {memberAch.length === 0 ? (
          <div className="app-panel px-5 py-8 text-sm text-[var(--facet-text-muted)]">
            No member milestones are configured yet.
          </div>
        ) : (
          <div className="space-y-4">
            {earned.length > 0 && (
              <div className="app-panel p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="font-mono-score text-[11px] font-semibold tracking-[0.08em] text-[var(--app-accent-fg)] uppercase">
                    Earned ({earned.length})
                  </h3>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {earned.map((item) => (
                    <div
                      key={item.key}
                      className="app-panel-subtle flex items-start justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--facet-text)]">
                          <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 text-[var(--app-accent-fg)]" />
                          <span className="truncate">{item.title}</span>
                        </div>
                        <p className="mt-0.5 text-xs leading-relaxed text-[var(--facet-text-muted)]">
                          {item.description}
                        </p>
                      </div>
                      <span className="font-mono-score shrink-0 text-xs font-semibold text-[var(--app-accent-fg)]">
                        {item.progress}/{item.threshold}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {pending.length === 0 ? (
              <div className="app-panel-subtle px-4 py-3.5 text-sm text-[var(--facet-text-muted)]">
                All active member milestones unlocked.
              </div>
            ) : (
              <div className="app-panel divide-y divide-[var(--app-edge)] overflow-hidden">
                {pending.map((item) => {
                  const pct = progressPercent(item.progress, item.threshold);
                  const clamped = item.threshold > 0 ? Math.min(item.progress, item.threshold) : 0;
                  const isSpotlight = nearestSpotlight?.key === item.key;

                  return (
                    <div key={item.key} className="px-4 py-4 sm:px-5">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-sm font-bold text-[var(--facet-text)]">
                              {item.title}
                            </h3>
                            {isSpotlight && (
                              <span
                                data-tone="success"
                                className="app-status-colors font-mono-score rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase"
                              >
                                Next up
                              </span>
                            )}
                            {item.gatedByFormula && (
                              <span
                                data-tone="info"
                                className="app-status-colors font-mono-score inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold"
                              >
                                <Lock aria-hidden="true" className="size-3 shrink-0" />
                                Pending group formula
                              </span>
                            )}
                          </div>
                          <p className="text-xs leading-relaxed text-[var(--facet-text-muted)]">
                            {item.description}
                          </p>
                        </div>

                        <div className="font-mono-score shrink-0 text-xs sm:text-right">
                          {item.gatedByFormula ? (
                            <span className="text-[var(--facet-text-muted)]">Locked</span>
                          ) : (
                            <div className="flex items-baseline gap-2 sm:flex-col sm:items-end sm:gap-0">
                              <span className="font-semibold text-[var(--facet-text)]">
                                {item.progress}/{item.threshold}
                              </span>
                              <span className="text-[11px] text-[var(--facet-text-muted)]">
                                {pct}%
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {!item.gatedByFormula && (
                        <div
                          role="progressbar"
                          aria-label={item.title}
                          aria-valuenow={clamped}
                          aria-valuemin={0}
                          aria-valuemax={Math.max(1, item.threshold)}
                          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--facet-surface-elevated)]"
                        >
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: isSpotlight
                                ? 'var(--app-accent-fg)'
                                : 'var(--app-secondary-fg)',
                            }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      <section aria-labelledby="profile-badges-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="profile-badges-heading" className="flex items-baseline gap-2">
            <span className="font-mono-score text-xs font-semibold text-[var(--app-accent-fg)]">02</span>
            <span aria-hidden="true" className="font-mono-score text-xs text-[var(--facet-text-muted)]">/</span>
            <span className="font-display text-sm font-bold tracking-[0.06em] uppercase">
              Profile Badge Reference
            </span>
          </h2>
          <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">
            {visibleProfileBadges.length} {visibleProfileBadges.length === 1 ? 'definition' : 'definitions'}
          </span>
        </div>

        {visibleProfileBadges.length === 0 ? (
          <div className="app-panel px-5 py-8 text-sm text-[var(--facet-text-muted)]">
            No profile badge definitions are currently enabled.
          </div>
        ) : (
          <div className="app-panel divide-y divide-[var(--app-edge)] overflow-hidden">
            {visibleProfileBadges.map((badge) => (
              <div
                key={badge.key}
                className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-[10px] border border-[var(--app-edge)] bg-[var(--facet-surface-elevated)]"
                  >
                    {badge.gatedByFormula ? (
                      <Lock className="size-4 text-[var(--app-secondary-fg)]" />
                    ) : (
                      <Sparkles className="size-4 text-[var(--app-accent-fg)]" />
                    )}
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <h3 className="font-display text-sm font-bold text-[var(--facet-text)]">
                      {badge.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-[var(--facet-text-muted)]">
                      {badge.description}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2 pl-11 sm:pl-0">
                  <span className="font-mono-score rounded-md border border-[var(--app-edge)] bg-[var(--facet-bg)] px-2 py-0.5 text-[11px] text-[var(--facet-text-muted)]">
                    min n={badge.minSampleSize}
                  </span>
                  {badge.gatedByFormula ? (
                    <span
                      data-tone="info"
                      className="app-status-colors font-mono-score inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold"
                    >
                      <Lock aria-hidden="true" className="size-3 shrink-0" />
                      Pending group formula
                    </span>
                  ) : (
                    <span
                      data-tone="success"
                      className="app-status-colors font-mono-score rounded-md border px-2 py-0.5 text-[11px] font-semibold"
                    >
                      Active
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <GatedNotice compact title="Formula-Dependent Badges" />
    </motion.div>
  );
}
