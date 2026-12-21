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
}

function activityDotClass(kind: string): string {
  if (kind === 'profile_added') return 'bg-[var(--app-accent-fg)]';
  if (kind === 'rating_create' || kind === 'rating_update') return 'bg-[var(--app-secondary-fg)]';
  return 'bg-[var(--facet-text-muted)]';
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

  const subtitle =
    tab === 'trending'
      ? `Last ${trendWindowDays}d`
      : tab === 'newest'
        ? 'Recently added'
        : 'Live feed';

  return (
    <section aria-labelledby="dashboard-pulse-heading" className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2
          id="dashboard-pulse-heading"
          className="font-display text-base font-semibold tracking-[-0.015em] text-[var(--facet-text)]"
        >
          Roster pulse
        </h2>
        <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">{subtitle}</span>
      </div>

      <div className="app-panel overflow-hidden">
        <div className="border-b border-[var(--app-edge)] px-4 py-3">
          <SegmentedControl
            size="sm"
            mode="tabs"
            ariaLabel="Roster pulse view"
            options={PULSE_TABS}
            value={tab}
            onChange={setTab}
          />
        </div>

        {tab === 'activity' && (
          <div role="tabpanel" aria-label="Recent activity">
            {recentActivity.length === 0 ? (
              <p className="px-5 py-7 text-xs leading-relaxed text-[var(--facet-text-muted)]">
                Activity appears here as members add and rate profiles.
              </p>
            ) : (
              <ol className="max-h-[380px] overflow-y-auto px-5 py-4">
                {recentActivity.map((event, index) => {
                  const parsedDate = new Date(event.createdAt);
                  const fullTimestamp = Number.isNaN(parsedDate.getTime())
                    ? event.createdAt
                    : parsedDate.toLocaleString();
                  return (
                    <li
                      key={`${event.profileId}-${event.createdAt}-${index}`}
                      className="relative pb-4 pl-5 last:pb-0 after:absolute after:top-4 after:bottom-0 after:left-[3px] after:w-px after:bg-[var(--app-edge)] last:after:hidden"
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute top-[7px] left-0 size-[7px] rounded-full ${activityDotClass(event.kind)}`}
                      />
                      <p className="text-[13px] leading-snug text-[var(--facet-text-muted)]">
                        <span className="font-semibold text-[var(--facet-text)]">
                          {event.author.isAnonymous ? 'Anonymous' : event.author.displayName}
                        </span>{' '}
                        {activityVerb(event.kind)}{' '}
                        <Link
                          to={`/profiles/${event.profileId}`}
                          className="rounded font-semibold text-[var(--app-accent-fg)] underline-offset-2 hover:underline focus-visible:outline-[var(--app-accent-fg)]"
                        >
                          {event.profileName}
                        </Link>
                      </p>
                      <time
                        dateTime={event.createdAt}
                        title={fullTimestamp}
                        className="font-mono-score mt-0.5 block text-[11px] text-[var(--facet-text-muted)]"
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
              <p className="px-5 py-7 text-xs leading-relaxed text-[var(--facet-text-muted)]">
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
                        className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-[var(--facet-surface-elevated)]/65 focus-visible:bg-[var(--facet-surface-elevated)]/65 focus-visible:ring-2 focus-visible:ring-[var(--app-accent-fg)] focus-visible:outline-none focus-visible:ring-inset"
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
                            {profile.displayName}{' '}<GenderIcon gender={profile.gender} />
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
                <div className="flex items-center justify-between gap-2 border-t border-[var(--app-edge)] px-4 py-2.5 text-xs text-[var(--facet-text-muted)]">
                  <span>Distinct raters ({trendWindowDays}d)</span>
                  <Link
                    to="/leaderboard"
                    className="rounded font-medium text-[var(--app-accent-fg)] underline-offset-4 hover:underline focus-visible:outline-[var(--app-accent-fg)]"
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
              <p className="px-5 py-7 text-xs leading-relaxed text-[var(--facet-text-muted)]">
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
                        className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-[var(--facet-surface-elevated)]/65 focus-visible:bg-[var(--facet-surface-elevated)]/65 focus-visible:ring-2 focus-visible:ring-[var(--app-accent-fg)] focus-visible:outline-none focus-visible:ring-inset"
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
                            {profile.displayName}{' '}<GenderIcon gender={profile.gender} />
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
                <div className="flex justify-end border-t border-[var(--app-edge)] px-4 py-2.5">
                  <Link
                    to="/people"
                    className="rounded text-xs font-medium text-[var(--app-accent-fg)] underline-offset-4 hover:underline focus-visible:outline-[var(--app-accent-fg)]"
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
