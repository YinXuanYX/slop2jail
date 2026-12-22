import { Link } from 'react-router-dom';
import { Check, Plus } from 'lucide-react';
import { Avatar } from '../Avatar';
import { GenderIcon } from '../GenderIcon';
import { ATTRIBUTES, formatScore } from '../../lib/attributes';
import { genderLabel } from '../../lib/genders';
import type { ProfileSummary } from '../../types/facet';

export interface ProfileRowProps {
  profile: ProfileSummary;
  selected: boolean;
  onToggleSelect: (id: string) => void;
  onBeforeNavigate?: () => void;
}

export function hasNumericScore(val: number | null | undefined): val is number {
  return val !== null && val !== undefined && !Number.isNaN(val);
}

export function getPeakScore(stats: ProfileSummary['stats'] | undefined): number | null {
  if (!stats) return null;
  const scores = ATTRIBUTES.map((attr) => stats[attr.key]).filter(hasNumericScore);
  if (scores.length === 0) return null;
  const max = Math.max(...scores);
  const min = Math.min(...scores);
  return max > 0 && max !== min ? max : null;
}

export function getProfileStatus(profile: ProfileSummary): {
  kind: 'rated' | 'self' | 'unrated';
  label: string;
} {
  if (profile.myRating) return { kind: 'rated', label: 'Rated' };
  if (profile.isSelfLinked) return { kind: 'self', label: 'You' };
  return { kind: 'unrated', label: 'Unrated' };
}

export function ProfileRow({ profile, selected, onToggleSelect, onBeforeNavigate }: ProfileRowProps) {
  const count = profile.stats?.ratingCount ?? profile.ratingCount ?? 0;
  const peakScore = getPeakScore(profile.stats);
  const status = getProfileStatus(profile);
  const showGender = Boolean(profile.gender && !['male', 'female', 'unspecified'].includes(profile.gender));

  return (
    <div
      className={`group flex items-center gap-3 px-3 py-2.5 transition-colors sm:px-5 ${
        selected ? 'bg-[var(--app-accent-tint)]' : 'hover:bg-[var(--facet-surface-elevated)]/70'
      }`}
    >
      <button
        type="button"
        onClick={() => onToggleSelect(profile.id)}
        aria-pressed={selected}
        aria-label={selected ? `Deselect ${profile.displayName}` : `Select ${profile.displayName}`}
        className={`grid size-9 shrink-0 cursor-pointer place-items-center rounded-full transition-colors ${
          selected
            ? 'bg-[var(--facet-text)] text-[var(--facet-bg)]'
            : 'text-[var(--facet-text-muted)] hover:bg-[var(--facet-text)] hover:text-[var(--facet-bg)]'
        }`}
      >
        {selected ? (
          <Check aria-hidden="true" className="size-4 stroke-3" />
        ) : (
          <Plus aria-hidden="true" className="size-5" />
        )}
      </button>

      <Link
        to={`/profiles/${profile.id}`}
        onClick={onBeforeNavigate}
        className="flex min-w-0 flex-1 items-center gap-3 rounded sm:gap-4"
      >
        <Avatar
          decorative
          seed={profile.avatarSeed}
          name={profile.displayName}
          avatarUrl={profile.avatarUrl}
          hasAvatar={profile.hasAvatar}
          size="sm"
        />

        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="font-display truncate text-base font-bold tracking-[-0.02em] group-hover:underline">
              {profile.displayName}
            </span>
            <GenderIcon gender={profile.gender} />
            {profile.nickname && (
              <span className="hidden truncate text-sm text-[var(--facet-text-muted)] sm:inline">
                “{profile.nickname}”
              </span>
            )}
          </div>
          <div className="truncate text-sm text-[var(--facet-text-muted)]">
            {[
              profile.categoryName,
              count === 0 ? 'no ratings yet' : `${count} ${count === 1 ? 'rating' : 'ratings'}`,
              showGender ? genderLabel(profile.gender) : '',
            ]
              .filter(Boolean)
              .join(', ')}
          </div>
        </div>

        <span className="hidden w-16 shrink-0 sm:block">
          {status.kind !== 'unrated' && <span className="stamp">{status.label}</span>}
        </span>

        <div className="hidden shrink-0 md:grid md:grid-cols-5 md:gap-2">
          {ATTRIBUTES.map((attr) => {
            const val = profile.stats?.[attr.key];
            const isPeak = peakScore !== null && hasNumericScore(val) && val === peakScore;
            return (
              <div key={attr.key} className="font-mono-score w-14 text-right text-xl font-bold">
                <span className={isPeak ? 'marker' : undefined}>{formatScore(val, 0)}</span>
              </div>
            );
          })}
        </div>
      </Link>
    </div>
  );
}
