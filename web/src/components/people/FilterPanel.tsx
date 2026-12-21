import { ATTRIBUTES } from '../../lib/attributes';
import { GENDERS } from '../../lib/genders';
import type { Category } from '../../types/facet';

interface FilterPanelProps {
  categories: readonly Category[];
  categoryId: string;
  onCategoryChange: (next: string) => void;
  gender: string;
  onGenderChange: (next: string) => void;
  rated: string;
  onRatedChange: (next: string) => void;
  scoreAttr: string;
  onScoreAttrChange: (next: string) => void;
  scoreMin: string;
  onScoreMinChange: (next: string) => void;
  scoreMax: string;
  onScoreMaxChange: (next: string) => void;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
}

export function FilterPanel({
  categories,
  categoryId,
  onCategoryChange,
  gender,
  onGenderChange,
  rated,
  onRatedChange,
  scoreAttr,
  onScoreAttrChange,
  scoreMin,
  onScoreMinChange,
  scoreMax,
  onScoreMaxChange,
  hasActiveFilters,
  onClearFilters,
}: FilterPanelProps) {
  return (
    <section
      id="people-filter-panel"
      aria-label="Roster filters"
      className="app-panel-subtle p-4"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div className="space-y-1.5">
          <label
            htmlFor="people-filter-category"
            className="block text-[11px] font-medium text-[var(--facet-text-muted)]"
          >
            Category
          </label>
          <select
            id="people-filter-category"
            value={categoryId}
            onChange={(e) => onCategoryChange(e.target.value)}
            className="app-input h-10 w-full px-3 text-xs"
          >
            <option value="">All categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="people-filter-gender"
            className="block text-[11px] font-medium text-[var(--facet-text-muted)]"
          >
            Gender
          </label>
          <select
            id="people-filter-gender"
            value={gender}
            onChange={(e) => onGenderChange(e.target.value)}
            className="app-input h-10 w-full px-3 text-xs"
          >
            <option value="">All genders</option>
            {GENDERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="people-filter-rated"
            className="block text-[11px] font-medium text-[var(--facet-text-muted)]"
          >
            Rating status
          </label>
          <select
            id="people-filter-rated"
            value={rated}
            onChange={(e) => onRatedChange(e.target.value)}
            className="app-input h-10 w-full px-3 text-xs"
          >
            <option value="all">All</option>
            <option value="unrated">Unrated by me</option>
            <option value="rated">Rated by me</option>
            <option value="group_rated">Has group ratings</option>
            <option value="group_unrated">No ratings yet</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="people-filter-score-attr"
            className="block text-[11px] font-medium text-[var(--facet-text-muted)]"
          >
            Attribute score
          </label>
          <select
            id="people-filter-score-attr"
            value={scoreAttr}
            onChange={(e) => onScoreAttrChange(e.target.value)}
            className="app-input h-10 w-full px-3 text-xs"
          >
            <option value="">Any attribute</option>
            {ATTRIBUTES.map((attr) => (
              <option key={attr.key} value={attr.key}>
                {attr.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="people-filter-score-min"
            className="block text-[11px] font-medium text-[var(--facet-text-muted)]"
          >
            Min (0–100)
          </label>
          <input
            id="people-filter-score-min"
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            disabled={!scoreAttr}
            placeholder="0"
            value={scoreMin}
            onChange={(e) => onScoreMinChange(e.target.value)}
            className="app-input font-mono-score h-10 w-full px-3 text-xs disabled:cursor-not-allowed disabled:opacity-45"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="people-filter-score-max"
            className="block text-[11px] font-medium text-[var(--facet-text-muted)]"
          >
            Max (0–100)
          </label>
          <input
            id="people-filter-score-max"
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            disabled={!scoreAttr}
            placeholder="100"
            value={scoreMax}
            onChange={(e) => onScoreMaxChange(e.target.value)}
            className="app-input font-mono-score h-10 w-full px-3 text-xs disabled:cursor-not-allowed disabled:opacity-45"
          />
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-[var(--app-edge)] pt-3">
        <p className="text-[11px] text-[var(--facet-text-muted)]">
          Score range filters use group averages across rated profiles.
        </p>
        <button
          type="button"
          onClick={onClearFilters}
          disabled={!hasActiveFilters}
          className="app-btn-secondary h-8 shrink-0 px-3 text-xs"
        >
          Clear filters
        </button>
      </div>
    </section>
  );
}
