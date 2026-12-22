import { useCallback, useEffect, useMemo, useState } from 'react';
import { Lock, RefreshCw } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { changesRoster, useApp } from '../context/AppContext';
import { Medal } from '../components/studio/Medal';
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

function remainingLabel(achievement: MemberAchievement): string {
  const remaining = Math.max(0, achievement.threshold - achievement.progress);
  if (remaining === 0) return 'nearly there';
  if (achievement.ruleType === 'tenure_days') {
    return `${remaining} ${remaining === 1 ? 'day' : 'days'} to go`;
  }
  return `${remaining} to go`;
}

function AchievementsSkeleton({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <div aria-busy="true" aria-label="Loading achievements" className="space-y-10">
      <div className="h-[196px]" />
      <div className={`velvet h-[420px] rounded-2xl ${reducedMotion ? '' : 'animate-pulse'}`} />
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
    const unsubscribe = subscribeLive((ev) => {
      if (changesRoster(ev)) void loadAchievements();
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

  if (loading) {
    return <AchievementsSkeleton reducedMotion={reducedMotion} />;
  }

  if (!loadedOnce && error) {
    return (
      <div className="space-y-8">
        <PageHeader
          title="Badges"
          object="/achievements"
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
    <div className="space-y-14">
      {error && (
        <StatusBanner
          tone="danger"
          compact
          action={(
            <button type="button" onClick={handleRetry} className="app-btn-secondary min-h-9 shrink-0 px-3 text-sm">
              Retry
            </button>
          )}
        >
          {error}
        </StatusBanner>
      )}

      <PageHeader
        title="Badges"
        object="/achievements"
        description={
          nearestSpotlight
            ? `${earned.length} of ${memberAch.length} in your case. Closest is ${nearestSpotlight.title}: ${remainingLabel(nearestSpotlight)}.`
            : `${earned.length} of ${memberAch.length} in your case.`
        }
      />

      <section aria-labelledby="member-milestones-heading">
        <h2 id="member-milestones-heading" className="sr-only">
          Your badges
        </h2>
        {memberAch.length === 0 ? (
          <div className="tray px-6 py-12 text-center text-base text-[var(--facet-text-muted)]">
            No badges are set up yet.
          </div>
        ) : (
          <ul className="velvet brass-edge grid grid-cols-1 gap-4 rounded-2xl p-5 text-[#f4eefb] sm:grid-cols-2 sm:gap-5 sm:p-8 lg:grid-cols-4">
            {[...earned, ...pending].map((item, index) => {
              const isNext = nearestSpotlight?.key === item.key;
              return (
                <li
                  key={item.key}
                  className="well flex items-center gap-5 p-4 text-left sm:flex-col sm:justify-start sm:px-4 sm:pt-7 sm:pb-6 sm:text-center"
                >
                  <Medal
                    earned={item.unlocked}
                    progress={item.gatedByFormula || item.threshold <= 0 ? 0 : item.progress / item.threshold}
                    index={index}
                    className="size-24 shrink-0 sm:size-32"
                  />
                  <div className="min-w-0">
                    <h3 className="font-display text-lg leading-tight font-extrabold tracking-[-0.03em]">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-[15px] leading-snug text-[#cbbfda]">{item.description}</p>
                    {!item.unlocked && (
                      <p className="mt-2.5 text-[15px] font-semibold">
                        {item.gatedByFormula ? (
                          <span className="inline-flex items-center gap-1.5 text-[#cbbfda]">
                            <Lock aria-hidden="true" className="size-3.5" /> Waiting on the group formula
                          </span>
                        ) : (
                          <span className={isNext ? 'text-[var(--velvet-accent)]' : ''}>
                            {item.progress} of {item.threshold}
                            {isNext ? ', next up' : ''}
                          </span>
                        )}
                      </p>
                    )}
                    {item.unlocked && <span className="sr-only">Earned</span>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="profile-badges-heading">
        <h2 id="profile-badges-heading" className="font-display text-2xl font-extrabold tracking-[-0.03em]">
          Badges people can wear
        </h2>
        <p className="mt-2 max-w-[62ch] text-base text-[var(--facet-text-muted)]">
          These show up on someone&apos;s profile once enough of the group has rated them.
        </p>
        {visibleProfileBadges.length === 0 ? (
          <p className="tray mt-5 px-6 py-10 text-center text-base text-[var(--facet-text-muted)]">
            None are switched on right now.
          </p>
        ) : (
          <ul className="mt-5 grid grid-cols-1 gap-x-12 sm:grid-cols-2">
            {visibleProfileBadges.map((badge, index) => (
              <li key={badge.key} className="flex items-center gap-4 border-t border-[var(--app-edge-strong)] py-4">
                <Medal earned={!badge.gatedByFormula} index={index} className="size-12 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-[17px] font-bold">{badge.title}</h3>
                  <p className="text-[15px] leading-snug text-[var(--facet-text-muted)]">
                    {badge.description}{' '}
                    {badge.gatedByFormula
                      ? 'Waiting on the group formula.'
                      : `Needs ${badge.minSampleSize} ${badge.minSampleSize === 1 ? 'rating' : 'ratings'}.`}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
