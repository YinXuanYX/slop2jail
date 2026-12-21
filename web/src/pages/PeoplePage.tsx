import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { ATTRIBUTES } from '../lib/attributes';
import { genderLabel, type Gender } from '../lib/genders';
import { useApp } from '../context/AppContext';
import { ProfileCard } from '../components/ProfileCard';
import { ComparisonTray, type SelectedPerson } from '../components/people/ComparisonTray';
import { FilterPanel } from '../components/people/FilterPanel';
import { ProfileRow } from '../components/people/ProfileRow';
import { RosterToolbar, type ActiveFilterChip } from '../components/people/RosterToolbar';
import { PageHeader } from '../components/ui/PageHeader';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { StatusBanner } from '../components/ui/StatusBanner';
import type { ProfileSummary } from '../types/facet';

const STORAGE_KEY = 'facet_people_state';
const PAGE_SIZE = 24;
const MAX_COMPARISON = 4;

const URL_FILTER_KEYS = [
  'q',
  'categoryId',
  'gender',
  'rated',
  'scoreAttr',
  'scoreMin',
  'scoreMax',
  'minScore',
  'maxScore',
  'sort',
  'dir',
  'page',
] as const;

const LIVE_EVENT_TYPES = new Set([
  'profile_created',
  'profile_updated',
  'profile_deleted',
  'profile_merged',
  'rating_updated',
  'rating_deleted',
]);

const RATED_LABELS: Record<string, string> = {
  unrated: 'Unrated by me',
  rated: 'Rated by me',
  group_rated: 'Has group ratings',
  group_unrated: 'No ratings yet',
};

const VIEW_OPTIONS = [
  { value: 'grid', label: 'Grid' },
  { value: 'list', label: 'List' },
] as const;

type ViewMode = (typeof VIEW_OPTIONS)[number]['value'];

interface StoredPeopleState {
  q: string;
  categoryId: string;
  gender: string;
  rated: string;
  scoreAttr: string;
  scoreMin: string;
  scoreMax: string;
  minScore?: string;
  maxScore?: string;
  sort: string;
  dir: 'asc' | 'desc';
  view: ViewMode;
  page: number;
  scrollY: number;
}

function readStoredState(): Partial<StoredPeopleState> {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as Partial<StoredPeopleState>;
  } catch {
    return {};
  }
  return {};
}

function hasUrlOverride(params: URLSearchParams): boolean {
  return URL_FILTER_KEYS.some((key) => params.has(key));
}

function parsePageParam(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

function parseDir(raw: string | null | undefined): 'asc' | 'desc' {
  return raw === 'asc' ? 'asc' : 'desc';
}

function resolveInitialState(params: URLSearchParams, saved: Partial<StoredPeopleState>) {
  const view: ViewMode = saved.view === 'list' ? 'list' : 'grid';

  if (hasUrlOverride(params)) {
    return {
      q: params.get('q') ?? '',
      categoryId: params.get('categoryId') ?? '',
      gender: params.get('gender') ?? '',
      rated: params.get('rated') ?? 'all',
      scoreAttr: params.get('scoreAttr') ?? '',
      scoreMin: params.get('scoreMin') ?? params.get('minScore') ?? '',
      scoreMax: params.get('scoreMax') ?? params.get('maxScore') ?? '',
      sort: params.get('sort') ?? saved.sort ?? 'newest',
      dir: parseDir(params.get('dir') ?? saved.dir),
      view,
      page: parsePageParam(params.get('page')),
      initialScrollY: 0,
    };
  }

  return {
    q: saved.q ?? '',
    categoryId: saved.categoryId ?? '',
    gender: saved.gender ?? '',
    rated: saved.rated ?? 'all',
    scoreAttr: saved.scoreAttr ?? '',
    scoreMin: saved.scoreMin ?? saved.minScore ?? '',
    scoreMax: saved.scoreMax ?? saved.maxScore ?? '',
    sort: saved.sort ?? 'newest',
    dir: parseDir(saved.dir),
    view,
    page: typeof saved.page === 'number' && saved.page >= 1 ? saved.page : 1,
    initialScrollY: typeof saved.scrollY === 'number' && saved.scrollY > 0 ? saved.scrollY : 0,
  };
}

export function PeoplePage() {
  const { categories, effectiveMotion, setQuickAddOpen, subscribeLive, toast } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const initialRef = useRef<ReturnType<typeof resolveInitialState> | null>(null);
  if (initialRef.current === null) {
    initialRef.current = resolveInitialState(searchParams, readStoredState());
  }
  const initial = initialRef.current;

  const [q, setQ] = useState(initial.q);
  const [categoryId, setCategoryId] = useState(initial.categoryId);
  const [gender, setGender] = useState(initial.gender);
  const [rated, setRated] = useState(initial.rated);
  const [scoreAttr, setScoreAttr] = useState(initial.scoreAttr);
  const [scoreMin, setScoreMin] = useState(initial.scoreMin);
  const [scoreMax, setScoreMax] = useState(initial.scoreMax);
  const [sort, setSort] = useState(initial.sort);
  const [dir, setDir] = useState<'asc' | 'desc'>(initial.dir);
  const [view, setView] = useState<ViewMode>(initial.view);
  const [page, setPage] = useState(initial.page);
  const [showFilters, setShowFilters] = useState(false);

  const [profiles, setProfiles] = useState<ProfileSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [isFetching, setIsFetching] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPeople, setSelectedPeople] = useState<SelectedPerson[]>([]);
  const [limitNotice, setLimitNotice] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const restoredScrollRef = useRef(initial.initialScrollY === 0);
  const pendingScrollYRef = useRef(initial.initialScrollY);
  const prevTextRef = useRef({ q, scoreMin, scoreMax });
  const lastSearchRef = useRef(location.search);
  const limitTimerRef = useRef<number | null>(null);

  const clearUrlParamsIfPresent = useCallback(() => {
    if (lastSearchRef.current !== '') {
      lastSearchRef.current = '';
      setSearchParams({}, { replace: true });
    }
  }, [setSearchParams]);

  useEffect(() => {
    if (location.search === lastSearchRef.current) return;
    lastSearchRef.current = location.search;
    if (!hasUrlOverride(searchParams)) return;

    const next = resolveInitialState(searchParams, { view, sort, dir });
    setQ(next.q);
    setCategoryId(next.categoryId);
    setGender(next.gender);
    setRated(next.rated);
    setScoreAttr(next.scoreAttr);
    setScoreMin(next.scoreMin);
    setScoreMax(next.scoreMax);
    setSort(next.sort);
    setDir(next.dir);
    setPage(next.page);
    pendingScrollYRef.current = 0;
    restoredScrollRef.current = true;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.search, searchParams, view, sort, dir]);

  const persistState = useCallback(
    (scrollY?: number) => {
      try {
        const next: StoredPeopleState = {
          q,
          categoryId,
          gender,
          rated,
          scoreAttr,
          scoreMin,
          scoreMax,
          sort,
          dir,
          view,
          page,
          scrollY: scrollY ?? window.scrollY,
        };
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        return;
      }
    },
    [q, categoryId, gender, rated, scoreAttr, scoreMin, scoreMax, sort, dir, view, page],
  );

  const loadProfiles = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsFetching(true);

    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('pageSize', String(PAGE_SIZE));
      if (q.trim()) params.set('q', q.trim());
      if (categoryId) params.set('categoryId', categoryId);
      if (gender) params.set('gender', gender);
      if (rated && rated !== 'all') params.set('rated', rated);
      if (scoreAttr) {
        params.set('scoreAttr', scoreAttr);
        if (scoreMin.trim() !== '') params.set('minScore', scoreMin.trim());
        if (scoreMax.trim() !== '') params.set('maxScore', scoreMax.trim());
      }
      params.set('sort', sort);
      params.set('dir', dir);

      const res = await apiFetch<{
        profiles: ProfileSummary[];
        total: number;
        totalPages: number;
      }>(`/api/profiles?${params.toString()}`, { signal: controller.signal });

      if (controller.signal.aborted) return;

      const nextProfiles = res.profiles || [];
      const nextTotalPages = Math.max(1, res.totalPages || 1);
      setProfiles(nextProfiles);
      setTotal(res.total || 0);
      setTotalPages(nextTotalPages);
      setError(null);
      setHasLoaded(true);

      if (page > nextTotalPages) {
        setPage(nextTotalPages);
      }

      if (nextProfiles.length > 0) {
        const byId = new Map(nextProfiles.map((p) => [p.id, p]));
        setSelectedPeople((prev) =>
          prev.map((item) => {
            const fresh = byId.get(item.id);
            if (!fresh) return item;
            return {
              id: fresh.id,
              displayName: fresh.displayName,
              gender: fresh.gender,
              avatarSeed: fresh.avatarSeed,
              avatarUrl: fresh.avatarUrl,
              hasAvatar: fresh.hasAvatar,
            };
          }),
        );
      }
    } catch (e: unknown) {
      if (controller.signal.aborted) return;
      setError(e instanceof Error ? e.message : 'Could not load people.');
      setHasLoaded(true);
    } finally {
      if (!controller.signal.aborted) {
        setIsFetching(false);
      }
    }
  }, [page, q, categoryId, gender, rated, scoreAttr, scoreMin, scoreMax, sort, dir]);

  useEffect(() => {
    persistState();
  }, [persistState]);

  useEffect(() => {
    const textChanged =
      prevTextRef.current.q !== q ||
      prevTextRef.current.scoreMin !== scoreMin ||
      prevTextRef.current.scoreMax !== scoreMax;
    prevTextRef.current = { q, scoreMin, scoreMax };

    if (textChanged) {
      const timer = window.setTimeout(() => {
        void loadProfiles();
      }, 150);
      return () => window.clearTimeout(timer);
    }

    void loadProfiles();
  }, [loadProfiles, q, scoreMin, scoreMax]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (limitTimerRef.current !== null) {
        window.clearTimeout(limitTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    return subscribeLive((ev) => {
      if (ev.type === 'profile_deleted' && ev.profileId) {
        setSelectedPeople((prev) => prev.filter((item) => item.id !== ev.profileId));
      }
      if (LIVE_EVENT_TYPES.has(ev.type)) {
        void loadProfiles();
      }
    });
  }, [subscribeLive, loadProfiles]);

  useEffect(() => {
    if (hasLoaded && !isFetching && !restoredScrollRef.current && pendingScrollYRef.current > 0) {
      restoredScrollRef.current = true;
      const target = pendingScrollYRef.current;
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: target, behavior: 'auto' });
      });
    }
  }, [hasLoaded, isFetching]);

  const selectedIdSet = useMemo(
    () => new Set(selectedPeople.map((person) => person.id)),
    [selectedPeople],
  );

  const triggerLimitFeedback = useCallback(() => {
    toast('You can compare up to 4 people at once. Remove one to swap.', 'info');
    setLimitNotice(true);
    if (limitTimerRef.current !== null) {
      window.clearTimeout(limitTimerRef.current);
    }
    limitTimerRef.current = window.setTimeout(() => {
      setLimitNotice(false);
    }, 3600);
  }, [toast]);

  const toggleSelect = useCallback(
    (id: string) => {
      if (selectedIdSet.has(id)) {
        setSelectedPeople((prev) => prev.filter((item) => item.id !== id));
        setLimitNotice(false);
        return;
      }
      if (selectedPeople.length >= MAX_COMPARISON) {
        triggerLimitFeedback();
        return;
      }
      const match = profiles.find((p) => p.id === id);
      if (!match) return;
      setSelectedPeople((prev) => {
        if (prev.length >= MAX_COMPARISON || prev.some((item) => item.id === id)) return prev;
        return [
          ...prev,
          {
            id: match.id,
            displayName: match.displayName,
            gender: match.gender,
            avatarSeed: match.avatarSeed,
            avatarUrl: match.avatarUrl,
            hasAvatar: match.hasAvatar,
          },
        ];
      });
    },
    [profiles, selectedIdSet, selectedPeople.length, triggerLimitFeedback],
  );

  const removeSelected = useCallback((id: string) => {
    setSelectedPeople((prev) => prev.filter((item) => item.id !== id));
    setLimitNotice(false);
  }, []);

  const clearFilters = useCallback(() => {
    setCategoryId('');
    setGender('');
    setRated('all');
    setScoreAttr('');
    setScoreMin('');
    setScoreMax('');
    setPage(1);
    clearUrlParamsIfPresent();
  }, [clearUrlParamsIfPresent]);

  const resetAll = useCallback(() => {
    setQ('');
    setCategoryId('');
    setGender('');
    setRated('all');
    setScoreAttr('');
    setScoreMin('');
    setScoreMax('');
    setSort('newest');
    setDir('desc');
    setPage(1);
    clearUrlParamsIfPresent();
  }, [clearUrlParamsIfPresent]);

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];

    if (categoryId) {
      const catName = categories.find((c) => c.id === categoryId)?.name ?? 'Category';
      chips.push({
        key: 'category',
        label: `Category: ${catName}`,
        onRemove: () => {
          setCategoryId('');
          setPage(1);
          clearUrlParamsIfPresent();
        },
      });
    }

    if (gender) {
      chips.push({
        key: 'gender',
        label: `Gender: ${genderLabel(gender as Gender)}`,
        onRemove: () => {
          setGender('');
          setPage(1);
          clearUrlParamsIfPresent();
        },
      });
    }

    if (rated && rated !== 'all') {
      chips.push({
        key: 'rated',
        label: `Status: ${RATED_LABELS[rated] ?? rated}`,
        onRemove: () => {
          setRated('all');
          setPage(1);
          clearUrlParamsIfPresent();
        },
      });
    }

    if (scoreAttr) {
      const attrLabel = ATTRIBUTES.find((a) => a.key === scoreAttr)?.label ?? scoreAttr;
      const min = scoreMin.trim();
      const max = scoreMax.trim();
      let rangeLabel = `${attrLabel} score`;
      if (min !== '' && max !== '') rangeLabel = `${attrLabel}: ${min}–${max}`;
      else if (min !== '') rangeLabel = `${attrLabel} >= ${min}`;
      else if (max !== '') rangeLabel = `${attrLabel} <= ${max}`;

      chips.push({
        key: 'score',
        label: rangeLabel,
        onRemove: () => {
          setScoreAttr('');
          setScoreMin('');
          setScoreMax('');
          setPage(1);
          clearUrlParamsIfPresent();
        },
      });
    }

    return chips;
  }, [categories, categoryId, gender, rated, scoreAttr, scoreMin, scoreMax, clearUrlParamsIfPresent]);

  const activeFilterCount = activeChips.length;
  const hasAnyFilterOrSearch = activeFilterCount > 0 || q.trim() !== '';
  const initialColdLoad = isFetching && !hasLoaded;
  const isRefreshing = isFetching && hasLoaded;

  const rangeStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(total, page * PAGE_SIZE);
  const reducedMotion = effectiveMotion === 'reduced';
  const skeletonPulse = reducedMotion ? '' : 'animate-pulse';
  const pageScrollBehavior: ScrollBehavior = reducedMotion ? 'auto' : 'smooth';

  return (
    <div className={`mx-auto w-full max-w-[1120px] space-y-5 ${selectedPeople.length > 0 ? 'pb-28 sm:pb-24' : ''}`}>
      <PageHeader
        title="People"
        description={
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>
              <span className="font-mono-score font-semibold text-[var(--facet-text)]">
                {total}
              </span>{' '}
              {total === 1 ? 'profile' : 'profiles'}
            </span>
            <span aria-hidden="true">·</span>
            <span>Select 2–4 to compare in Versus</span>
            {isRefreshing && (
              <span role="status" className="font-mono-score text-xs text-[var(--app-accent-fg)]">
                Updating…
              </span>
            )}
          </span>
        }
        actions={
          <SegmentedControl
            mode="radio"
            size="sm"
            ariaLabel="Roster view"
            value={view}
            onChange={setView}
            options={VIEW_OPTIONS}
          />
        }
      />

      <div className="space-y-3">
        <RosterToolbar
          q={q}
          onSearchChange={(next) => {
            setQ(next);
            setPage(1);
            clearUrlParamsIfPresent();
          }}
          sort={sort}
          onSortChange={(next) => {
            setSort(next);
            setPage(1);
            clearUrlParamsIfPresent();
          }}
          dir={dir}
          onToggleDir={() => {
            setDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
            clearUrlParamsIfPresent();
          }}
          showFilters={showFilters}
          onToggleFilters={() => setShowFilters((prev) => !prev)}
          activeFilterCount={activeFilterCount}
          activeChips={activeChips}
          onResetAll={resetAll}
        />

        {showFilters && (
          <FilterPanel
            categories={categories}
            categoryId={categoryId}
            onCategoryChange={(next) => {
              setCategoryId(next);
              setPage(1);
              clearUrlParamsIfPresent();
            }}
            gender={gender}
            onGenderChange={(next) => {
              setGender(next);
              setPage(1);
              clearUrlParamsIfPresent();
            }}
            rated={rated}
            onRatedChange={(next) => {
              setRated(next);
              setPage(1);
              clearUrlParamsIfPresent();
            }}
            scoreAttr={scoreAttr}
            onScoreAttrChange={(next) => {
              setScoreAttr(next);
              if (!next) {
                setScoreMin('');
                setScoreMax('');
              }
              setPage(1);
              clearUrlParamsIfPresent();
            }}
            scoreMin={scoreMin}
            onScoreMinChange={(next) => {
              setScoreMin(next);
              setPage(1);
              clearUrlParamsIfPresent();
            }}
            scoreMax={scoreMax}
            onScoreMaxChange={(next) => {
              setScoreMax(next);
              setPage(1);
              clearUrlParamsIfPresent();
            }}
            hasActiveFilters={activeFilterCount > 0}
            onClearFilters={clearFilters}
          />
        )}
      </div>

      {error && (
        <StatusBanner
          tone="danger"
          title="Could not load people"
          action={
            <button
              type="button"
              disabled={isFetching}
              onClick={() => void loadProfiles()}
              className="app-btn-secondary h-9 shrink-0 px-3 text-xs"
            >
              {isFetching ? 'Retrying…' : 'Retry'}
            </button>
          }
        >
          {error}
        </StatusBanner>
      )}

      {initialColdLoad ? (
        view === 'grid' ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className={`app-panel h-[252px] bg-[var(--facet-surface)] ${skeletonPulse}`}
              />
            ))}
          </div>
        ) : (
          <div className="app-panel divide-y divide-[var(--app-edge)] overflow-hidden">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className={`h-16 bg-[var(--facet-surface)] ${skeletonPulse}`} />
            ))}
          </div>
        )
      ) : profiles.length === 0 && !error ? (
        <div className="app-panel space-y-3 p-8 text-center sm:p-10">
          <h2 className="font-display text-lg font-bold">
            {hasAnyFilterOrSearch ? 'No matching profiles' : 'No profiles in the roster yet'}
          </h2>
          <p className="mx-auto max-w-md text-sm text-[var(--facet-text-muted)]">
            {hasAnyFilterOrSearch
              ? 'No profiles match your active search or filters. Reset filters or add a new profile.'
              : 'Add the first person to start building group profiles and scores.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {hasAnyFilterOrSearch && (
              <button
                type="button"
                onClick={resetAll}
                className="app-btn-secondary h-10 px-4 text-sm"
              >
                Reset filters
              </button>
            )}
            <button
              type="button"
              onClick={() => setQuickAddOpen(true)}
              className="app-btn-primary h-10 px-4 text-sm"
            >
              Quick Add Profile
            </button>
          </div>
        </div>
      ) : profiles.length > 0 ? (
        <div
          aria-busy={isRefreshing || undefined}
          className={`transition-opacity duration-150 ${isRefreshing ? 'opacity-60' : 'opacity-100'}`}
        >
          {view === 'grid' ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {profiles.map((profile, idx) => (
                <ProfileCard
                  key={profile.id}
                  profile={profile}
                  view="grid"
                  selectable
                  selected={selectedIdSet.has(profile.id)}
                  onToggleSelect={toggleSelect}
                  onBeforeNavigate={() => persistState(window.scrollY)}
                  index={idx}
                />
              ))}
            </div>
          ) : (
            <div className="app-panel overflow-hidden">
              <div className="hidden items-center gap-3 border-b border-[var(--app-edge)] bg-[var(--facet-surface-elevated)]/45 px-4 py-2 font-mono-score text-[11px] tracking-[0.06em] text-[var(--facet-text-muted)] uppercase md:flex">
                <span className="w-9 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">Profile</span>
                <div className="grid shrink-0 grid-cols-5 gap-2 text-right">
                  {ATTRIBUTES.map((attr) => (
                    <span key={attr.key} className="w-11" title={attr.label}>
                      {attr.shortLabel}
                    </span>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-[var(--app-edge)]">
                {profiles.map((profile) => (
                  <ProfileRow
                    key={profile.id}
                    profile={profile}
                    selectable
                    selected={selectedIdSet.has(profile.id)}
                    onToggleSelect={toggleSelect}
                    onBeforeNavigate={() => persistState(window.scrollY)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      ) : null}

      {totalPages > 1 && (
        <nav
          aria-label="Roster pagination"
          className="flex flex-wrap items-center justify-between gap-3 pt-1"
        >
          <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">
            Showing {rangeStart}–{rangeEnd} of {total}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => {
                setPage((p) => Math.max(1, p - 1));
                window.scrollTo({ top: 0, behavior: pageScrollBehavior });
              }}
              className="app-btn-secondary inline-flex h-10 items-center gap-1 px-3 text-xs"
            >
              <ChevronLeft aria-hidden="true" className="h-4 w-4" />
              Prev
            </button>
            <span className="font-mono-score px-1 text-xs text-[var(--facet-text-muted)]">
              Page {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => {
                setPage((p) => Math.min(totalPages, p + 1));
                window.scrollTo({ top: 0, behavior: pageScrollBehavior });
              }}
              className="app-btn-secondary inline-flex h-10 items-center gap-1 px-3 text-xs"
            >
              Next
              <ChevronRight aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        </nav>
      )}

      <ComparisonTray
        selected={selectedPeople}
        limitNotice={limitNotice}
        onRemove={removeSelected}
        onClear={() => {
          setSelectedPeople([]);
          setLimitNotice(false);
        }}
        onCompare={() =>
          navigate(
            `/versus?ids=${selectedPeople.map((person) => encodeURIComponent(person.id)).join(',')}`,
          )
        }
      />
    </div>
  );
}
