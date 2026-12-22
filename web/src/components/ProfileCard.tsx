import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { Check, Plus } from 'lucide-react';
import { Avatar } from './Avatar';
import { GenderIcon } from './GenderIcon';
import { RadarChart } from './RadarChart';
import { getPeakScore, getProfileStatus, hasNumericScore } from './people/ProfileRow';
import { ATTRIBUTES, formatScore } from '../lib/attributes';
import type { ProfileSummary } from '../types/facet';

export interface ProfileCardProps {
  profile: ProfileSummary;
  selected: boolean;
  onToggleSelect: (id: string) => void;
  onBeforeNavigate?: () => void;
  index: number;
}

export function ProfileCard({ profile, selected, onToggleSelect, onBeforeNavigate, index }: ProfileCardProps) {
  const count = profile.stats?.ratingCount ?? profile.ratingCount ?? 0;
  const peakScore = getPeakScore(profile.stats);
  const status = getProfileStatus(profile);

  return (
    <article
      data-selected={selected}
      style={{ '--i': index, '--stock': profile.categoryColor || undefined } as CSSProperties}
      className="roster-card paper"
    >
      <Link
        to={`/profiles/${profile.id}`}
        onClick={onBeforeNavigate}
        className="sheet flex h-full flex-col px-4 pt-3 pb-4"
      >
        <div className="rule flex h-9 items-center pr-10 pb-1 text-sm font-semibold">
          <span className="truncate">{profile.categoryName || 'Uncategorized'}</span>
        </div>

        <div className="mt-3.5 flex items-center gap-2">
          <Avatar
            decorative
            seed={profile.avatarSeed}
            name={profile.displayName}
            avatarUrl={profile.avatarUrl}
            hasAvatar={profile.hasAvatar}
            className="!size-[116px]"
          />
          <div className="grid min-w-0 flex-1 place-items-center">
            <RadarChart
              compact
              size={132}
              series={[
                {
                  id: 'group',
                  label: 'Group mean',
                  scores: profile.stats ?? {},
                  color: 'var(--app-chart-2)',
                  fillOpacity: 0.55,
                },
              ]}
            />
          </div>
        </div>

        <h3 className="font-display mt-4 truncate text-[19px] leading-tight font-extrabold tracking-[-0.025em]">
          {profile.displayName} <GenderIcon gender={profile.gender} />
        </h3>
        <div className="mt-0.5 flex items-center justify-between gap-2 text-sm text-[var(--facet-text-muted)]">
          <span className="truncate">
            {profile.nickname ? `“${profile.nickname}”, ` : ''}
            {count === 0 ? 'no ratings yet' : `${count} ${count === 1 ? 'rating' : 'ratings'}`}
          </span>
          {status.kind !== 'unrated' && <span className="stamp shrink-0">{status.label}</span>}
        </div>

        <dl className="mt-3 grid grid-cols-5 border-t border-[var(--app-edge-strong)] pt-2.5">
          {ATTRIBUTES.map((attr) => {
            const val = profile.stats?.[attr.key];
            const isPeak = peakScore !== null && hasNumericScore(val) && val === peakScore;
            return (
              <div key={attr.key} className="flex flex-col-reverse items-start">
                <dt className="text-xs text-[var(--facet-text-muted)]" title={attr.label}>
                  {attr.shortLabel}
                </dt>
                <dd className="font-mono-score text-[23px] leading-[1.15] font-bold">
                  <span className={isPeak ? 'marker' : undefined}>{formatScore(val, 0)}</span>
                </dd>
              </div>
            );
          })}
        </dl>
      </Link>

      <button
        type="button"
        onClick={() => onToggleSelect(profile.id)}
        aria-pressed={selected}
        aria-label={selected ? `Deselect ${profile.displayName}` : `Select ${profile.displayName}`}
        title={selected ? 'Remove from comparison' : 'Add to comparison'}
        className={`absolute top-2 right-2.5 grid size-9 cursor-pointer place-items-center rounded-full transition-colors ${
          selected
            ? 'bg-[var(--facet-accent)] text-[var(--app-accent-ink)] shadow-[0_0_0_2px_var(--facet-text)]'
            : 'text-[var(--facet-text-muted)] hover:bg-[var(--facet-text)] hover:text-[var(--facet-bg)]'
        }`}
      >
        {selected ? (
          <Check aria-hidden="true" className="size-4 stroke-3" />
        ) : (
          <Plus aria-hidden="true" className="size-5" />
        )}
      </button>
    </article>
  );
}
