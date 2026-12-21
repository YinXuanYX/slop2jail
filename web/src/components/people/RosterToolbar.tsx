import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { ATTRIBUTES } from '../../lib/attributes';

export interface ActiveFilterChip {
  key: string;
  label: string;
  onRemove: () => void;
}

interface RosterToolbarProps {
  q: string;
  onSearchChange: (next: string) => void;
  sort: string;
  onSortChange: (next: string) => void;
  dir: 'asc' | 'desc';
  onToggleDir: () => void;
  showFilters: boolean;
  onToggleFilters: () => void;
  activeFilterCount: number;
  activeChips: readonly ActiveFilterChip[];
  onResetAll: () => void;
}

export function RosterToolbar({
  q,
  onSearchChange,
  sort,
  onSortChange,
  dir,
  onToggleDir,
  showFilters,
  onToggleFilters,
  activeFilterCount,
  activeChips,
  onResetAll,
}: RosterToolbarProps) {
  const filtersHighlighted = showFilters || activeFilterCount > 0;

  return (
    <div className="space-y-2.5">
      <div className="app-panel p-2.5 sm:p-3">
        <div className="flex flex-col gap-2 md:flex-row md:items-center">
          <div className="relative min-w-0 flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--facet-text-muted)]"
            />
            <input
              type="text"
              inputMode="search"
              value={q}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search name, nickname, tag, or note..."
              aria-label="Search people"
              className="app-input h-10 w-full pr-9 pl-10 text-sm placeholder:text-[var(--facet-text-muted)]"
            />
            {q.length > 0 && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="app-btn-ghost absolute top-1/2 right-1 grid h-8 w-8 -translate-y-1/2 place-items-center"
              >
                <X aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 md:shrink-0">
            <select
              aria-label="Sort profiles"
              value={sort}
              onChange={(e) => onSortChange(e.target.value)}
              className="app-input h-10 min-w-[140px] flex-1 px-3 text-xs sm:flex-none sm:text-sm"
            >
              <option value="newest">Sort: Newest</option>
              <option value="name">Sort: Name</option>
              <option value="rating_count">Sort: Most Rated</option>
              {ATTRIBUTES.map((attr) => (
                <option key={attr.key} value={attr.key}>
                  Sort: {attr.label} Mean
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onToggleDir}
              aria-label={
                dir === 'desc'
                  ? 'Sort descending, switch to ascending'
                  : 'Sort ascending, switch to descending'
              }
              title={dir === 'desc' ? 'Descending order' : 'Ascending order'}
              className="app-btn-secondary inline-flex h-10 shrink-0 items-center gap-1.5 px-3 font-mono-score text-xs"
            >
              {dir === 'desc' ? (
                <ArrowDownWideNarrow aria-hidden="true" className="h-4 w-4" />
              ) : (
                <ArrowUpNarrowWide aria-hidden="true" className="h-4 w-4" />
              )}
              <span>{dir.toUpperCase()}</span>
            </button>

            <button
              type="button"
              onClick={onToggleFilters}
              aria-expanded={showFilters}
              aria-controls="people-filter-panel"
              className={`inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-[10px] border px-3 text-xs font-semibold transition-colors ${
                filtersHighlighted
                  ? 'border-[var(--app-accent-fg)] bg-[var(--app-accent-tint)] text-[var(--app-accent-tint-fg)]'
                  : 'app-btn-secondary'
              }`}
            >
              <SlidersHorizontal aria-hidden="true" className="h-4 w-4" />
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="font-mono-score inline-flex min-w-5 items-center justify-center rounded-md bg-[var(--facet-accent)] px-1.5 py-0.5 text-[11px] leading-none font-bold text-[var(--app-accent-ink)]">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Active filters">
          {activeChips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex max-w-full items-center gap-1 rounded-lg border border-[var(--app-edge)] bg-[var(--facet-surface)] py-1 pr-1 pl-2.5 text-xs text-[var(--facet-text)]"
            >
              <span className="truncate">{chip.label}</span>
              <button
                type="button"
                onClick={chip.onRemove}
                aria-label={`Remove ${chip.label} filter`}
                className="app-btn-ghost grid h-6 w-6 shrink-0 place-items-center rounded-md"
              >
                <X aria-hidden="true" className="h-3 w-3" />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={onResetAll}
            className="app-btn-ghost h-8 px-2.5 text-xs font-medium"
          >
            Reset all
          </button>
        </div>
      )}
    </div>
  );
}
