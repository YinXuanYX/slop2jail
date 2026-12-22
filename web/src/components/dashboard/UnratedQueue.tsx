import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from '../Avatar';
import { GenderIcon } from '../GenderIcon';
import type { ProfileSummary } from '../../types/facet';

interface UnratedQueueProps {
  profiles: ProfileSummary[];
  remainingCount: number;
}

const HAND_SIZE = 5;

export function UnratedQueue({ profiles, remainingCount }: UnratedQueueProps) {
  const hand = profiles.slice(0, HAND_SIZE);

  return (
    <section aria-labelledby="dashboard-unrated-heading">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="dashboard-unrated-heading" className="font-display text-2xl font-extrabold tracking-[-0.03em]">
          Your hand
        </h2>
        {remainingCount > 0 && (
          <Link to="/people?rated=unrated" className="text-sm font-semibold underline-offset-4 hover:underline">
            See all {remainingCount} unrated
          </Link>
        )}
      </div>

      {hand.length === 0 ? (
        <div className="tray mt-4 flex flex-col gap-4 p-8 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-display text-xl font-extrabold tracking-[-0.02em]">Hand played</p>
            <p className="mt-1 text-[var(--facet-text-muted)]">Everyone you can rate has your rating.</p>
          </div>
          <Link to="/people" className="app-btn-secondary inline-flex min-h-11 shrink-0 items-center justify-center px-5">
            Browse people
          </Link>
        </div>
      ) : (
        <div className="hand" style={{ '--n': hand.length } as CSSProperties}>
          {hand.map((profile, index) => {
            const ratingCount = profile.ratingCount ?? profile.stats?.ratingCount ?? 0;
            return (
              <Link
                key={profile.id}
                to={`/profiles/${profile.id}?rate=1`}
                style={{ '--i': index } as CSSProperties}
                className="paper sheet group relative flex flex-col p-3.5"
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-2 rounded-t-md"
                  style={{ background: profile.categoryColor }}
                />
                <Avatar
                  decorative
                  seed={profile.avatarSeed}
                  name={profile.displayName}
                  avatarUrl={profile.avatarUrl}
                  hasAvatar={profile.hasAvatar}
                  className="mt-2 !aspect-square !h-auto !w-full"
                />
                <span className="font-display mt-3 truncate text-base font-extrabold tracking-[-0.025em]">
                  {profile.displayName} <GenderIcon gender={profile.gender} />
                </span>
                <span className="truncate text-sm text-[var(--facet-text-muted)]">
                  {ratingCount === 0 ? 'Be the first to rate' : `${ratingCount} ${ratingCount === 1 ? 'rating' : 'ratings'} so far`}
                </span>
                <span className="mt-3 rounded-md bg-[var(--facet-text)] py-2 text-center text-sm font-bold text-[var(--facet-bg)] transition-colors group-hover:bg-[var(--facet-accent)] group-hover:text-[var(--app-accent-ink)]">
                  Rate
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
