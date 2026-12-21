import { GenderIcon } from '../components/GenderIcon';
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  GripVertical,
  Layers,
  Loader2,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Avatar } from '../components/Avatar';
import { GatedNotice } from '../components/GatedNotice';
import { Dialog } from '../components/ui/Dialog';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusBanner } from '../components/ui/StatusBanner';
import type { TierCardItem, TierLetter } from '../types/facet';

interface TierSpec {
  letter: TierLetter;
  bgVar: string;
  borderVar: string;
  fgVar: string;
}

const TIER_SPECS: readonly TierSpec[] = [
  { letter: 'S', bgVar: '--app-tier-s-bg', borderVar: '--app-tier-s-border', fgVar: '--app-tier-s-fg' },
  { letter: 'A', bgVar: '--app-tier-a-bg', borderVar: '--app-tier-a-border', fgVar: '--app-tier-a-fg' },
  { letter: 'B', bgVar: '--app-tier-b-bg', borderVar: '--app-tier-b-border', fgVar: '--app-tier-b-fg' },
  { letter: 'C', bgVar: '--app-tier-c-bg', borderVar: '--app-tier-c-border', fgVar: '--app-tier-c-fg' },
  { letter: 'D', bgVar: '--app-tier-d-bg', borderVar: '--app-tier-d-border', fgVar: '--app-tier-d-fg' },
  { letter: 'F', bgVar: '--app-tier-f-bg', borderVar: '--app-tier-f-border', fgVar: '--app-tier-f-fg' },
];

type TierMap = Record<TierLetter, TierCardItem[]>;
type DropTarget = TierLetter | 'unplaced';

type SaveStatus =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'saved' }
  | { kind: 'error'; message: string };

interface TiersResponse {
  tiers: Partial<TierMap>;
  unplaced: TierCardItem[];
}

interface ActiveMoveLocation {
  item: TierCardItem;
  from: DropTarget;
  index: number;
  siblingCount: number;
}

function emptyTiers(): TierMap {
  return { S: [], A: [], B: [], C: [], D: [], F: [] };
}

function normalizeTiers(raw?: Partial<TierMap>): TierMap {
  return {
    S: [...(raw?.S ?? [])],
    A: [...(raw?.A ?? [])],
    B: [...(raw?.B ?? [])],
    C: [...(raw?.C ?? [])],
    D: [...(raw?.D ?? [])],
    F: [...(raw?.F ?? [])],
  };
}

function cloneTiers(source: TierMap): TierMap {
  return {
    S: source.S.map((item) => ({ ...item })),
    A: source.A.map((item) => ({ ...item })),
    B: source.B.map((item) => ({ ...item })),
    C: source.C.map((item) => ({ ...item })),
    D: source.D.map((item) => ({ ...item })),
    F: source.F.map((item) => ({ ...item })),
  };
}

function cloneUnplaced(source: TierCardItem[]): TierCardItem[] {
  return source.map((item) => ({ ...item }));
}

// The server only ever returns a bounded slice of the unplaced pool.
const POOL_PAGE_CAP = 40;
// Below this many locally-known unplaced cards we may still be missing server-side cards.
const POOL_REFILL_THRESHOLD = 8;

function collectPlacedIds(map: TierMap): Set<string> {
  const ids = new Set<string>();
  for (const spec of TIER_SPECS) {
    for (const item of map[spec.letter]) {
      ids.add(item.profileId);
    }
  }
  return ids;
}

function matchesPoolQuery(item: TierCardItem, query: string): boolean {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return true;
  return (
    item.displayName.toLowerCase().includes(trimmed) ||
    item.nickname.toLowerCase().includes(trimmed)
  );
}

function mergeServerUnplaced(
  res: TiersResponse,
  localTiers: TierMap,
  query: string,
): TierCardItem[] {
  const placedIds = collectPlacedIds(localTiers);
  const seen = new Set<string>();
  const merged: TierCardItem[] = [];

  for (const spec of TIER_SPECS) {
    for (const item of res.tiers?.[spec.letter] ?? []) {
      if (!placedIds.has(item.profileId) && !seen.has(item.profileId) && matchesPoolQuery(item, query)) {
        seen.add(item.profileId);
        merged.push({ ...item, tier: undefined, position: undefined });
      }
    }
  }

  for (const item of res.unplaced ?? []) {
    if (!placedIds.has(item.profileId) && !seen.has(item.profileId)) {
      seen.add(item.profileId);
      merged.push(item);
    }
  }

  return merged;
}

function serializePlacements(map: TierMap) {
  const placements: { profileId: string; tier: TierLetter; position: number }[] = [];
  for (const spec of TIER_SPECS) {
    map[spec.letter].forEach((card, position) => {
      placements.push({ profileId: card.profileId, tier: spec.letter, position });
    });
  }
  return placements;
}

function useIsCompactViewport(): boolean {
  const [compact, setCompact] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 1023px)').matches : false,
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const onChange = (event: MediaQueryListEvent) => setCompact(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return compact;
}

interface UnplacedPoolContentProps {
  items: TierCardItem[];
  query: string;
  onQueryChange: (next: string) => void;
  searching: boolean;
  refilling?: boolean;
  error: string | null;
  onRetrySearch: () => void;
  onPlace: (item: TierCardItem) => void;
  onDragStartItem: (event: DragEvent<HTMLDivElement>, profileId: string) => void;
  onDragEndItem: () => void;
  listMaxHeightClass?: string;
}

function UnplacedPoolContent({
  items,
  query,
  onQueryChange,
  searching,
  refilling = false,
  error,
  onRetrySearch,
  onPlace,
  onDragStartItem,
  onDragEndItem,
  listMaxHeightClass = 'max-h-[540px]',
}: UnplacedPoolContentProps) {
  return (
    <div className="space-y-3">
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--facet-text-muted)]"
        />
        <input
          type="search"
          aria-label="Search unplaced profiles"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Search unplaced..."
          className="app-input h-10 w-full pr-9 pl-9 text-sm placeholder:text-[var(--facet-text-muted)]"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            aria-label="Clear search"
            className="app-btn-ghost absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 place-items-center"
          >
            <X aria-hidden="true" className="size-3.5" />
          </button>
        )}
      </div>

      {error && (
        <StatusBanner
          tone="danger"
          compact
          action={
            <button
              type="button"
              onClick={onRetrySearch}
              className="app-btn-secondary min-h-8 shrink-0 px-2.5 text-xs"
            >
              Retry
            </button>
          }
        >
          {error}
        </StatusBanner>
      )}

      {items.length === 0 && !searching ? (
        <div className="rounded-xl border border-dashed border-[var(--app-edge)] px-4 py-6 text-center">
          <p className="text-sm font-medium text-[var(--facet-text)]">
            {query.trim()
              ? 'No matching unplaced profiles'
              : refilling
                ? 'Checking for more unplaced profiles...'
                : 'Everyone is placed'}
          </p>
          <p className="mt-1 text-xs text-[var(--facet-text-muted)]">
            {query.trim()
              ? 'Try another name or clear your search filter.'
              : refilling
                ? 'The pool is refilling from the server.'
                : 'Remove a profile from any tier to return it here.'}
          </p>
          {query.trim() && (
            <button
              type="button"
              onClick={() => onQueryChange('')}
              className="app-btn-secondary mt-3 min-h-9 px-3 text-xs"
            >
              Clear search
            </button>
          )}
        </div>
      ) : (
        <div
          aria-busy={searching || undefined}
          className={`divide-y divide-[var(--app-edge)] overflow-y-auto overscroll-contain rounded-xl border border-[var(--app-edge)] bg-[var(--facet-bg)]/55 ${listMaxHeightClass} ${
            searching ? 'opacity-65 transition-opacity' : ''
          }`}
        >
          {items.map((item) => (
            <div
              key={item.profileId}
              draggable
              onDragStart={(e) => onDragStartItem(e, item.profileId)}
              onDragEnd={onDragEndItem}
              className="flex items-center gap-2.5 px-3 py-2.5 transition-colors hover:bg-[var(--facet-surface-elevated)]/65"
            >
              <Avatar
                decorative
                size="xs"
                seed={item.avatarSeed}
                name={item.displayName}
                avatarUrl={item.avatarUrl}
                hasAvatar={item.hasAvatar}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-[var(--facet-text)]">
                  {item.displayName}{' '}<GenderIcon gender={item.gender} />
                </p>
                <p className="truncate text-xs text-[var(--facet-text-muted)]">
                  {item.categoryName || 'Uncategorized'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onPlace(item)}
                className="app-btn-secondary min-h-9 shrink-0 px-3 text-xs"
              >
                Place
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function TierListPage() {
  const { effectiveMotion } = useApp();
  const isCompactViewport = useIsCompactViewport();

  const [tiers, setTiers] = useState<TierMap>(emptyTiers);
  const [unplaced, setUnplaced] = useState<TierCardItem[]>([]);
  const [poolQuery, setPoolQuery] = useState('');
  const [initialLoading, setInitialLoading] = useState(true);
  const [initialError, setInitialError] = useState<string | null>(null);
  const [poolSearching, setPoolSearching] = useState(false);
  const [poolRefilling, setPoolRefilling] = useState(false);
  const [poolError, setPoolError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>({ kind: 'idle' });
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverDest, setDragOverDest] = useState<DropTarget | null>(null);
  const [activeMoveTarget, setActiveMoveTarget] = useState<{
    profileId: string;
    fallback: TierCardItem;
  } | null>(null);
  const [mobilePoolOpen, setMobilePoolOpen] = useState(false);

  const mountedRef = useRef(true);
  const hasLoadedRef = useRef(false);
  const latestTiersRef = useRef<TierMap>(emptyTiers());
  const latestUnplacedRef = useRef<TierCardItem[]>([]);
  const committedTiersRef = useRef<TierMap>(emptyTiers());
  const committedUnplacedRef = useRef<TierCardItem[]>([]);
  // True while the last server response was capped, so the pool may hold more cards.
  const hitPoolCapRef = useRef(false);
  const refillAbortRef = useRef<AbortController | null>(null);
  const poolQueryRef = useRef('');
  const searchAbortRef = useRef<AbortController | null>(null);
  const pendingSaveRef = useRef<{ tiers: TierMap; unplaced: TierCardItem[]; gen: number } | null>(null);
  const saveLoopRunningRef = useRef(false);
  const saveGenRef = useRef(0);

  useEffect(() => {
    poolQueryRef.current = poolQuery;
  }, [poolQuery]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      searchAbortRef.current?.abort();
      refillAbortRef.current?.abort();
    };
  }, []);

  const fetchBoard = useCallback(async (query: string, mode: 'initial' | 'pool') => {
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    if (mode === 'initial') {
      setInitialLoading(true);
      setInitialError(null);
    } else {
      setPoolSearching(true);
      setPoolError(null);
    }

    try {
      const trimmed = query.trim();
      const url = `/api/tiers${trimmed ? `?q=${encodeURIComponent(trimmed)}` : ''}`;
      const res = await apiFetch<TiersResponse>(url, { signal: controller.signal });
      if (controller.signal.aborted || !mountedRef.current) return;

      hitPoolCapRef.current = (res.unplaced ?? []).length >= POOL_PAGE_CAP;

      if (mode === 'initial') {
        const nextTiers = normalizeTiers(res.tiers);
        const nextUnplaced = mergeServerUnplaced(res, nextTiers, trimmed);
        committedTiersRef.current = cloneTiers(nextTiers);
        committedUnplacedRef.current = cloneUnplaced(nextUnplaced);
        latestTiersRef.current = cloneTiers(nextTiers);
        latestUnplacedRef.current = nextUnplaced;
        hasLoadedRef.current = true;
        setTiers(nextTiers);
        setUnplaced(nextUnplaced);
        setInitialError(null);
      } else {
        const mergedUnplaced = mergeServerUnplaced(res, latestTiersRef.current, trimmed);
        latestUnplacedRef.current = mergedUnplaced;
        setUnplaced(mergedUnplaced);
        setPoolError(null);
      }
    } catch (err: unknown) {
      if (controller.signal.aborted || !mountedRef.current) return;
      const message = err instanceof ApiError ? err.message : 'Could not load tier list.';
      if (mode === 'initial') {
        setInitialError(message);
      } else {
        setPoolError(message);
      }
    } finally {
      if (!controller.signal.aborted && mountedRef.current) {
        if (mode === 'initial') setInitialLoading(false);
        else setPoolSearching(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!hasLoadedRef.current) {
      void fetchBoard(poolQuery, 'initial');
      return;
    }
    const timer = window.setTimeout(() => {
      void fetchBoard(poolQuery, 'pool');
    }, 160);
    return () => window.clearTimeout(timer);
  }, [fetchBoard, poolQuery]);

  // Quiet background pool refill: pulls the next server slice without touching tier edits.
  const refillPool = useCallback(async () => {
    refillAbortRef.current?.abort();
    const controller = new AbortController();
    refillAbortRef.current = controller;
    const genAtStart = saveGenRef.current;
    const trimmed = poolQueryRef.current.trim();

    if (mountedRef.current) setPoolRefilling(true);
    try {
      const url = `/api/tiers${trimmed ? `?q=${encodeURIComponent(trimmed)}` : ''}`;
      const res = await apiFetch<TiersResponse>(url, { signal: controller.signal });
      if (controller.signal.aborted || !mountedRef.current) return;

      hitPoolCapRef.current = (res.unplaced ?? []).length >= POOL_PAGE_CAP;
      // Newer edits landed while we were fetching — never clobber them.
      if (saveGenRef.current !== genAtStart) return;

      const merged = mergeServerUnplaced(res, latestTiersRef.current, trimmed);
      latestUnplacedRef.current = merged;
      setUnplaced(merged);
    } catch {
      // Quiet refill: keep the current pool and let the user retry via search if needed.
    } finally {
      if (!controller.signal.aborted && mountedRef.current) {
        setPoolRefilling(false);
      }
      if (refillAbortRef.current === controller) {
        refillAbortRef.current = null;
      }
    }
  }, []);

  const flushSaveQueue = useCallback(async () => {
    if (saveLoopRunningRef.current) return;
    saveLoopRunningRef.current = true;

    try {
      while (pendingSaveRef.current) {
        const job = pendingSaveRef.current;
        pendingSaveRef.current = null;
        if (mountedRef.current) {
          setSaveStatus({ kind: 'saving' });
        }

        try {
          await apiFetch('/api/tiers', {
            method: 'PUT',
            body: JSON.stringify({ placements: serializePlacements(job.tiers) }),
          });
          committedTiersRef.current = cloneTiers(job.tiers);
          committedUnplacedRef.current = cloneUnplaced(job.unplaced);
          if (!pendingSaveRef.current && mountedRef.current && job.gen === saveGenRef.current) {
            setSaveStatus({ kind: 'saved' });
          }
          // The pool was capped and we have drained it locally: pull the next slice
          // instead of telling the user everyone is placed.
          if (
            !pendingSaveRef.current &&
            hitPoolCapRef.current &&
            latestUnplacedRef.current.length < POOL_REFILL_THRESHOLD
          ) {
            void refillPool();
          }
        } catch (err: unknown) {
          if (pendingSaveRef.current) {
            continue;
          }
          if (mountedRef.current && job.gen === saveGenRef.current) {
            const message =
              err instanceof ApiError
                ? err.message
                : 'Could not save tier placements. Retry or discard unsaved changes.';
            setSaveStatus({ kind: 'error', message });
          }
          break;
        }
      }
    } finally {
      saveLoopRunningRef.current = false;
      if (pendingSaveRef.current) {
        void flushSaveQueue();
      }
    }
  }, [refillPool]);

  const enqueueSave = useCallback(
    (nextTiers: TierMap) => {
      const gen = ++saveGenRef.current;
      pendingSaveRef.current = {
        tiers: cloneTiers(nextTiers),
        unplaced: cloneUnplaced(latestUnplacedRef.current),
        gen,
      };
      setSaveStatus({ kind: 'saving' });
      void flushSaveQueue();
    },
    [flushSaveQueue],
  );

  const retrySave = useCallback(() => {
    enqueueSave(latestTiersRef.current);
  }, [enqueueSave]);

  const discardChanges = useCallback(() => {
    pendingSaveRef.current = null;
    saveGenRef.current += 1;
    refillAbortRef.current?.abort();
    refillAbortRef.current = null;
    setPoolRefilling(false);
    // Restore both halves synchronously so an offline discard can never drop or duplicate cards.
    const restored = cloneTiers(committedTiersRef.current);
    const restoredUnplaced = cloneUnplaced(committedUnplacedRef.current);
    latestTiersRef.current = restored;
    latestUnplacedRef.current = restoredUnplaced;
    setTiers(restored);
    setUnplaced(restoredUnplaced);
    setSaveStatus({ kind: 'idle' });
    setActiveMoveTarget(null);
    void fetchBoard(poolQueryRef.current, 'pool');
  }, [fetchBoard]);

  const moveCardTo = useCallback(
    (profileId: string, dest: DropTarget) => {
      const currTiers = latestTiersRef.current;
      const currUnplaced = latestUnplacedRef.current;

      let source: DropTarget | null = null;
      let found: TierCardItem | null = null;

      for (const spec of TIER_SPECS) {
        const hit = currTiers[spec.letter].find((c) => c.profileId === profileId);
        if (hit) {
          source = spec.letter;
          found = hit;
          break;
        }
      }
      if (!found) {
        const hit = currUnplaced.find((c) => c.profileId === profileId);
        if (hit) {
          source = 'unplaced';
          found = hit;
        }
      }

      if (!found || source === dest) {
        setActiveMoveTarget(null);
        return;
      }

      const nextTiers = cloneTiers(currTiers);
      let nextUnplaced = currUnplaced.filter((c) => c.profileId !== profileId);

      if (source !== 'unplaced' && source !== null) {
        nextTiers[source] = nextTiers[source].filter((c) => c.profileId !== profileId);
      }

      if (dest === 'unplaced') {
        const returnedCard: TierCardItem = { ...found, tier: undefined, position: undefined };
        if (matchesPoolQuery(returnedCard, poolQueryRef.current)) {
          nextUnplaced = [returnedCard, ...nextUnplaced];
        }
      } else {
        nextTiers[dest].push({ ...found, tier: dest, position: nextTiers[dest].length });
      }

      latestTiersRef.current = nextTiers;
      latestUnplacedRef.current = nextUnplaced;
      setTiers(nextTiers);
      setUnplaced(nextUnplaced);
      setActiveMoveTarget(null);
      enqueueSave(nextTiers);
    },
    [enqueueSave],
  );

  const nudgeWithinTier = useCallback(
    (tier: TierLetter, profileId: string, delta: -1 | 1) => {
      const currTiers = latestTiersRef.current;
      const list = [...currTiers[tier]];
      const idx = list.findIndex((c) => c.profileId === profileId);
      const target = idx + delta;
      if (idx < 0 || target < 0 || target >= list.length) return;

      [list[idx], list[target]] = [list[target], list[idx]];
      const nextTiers: TierMap = { ...cloneTiers(currTiers), [tier]: list };
      latestTiersRef.current = nextTiers;
      setTiers(nextTiers);
      enqueueSave(nextTiers);
    },
    [enqueueSave],
  );

  const handleDragStart = useCallback((event: DragEvent<HTMLDivElement>, profileId: string) => {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', profileId);
    setDraggingId(profileId);
  }, []);

  const handleDragEnd = useCallback(() => {
    setDraggingId(null);
    setDragOverDest(null);
  }, []);

  const handleDropOnDest = useCallback(
    (event: DragEvent<HTMLElement>, dest: DropTarget) => {
      event.preventDefault();
      const pid = event.dataTransfer.getData('text/plain') || draggingId;
      setDraggingId(null);
      setDragOverDest(null);
      if (pid) moveCardTo(pid, dest);
    },
    [draggingId, moveCardTo],
  );

  const openMoveDialog = useCallback((item: TierCardItem) => {
    setMobilePoolOpen(false);
    setActiveMoveTarget({ profileId: item.profileId, fallback: item });
  }, []);

  const activeMoveLocation = useMemo<ActiveMoveLocation | null>(() => {
    if (!activeMoveTarget) return null;
    const { profileId, fallback } = activeMoveTarget;
    for (const spec of TIER_SPECS) {
      const idx = tiers[spec.letter].findIndex((c) => c.profileId === profileId);
      if (idx >= 0) {
        return {
          item: tiers[spec.letter][idx],
          from: spec.letter,
          index: idx,
          siblingCount: tiers[spec.letter].length,
        };
      }
    }
    const poolIdx = unplaced.findIndex((c) => c.profileId === profileId);
    return {
      item: poolIdx >= 0 ? unplaced[poolIdx] : fallback,
      from: 'unplaced',
      index: poolIdx,
      siblingCount: unplaced.length,
    };
  }, [activeMoveTarget, tiers, unplaced]);

  const totalPlaced = useMemo(
    () => TIER_SPECS.reduce((sum, spec) => sum + tiers[spec.letter].length, 0),
    [tiers],
  );

  const reducedMotion = effectiveMotion === 'reduced';

  const headerActions = (
    <div className="flex flex-wrap items-center gap-2">
      <div aria-live="polite" className="flex items-center">
        {saveStatus.kind === 'saving' && (
          <span className="font-mono-score inline-flex min-h-9 items-center gap-1.5 rounded-[10px] border border-[var(--app-edge)] bg-[var(--facet-surface)] px-3 text-xs text-[var(--facet-text-muted)]">
            <Loader2 aria-hidden="true" className={`size-3.5 ${reducedMotion ? '' : 'animate-spin'}`} />
            Saving...
          </span>
        )}
        {saveStatus.kind === 'saved' && (
          <span className="font-mono-score inline-flex min-h-9 items-center gap-1.5 rounded-[10px] border border-[var(--app-status-success-border)] bg-[var(--app-status-success-bg)] px-3 text-xs text-[var(--app-status-success-fg)]">
            <Check aria-hidden="true" className="size-3.5" />
            Saved
          </span>
        )}
        {saveStatus.kind === 'error' && (
          <button
            type="button"
            onClick={retrySave}
            className="app-btn-danger inline-flex min-h-9 items-center gap-1.5 px-3 text-xs"
          >
            <RotateCcw aria-hidden="true" className="size-3.5" />
            Retry save
          </button>
        )}
      </div>

      {isCompactViewport && !initialLoading && !initialError && (
        <button
          type="button"
          onClick={() => setMobilePoolOpen(true)}
          className="app-btn-secondary inline-flex min-h-10 items-center gap-2 px-3.5 text-xs lg:hidden"
        >
          <Layers aria-hidden="true" className="size-3.5 text-[var(--app-accent-fg)]" />
          <span>Unplaced Pool ({unplaced.length})</span>
        </button>
      )}
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-[1120px] space-y-6">
      <PageHeader
        title="Personal Tier List"
        description="Private to your account. Drag cards between tiers or tap any card to place, move, or reorder."
        actions={headerActions}
      />

      {saveStatus.kind === 'error' && (
        <StatusBanner
          tone="danger"
          title="Could not save tier changes"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={retrySave}
                className="app-btn-secondary min-h-9 px-3 text-xs"
              >
                Retry save
              </button>
              <button
                type="button"
                onClick={discardChanges}
                className="app-btn-ghost min-h-9 px-3 text-xs text-[var(--app-status-danger-fg)]"
              >
                Discard changes
              </button>
            </div>
          }
        >
          {saveStatus.message}
        </StatusBanner>
      )}

      {initialLoading ? (
        <div
          aria-busy="true"
          aria-label="Loading tier list"
          className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12"
        >
          <div className="app-panel divide-y divide-[var(--app-edge)] overflow-hidden lg:col-span-8">
            {TIER_SPECS.map((spec) => (
              <div
                key={spec.letter}
                className={`h-[72px] bg-[var(--facet-surface)] ${reducedMotion ? '' : 'animate-pulse'}`}
              />
            ))}
          </div>
          <div
            className={`app-panel h-[420px] lg:col-span-4 ${reducedMotion ? '' : 'animate-pulse'}`}
          />
        </div>
      ) : initialError ? (
        <StatusBanner
          tone="danger"
          title="Tier list unavailable"
          action={
            <button
              type="button"
              onClick={() => void fetchBoard(poolQuery, 'initial')}
              className="app-btn-secondary min-h-9 shrink-0 px-3.5 text-xs"
            >
              Retry
            </button>
          }
        >
          {initialError}
        </StatusBanner>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <section aria-label="Tier board" className="space-y-2.5 lg:col-span-8">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-sm font-semibold tracking-[-0.01em] text-[var(--facet-text)]">
                Tiers S–F
              </h2>
              <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">
                {totalPlaced} placed
              </span>
            </div>

            <div className="app-panel divide-y divide-[var(--app-edge)] overflow-hidden">
              {TIER_SPECS.map((spec) => {
                const items = tiers[spec.letter];
                const isDropActive = dragOverDest === spec.letter;

                return (
                  <div
                    key={spec.letter}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverDest !== spec.letter) setDragOverDest(spec.letter);
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                        setDragOverDest((prev) => (prev === spec.letter ? null : prev));
                      }
                    }}
                    onDrop={(e) => handleDropOnDest(e, spec.letter)}
                    className={`flex min-h-[68px] flex-col transition-colors sm:flex-row ${
                      isDropActive
                        ? 'bg-[var(--app-accent-tint)] ring-2 ring-[var(--app-accent-fg)] ring-inset'
                        : ''
                    }`}
                  >
                    <div
                      aria-label={`Tier ${spec.letter}`}
                      className="font-display flex shrink-0 items-center justify-between border-b px-3.5 py-2 text-lg font-bold select-none sm:w-16 sm:flex-col sm:justify-center sm:gap-0.5 sm:border-r sm:border-b-0 sm:px-2 sm:py-3 sm:text-xl"
                      style={{
                        backgroundColor: `var(${spec.bgVar})`,
                        color: `var(${spec.fgVar})`,
                        borderColor: `var(${spec.borderVar})`,
                      }}
                    >
                      <span>{spec.letter}</span>
                      <span className="font-mono-score text-[11px] font-medium opacity-80">
                        {items.length}
                      </span>
                    </div>

                    <div className="flex flex-1 flex-wrap items-center gap-2 px-3 py-2.5">
                      {items.length === 0 ? (
                        <span
                          className={`px-1 text-xs ${
                            draggingId
                              ? 'font-medium text-[var(--app-accent-fg)]'
                              : 'text-[var(--facet-text-muted)]'
                          }`}
                        >
                          {draggingId ? 'Drop here' : 'Empty'}
                        </span>
                      ) : (
                        items.map((item, idx) => (
                          <motion.div
                            key={item.profileId}
                            layout={!reducedMotion}
                            transition={{ duration: 0.16, ease: 'easeOut' }}
                            className="max-w-full"
                          >
                            <div
                              draggable
                              onDragStart={(e) => handleDragStart(e, item.profileId)}
                              onDragEnd={handleDragEnd}
                              className={`flex max-w-full items-center gap-0.5 rounded-xl border bg-[var(--facet-bg)] p-1 transition-colors ${
                                draggingId === item.profileId
                                  ? 'border-[var(--app-accent-fg)] opacity-60'
                                  : 'border-[var(--app-edge)] hover:border-[var(--app-edge-strong)]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => openMoveDialog(item)}
                                onKeyDown={(e) => {
                                  if (e.key === 'ArrowLeft' && idx > 0) {
                                    e.preventDefault();
                                    nudgeWithinTier(spec.letter, item.profileId, -1);
                                  } else if (e.key === 'ArrowRight' && idx < items.length - 1) {
                                    e.preventDefault();
                                    nudgeWithinTier(spec.letter, item.profileId, 1);
                                  }
                                }}
                                aria-label={`Move ${item.displayName}, currently in Tier ${spec.letter}`}
                                className="flex min-h-9 min-w-0 cursor-grab items-center gap-2 rounded-lg px-2 py-1 text-left transition-colors hover:bg-[var(--facet-surface-elevated)] active:cursor-grabbing"
                              >
                                <GripVertical
                                  aria-hidden="true"
                                  className="hidden size-3.5 shrink-0 text-[var(--facet-text-muted)]/60 sm:block"
                                />
                                <Avatar
                                  decorative
                                  size="xs"
                                  seed={item.avatarSeed}
                                  name={item.displayName}
                                  avatarUrl={item.avatarUrl}
                                  hasAvatar={item.hasAvatar}
                                />
                                <span className="max-w-[132px] truncate text-xs font-semibold text-[var(--facet-text)]">
                                  {item.displayName}{' '}<GenderIcon gender={item.gender} />
                                </span>
                              </button>

                              <div className="flex shrink-0 items-center">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => nudgeWithinTier(spec.letter, item.profileId, -1)}
                                  aria-label={`Move ${item.displayName} left in Tier ${spec.letter}`}
                                  className="app-btn-ghost grid h-9 w-9 place-items-center"
                                >
                                  <ArrowLeft aria-hidden="true" className="size-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === items.length - 1}
                                  onClick={() => nudgeWithinTier(spec.letter, item.profileId, 1)}
                                  aria-label={`Move ${item.displayName} right in Tier ${spec.letter}`}
                                  className="app-btn-ghost grid h-9 w-9 place-items-center"
                                >
                                  <ArrowRight aria-hidden="true" className="size-3.5" />
                                </button>
                              </div>
                            </div>
                          </motion.div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <aside
            aria-label="Unplaced profiles"
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (dragOverDest !== 'unplaced') setDragOverDest('unplaced');
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setDragOverDest((prev) => (prev === 'unplaced' ? null : prev));
              }
            }}
            onDrop={(e) => handleDropOnDest(e, 'unplaced')}
            className="hidden space-y-2.5 lg:sticky lg:top-6 lg:col-span-4 lg:block"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-sm font-semibold tracking-[-0.01em] text-[var(--facet-text)]">
                Unplaced Pool
              </h2>
              <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">
                {unplaced.length} shown
              </span>
            </div>

            <div
              className={`app-panel p-4 transition-colors ${
                dragOverDest === 'unplaced'
                  ? 'bg-[var(--app-accent-tint)] ring-2 ring-[var(--app-accent-fg)]'
                  : ''
              }`}
            >
              <UnplacedPoolContent
                items={unplaced}
                query={poolQuery}
                onQueryChange={setPoolQuery}
                searching={poolSearching}
                refilling={poolRefilling}
                error={poolError}
                onRetrySearch={() => void fetchBoard(poolQuery, 'pool')}
                onPlace={openMoveDialog}
                onDragStartItem={handleDragStart}
                onDragEndItem={handleDragEnd}
              />
            </div>
          </aside>
        </div>
      )}

      <GatedNotice compact title="Automatic Group Tiers" />

      {isCompactViewport && (
        <Dialog
          open={mobilePoolOpen}
          onClose={() => setMobilePoolOpen(false)}
          variant="sheet"
          size="md"
          title="Unplaced Pool"
          description="Select any profile to assign it to a tier."
        >
          <UnplacedPoolContent
            items={unplaced}
            query={poolQuery}
            onQueryChange={setPoolQuery}
            searching={poolSearching}
            refilling={poolRefilling}
            error={poolError}
            onRetrySearch={() => void fetchBoard(poolQuery, 'pool')}
            onPlace={openMoveDialog}
            onDragStartItem={handleDragStart}
            onDragEndItem={handleDragEnd}
            listMaxHeightClass="max-h-[55dvh]"
          />
        </Dialog>
      )}

      <Dialog
        open={activeMoveLocation !== null}
        onClose={() => setActiveMoveTarget(null)}
        size="sm"
        title={activeMoveLocation?.from === 'unplaced' ? 'Place in tier' : 'Move profile'}
        description="Assign this profile to a tier or adjust its order."
      >
        {activeMoveLocation && (() => {
          const currentTier = activeMoveLocation.from === 'unplaced' ? null : activeMoveLocation.from;
          return (
            <div className="space-y-4">
              <div className="app-panel-subtle flex items-center gap-3 p-3">
                <Avatar
                  decorative
                  size="sm"
                  seed={activeMoveLocation.item.avatarSeed}
                  name={activeMoveLocation.item.displayName}
                  avatarUrl={activeMoveLocation.item.avatarUrl}
                  hasAvatar={activeMoveLocation.item.hasAvatar}
                />
                <div className="min-w-0 flex-1">
                  <p className="font-display truncate text-sm font-bold text-[var(--facet-text)]">
                    {activeMoveLocation.item.displayName}{' '}<GenderIcon gender={activeMoveLocation.item.gender} />
                  </p>
                  <p className="truncate text-xs text-[var(--facet-text-muted)]">
                    {currentTier === null
                      ? activeMoveLocation.item.categoryName || 'Unplaced'
                      : `Tier ${currentTier} · #${activeMoveLocation.index + 1} of ${activeMoveLocation.siblingCount}`}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {TIER_SPECS.map((spec) => {
                  const isCurrent = currentTier === spec.letter;
                  return (
                    <button
                      key={spec.letter}
                      type="button"
                      aria-pressed={isCurrent}
                      onClick={() => moveCardTo(activeMoveLocation.item.profileId, spec.letter)}
                      className={`font-display flex min-h-[46px] cursor-pointer items-center justify-center rounded-xl border text-sm font-bold transition-transform active:translate-y-px ${
                        isCurrent
                          ? 'ring-2 ring-[var(--app-accent-fg)] ring-offset-1 ring-offset-[var(--facet-surface)]'
                          : ''
                      }`}
                      style={{
                        backgroundColor: `var(${spec.bgVar})`,
                        color: `var(${spec.fgVar})`,
                        borderColor: `var(${spec.borderVar})`,
                      }}
                    >
                      Tier {spec.letter}
                    </button>
                  );
                })}
              </div>

              {currentTier !== null && (
                <div className="space-y-2 border-t border-[var(--app-edge)] pt-3">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={activeMoveLocation.index <= 0}
                      onClick={() =>
                        nudgeWithinTier(currentTier, activeMoveLocation.item.profileId, -1)
                      }
                      className="app-btn-secondary inline-flex min-h-10 items-center justify-center gap-1.5 px-3 text-xs"
                    >
                      <ArrowLeft aria-hidden="true" className="size-3.5" />
                      Move earlier
                    </button>
                    <button
                      type="button"
                      disabled={activeMoveLocation.index >= activeMoveLocation.siblingCount - 1}
                      onClick={() =>
                        nudgeWithinTier(currentTier, activeMoveLocation.item.profileId, 1)
                      }
                      className="app-btn-secondary inline-flex min-h-10 items-center justify-center gap-1.5 px-3 text-xs"
                    >
                      Move later
                      <ArrowRight aria-hidden="true" className="size-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => moveCardTo(activeMoveLocation.item.profileId, 'unplaced')}
                    className="app-btn-secondary min-h-10 w-full px-3 text-xs"
                  >
                    Remove to unplaced
                  </button>
                </div>
              )}
            </div>
          );
        })()}
      </Dialog>
    </div>
  );
}
