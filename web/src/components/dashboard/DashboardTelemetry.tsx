import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { PackageOpen, Search, Shuffle } from 'lucide-react';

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
  const progressPct = Math.round(progress * 100);
  const remaining = Math.max(0, eligibleCount - myRatedCount);

  return (
    <section aria-label="Dashboard overview">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-2xl leading-[1.12] font-bold tracking-[-0.03em] sm:text-[30px]">
            {displayName ? `Welcome back, ${displayName}` : 'Welcome back'}
          </h1>
          <p className="mt-1.5 text-sm text-[var(--facet-text-muted)]">
            {remaining > 0 ? (
              <>
                <span className="font-mono-score font-medium text-[var(--facet-text)]">{remaining}</span>{' '}
                eligible left to rate
              </>
            ) : (
              <>
                All{' '}
                <span className="font-mono-score font-medium text-[var(--facet-text)]">{eligibleCount}</span>{' '}
                eligible profiles rated
              </>
            )}
            <span aria-hidden="true" className="mx-2 text-[var(--app-edge-strong)]">·</span>
            <span className="font-mono-score font-medium text-[var(--facet-text)]">{totalProfiles}</span> in roster
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-5 lg:shrink-0">
          <div className="min-w-0 sm:w-[228px]">
            <div className="flex items-baseline justify-between gap-3">
              <div className="font-mono-score text-[22px] leading-none font-bold tracking-tight">
                <span className="text-[var(--app-accent-fg)]">{myRatedCount}</span>
                <span className="mx-0.5 text-[var(--facet-text-muted)]">/</span>
                <span className="text-[var(--facet-text)]">{eligibleCount}</span>
              </div>
              <span className="font-mono-score text-[11px] font-medium text-[var(--facet-text-muted)]">
                {progressPct}%
              </span>
            </div>

            <div
              role="progressbar"
              aria-label="Rating progress"
              aria-valuenow={myRatedCount}
              aria-valuemin={0}
              aria-valuemax={eligibleCount}
              aria-valuetext={`${myRatedCount} of ${eligibleCount} eligible profiles rated`}
              className="mt-2 grid h-3 w-full gap-[3px]"
              style={{ gridTemplateColumns: `repeat(${LED_SEGMENTS}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: LED_SEGMENTS }, (_, index) => (
                <span
                  key={index}
                  aria-hidden="true"
                  className={`h-full rounded-[2px] ${
                    index < litSegments ? 'bg-[var(--app-accent-fg)]' : 'bg-[var(--app-edge)]'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/random"
              className="app-btn-secondary inline-flex min-h-10 shrink-0 items-center justify-center gap-2 border-[var(--app-edge-strong)] px-3.5 text-sm transition-colors hover:border-[var(--app-accent-fg)]"
            >
              <Shuffle aria-hidden="true" className="size-4 text-[var(--app-secondary-fg)]" />
              Draw Random
            </Link>
            <Link
              to="/gacha"
              className="app-btn-secondary inline-flex min-h-10 shrink-0 items-center justify-center gap-2 border-amber-400/35 px-3.5 text-sm transition-colors hover:border-amber-300"
            >
              <PackageOpen aria-hidden="true" className="size-4 text-amber-300" />
              Gacha Packs
            </Link>
          </div>
        </div>
      </div>

      <form onSubmit={onSearchSubmit} className="mt-5">
        <div className="relative">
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
            className="app-input h-11 w-full bg-[var(--facet-surface)] pr-24 pl-10 text-sm placeholder:text-[var(--facet-text-muted)]"
          />
          <button
            type="submit"
            className="app-btn-secondary absolute inset-y-1.5 right-1.5 inline-flex items-center px-3 text-xs"
          >
            Search
          </button>
        </div>
      </form>
    </section>
  );
}
