import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Search, Shuffle } from 'lucide-react';

const LED_SEGMENTS = 22;

interface DashboardTelemetryProps {
  displayName?: string;
  totalProfiles: number;
  myRatedCount: number;
  eligibleCount: number;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onSearchSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export function DashboardTelemetry({
  displayName,
  totalProfiles,
  myRatedCount,
  eligibleCount,
  searchQuery,
  onSearchQueryChange,
  onSearchSubmit,
}: DashboardTelemetryProps) {
  const progress = eligibleCount > 0 ? Math.min(1, Math.max(0, myRatedCount / eligibleCount)) : 0;
  const litSegments = Math.min(LED_SEGMENTS, Math.max(0, Math.round(progress * LED_SEGMENTS)));
  const remainingCount = Math.max(0, eligibleCount - myRatedCount);
  const progressPct = Math.round(progress * 100);

  return (
    <section aria-label="Studio telemetry" className="space-y-4">
      <div className="flex flex-col gap-5 border-b border-[var(--app-edge)] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="font-mono-score text-[11px] tracking-[0.14em] text-[var(--facet-text-muted)] uppercase">
            FACET // DASHBOARD
          </p>
          <h1 className="font-display mt-1.5 text-2xl leading-[1.12] font-bold tracking-[-0.03em] sm:text-[32px]">
            {displayName ? `Welcome back, ${displayName}` : 'Welcome back'}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-[var(--facet-text-muted)]">
            <span>
              <span className="font-mono-score font-semibold text-[var(--facet-text)]">{totalProfiles}</span>{' '}
              {totalProfiles === 1 ? 'profile' : 'profiles'} in roster
            </span>
            <span aria-hidden="true" className="text-[var(--app-edge-strong)]">/</span>
            <span className="font-mono-score text-xs">
              {remainingCount === 0 ? 'all eligible rated' : `${remainingCount} left to rate`}
            </span>
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-5 lg:shrink-0">
          <div className="min-w-0 sm:w-[236px]">
            <div className="flex items-baseline justify-between gap-3">
              <div className="font-mono-score text-[26px] leading-none font-bold tracking-tight">
                <span className="text-[var(--app-accent-fg)]">{myRatedCount}</span>
                <span className="mx-1 text-[var(--facet-text-muted)]">/</span>
                <span className="text-[var(--facet-text)]">{eligibleCount}</span>
              </div>
              <span className="font-mono-score text-[10px] font-semibold tracking-[0.2em] text-[var(--facet-text-muted)] uppercase">
                RATED · {progressPct}%
              </span>
            </div>

            <div
              role="progressbar"
              aria-label="Rating progress"
              aria-valuenow={myRatedCount}
              aria-valuemin={0}
              aria-valuemax={eligibleCount}
              aria-valuetext={`${myRatedCount} of ${eligibleCount} eligible profiles rated`}
              className="mt-2.5 grid h-4 w-full gap-[3px]"
              style={{ gridTemplateColumns: `repeat(${LED_SEGMENTS}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: LED_SEGMENTS }, (_, index) => (
                <span
                  key={index}
                  aria-hidden="true"
                  className={`h-full rounded-[2px] ${
                    index < litSegments ? 'bg-[var(--app-accent-fg)]' : 'bg-[var(--app-edge-strong)]'
                  }`}
                />
              ))}
            </div>
          </div>

          <Link
            to="/random"
            className="app-btn-secondary inline-flex min-h-10 shrink-0 items-center justify-center gap-2 px-3.5 text-sm"
          >
            <Shuffle aria-hidden="true" className="size-4 text-[var(--app-secondary-fg)]" />
            Draw Random
          </Link>
        </div>
      </div>

      <form onSubmit={onSearchSubmit} className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[var(--facet-text-muted)]"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => onSearchQueryChange(event.target.value)}
            placeholder="Search roster by name, nickname, tag, or note..."
            aria-label="Search roster"
            className="app-input h-11 w-full bg-[var(--facet-surface)] pr-4 pl-10 text-sm placeholder:text-[var(--facet-text-muted)]"
          />
        </div>
        <button type="submit" className="app-btn-secondary h-11 shrink-0 px-4 text-sm">
          Search
        </button>
      </form>
    </section>
  );
}
