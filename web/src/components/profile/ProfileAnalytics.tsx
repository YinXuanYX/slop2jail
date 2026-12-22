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
      <section className="tray flex flex-col items-center px-6 py-14 text-center">
        <EyeOff aria-hidden="true" className="mb-4 size-9 text-[var(--app-secondary-fg)]" />
        <h2 className="font-display text-2xl font-extrabold tracking-[-0.03em]">
          Group Results Hidden in Blind Mode
        </h2>
        <p className="mt-1.5 max-w-lg text-base leading-relaxed text-[var(--facet-text-muted)]">
          Save your rating above or exit Blind Mode to reveal group attribute means, score distributions, history,
          reviews, and discussion.
        </p>
        <button
          type="button"
          onClick={onExitBlindMode}
          className="app-btn-secondary mt-6 min-h-11 px-5 text-[15px]"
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

  const peakKey = extremes?.highest?.key;

  return (
    <section className="paper sheet grid grid-cols-1 gap-x-12 gap-y-8 p-5 sm:p-8 lg:grid-cols-12">
      <div className="lg:col-span-5">
        <div className="rule flex min-h-12 flex-wrap items-center justify-between gap-2 pb-3">
          <h2 className="font-display text-xl font-extrabold tracking-[-0.03em]">Shape</h2>
          <SegmentedControl
            size="sm"
            mode="radio"
            ariaLabel="Radar comparison series"
            value={compareView}
            onChange={setCompareView}
            options={COMPARE_OPTIONS}
          />
        </div>

        <RadarChart
          className="mt-3"
          groupScores={showGroup ? stats : null}
          draftScores={showPersonal ? myRating : null}
        />
        <div className="mt-1 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[15px]">
          {showGroup && (
            <span className="inline-flex items-center gap-2">
              <span className="w-5 border-t-2 border-dashed border-[var(--app-chart-2)]" />
              Group mean
            </span>
          )}
          {showPersonal && (
            <span className="inline-flex items-center gap-2">
              <span className="size-3 rounded-full bg-[var(--app-accent-fg)]" />
              Your rating
            </span>
          )}
          {compareView === 'personal' && !myRating && <span>You have not rated this profile yet.</span>}
        </div>
      </div>

      <div className="lg:col-span-7">
        <div className="rule flex min-h-12 flex-wrap items-center justify-between gap-2 pb-3">
          <h2 className="font-display text-xl font-extrabold tracking-[-0.03em]">How the group scored</h2>
          <div className="flex items-center gap-4 text-sm text-[var(--facet-text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-[2px] bg-[var(--app-chart-2)]" /> one rating
            </span>
            {myRating && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3.5 w-1 bg-[var(--app-accent-fg)]" /> you
              </span>
            )}
          </div>
        </div>

        <div className="divide-y divide-[var(--app-edge)]">
          {ATTRIBUTES.map((attr) => {
            const gVal = hasGroupStats && stats ? stats[attr.key] : null;
            const pVal = myRating ? myRating[attr.key] : null;
            const hasGroup = gVal !== null && gVal !== undefined;
            const delta = hasGroup && pVal !== null ? pVal - gVal : null;

            return (
              <div
                key={attr.key}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-5 gap-y-2 py-4 sm:grid-cols-[150px_minmax(0,1fr)_92px]"
              >
                <div className="self-center">
                  <h3 className="text-[17px] font-bold">{attr.label}</h3>
                  <p className="text-sm leading-snug text-[var(--facet-text-muted)]">
                    {delta === null
                      ? getAttributeDescription(attr.key, normalityDescription)
                      : Math.abs(delta) < 0.05
                        ? `You agree at ${pVal}`
                        : `You gave ${pVal}, ${Math.abs(delta).toFixed(1)} ${delta > 0 ? 'above' : 'below'}`}
                  </p>
                </div>

                <DotPlot
                  label={attr.label}
                  buckets={hasGroupStats ? (distributions?.[attr.key] ?? []) : []}
                  mean={hasGroup ? gVal : null}
                  mine={pVal}
                />

                <div className="font-mono-score col-start-2 row-start-1 text-right text-[44px] leading-none font-extrabold tracking-[-0.02em] sm:col-start-3">
                  <span className={peakKey === attr.key ? 'marker' : undefined}>
                    {hasGroup ? gVal.toFixed(1) : '—'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const DOT = 9;
const PLOT_HEIGHT = 46;

/** Every rating is one square on a 0-100 scale, stacked in bands of ten. */
function DotPlot({
  label,
  buckets,
  mean,
  mine,
}: {
  label: string;
  buckets: number[];
  mean: number | null;
  mine: number | null;
}) {
  const tallest = Math.max(1, ...buckets);
  const step = Math.min(DOT + 2, PLOT_HEIGHT / tallest);

  return (
    <div className="col-span-2 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1">
      <div
        role="img"
        aria-label={`${label} score distribution: ${
          buckets
            .map((count, index) => (count > 0 ? `${count} between ${index * 10} and ${index === 9 ? 100 : index * 10 + 9}` : ''))
            .filter(Boolean)
            .join(', ') || 'no ratings yet'
        }`}
        className="scale !h-[52px]"
        style={{ backgroundSize: 'calc((100% - 1px) / 10) 7px', backgroundRepeat: 'repeat-x', backgroundPosition: '0 100%' }}
      >
        {buckets.map((count, index) => (
          <div
            key={index}
            title={`${index * 10}–${index === 9 ? 100 : index * 10 + 9}: ${count} ${count === 1 ? 'rating' : 'ratings'}`}
            className="absolute inset-y-0"
            style={{ left: `${index * 10}%`, width: '10%' }}
          >
            {Array.from({ length: count }, (_, dot) => (
              <span
                key={dot}
                className="absolute left-1/2 -translate-x-1/2 rounded-[2px] bg-[var(--app-chart-2)]"
                style={{ width: DOT * 1.7, height: Math.max(2, step - 2), bottom: 2 + dot * step }}
              />
            ))}
          </div>
        ))}
        {mine !== null && (
          <span
            title={`Your score: ${mine}`}
            className="absolute bottom-0 h-full w-1 -translate-x-1/2 bg-[var(--app-accent-fg)]"
            style={{ left: `${mine}%` }}
          />
        )}
        {mean !== null && (
          <span
            title={`Group mean: ${mean.toFixed(1)}`}
            className="absolute -bottom-[9px] -translate-x-1/2 border-x-[6px] border-b-[8px] border-x-transparent border-b-[var(--facet-text)]"
            style={{ left: `${mean}%` }}
          />
        )}
      </div>
      <div aria-hidden="true" className="mt-2.5 flex justify-between text-xs text-[var(--facet-text-muted)]">
        <span>0</span>
        <span>100</span>
      </div>
    </div>
  );
}
