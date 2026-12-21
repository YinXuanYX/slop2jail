import { Link } from 'react-router-dom';
import { formatScore } from '../../lib/attributes';
import { Avatar } from '../Avatar';
import { GenderIcon } from '../GenderIcon';

export interface AttributeLeader {
  attribute: string;
  label: string;
  profileId?: string;
  displayName?: string;
  gender?: string;
  avatarSeed?: string;
  hasAvatar?: boolean;
  avatarUrl?: string;
  score?: number;
  ratingCount?: number;
}

interface AttributeLeadersStripProps {
  leaders: AttributeLeader[];
}

export function AttributeLeadersStrip({ leaders }: AttributeLeadersStripProps) {
  return (
    <section aria-labelledby="dashboard-leaders-heading" className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2
          id="dashboard-leaders-heading"
          className="font-display text-base font-semibold tracking-[-0.015em] text-[var(--facet-text)]"
        >
          Attribute leaders
        </h2>
        <Link
          to="/leaderboard"
          className="rounded text-xs font-medium text-[var(--app-accent-fg)] underline-offset-4 hover:underline focus-visible:outline-[var(--app-accent-fg)]"
        >
          Full rankings
        </Link>
      </div>

      <div className="app-panel overflow-hidden">
        <div className="grid grid-cols-1 gap-px bg-[var(--app-edge)] sm:grid-cols-2 lg:grid-cols-5">
          {leaders.map((leader, index) => {
            const spanFinalCell = leaders.length === 5 && index === 4 ? 'sm:col-span-2 lg:col-span-1' : '';
            return (
              <div
                key={leader.attribute}
                className={`flex flex-col justify-between gap-4 bg-[var(--facet-surface)] p-4 lg:px-3.5 xl:p-4 ${spanFinalCell}`}
              >
                <div className="space-y-2">
                  <div className="font-mono-score text-[11px] font-medium tracking-[0.1em] text-[var(--facet-text-muted)] uppercase">
                    {leader.label}
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      className={`font-mono-score text-[26px] leading-none font-bold tracking-tight ${
                        leader.score !== undefined ? 'text-[var(--app-accent-fg)]' : 'text-[var(--facet-text-muted)]'
                      }`}
                    >
                      {formatScore(leader.score, 1)}
                    </span>
                    {leader.ratingCount !== undefined && (
                      <span className="font-mono-score text-[11px] text-[var(--facet-text-muted)]">
                        n={leader.ratingCount}
                      </span>
                    )}
                  </div>
                </div>

                {leader.profileId && leader.displayName ? (
                  <Link
                    to={`/profiles/${leader.profileId}`}
                    className="group -mx-1.5 flex min-w-0 items-center gap-2.5 rounded-lg px-1.5 py-1 transition-colors hover:bg-[var(--facet-surface-elevated)]/70 focus-visible:outline-[var(--app-accent-fg)]"
                  >
                    <Avatar
                      decorative
                      size="xs"
                      seed={leader.avatarSeed || leader.profileId}
                      name={leader.displayName}
                      avatarUrl={leader.avatarUrl}
                      hasAvatar={leader.hasAvatar}
                    />
                    <span className="font-display min-w-0 flex-1 text-[13px] leading-snug font-semibold text-[var(--facet-text)] transition-colors [overflow-wrap:anywhere] group-hover:text-[var(--app-accent-fg)]">
                      {leader.displayName}{' '}<GenderIcon gender={leader.gender} />
                    </span>
                  </Link>
                ) : (
                  <span className="text-xs text-[var(--facet-text-muted)]">No ratings yet</span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
