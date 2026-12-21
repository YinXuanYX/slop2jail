import { Link } from 'react-router-dom';
import { Check, Plus } from 'lucide-react';
import { Avatar } from '../Avatar';
import { GenderIcon } from '../GenderIcon';
import { ATTRIBUTES, formatScore } from '../../lib/attributes';
import { genderLabel } from '../../lib/genders';
import type { ProfileSummary } from '../../types/facet';

export interface ProfileRowProps {
  profile: ProfileSummary;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
  onBeforeNavigate?: () => void;
  showColumnLabels?: boolean;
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
  label: string;
  dotClass: string;
  textClass: string;
} {
  if (profile.myRating) {
    return {
      label: 'Rated',
      dotClass: 'bg-[var(--app-accent-fg)]',
      textClass: 'font-medium text-[var(--app-accent-fg)]',
    };
  }
  if (profile.isSelfLinked) {
    return {
      label: 'Your Profile',
      dotClass: 'bg-[var(--app-secondary-fg)]',
      textClass: 'font-medium text-[var(--app-secondary-fg)]',
    };
  }
  return {
    label: 'Unrated',
    dotClass: 'bg-[var(--app-edge-strong)]',
    textClass: 'text-[var(--facet-text-muted)]',
  };
}

export function ProfileRow({
  profile,
  selectable = false,
  selected = false,
  onToggleSelect,
  onBeforeNavigate,
  showColumnLabels = false,
}: ProfileRowProps) {
  const count = profile.stats?.ratingCount ?? profile.ratingCount ?? 0;
  const peakScore = getPeakScore(profile.stats);
  const status = getProfileStatus(profile);
  const showGender = Boolean(profile.gender && !['male', 'female', 'unspecified'].includes(profile.gender));
  const statusTextClass =
    selected && profile.myRating
      ? 'font-medium text-[var(--app-accent-tint-fg)]'
      : status.textClass;

  return (
    <div
      className={`group flex items-center gap-3 px-3.5 py-3 transition-colors sm:px-4 ${
        selected
          ? 'bg-[var(--app-accent-tint)] shadow-[inset_3px_0_0_var(--app-accent-fg)]'
          : 'hover:bg-[var(--facet-surface-elevated)]/60'
      }`}
    >
      {selectable && (
        <button
          type="button"
          onClick={() => onToggleSelect?.(profile.id)}
          aria-pressed={selected}
          aria-label={selected ? `Deselect ${profile.displayName}` : `Select ${profile.displayName}`}
          className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border transition-colors focus-visible:outline-[var(--app-accent-fg)] ${
            selected
              ? 'border-[var(--app-accent-fg)] bg-[var(--facet-accent)] text-[var(--app-accent-ink)]'
              : 'border-[var(--app-edge)] bg-[var(--facet-bg)] text-[var(--facet-text-muted)] hover:border-[var(--app-edge-strong)] hover:text-[var(--facet-text)]'
          }`}
        >
          {selected ? (
            <Check aria-hidden="true" className="h-4 w-4 stroke-[2.5]" />
          ) : (
            <Plus aria-hidden="true" className="h-4 w-4" />
          )}
        </button>
      )}

      <Link
        to={`/profiles/${profile.id}`}
        onClick={onBeforeNavigate}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg focus-visible:outline-[var(--app-accent-fg)] sm:gap-4"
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
            <span className="truncate font-display text-sm font-bold tracking-[-0.01em] text-[var(--facet-text)] transition-colors group-hover:text-[var(--app-accent-fg)] sm:text-[15px]">
              {profile.displayName}
            </span>
            <GenderIcon gender={profile.gender} />
            {profile.nickname && (
              <span className="hidden truncate text-xs text-[var(--facet-text-muted)] sm:inline">
                "{profile.nickname}"
              </span>
            )}
          </div>

          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[var(--facet-text-muted)]">
            <span className={`inline-flex items-center gap-1.5 ${statusTextClass}`}>
              <span aria-hidden="true" className={`size-1.5 rounded-full ${status.dotClass}`} />
              {status.label}
            </span>
            <span className="font-mono-score">{count === 0 ? 'No ratings' : `n=${count}`}</span>
            {profile.categoryName && <span className="truncate">{profile.categoryName}</span>}
            {showGender && <span>{genderLabel(profile.gender)}</span>}
          </div>
        </div>

        <div className="hidden shrink-0 md:grid md:grid-cols-5 md:gap-2">
          {ATTRIBUTES.map((attr) => {
            const val = profile.stats?.[attr.key];
            const scored = hasNumericScore(val);
            const isPeak = peakScore !== null && scored && val === peakScore;
            return (
              <div key={attr.key} className="w-11 text-right">
                {showColumnLabels && (
                  <div className="font-mono-score text-[10px] text-[var(--facet-text-muted)]">
                    {attr.shortLabel}
                  </div>
                )}
                <div
                  className={`font-mono-score text-xs ${
                    !scored
                      ? 'text-[var(--facet-text-muted)]'
                      : isPeak
                        ? 'font-semibold text-[var(--app-accent-fg)]'
                        : 'font-medium text-[var(--facet-text)]'
                  }`}
                >
                  {formatScore(val, 0)}
                </div>
              </div>
            );
          })}
        </div>
      </Link>
    </div>
  );
}
