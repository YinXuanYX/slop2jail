import { GenderIcon } from '../GenderIcon';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { Avatar } from '../Avatar';
import type { ProfileSummary } from '../../types/facet';

interface UnratedQueueProps {
  profiles: ProfileSummary[];
  remainingCount: number;
}

export function UnratedQueue({ profiles, remainingCount }: UnratedQueueProps) {
  const visibleProfiles = profiles.slice(0, 6);

  return (
    <section aria-labelledby="dashboard-unrated-heading" className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <h2
            id="dashboard-unrated-heading"
            className="font-display text-base font-semibold tracking-[-0.015em] text-[var(--facet-text)]"
          >
            Up next to rate
          </h2>
          <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">{remainingCount}</span>
        </div>
        <Link
          to="/people?rated=unrated"
          className="rounded text-xs font-medium text-[var(--app-accent-fg)] underline-offset-4 hover:underline focus-visible:outline-[var(--app-accent-fg)]"
        >
          See all
        </Link>
      </div>

      <div className="app-panel overflow-hidden">
        {visibleProfiles.length === 0 ? (
          <div className="flex flex-col gap-3 px-5 py-7 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-display text-sm font-semibold text-[var(--facet-text)]">All caught up</p>
              <p className="mt-0.5 text-xs text-[var(--facet-text-muted)]">
                Every eligible profile in the roster has your rating.
              </p>
            </div>
            <Link
              to="/people"
              className="app-btn-secondary inline-flex min-h-9 shrink-0 items-center justify-center px-3.5 text-xs"
            >
              Browse people
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-[var(--app-edge)]">
            {visibleProfiles.map((profile) => {
              const ratingCount = profile.ratingCount ?? profile.stats?.ratingCount ?? 0;
              return (
                <Link
                  key={profile.id}
                  to={`/profiles/${profile.id}?rate=1`}
                  className="group flex items-center gap-3.5 px-5 py-3.5 transition-colors hover:bg-[var(--facet-surface-elevated)]/65 focus-visible:bg-[var(--facet-surface-elevated)]/65 focus-visible:ring-2 focus-visible:ring-[var(--app-accent-fg)] focus-visible:outline-none focus-visible:ring-inset"
                >
                  <Avatar
                    decorative
                    size="sm"
                    seed={profile.avatarSeed}
                    name={profile.displayName}
                    avatarUrl={profile.avatarUrl}
                    hasAvatar={profile.hasAvatar}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-baseline gap-2">
                      <span className="font-display truncate text-sm font-semibold text-[var(--facet-text)] transition-colors group-hover:text-[var(--app-accent-fg)]">
                        {profile.displayName}{' '}<GenderIcon gender={profile.gender} />
                      </span>
                      {profile.nickname && (
                        <span className="hidden truncate text-xs text-[var(--facet-text-muted)] sm:inline">
                          {profile.nickname}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 truncate text-xs text-[var(--facet-text-muted)]">
                      <span className="truncate">{profile.categoryName || 'Uncategorized'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-score shrink-0">
                        {ratingCount} {ratingCount === 1 ? 'rating' : 'ratings'}
                      </span>
                    </div>
                  </div>
                  <span className="font-mono-score inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg border border-[var(--app-edge)] bg-[var(--app-accent-tint)] px-3 text-xs font-semibold text-[var(--app-accent-tint-fg)] transition-colors group-hover:border-[var(--app-accent-fg)]">
                    Rate
                    <ArrowUpRight aria-hidden="true" className="size-3.5" />
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
