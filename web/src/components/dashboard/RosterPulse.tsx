import { GenderIcon } from '../GenderIcon';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from '../Avatar';
import { SegmentedControl } from '../ui/SegmentedControl';
import type { ProfileSummary } from '../../types/facet';

export interface ActivityEntry {
  kind: string;
  profileId: string;
  profileName: string;
  author: { displayName: string; isAnonymous: boolean; isMine: boolean };
  createdAt: string;
}

type PulseTab = 'activity' | 'trending' | 'newest';

interface RosterPulseProps {
  recentActivity: ActivityEntry[];
  trendingProfiles: ProfileSummary[];
  newProfiles: ProfileSummary[];
  trendWindowDays: number;
}

const PULSE_TABS = [
  { value: 'activity', label: 'Activity' },
  { value: 'trending', label: 'Trending' },
  { value: 'newest', label: 'Newest' },
] as const satisfies readonly { value: PulseTab; label: string }[];

function activityVerb(kind: string): string {
  switch (kind) {
    case 'rating_create':
      return 'rated';
    case 'rating_update':
      return 're-rated';
    case 'rating_delete':
      return 'removed rating on';
    case 'comment':
      return 'commented on';
    case 'profile_added':
      return 'added';
    default:
      return 'updated';
  }
}

function formatCompactTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 60) return 'just now';
  if (diffSeconds < 3600) return `${Math.floor(diffSeconds / 60)}m ago`;
  if (diffSeconds < 86400) return `${Math.floor(diffSeconds / 3600)}h ago`;
  if (diffSeconds < 604800) return `${Math.floor(diffSeconds / 86400)}d ago`;
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

export function RosterPulse({
  recentActivity,
  trendingProfiles,
  newProfiles,
  trendWindowDays,
}: RosterPulseProps) {
  const [tab, setTab] = useState<PulseTab>('activity');

  return (
    <section aria-labelledby="dashboard-pulse-heading" className="paper sheet rotate-[0.6deg] px-5 pt-4 pb-5">
      <div className="rule flex flex-wrap items-center justify-between gap-3 pb-3">
        <h2 id="dashboard-pulse-heading" className="font-display text-xl font-extrabold tracking-[-0.03em]">
          What happened
        </h2>
        <SegmentedControl
          size="sm"
          mode="tabs"
          ariaLabel="Roster pulse view"
          options={PULSE_TABS}
          value={tab}
          onChange={setTab}
        />
      </div>

      <div>
        {tab === 'activity' && (
          <div role="tabpanel" aria-label="Recent activity">
            {recentActivity.length === 0 ? (
              <p className="py-8 text-[15px] leading-relaxed text-[var(--facet-text-muted)]">
                Activity appears here as members add and rate profiles.
              </p>
            ) : (
              <ol className="max-h-[340px] divide-y divide-[var(--app-edge)] overflow-y-auto">
                {recentActivity.map((event, index) => {
                  const parsedDate = new Date(event.createdAt);
                  const fullTimestamp = Number.isNaN(parsedDate.getTime())
                    ? event.createdAt
                    : parsedDate.toLocaleString();
                  return (
                    <li
                      key={`${event.profileId}-${event.createdAt}-${index}`}
                      className="flex items-baseline justify-between gap-4 py-2.5 text-[15px] leading-snug"
                    >
                      <p className="min-w-0">
                        {event.author.isAnonymous ? 'Someone' : event.author.displayName}{' '}
                        <span className="text-[var(--facet-text-muted)]">{activityVerb(event.kind)}</span>{' '}
                        <Link
                          to={`/profiles/${event.profileId}`}
                          className="rounded font-bold underline decoration-[var(--app-edge-strong)] underline-offset-3 hover:decoration-current"
                        >
                          {event.profileName}
                        </Link>
                      </p>
                      <time
                        dateTime={event.createdAt}
                        title={fullTimestamp}
                        className="shrink-0 text-sm text-[var(--facet-text-muted)]"
                      >
                        {formatCompactTime(event.createdAt)}
                      </time>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        )}

        {tab === 'trending' && (
          <div role="tabpanel" aria-label={`Trending over last ${trendWindowDays} days`}>
            {trendingProfiles.length === 0 ? (
              <p className="py-8 text-[15px] leading-relaxed text-[var(--facet-text-muted)]">
                No rating momentum in the last {trendWindowDays} days.
              </p>
            ) : (
              <>
                <div className="divide-y divide-[var(--app-edge)]">
                  {trendingProfiles.slice(0, 6).map((profile) => {
                    const raters = profile.recentDistinctRaters ?? 0;
                    return (
                      <Link
                        key={profile.id}
                        to={`/profiles/${profile.id}`}
                        className="group flex items-center gap-3 py-2.5"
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
                          <div className="truncate text-[15px] font-bold group-hover:underline">
                            {profile.displayName}{' '}<GenderIcon gender={profile.gender} />
                          </div>
                          <div className="truncate text-sm text-[var(--facet-text-muted)]">
                            {profile.categoryName || 'Uncategorized'}
                          </div>
                        </div>
                        <span className="shrink-0 text-sm font-semibold">
                          {raters} {raters === 1 ? 'rater' : 'raters'}
                        </span>
                      </Link>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-[var(--app-edge)] pt-3 text-sm text-[var(--facet-text-muted)]">
                  <span>Distinct raters ({trendWindowDays}d)</span>
                  <Link
                    to="/leaderboard"
                    className="rounded font-semibold underline-offset-4 hover:underline focus-visible:outline-[var(--app-accent-fg)]"
                  >
                    Rankings
                  </Link>
                </div>
              </>
            )}
          </div>
        )}

        {tab === 'newest' && (
          <div role="tabpanel" aria-label="Newest profiles">
            {newProfiles.length === 0 ? (
              <p className="py-8 text-[15px] leading-relaxed text-[var(--facet-text-muted)]">
                No profiles yet. Use Quick Add to create the first entry.
              </p>
            ) : (
              <>
                <div className="divide-y divide-[var(--app-edge)]">
                  {newProfiles.slice(0, 6).map((profile) => {
                    const ratingCount = profile.stats?.ratingCount ?? profile.ratingCount ?? 0;
                    return (
                      <Link
                        key={profile.id}
                        to={`/profiles/${profile.id}`}
                        className="group flex items-center gap-3 py-2.5"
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
                          <div className="truncate text-[15px] font-bold group-hover:underline">
                            {profile.displayName}{' '}<GenderIcon gender={profile.gender} />
                          </div>
                          <div className="truncate text-sm text-[var(--facet-text-muted)]">
                            {profile.categoryName || 'Uncategorized'}
                          </div>
                        </div>
                        <span className="shrink-0 text-sm text-[var(--facet-text-muted)]">
                          {ratingCount} {ratingCount === 1 ? 'rating' : 'ratings'}
                        </span>
                      </Link>
                    );
                  })}
                </div>
                <div className="flex justify-end border-t border-[var(--app-edge)] pt-3">
                  <Link
                    to="/people"
                    className="rounded text-sm font-semibold underline-offset-4 hover:underline focus-visible:outline-[var(--app-accent-fg)]"
                  >
                    Browse all
                  </Link>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
