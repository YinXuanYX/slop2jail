import { Link } from 'react-router-dom';
import { Check, Plus } from 'lucide-react';
import { Avatar } from './Avatar';
import { GenderIcon } from './GenderIcon';
import { ProfileRow, getPeakScore, getProfileStatus, hasNumericScore } from './people/ProfileRow';
import { ATTRIBUTES, formatScore } from '../lib/attributes';
import { genderLabel } from '../lib/genders';
import type { ProfileSummary } from '../types/facet';

export interface ProfileCardProps {
  profile: ProfileSummary;
  view?: 'grid' | 'list';
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
  onBeforeNavigate?: () => void;
  index?: number;
}

export function ProfileCard({
  profile,
  view = 'grid',
  selectable = false,
  selected = false,
  onToggleSelect,
  onBeforeNavigate,
}: ProfileCardProps) {
  if (view === 'list') {
    return (
      <div className="app-panel overflow-hidden">
        <ProfileRow
          profile={profile}
          selectable={selectable}
          selected={selected}
          onToggleSelect={onToggleSelect}
          onBeforeNavigate={onBeforeNavigate}
          showColumnLabels
        />
      </div>
    );
  }

  const count = profile.stats?.ratingCount ?? profile.ratingCount ?? 0;
  const peakScore = getPeakScore(profile.stats);
  const status = getProfileStatus(profile);
  const metadataParts = [
    profile.categoryName || '',
    profile.gender && !['male', 'female', 'unspecified'].includes(profile.gender) ? genderLabel(profile.gender) : '',
  ].filter(Boolean);
  const visibleTags = profile.tags?.slice(0, 2) ?? [];

  return (
    <article
      className={`app-panel group relative flex flex-col overflow-hidden transition-colors ${
        selected
          ? 'border-[var(--app-accent-fg)] ring-2 ring-[var(--app-accent-fg)]'
          : 'hover:border-[var(--app-edge-strong)]'
      }`}
    >
      <Link
        to={`/profiles/${profile.id}`}
        onClick={onBeforeNavigate}
        className="flex flex-1 flex-col rounded-[15px] focus-visible:outline-[var(--app-accent-fg)] focus-visible:outline-offset-[-2px]"
      >
        <div className={`flex items-start gap-3 p-4 pb-3.5 ${selectable ? 'pr-14' : ''}`}>
          <Avatar
            decorative
            seed={profile.avatarSeed}
            name={profile.displayName}
            avatarUrl={profile.avatarUrl}
            hasAvatar={profile.hasAvatar}
            size="md"
          />

          <div className="min-w-0 flex-1">
            <h3 className="flex min-w-0 items-center gap-1.5 font-display text-[15px] leading-snug font-bold tracking-[-0.01em] text-[var(--facet-text)] transition-colors group-hover:text-[var(--app-accent-fg)]">
              <span className="truncate">{profile.displayName}</span>
              <GenderIcon gender={profile.gender} />
            </h3>
            {profile.nickname && (
              <p className="mt-0.5 truncate text-xs text-[var(--facet-text-muted)]">
                "{profile.nickname}"
              </p>
            )}
            {metadataParts.length > 0 && (
              <p className="mt-1.5 truncate text-[11px] text-[var(--facet-text-muted)]">
                {metadataParts.join(' · ')}
              </p>
            )}
          </div>
        </div>

        <div className="flex-1 space-y-2 border-t border-[var(--app-edge)] px-4 py-3">
          {ATTRIBUTES.map((attr) => {
            const val = profile.stats?.[attr.key];
            const scored = hasNumericScore(val);
            const fillPercent = scored ? Math.max(0, Math.min(100, val)) : 0;
            const isPeak = peakScore !== null && scored && val === peakScore;

            return (
              <div
                key={attr.key}
                className="grid grid-cols-[78px_minmax(0,1fr)_30px] items-center gap-2.5"
              >
                <span className="truncate text-[11px] font-medium text-[var(--facet-text-muted)]">
                  {attr.label}
                </span>
                <div className="h-1.5 overflow-hidden rounded-full bg-[var(--facet-surface-elevated)]">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${fillPercent}%`,
                      backgroundColor:
                        fillPercent > 0
                          ? isPeak
                            ? 'var(--app-accent-fg)'
                            : 'var(--app-chart-2)'
                          : 'transparent',
                    }}
                  />
                </div>
                <span
                  className={`font-mono-score text-right text-[11px] ${
                    !scored
                      ? 'text-[var(--facet-text-muted)]'
                      : isPeak
                        ? 'font-semibold text-[var(--app-accent-fg)]'
                        : 'font-semibold text-[var(--facet-text)]'
                  }`}
                >
                  {formatScore(val, 0)}
                </span>
              </div>
            );
          })}
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-[var(--app-edge)] px-4 py-2.5 text-[11px]">
          <div className="flex shrink-0 items-center gap-2.5">
            <span className={`inline-flex items-center gap-1.5 ${status.textClass}`}>
              <span aria-hidden="true" className={`size-1.5 rounded-full ${status.dotClass}`} />
              {status.label}
            </span>
            <span className="font-mono-score text-[var(--facet-text-muted)]">
              {count === 0 ? 'No ratings' : `n=${count}`}
            </span>
          </div>

          {visibleTags.length > 0 && (
            <span className="min-w-0 truncate font-mono-score text-[var(--facet-text-muted)]">
              {visibleTags.map((tag) => `#${tag}`).join(' ')}
            </span>
          )}
        </div>
      </Link>

      {selectable && (
        <button
          type="button"
          onClick={() => onToggleSelect?.(profile.id)}
          aria-pressed={selected}
          aria-label={selected ? `Deselect ${profile.displayName}` : `Select ${profile.displayName}`}
          className={`absolute top-3.5 right-3.5 z-10 flex h-9 w-9 cursor-pointer items-center justify-center rounded-[10px] border transition-colors focus-visible:outline-[var(--app-accent-fg)] ${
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
    </article>
  );
}
