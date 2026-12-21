import { useState } from 'react';
import { EyeOff } from 'lucide-react';
import { ATTRIBUTES, getAttributeDescription } from '../../lib/attributes';
import { RadarChart } from '../RadarChart';
import { SegmentedControl } from '../ui/SegmentedControl';
import type { MyRating, ProfileDetailResponse, ProfileStats } from '../../types/facet';

interface ProfileAnalyticsProps {
  blindMode: boolean;
  stats: ProfileStats | null;
  myRating: MyRating | null;
  distributions: ProfileDetailResponse['distributions'];
  extremes: ProfileDetailResponse['extremes'];
  normalityDescription?: string;
  onExitBlindMode: () => void;
}

const COMPARE_OPTIONS = [
  { value: 'both', label: 'Both' },
  { value: 'group', label: 'Group' },
  { value: 'personal', label: 'Personal' },
] as const;

type CompareView = (typeof COMPARE_OPTIONS)[number]['value'];

export function ProfileAnalytics({
  blindMode,
  stats,
  myRating,
  distributions,
  extremes,
  normalityDescription,
  onExitBlindMode,
}: ProfileAnalyticsProps) {
  const [compareView, setCompareView] = useState<CompareView>('both');

  if (blindMode) {
    return (
      <section className="app-panel flex flex-col items-center px-6 py-10 text-center">
        <div className="mb-3 grid size-11 place-items-center rounded-xl border border-[var(--app-edge)] bg-[var(--app-status-info-bg)] text-[var(--app-secondary-fg)]">
          <EyeOff aria-hidden="true" className="size-5" />
        </div>
        <h2 className="font-display text-lg font-bold tracking-[-0.015em]">
          Group Results Hidden in Blind Mode
        </h2>
        <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[var(--facet-text-muted)]">
          Save your rating above or exit Blind Mode to reveal group attribute means, score distributions, history,
          reviews, and discussion.
        </p>
        <button
          type="button"
          onClick={onExitBlindMode}
          className="app-btn-secondary mt-5 min-h-10 px-4 text-sm"
        >
          Exit Blind Mode &amp; Reveal
        </button>
      </section>
    );
  }

  const ratingCount = stats?.ratingCount ?? 0;
  const hasGroupStats = Boolean(stats && ratingCount > 0);
  const showGroup = compareView !== 'personal' && hasGroupStats;
  const showPersonal = compareView !== 'group' && Boolean(myRating);

  return (
    <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="app-panel flex flex-col justify-between lg:col-span-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--app-edge)] px-5 py-3.5">
          <h2 className="font-display text-base font-bold">Attribute Radar</h2>
          <SegmentedControl
            size="sm"
            mode="radio"
            ariaLabel="Radar comparison series"
            value={compareView}
            onChange={setCompareView}
            options={COMPARE_OPTIONS}
          />
        </div>

        <div className="facet-grid-bg flex flex-1 flex-col items-center justify-center px-4 py-5">
          <RadarChart
            groupScores={showGroup ? stats : null}
            draftScores={showPersonal ? myRating : null}
          />
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-[var(--facet-text-muted)]">
            {showGroup && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-3.5 border-t-2 border-dashed border-[var(--app-chart-2)]" />
                Group mean
              </span>
            )}
            {showPersonal && (
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-[var(--app-accent-fg)]" />
                Your rating
              </span>
            )}
            {compareView === 'personal' && !myRating && (
              <span>You have not rated this profile yet.</span>
            )}
          </div>
        </div>

        <footer className="border-t border-[var(--app-edge)] px-5 py-3 text-xs text-[var(--facet-text-muted)]">
          Separate arithmetic means across{' '}
          <span className="font-mono-score text-[var(--facet-text)]">
            {ratingCount} active {ratingCount === 1 ? 'rating' : 'ratings'}
          </span>
          . No combined overall score.
        </footer>
      </div>

      <div className="app-panel overflow-hidden lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--app-edge)] px-5 py-3.5">
          <h2 className="font-display text-base font-bold">Five Attributes Breakdown</h2>
          {extremes?.highest && extremes?.lowest && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-mono-score rounded-md border border-[var(--app-edge)] bg-[var(--app-accent-tint)] px-2 py-0.5 font-semibold text-[var(--app-accent-tint-fg)]">
                High: {extremes.highest.label} {extremes.highest.value.toFixed(1)}
              </span>
              <span className="font-mono-score rounded-md border border-[var(--app-edge)] bg-[var(--facet-surface-elevated)] px-2 py-0.5 font-semibold text-[var(--app-secondary-fg)]">
                Low: {extremes.lowest.label} {extremes.lowest.value.toFixed(1)}
              </span>
            </div>
          )}
        </div>

        <div className="divide-y divide-[var(--app-edge)]">
          {ATTRIBUTES.map((attr) => {
            const gVal = hasGroupStats && stats ? stats[attr.key] : null;
            const pVal = myRating ? myRating[attr.key] : null;
            const hasGroup = gVal !== null && gVal !== undefined;
            const barWidth = hasGroup ? Math.max(0, Math.min(100, gVal)) : 0;
            const delta = hasGroup && pVal !== null ? pVal - gVal : null;
            const buckets = distributions?.[attr.key] || [];
            const maxBucket = Math.max(1, ...buckets);

            return (
              <div key={attr.key} className="space-y-2 px-5 py-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <div className="min-w-0 flex-1">
                    <span className="font-display text-sm font-semibold">{attr.label}</span>
                    <span className="ml-2 hidden text-xs text-[var(--facet-text-muted)] sm:inline">
                      {getAttributeDescription(attr.key, normalityDescription)}
                    </span>
                  </div>

                  <div className="font-mono-score flex shrink-0 items-baseline gap-2.5 text-xs">
                    {pVal !== null && (
                      <span className="font-semibold text-[var(--app-accent-fg)]">
                        You {pVal}
                        {delta !== null && (
                          <span className="ml-1 text-[11px] font-normal text-[var(--facet-text-muted)]">
                            ({delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)})
                          </span>
                        )}
                      </span>
                    )}
                    <span className="font-semibold text-[var(--app-chart-2)]">
                      {hasGroup ? gVal.toFixed(1) : 'Unrated'}
                    </span>
                  </div>
                </div>

                <div className="relative h-2 w-full overflow-hidden rounded-full bg-[var(--facet-surface-elevated)]">
                  {hasGroup && (
                    <div
                      className="absolute inset-y-0 left-0 rounded-full transition-all duration-300"
                      style={{
                        width: `${barWidth}%`,
                        backgroundColor: barWidth > 0 ? 'var(--app-chart-2)' : 'transparent',
                      }}
                    />
                  )}
                  {pVal !== null && (
                    <div
                      className="absolute inset-y-0 w-1.5 rounded-full bg-[var(--app-accent-fg)]"
                      style={{ left: `clamp(0%, calc(${pVal}% - 3px), calc(100% - 6px))` }}
                      title={`Your score: ${pVal}`}
                    />
                  )}
                </div>

                {hasGroupStats && buckets.length > 0 && (
                  <div
                    className="flex h-4 items-end gap-1 pt-0.5"
                    aria-label={`${attr.label} score distribution`}
                  >
                    {buckets.map((count, bucketIdx) => {
                      const rangeLabel = `${bucketIdx * 10}–${bucketIdx === 9 ? 100 : bucketIdx * 10 + 9}`;
                      return (
                        <div
                          key={bucketIdx}
                          title={`${rangeLabel}: ${count} ${count === 1 ? 'rating' : 'ratings'}`}
                          className="flex-1 rounded-t-[2px]"
                          style={{
                            height: count > 0 ? `${Math.max(24, (count / maxBucket) * 100)}%` : '2px',
                            backgroundColor:
                              count > 0 ? 'var(--app-chart-2)' : 'var(--app-edge)',
                            opacity: count > 0 ? 0.72 : 0.6,
                          }}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
