import { GenderIcon } from '../components/GenderIcon';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ExternalLink,
  FastForward,
  Loader2,
  RotateCcw,
  Shuffle,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Avatar } from '../components/Avatar';
import { RatingEditor } from '../components/RatingEditor';
import { Dialog } from '../components/ui/Dialog';
import { PageHeader } from '../components/ui/PageHeader';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { StatusBanner } from '../components/ui/StatusBanner';
import type {
  MyRating,
  ProfileDetailResponse,
  ProfileStats,
  ProfileSummary,
} from '../types/facet';

type DrawFilter = 'unrated' | 'all' | 'recent' | 'category';

interface DrawResp {
  exhausted: boolean;
  remainingCount: number;
  totalEligibleCount: number;
  profile: ProfileSummary | null;
}

type DrawStage =
  | { kind: 'idle' }
  | { kind: 'fetching' }
  | { kind: 'revealing'; profile: ProfileSummary }
  | { kind: 'ready'; profile: ProfileSummary }
  | { kind: 'exhausted'; totalEligible: number }
  | { kind: 'empty' }
  | { kind: 'error'; message: string };

type PendingGuardAction =
  | { kind: 'draw' }
  | { kind: 'resetSession' }
  | { kind: 'setFilter'; filter: DrawFilter }
  | { kind: 'setCategory'; categoryId: string }
  | { kind: 'openProfile'; profileId: string };

const FILTER_OPTIONS = [
  { value: 'unrated', label: 'Unrated by me' },
  { value: 'all', label: 'All profiles' },
  { value: 'recent', label: 'Recently added' },
  { value: 'category', label: 'Category' },
] as const;

export function RandomPage() {
  const { categories, preferences, effectiveMotion } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [filter, setFilter] = useState<DrawFilter>('unrated');
  const [categoryId, setCategoryId] = useState('');
  const [excludeSeen, setExcludeSeen] = useState(true);
  const [seenIds, setSeenIds] = useState<string[]>([]);

  const [stage, setStage] = useState<DrawStage>({ kind: 'idle' });
  const [remaining, setRemaining] = useState<number | null>(null);
  const [blindMode, setBlindMode] = useState(preferences.defaultBlindMode);
  const [draftDirty, setDraftDirty] = useState(false);
  const [editorBusy, setEditorBusy] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingGuardAction | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const revealTimerRef = useRef<number | null>(null);
  const refreshAbortRef = useRef<AbortController | null>(null);
  const seenIdsRef = useRef<string[]>([]);
  const filterRef = useRef<DrawFilter>(filter);
  const categoryIdRef = useRef(categoryId);
  const excludeSeenRef = useRef(excludeSeen);
  const defaultBlindRef = useRef(preferences.defaultBlindMode);
  const motionRef = useRef(effectiveMotion);
  const autostartPendingRef = useRef(false);
  // Monotonic generation: bumped on every draw start, reset, or filter/category change.
  const drawGenRef = useRef(0);
  // Mirrors `stage` synchronously so callbacks can verify which card is on screen.
  const stageRef = useRef<DrawStage>(stage);
  stageRef.current = stage;
  const hasAutostartParam = searchParams.get('autostart') === '1';

  useEffect(() => {
    filterRef.current = filter;
  }, [filter]);

  useEffect(() => {
    categoryIdRef.current = categoryId;
  }, [categoryId]);

  useEffect(() => {
    excludeSeenRef.current = excludeSeen;
  }, [excludeSeen]);

  useEffect(() => {
    defaultBlindRef.current = preferences.defaultBlindMode;
  }, [preferences.defaultBlindMode]);

  useEffect(() => {
    motionRef.current = effectiveMotion;
  }, [effectiveMotion]);

  const cancelActiveDraw = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    refreshAbortRef.current?.abort();
    refreshAbortRef.current = null;
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelActiveDraw();
    };
  }, [cancelActiveDraw]);

  const drawWith = useCallback(
    async (params: {
      filter: DrawFilter;
      categoryId: string;
      excludeSeen: boolean;
      seen: string[];
      onCommitted?: () => void;
    }) => {
      cancelActiveDraw();
      drawGenRef.current += 1;
      const controller = new AbortController();
      abortRef.current = controller;

      setDraftDirty(false);
      setEditorBusy(false);
      setStage({ kind: 'fetching' });

      try {
        const query = new URLSearchParams({ filter: params.filter });
        if (params.filter === 'category' && params.categoryId) {
          query.set('categoryId', params.categoryId);
        }
        if (params.excludeSeen && params.seen.length > 0) {
          query.set('exclude', params.seen.join(','));
        }

        const res = await apiFetch<DrawResp>(`/api/random?${query.toString()}`, {
          signal: controller.signal,
        });
        if (controller.signal.aborted || abortRef.current !== controller) return;

        params.onCommitted?.();

        if (res.exhausted || !res.profile) {
          setRemaining(0);
          if (params.excludeSeen && params.seen.length > 0 && res.totalEligibleCount > 0) {
            setStage({ kind: 'exhausted', totalEligible: res.totalEligibleCount });
          } else {
            setStage({ kind: 'empty' });
          }
          return;
        }

        const picked = res.profile;
        const nextRemaining = params.excludeSeen
          ? Math.max(0, res.remainingCount - 1)
          : res.remainingCount;
        setRemaining(nextRemaining);
        setBlindMode(defaultBlindRef.current);

        if (params.excludeSeen) {
          const nextSeen = params.seen.includes(picked.id)
            ? params.seen
            : [...params.seen, picked.id];
          seenIdsRef.current = nextSeen;
          setSeenIds(nextSeen);
        }

        const motionMode = motionRef.current;
        const animDelay = motionMode === 'reduced' ? 0 : motionMode === 'balanced' ? 360 : 580;

        if (animDelay === 0) {
          setStage({ kind: 'ready', profile: picked });
        } else {
          setStage({ kind: 'revealing', profile: picked });
          revealTimerRef.current = window.setTimeout(() => {
            revealTimerRef.current = null;
            setStage({ kind: 'ready', profile: picked });
          }, animDelay);
        }
      } catch (err: unknown) {
        if (controller.signal.aborted || abortRef.current !== controller) return;
        const message =
          err instanceof ApiError ? err.message : 'Could not draw a card. Try again.';
        setStage({ kind: 'error', message });
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [cancelActiveDraw],
  );

  useEffect(() => {
    if (!hasAutostartParam && !autostartPendingRef.current) return;
    if (hasAutostartParam) {
      autostartPendingRef.current = true;
      filterRef.current = 'unrated';
      categoryIdRef.current = '';
      excludeSeenRef.current = true;
      seenIdsRef.current = [];
      setFilter('unrated');
      setCategoryId('');
      setExcludeSeen(true);
      setSeenIds([]);
      setRemaining(null);
      setSearchParams({}, { replace: true });
      return;
    }
    void drawWith({
      filter: 'unrated',
      categoryId: '',
      excludeSeen: true,
      seen: [],
      onCommitted: () => {
        autostartPendingRef.current = false;
      },
    });
  }, [hasAutostartParam, drawWith, setSearchParams]);

  const executeAction = useCallback(
    (action: PendingGuardAction) => {
      switch (action.kind) {
        case 'draw':
          void drawWith({
            filter: filterRef.current,
            categoryId: categoryIdRef.current,
            excludeSeen: excludeSeenRef.current,
            seen: seenIdsRef.current,
          });
          return;

        case 'openProfile':
          navigate(`/profiles/${action.profileId}`);
          return;

        case 'resetSession':
          cancelActiveDraw();
          drawGenRef.current += 1;
          seenIdsRef.current = [];
          setSeenIds([]);
          setRemaining(null);
          setDraftDirty(false);
          setEditorBusy(false);
          setStage({ kind: 'idle' });
          return;

        case 'setFilter':
          cancelActiveDraw();
          drawGenRef.current += 1;
          filterRef.current = action.filter;
          setFilter(action.filter);
          if (action.filter !== 'category') {
            categoryIdRef.current = '';
            setCategoryId('');
          }
          seenIdsRef.current = [];
          setSeenIds([]);
          setRemaining(null);
          setDraftDirty(false);
          setEditorBusy(false);
          setStage({ kind: 'idle' });
          return;

        case 'setCategory': {
          cancelActiveDraw();
          drawGenRef.current += 1;
          const nextFilter: DrawFilter = action.categoryId ? 'category' : 'all';
          filterRef.current = nextFilter;
          categoryIdRef.current = action.categoryId;
          setFilter(nextFilter);
          setCategoryId(action.categoryId);
          seenIdsRef.current = [];
          setSeenIds([]);
          setRemaining(null);
          setDraftDirty(false);
          setEditorBusy(false);
          setStage({ kind: 'idle' });
          return;
        }
      }
    },
    [cancelActiveDraw, drawWith, navigate],
  );

  const runOrConfirm = useCallback(
    (action: PendingGuardAction) => {
      if (stage.kind === 'ready' && draftDirty) {
        setPendingAction(action);
        return;
      }
      executeAction(action);
    },
    [stage.kind, draftDirty, executeAction],
  );

  const confirmDiscard = () => {
    if (!pendingAction) return;
    const action = pendingAction;
    setPendingAction(null);
    setDraftDirty(false);
    executeAction(action);
  };

  const skipReveal = () => {
    if (stage.kind !== 'revealing') return;
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    setStage({ kind: 'ready', profile: stage.profile });
  };

  const startFreshSession = () => {
    cancelActiveDraw();
    seenIdsRef.current = [];
    setSeenIds([]);
    setRemaining(null);
    void drawWith({
      filter: filterRef.current,
      categoryId: categoryIdRef.current,
      excludeSeen: excludeSeenRef.current,
      seen: [],
    });
  };

  const resetFilters = () => {
    cancelActiveDraw();
    drawGenRef.current += 1;
    filterRef.current = 'all';
    categoryIdRef.current = '';
    seenIdsRef.current = [];
    setFilter('all');
    setCategoryId('');
    setSeenIds([]);
    setRemaining(null);
    setDraftDirty(false);
    setEditorBusy(false);
    setStage({ kind: 'idle' });
  };

  // True only while `expectedGen` still owns the card currently on screen.
  const isActiveCard = useCallback((expectedGen: number, expectedProfileId: string) => {
    if (drawGenRef.current !== expectedGen) return false;
    const current = stageRef.current;
    return current.kind === 'ready' && current.profile.id === expectedProfileId;
  }, []);

  const handleRatingSaved = useCallback(
    (
      expectedGen: number,
      expectedProfileId: string,
      res: { rating: MyRating; stats: ProfileStats },
    ) => {
      if (!isActiveCard(expectedGen, expectedProfileId)) return;
      setStage((prev) => {
        if (prev.kind !== 'ready' || prev.profile.id !== expectedProfileId) return prev;
        return {
          kind: 'ready',
          profile: {
            ...prev.profile,
            myRating: res.rating,
            stats: res.stats,
          },
        };
      });
    },
    [isActiveCard],
  );

  const handleRatingDeleted = useCallback(
    (expectedGen: number, expectedProfileId: string) => {
      if (!isActiveCard(expectedGen, expectedProfileId)) return;

      refreshAbortRef.current?.abort();
      const controller = new AbortController();
      refreshAbortRef.current = controller;

      void (async () => {
        try {
          const res = await apiFetch<ProfileDetailResponse>(
            `/api/profiles/${encodeURIComponent(expectedProfileId)}`,
            { signal: controller.signal },
          );
          if (controller.signal.aborted || !isActiveCard(expectedGen, expectedProfileId)) return;
          setStage((prev) => {
            if (prev.kind !== 'ready' || prev.profile.id !== expectedProfileId) return prev;
            return {
              kind: 'ready',
              profile: {
                ...prev.profile,
                stats: res.stats ?? prev.profile.stats,
                myRating: null,
              },
            };
          });
        } catch {
          // Best-effort refresh: the editor already cleared its own draft.
        } finally {
          if (refreshAbortRef.current === controller) {
            refreshAbortRef.current = null;
          }
        }
      })();
    },
    [isActiveCard],
  );

  const handleSaveAndDrawNext = useCallback(
    (expectedGen: number, expectedProfileId: string) => {
      if (!isActiveCard(expectedGen, expectedProfileId)) return;
      void drawWith({
        filter: filterRef.current,
        categoryId: categoryIdRef.current,
        excludeSeen: excludeSeenRef.current,
        seen: seenIdsRef.current,
      });
    },
    [drawWith, isActiveCard],
  );

  const reducedMotion = effectiveMotion === 'reduced';
  // Snapshot of the draw generation / card this render belongs to. Callbacks handed to
  // RatingEditor compare against it so a stale completion can never touch a newer card.
  const boundGen = drawGenRef.current;
  const boundProfileId = stage.kind === 'ready' ? stage.profile.id : '';

  const headerActions = (
    <div className="flex flex-wrap items-center gap-2">
      {remaining !== null && (
        <span className="font-mono-score inline-flex min-h-9 items-center gap-1 rounded-[10px] border border-[var(--app-edge)] bg-[var(--facet-surface)] px-3 text-xs text-[var(--facet-text-muted)]">
          <span className="font-bold text-[var(--app-accent-fg)]">{remaining}</span>
          <span>left</span>
        </span>
      )}
      {seenIds.length > 0 && (
        <button
          type="button"
          disabled={editorBusy}
          onClick={() => runOrConfirm({ kind: 'resetSession' })}
          className="app-btn-secondary inline-flex min-h-9 items-center gap-1.5 px-3 text-xs disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RotateCcw aria-hidden="true" className="size-3.5" />
          Reset session
        </button>
      )}
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-[1120px] space-y-6">
      <PageHeader
        title="Random Draw"
        description="Draw an eligible profile, score all five attributes, and chain straight into the next card."
        actions={headerActions}
      />

      <div className="app-panel flex flex-wrap items-center gap-3 px-4 py-3">
        <SegmentedControl
          mode="radio"
          size="sm"
          ariaLabel="Draw pool filter"
          value={filter}
          onChange={(next) => runOrConfirm({ kind: 'setFilter', filter: next })}
          options={FILTER_OPTIONS.map((option) => ({ ...option, disabled: editorBusy }))}
        />

        <select
          aria-label="Filter by category"
          value={filter === 'category' ? categoryId : ''}
          disabled={editorBusy}
          onChange={(e) => runOrConfirm({ kind: 'setCategory', categoryId: e.target.value })}
          className="app-input h-9 max-w-full min-w-0 px-3 text-xs disabled:cursor-not-allowed disabled:opacity-50"
        >
          <option value="">All categories</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>

        <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-xs text-[var(--facet-text-muted)] sm:ml-auto">
          <input
            type="checkbox"
            checked={excludeSeen}
            disabled={editorBusy}
            onChange={(e) => {
              const next = e.target.checked;
              excludeSeenRef.current = next;
              setExcludeSeen(next);
              setRemaining(null);
            }}
            className="size-4 accent-[var(--facet-accent)] disabled:cursor-not-allowed disabled:opacity-50"
          />
          <span>
            Exclude seen
            {seenIds.length > 0 ? ` (${seenIds.length})` : ''}
          </span>
        </label>
      </div>

      {stage.kind === 'idle' && (
        <section className="app-panel flex min-h-[260px] flex-col items-center justify-center gap-5 px-6 py-10 text-center">
          <div className="relative flex h-28 w-22 items-center justify-center" aria-hidden="true">
            <div className="absolute inset-0 -rotate-6 rounded-xl border border-[var(--app-edge)] bg-[var(--facet-surface-elevated)]" />
            <div className="absolute inset-0 rotate-6 rounded-xl border border-[var(--app-edge)] bg-[var(--facet-surface-elevated)]" />
            <div className="relative flex h-full w-full flex-col items-center justify-center rounded-xl border border-[var(--app-edge-strong)] bg-[var(--facet-surface)]">
              <Sparkles className="size-6 text-[var(--app-accent-fg)]" />
              <span className="font-mono-score mt-1.5 text-[10px] tracking-[0.14em] text-[var(--facet-text-muted)] uppercase">
                Deck
              </span>
            </div>
          </div>

          <div className="max-w-md space-y-1">
            <h2 className="font-display text-lg font-bold tracking-[-0.02em]">Ready to draw</h2>
            <p className="text-sm text-[var(--facet-text-muted)]">
              Self-linked profiles are automatically excluded. Draw a card to score immediately.
            </p>
          </div>

          <button
            type="button"
            onClick={() => runOrConfirm({ kind: 'draw' })}
            className="app-btn-primary inline-flex min-h-11 items-center gap-2 px-6 text-sm"
          >
            <Shuffle aria-hidden="true" className="size-4" />
            Draw a Card
          </button>
        </section>
      )}

      {stage.kind === 'fetching' && (
        <section
          role="status"
          aria-live="polite"
          className="app-panel flex min-h-[260px] flex-col items-center justify-center gap-3 px-6 py-10 text-center"
        >
          <div className="grid size-12 place-items-center rounded-xl border border-[var(--app-edge)] bg-[var(--facet-surface-elevated)]">
            <Loader2
              aria-hidden="true"
              className={`size-5 text-[var(--app-accent-fg)] ${reducedMotion ? '' : 'animate-spin'}`}
            />
          </div>
          <div className="space-y-1">
            <p className="font-display text-base font-semibold">Drawing next card...</p>
            <p className="text-xs text-[var(--facet-text-muted)]">
              Selecting an eligible profile from your active filter.
            </p>
          </div>
        </section>
      )}

      {stage.kind === 'revealing' && (
        <section
          role="status"
          aria-live="polite"
          className="app-panel flex min-h-[260px] flex-col items-center justify-center gap-5 px-6 py-10 text-center"
        >
          <div className="relative flex h-28 w-22 items-center justify-center" aria-hidden="true">
            {[-1, 0, 1].map((offset) => (
              <motion.div
                key={offset}
                animate={{
                  x: [offset * 28, -offset * 14, 0],
                  rotate: [offset * 10, -offset * 5, 0],
                  scale: [0.95, 1.02, 1],
                }}
                transition={{ duration: 0.5, ease: 'easeInOut' }}
                className="absolute inset-0 flex items-center justify-center rounded-xl border border-[var(--app-accent-fg)] bg-[var(--facet-surface-elevated)]"
              >
                <Sparkles className="size-5 text-[var(--app-accent-fg)]" />
              </motion.div>
            ))}
          </div>

          <button
            type="button"
            onClick={skipReveal}
            className="app-btn-secondary inline-flex min-h-10 items-center gap-1.5 px-4 text-xs"
          >
            <FastForward aria-hidden="true" className="size-3.5" />
            Skip Reveal
          </button>
        </section>
      )}

      {stage.kind === 'empty' && (
        <section className="app-panel flex min-h-[260px] flex-col items-center justify-center gap-4 px-6 py-10 text-center">
          <div className="max-w-md space-y-1">
            <h2 className="font-display text-lg font-bold tracking-[-0.02em]">
              No eligible profiles match these filters
            </h2>
            <p className="text-sm text-[var(--facet-text-muted)]">
              {filter === 'unrated'
                ? 'Every eligible profile in the roster already has your rating, or none are available yet.'
                : 'Try resetting your active filters to draw from the full roster.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={resetFilters}
              className="app-btn-primary min-h-10 px-4 text-sm"
            >
              Reset filters
            </button>
            <Link to="/people" className="app-btn-secondary inline-flex min-h-10 items-center px-4 text-sm">
              Browse people
            </Link>
          </div>
        </section>
      )}

      {stage.kind === 'exhausted' && (
        <section className="app-panel flex min-h-[260px] flex-col items-center justify-center gap-4 px-6 py-10 text-center">
          <div className="max-w-md space-y-1">
            <h2 className="font-display text-lg font-bold tracking-[-0.02em]">
              You&apos;ve seen everyone in this filter
            </h2>
            <p className="text-sm text-[var(--facet-text-muted)]">
              All {stage.totalEligible} eligible{' '}
              {stage.totalEligible === 1 ? 'profile has' : 'profiles have'} been drawn in this
              session.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={startFreshSession}
              className="app-btn-primary inline-flex min-h-10 items-center gap-2 px-4 text-sm"
            >
              <RotateCcw aria-hidden="true" className="size-4" />
              Start fresh session
            </button>
            {filter !== 'all' && (
              <button
                type="button"
                onClick={resetFilters}
                className="app-btn-secondary min-h-10 px-4 text-sm"
              >
                Switch to all profiles
              </button>
            )}
          </div>
        </section>
      )}

      {stage.kind === 'error' && (
        <div className="app-panel flex min-h-[220px] items-center justify-center p-6">
          <StatusBanner
            tone="danger"
            title="Could not draw a card"
            className="w-full max-w-lg"
            action={
              <button
                type="button"
                onClick={() => runOrConfirm({ kind: 'draw' })}
                className="app-btn-secondary min-h-9 shrink-0 px-3 text-xs"
              >
                Try again
              </button>
            }
          >
            {stage.message}
          </StatusBanner>
        </div>
      )}

      {stage.kind === 'ready' && (
        <motion.div
          key={stage.profile.id}
          initial={reducedMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="space-y-5"
        >
          <section
            aria-label="Drawn profile"
            className="app-panel flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5"
          >
            <Avatar
              decorative
              size="md"
              seed={stage.profile.avatarSeed}
              name={stage.profile.displayName}
              avatarUrl={stage.profile.avatarUrl}
              hasAvatar={stage.profile.hasAvatar}
            />

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                <h2 className="font-display truncate text-xl font-bold tracking-[-0.02em]">
                  {stage.profile.displayName}{' '}<GenderIcon gender={stage.profile.gender} />
                </h2>
                {stage.profile.nickname && (
                  <span className="truncate text-sm text-[var(--facet-text-muted)]">
                    &ldquo;{stage.profile.nickname}&rdquo;
                  </span>
                )}
                {stage.profile.categoryName && (
                  <span className="rounded-md border border-[var(--app-edge)] bg-[var(--facet-surface-elevated)] px-2 py-0.5 text-xs text-[var(--facet-text-muted)]">
                    {stage.profile.categoryName}
                  </span>
                )}
              </div>
              {stage.profile.description && (
                <p className="line-clamp-2 text-sm leading-relaxed text-[var(--facet-text-muted)]">
                  {stage.profile.description}
                </p>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Link
                to={`/profiles/${stage.profile.id}`}
                onClick={(e) => {
                  if (editorBusy) {
                    e.preventDefault();
                    return;
                  }
                  if (draftDirty) {
                    e.preventDefault();
                    setPendingAction({ kind: 'openProfile', profileId: stage.profile.id });
                  }
                }}
                className="app-btn-secondary inline-flex min-h-10 items-center gap-1.5 px-3.5 text-xs whitespace-nowrap"
              >
                <ExternalLink aria-hidden="true" className="size-3.5" />
                Open Profile
              </Link>
              <button
                type="button"
                disabled={editorBusy}
                onClick={() => runOrConfirm({ kind: 'draw' })}
                className="app-btn-secondary inline-flex min-h-10 items-center gap-1.5 px-3.5 text-xs whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
              >
                <SkipForward aria-hidden="true" className="size-3.5" />
                Skip / Draw Another
              </button>
            </div>
          </section>

          <RatingEditor
            profileId={stage.profile.id}
            profileName={stage.profile.displayName}
            initialRating={stage.profile.myRating ?? null}
            groupStats={stage.profile.stats}
            blindMode={blindMode}
            onToggleBlindMode={(next) => {
              if (!isActiveCard(boundGen, boundProfileId)) return;
              setBlindMode(next);
            }}
            onDirtyChange={(dirty) => {
              if (!isActiveCard(boundGen, boundProfileId)) return;
              setDraftDirty(dirty);
            }}
            onBusyChange={(busy) => {
              if (!isActiveCard(boundGen, boundProfileId)) return;
              setEditorBusy(busy);
            }}
            onSaved={(res) => handleRatingSaved(boundGen, boundProfileId, res)}
            onDeleted={() => handleRatingDeleted(boundGen, boundProfileId)}
            onSaveAndDrawNext={() => handleSaveAndDrawNext(boundGen, boundProfileId)}
          />
        </motion.div>
      )}

      <Dialog
        open={pendingAction !== null}
        onClose={() => setPendingAction(null)}
        title="Discard unsaved rating?"
        description="Your current edits for this profile have not been saved yet."
        size="sm"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setPendingAction(null)}
              className="app-btn-secondary min-h-10 px-4 text-sm"
            >
              Keep editing
            </button>
            <button
              type="button"
              onClick={confirmDiscard}
              className="app-btn-danger min-h-10 px-4 text-sm"
            >
              Discard &amp; continue
            </button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-[var(--facet-text-muted)]">
          Continuing will clear your unsaved attribute scores and review on this card.
        </p>
      </Dialog>
    </div>
  );
}
