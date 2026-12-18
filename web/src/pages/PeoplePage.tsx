import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  Swords,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { ATTRIBUTES } from '../lib/attributes';
import { GENDERS } from '../lib/genders';
import { useApp } from '../context/AppContext';
import { ProfileCard } from '../components/ProfileCard';
import type { ProfileSummary } from '../types/facet';

const STORAGE_KEY = 'facet_people_state';

interface StoredPeopleState {
  q: string;
  categoryId: string;
  gender: string;
  rated: string;
  scoreAttr: string;
  minScore: string;
  maxScore: string;
  sort: string;
  dir: string;
  view: 'grid' | 'list';
  page: number;
  scrollY: number;
}

export function PeoplePage() {
  const { categories, setQuickAddOpen, subscribeLive } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const restoreState = (): Partial<StoredPeopleState> => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return {};
  };

  const saved = useRef<Partial<StoredPeopleState>>(restoreState());

  const [q, setQ] = useState(() => searchParams.get('q') ?? saved.current.q ?? '');
  const [categoryId, setCategoryId] = useState(() => searchParams.get('categoryId') ?? saved.current.categoryId ?? '');
  const [gender, setGender] = useState(() => searchParams.get('gender') ?? saved.current.gender ?? '');
  const [rated, setRated] = useState(() => searchParams.get('rated') ?? saved.current.rated ?? 'all');
  const [scoreAttr, setScoreAttr] = useState(() => saved.current.scoreAttr ?? '');
  const [minScore, setMinScore] = useState(() => saved.current.minScore ?? '');
  const [maxScore, setMaxScore] = useState(() => saved.current.maxScore ?? '');
  const [sort, setSort] = useState(() => saved.current.sort ?? 'newest');
  const [dir, setDir] = useState(() => saved.current.dir ?? 'desc');
  const [view, setView] = useState<'grid' | 'list'>(() => saved.current.view ?? 'grid');
  const [page, setPage] = useState(() => saved.current.page ?? 1);
  const [showFilters, setShowFilters] = useState(false);

  const [profiles, setProfiles] = useState<ProfileSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const restoredScrollRef = useRef(false);

  const persistState = useCallback(
    (scrollY?: number) => {
      try {
        const next: StoredPeopleState = {
          q,
          categoryId,
          gender,
          rated,
          scoreAttr,
          minScore,
          maxScore,
          sort,
          dir,
          view,
          page,
          scrollY: scrollY ?? window.scrollY,
        };
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    },
    [q, categoryId, gender, rated, scoreAttr, minScore, maxScore, sort, dir, view, page],
  );

  const loadProfiles = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('pageSize', '24');
      if (q.trim()) params.set('q', q.trim());
      if (categoryId) params.set('categoryId', categoryId);
      if (gender) params.set('gender', gender);
      if (rated && rated !== 'all') params.set('rated', rated);
      if (scoreAttr) {
        params.set('scoreAttr', scoreAttr);
        if (minScore !== '') params.set('minScore', minScore);
        if (maxScore !== '') params.set('maxScore', maxScore);
      }
      params.set('sort', sort);
      params.set('dir', dir);

      const res = await apiFetch<{
        profiles: ProfileSummary[];
        total: number;
        totalPages: number;
      }>(`/api/profiles?${params.toString()}`);

      setProfiles(res.profiles || []);
      setTotal(res.total || 0);
      setTotalPages(res.totalPages || 1);
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Could not load people.');
    } finally {
      setLoading(false);
    }
  }, [page, q, categoryId, gender, rated, scoreAttr, minScore, maxScore, sort, dir]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadProfiles();
      persistState();
    }, 150);
    return () => window.clearTimeout(t);
  }, [loadProfiles, persistState]);

  useEffect(() => {
    return subscribeLive((ev) => {
      if (['profile_created', 'profile_updated', 'profile_deleted', 'profile_merged', 'rating_updated', 'rating_deleted'].includes(ev.type)) {
        void loadProfiles();
      }
    });
  }, [subscribeLive, loadProfiles]);

  // Restore scroll position once data loads when returning from a profile!
  useEffect(() => {
    if (!loading && !restoredScrollRef.current && saved.current.scrollY) {
      restoredScrollRef.current = true;
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: saved.current.scrollY || 0, behavior: 'auto' });
      });
    }
  }, [loading]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 4 ? [...prev, id] : prev,
    );
  };

  const resetFilters = () => {
    setQ('');
    setCategoryId('');
    setGender('');
    setRated('all');
    setScoreAttr('');
    setMinScore('');
    setMaxScore('');
    setSort('newest');
    setDir('desc');
    setPage(1);
    setSearchParams({});
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">People</h1>
          <p className="text-xs sm:text-sm text-[var(--facet-text-muted)]">
            <span className="font-mono-score text-[var(--facet-text)] font-semibold">{total}</span> matching{' '}
            {total === 1 ? 'profile' : 'profiles'} · Select 2–4 cards to compare in Versus.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-[var(--facet-border)] bg-[var(--facet-surface)] p-1">
            <button
              type="button"
              onClick={() => setView('grid')}
              aria-label="Grid view"
              aria-pressed={view === 'grid'}
              className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                view === 'grid' ? 'bg-[var(--facet-accent)] text-[var(--facet-accent-ink)]' : 'text-[var(--facet-text-muted)]'
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setView('list')}
              aria-label="List view"
              aria-pressed={view === 'list'}
              className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                view === 'list' ? 'bg-[var(--facet-accent)] text-[var(--facet-accent-ink)]' : 'text-[var(--facet-text-muted)]'
              }`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setQuickAddOpen(true)}
            className="facet-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm min-h-[44px]"
          >
            <Plus className="h-4 w-4" />
            Add Person
          </button>
        </div>
      </div>

      {/* Search & Controls Bar */}
      <div className="facet-glass rounded-2xl p-3.5 space-y-3">
        <div className="flex flex-col md:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--facet-text-muted)]" />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Filter by name, nickname, tag, or description..."
              aria-label="Search people"
              className="h-11 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)]/80 pl-10 pr-4 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Sort profiles"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              className="h-11 rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)]/80 px-3 text-xs sm:text-sm"
            >
              <option value="newest">Sort: Newest</option>
              <option value="name">Sort: Name</option>
              <option value="rating_count">Sort: Most Rated</option>
              {ATTRIBUTES.map((a) => (
                <option key={a.key} value={a.key}>
                  Sort: {a.label} Mean
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
              className="facet-btn-secondary h-11 rounded-xl px-3 text-xs font-mono-score"
              title="Toggle sort direction"
            >
              {dir.toUpperCase()}
            </button>

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              className={`inline-flex items-center gap-1.5 h-11 rounded-xl px-3.5 text-xs font-semibold border ${
                showFilters || categoryId || gender || rated !== 'all' || scoreAttr
                  ? 'border-[var(--facet-accent)] bg-[var(--facet-accent)]/12 text-[var(--facet-accent)]'
                  : 'facet-btn-secondary'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
              Filters
            </button>
          </div>
        </div>

        {showFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 pt-3 border-t border-[var(--facet-border)]">
            <div className="space-y-1">
              <label className="block text-[11px] text-[var(--facet-text-muted)]">Category</label>
              <select
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  setPage(1);
                }}
                className="h-10 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-surface)] px-3 text-xs"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="people-gender" className="block text-[11px] text-[var(--facet-text-muted)]">Gender</label>
              <select
                id="people-gender"
                value={gender}
                onChange={(e) => {
                  setGender(e.target.value);
                  setPage(1);
                }}
                className="h-10 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-surface)] px-3 text-xs"
              >
                <option value="">All Genders</option>
                {GENDERS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] text-[var(--facet-text-muted)]">Rating Status</label>
              <select
                value={rated}
                onChange={(e) => {
                  setRated(e.target.value);
                  setPage(1);
                }}
                className="h-10 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-surface)] px-3 text-xs"
              >
                <option value="all">All Profiles</option>
                <option value="unrated">Unrated by Me</option>
                <option value="rated">Rated by Me</option>
                <option value="group_rated">Has Group Ratings</option>
                <option value="group_unrated">No Ratings Yet</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] text-[var(--facet-text-muted)]">Score Filter Attribute</label>
              <select
                value={scoreAttr}
                onChange={(e) => {
                  setScoreAttr(e.target.value);
                  setPage(1);
                }}
                className="h-10 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-surface)] px-3 text-xs"
              >
                <option value="">None</option>
                {ATTRIBUTES.map((a) => (
                  <option key={a.key} value={a.key}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1 sm:col-span-2">
              <label className="block text-[11px] text-[var(--facet-text-muted)]">Score Range (0–100)</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={!scoreAttr}
                  placeholder="Min"
                  value={minScore}
                  onChange={(e) => {
                    setMinScore(e.target.value);
                    setPage(1);
                  }}
                  className="h-10 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-surface)] px-2.5 text-xs font-mono-score disabled:opacity-40"
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={!scoreAttr}
                  placeholder="Max"
                  value={maxScore}
                  onChange={(e) => {
                    setMaxScore(e.target.value);
                    setPage(1);
                  }}
                  className="h-10 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-surface)] px-2.5 text-xs font-mono-score disabled:opacity-40"
                />
                <button
                  type="button"
                  onClick={resetFilters}
                  title="Reset all filters"
                  className="h-10 px-2.5 rounded-xl border border-[var(--facet-border)] text-xs text-[var(--facet-text-muted)] hover:text-[var(--facet-text)]"
                >
                  Reset
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Multi-select Comparison Floating Bar */}
      {selectedIds.length > 0 && (
        <div className="sticky top-16 lg:top-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--facet-surface-elevated)] border border-[var(--facet-accent)]/50 px-4 py-3 shadow-xl">
          <span className="text-xs sm:text-sm font-medium">
            <span className="font-mono-score font-bold text-[var(--facet-accent)]">{selectedIds.length}</span> selected
            for Versus comparison (2–4 profiles)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs text-[var(--facet-text-muted)] hover:text-[var(--facet-text)]"
            >
              <X className="h-3.5 w-3.5" /> Clear
            </button>
            <button
              type="button"
              disabled={selectedIds.length < 2}
              onClick={() => navigate(`/versus?ids=${encodeURIComponent(selectedIds.join(','))}`)}
              className="facet-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs disabled:opacity-40"
            >
              <Swords className="h-4 w-4" />
              Compare in Versus
            </button>
          </div>
        </div>
      )}

      {/* Results Grid / List */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 animate-pulse">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-60 rounded-2xl bg-[var(--facet-surface)]" />
          ))}
        </div>
      ) : error ? (
        <div className="facet-glass rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm text-red-300">{error}</p>
          <button type="button" onClick={() => void loadProfiles()} className="facet-btn-primary rounded-xl px-4 py-2 text-sm">
            Retry
          </button>
        </div>
      ) : profiles.length === 0 ? (
        <div className="facet-glass rounded-3xl p-10 text-center space-y-3">
          <h2 className="font-display text-lg font-bold">No matching profiles</h2>
          <p className="text-sm text-[var(--facet-text-muted)]">
            Try adjusting your search or filters, or quick-add a new person right now.
          </p>
          <div className="flex items-center justify-center gap-2.5 pt-2">
            <button type="button" onClick={resetFilters} className="facet-btn-secondary rounded-xl px-4 py-2.5 text-sm">
              Clear Filters
            </button>
            <button type="button" onClick={() => setQuickAddOpen(true)} className="facet-btn-primary rounded-xl px-4 py-2.5 text-sm">
              Quick Add Profile
            </button>
          </div>
        </div>
      ) : (
        <div
          className={
            view === 'grid'
              ? 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4'
              : 'space-y-2.5'
          }
        >
          {profiles.map((p, idx) => (
            <ProfileCard
              key={p.id}
              profile={p}
              view={view}
              selectable
              selected={selectedIds.includes(p.id)}
              onToggleSelect={toggleSelect}
              onBeforeNavigate={() => persistState(window.scrollY)}
              index={idx}
            />
          ))}
        </div>
      )}

      {/* Server-side Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => {
              setPage((p) => Math.max(1, p - 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="facet-btn-secondary inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-40 min-h-[42px]"
          >
            <ChevronLeft className="h-4 w-4" /> Prev
          </button>
          <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => {
              setPage((p) => Math.min(totalPages, p + 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="facet-btn-secondary inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-40 min-h-[42px]"
          >
            Next <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
