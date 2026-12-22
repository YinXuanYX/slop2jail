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

export function AttributeLeadersStrip({ leaders }: { leaders: AttributeLeader[] }) {
  return (
    <section aria-labelledby="dashboard-leaders-heading">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="dashboard-leaders-heading" className="font-display text-2xl font-extrabold tracking-[-0.03em]">
          Best in the group
        </h2>
        <Link to="/leaderboard" className="text-sm font-semibold underline-offset-4 hover:underline">
          Full rankings
        </Link>
      </div>

      <ol className="mt-5 grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-5">
        {leaders.map((leader) => {
          const body = (
            <>
              <div className="min-w-0 flex-1 lg:flex-none">
                <p className="text-[15px] font-semibold">{leader.label}</p>
                <p className="font-mono-score text-[64px] leading-[0.95] font-extrabold tracking-[-0.03em] text-[var(--app-accent-fg)] lg:text-[84px]">
                  {formatScore(leader.score, 0)}
                </p>
              </div>
              {leader.profileId && leader.displayName ? (
                <div className="flex min-w-0 flex-col items-end gap-2 lg:mt-3 lg:w-full lg:flex-row lg:items-center lg:gap-3">
                  <Avatar
                    decorative
                    size="sm"
                    seed={leader.avatarSeed || leader.profileId}
                    name={leader.displayName}
                    avatarUrl={leader.avatarUrl}
                    hasAvatar={leader.hasAvatar}
                  />
                  <span className="max-w-full truncate text-[15px] font-semibold group-hover:underline">
                    {leader.displayName} <GenderIcon gender={leader.gender} />
                  </span>
                </div>
              ) : (
                <span className="text-sm text-[var(--facet-text-muted)]">No ratings yet</span>
              )}
            </>
          );
          const frame =
            'group flex items-end gap-4 border-t-2 border-[var(--app-edge-strong)] py-4 lg:flex-col lg:items-start lg:gap-0';
          return (
            <li key={leader.attribute} className="min-w-0">
              {leader.profileId ? (
                <Link to={`/profiles/${leader.profileId}`} className={frame}>
                  {body}
                </Link>
              ) : (
                <div className={frame}>{body}</div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
