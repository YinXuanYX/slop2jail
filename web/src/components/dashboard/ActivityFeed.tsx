import { Link } from 'react-router-dom';

export interface ActivityEntry {
  kind: string;
  profileId: string;
  profileName: string;
  author: { displayName: string; isAnonymous: boolean; isMine: boolean };
  createdAt: string;
}

interface ActivityFeedProps {
  items: ActivityEntry[];
}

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

export function ActivityFeed({ items }: ActivityFeedProps) {
  return (
    <section aria-labelledby="dashboard-activity-heading" className="space-y-3.5">
      <h2 id="dashboard-activity-heading" className="flex items-baseline gap-2">
        <span className="font-mono-score text-xs font-semibold text-[var(--app-accent-fg)]">04</span>
        <span aria-hidden="true" className="font-mono-score text-xs text-[var(--facet-text-muted)]">/</span>
        <span className="font-display text-sm font-bold tracking-[0.06em] uppercase">
          Recent Activity
        </span>
      </h2>

      {items.length === 0 ? (
        <p className="text-xs leading-relaxed text-[var(--facet-text-muted)]">
          Activity appears here as members add and rate profiles.
        </p>
      ) : (
        <ol className="max-h-[340px] overflow-y-auto pr-1">
          {items.map((event, index) => {
            const parsedDate = new Date(event.createdAt);
            const fullTimestamp = Number.isNaN(parsedDate.getTime()) ? event.createdAt : parsedDate.toLocaleString();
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
    </section>
  );
}
