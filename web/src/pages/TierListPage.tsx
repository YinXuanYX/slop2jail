import { GenderIcon } from '../components/GenderIcon';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Layers,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Avatar } from '../components/Avatar';
import { Dialog } from '../components/ui/Dialog';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusBanner } from '../components/ui/StatusBanner';
import type { TierCardItem, TierLetter } from '../types/facet';

interface TierSpec {
  letter: TierLetter;
  /** Foam colour. S to C are the four blocks stacked on the desk. */
  foam: string;
}

const TIER_SPECS: readonly TierSpec[] = [
  { letter: 'S', foam: '#d7fc68' },
  { letter: 'A', foam: '#b49bff' },
  { letter: 'B', foam: '#72c5ff' },
  { letter: 'C', foam: '#6be1b0' },
  { letter: 'D', foam: '#ffb86b' },
  { letter: 'F', foam: '#ff8f8f' },
];

/** Hover and keyboard only. Touch reorders from the move dialog, where the targets are bigger. */
const nudgeClass =
  'absolute top-1/3 z-10 grid size-6 cursor-pointer place-items-center rounded-full bg-[var(--facet-text)] text-[var(--facet-bg)] opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:hidden';

const foamStyle = (foam: string) => ({ '--foam': foam }) as CSSProperties;

type TierMap = Record<TierLetter, TierCardItem[]>;
type DropTarget = TierLetter | 'unplaced';

type SaveStatus =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'saved' }
  | { kind: 'error'; message: string };

interface Board {
  tiers: TierMap;
  /** The server returns at most 40 of these, filtered by the search box. */
  unplaced: TierCardItem[];
}

/** Changes made by anyone in the group that alter what this board shows. */
const BOARD_EVENTS = new Set([
  'tiers_updated',
  'profile_created',
  'profile_updated',
  'profile_deleted',
  'profile_merged',
]);

interface ActiveMoveLocation {
  item: TierCardItem;
  from: DropTarget;
  index: number;
  siblingCount: number;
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
          className="app-input h-11 w-full pr-9 pl-9 text-[15px] placeholder:text-[var(--facet-text-muted)]"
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
          <p className="text-base font-bold">
            {query.trim()
              ? 'No matching unplaced profiles'
              : 'Everyone is placed'}
          </p>
          <p className="mt-1 text-sm text-[var(--facet-text-muted)]">
            {query.trim()
              ? 'Try another name or clear your search filter.'
              : 'Remove a profile from any tier to return it here.'}
          </p>
          {query.trim() && (
            <button
              type="button"
              onClick={() => onQueryChange('')}
              className="app-btn-secondary mt-3 min-h-9 px-3 text-sm"
            >
              Clear search
            </button>
          )}
        </div>
      ) : (
        <div
          aria-busy={searching || undefined}
          className={`divide-y divide-[var(--app-edge)] overflow-y-auto overscroll-contain ${listMaxHeightClass} ${
            searching ? 'opacity-65 transition-opacity' : ''
          }`}
        >
          {items.map((item) => (
            <div
              key={item.profileId}
              draggable
              onDragStart={(e) => onDragStartItem(e, item.profileId)}
              onDragEnd={onDragEndItem}
              className="flex items-center cursor-grab gap-3 py-2.5"
            >
              <Avatar
                decorative
                size="sm"
                seed={item.avatarSeed}
                name={item.displayName}
                avatarUrl={item.avatarUrl}
                hasAvatar={item.hasAvatar}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-bold">
                  {item.displayName}{' '}<GenderIcon gender={item.gender} />
                </p>
                <p className="truncate text-sm text-[var(--facet-text-muted)]">
                  {item.categoryName || 'Uncategorized'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onPlace(item)}
                className="app-btn-secondary min-h-9 shrink-0 px-3 text-sm"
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
  const { effectiveMotion, subscribeLive, sseConnected } = useApp();
  const isCompactViewport = useIsCompactViewport();

  const [board, setBoard] = useState<Board | null>(null);
  const [poolQuery, setPoolQuery] = useState('');
  const [poolSearching, setPoolSearching] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>({ kind: 'idle' });
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverDest, setDragOverDest] = useState<DropTarget | null>(null);
  const [activeMoveTarget, setActiveMoveTarget] = useState<{
    profileId: string;
    fallback: TierCardItem;
  } | null>(null);
  const [mobilePoolOpen, setMobilePoolOpen] = useState(false);

  const boardRef = useRef<Board | null>(null);
  const serverBoardRef = useRef<Board | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const unsavedRef = useRef(0);
  const saveErrorRef = useRef<string | null>(null);
  const draggingRef = useRef(false);

  const showBoard = useCallback((next: Board | null) => {
    boardRef.current = next;
    setBoard(next);
  }, []);

  const loadBoard = useCallback(async () => {
    requestRef.current?.abort();
    const controller = (requestRef.current = new AbortController());
    const query = poolQuery.trim();
    try {
      const res = await apiFetch<Board>(`/api/tiers${query ? `?q=${encodeURIComponent(query)}` : ''}`, {
        signal: controller.signal,
      });
      // A card in hand or a move still being saved is newer than this response. Both reload when they finish.
      if (controller.signal.aborted || unsavedRef.current > 0 || draggingRef.current) return;
      serverBoardRef.current = res;
      showBoard(res);
      setLoadError(null);
    } catch (err) {
      if (controller.signal.aborted) return;
      setLoadError(err instanceof ApiError ? err.message : 'Could not load the tier list.');
    } finally {
      if (!controller.signal.aborted) setPoolSearching(false);
    }
  }, [poolQuery, showBoard]);

  const loadBoardRef = useRef(loadBoard);
  useEffect(() => {
    loadBoardRef.current = loadBoard;
  }, [loadBoard]);

  // Reruns when the live connection returns, to pick up moves made while it was down.
  useEffect(() => {
    setPoolSearching(true);
    const timer = window.setTimeout(() => void loadBoard(), poolQuery ? 160 : 0);
    return () => window.clearTimeout(timer);
  }, [loadBoard, poolQuery, sseConnected]);

  useEffect(() => () => requestRef.current?.abort(), []);

  useEffect(
    () =>
      subscribeLive((ev) => {
        if (BOARD_EVENTS.has(ev.type)) void loadBoardRef.current();
      }),
    [subscribeLive],
  );

  const queueSave = useCallback(
    (profileId: string, init: RequestInit) => {
      unsavedRef.current += 1;
      setSaveStatus({ kind: 'saving' });
      saveQueueRef.current = saveQueueRef.current
        .then(() => apiFetch(`/api/tiers/${encodeURIComponent(profileId)}`, init))
        .catch((err: unknown) => {
          saveErrorRef.current = err instanceof ApiError ? err.message : 'Try again in a moment.';
        })
        .then(() => {
          unsavedRef.current -= 1;
          if (unsavedRef.current > 0) return;
          const message = saveErrorRef.current;
          saveErrorRef.current = null;
          if (message) showBoard(serverBoardRef.current);
          setSaveStatus(message ? { kind: 'error', message } : { kind: 'saved' });
          void loadBoardRef.current();
        });
    },
    [showBoard],
  );

  const moveCard = useCallback(
    (profileId: string, dest: DropTarget, position?: number) => {
      const current = boardRef.current;
      if (!current) return;
      const card = [...Object.values(current.tiers).flat(), ...current.unplaced].find(
        (item) => item.profileId === profileId,
      );
      if (!card) return;

      const without = (items: TierCardItem[]) => items.filter((item) => item.profileId !== profileId);
      const next: Board = {
        tiers: {
          S: without(current.tiers.S),
          A: without(current.tiers.A),
          B: without(current.tiers.B),
          C: without(current.tiers.C),
          D: without(current.tiers.D),
          F: without(current.tiers.F),
        },
        unplaced: without(current.unplaced),
      };
      if (dest === 'unplaced') {
        next.unplaced.unshift(card);
        queueSave(profileId, { method: 'DELETE' });
      } else {
        const at = position ?? next.tiers[dest].length;
        next.tiers[dest].splice(at, 0, card);
        queueSave(profileId, { method: 'PUT', body: JSON.stringify({ tier: dest, position: at }) });
      }
      showBoard(next);
    },
    [queueSave, showBoard],
  );

  const moveCardTo = useCallback(
    (profileId: string, dest: DropTarget) => {
      setActiveMoveTarget(null);
      const current = boardRef.current;
      const destItems = dest === 'unplaced' ? current?.unplaced : current?.tiers[dest];
      if (destItems?.some((item) => item.profileId === profileId)) return;
      moveCard(profileId, dest);
    },
    [moveCard],
  );

  const nudgeWithinTier = useCallback(
    (tier: TierLetter, profileId: string, delta: -1 | 1) => {
      const items = boardRef.current?.tiers[tier] ?? [];
      const index = items.findIndex((item) => item.profileId === profileId);
      const target = index + delta;
      if (index < 0 || target < 0 || target >= items.length) return;
      moveCard(profileId, tier, target);
    },
    [moveCard],
  );

  const handleDragStart = useCallback((event: DragEvent<HTMLDivElement>, profileId: string) => {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', profileId);
    draggingRef.current = true;
    setDraggingId(profileId);
  }, []);

  const handleDragEnd = useCallback(() => {
    draggingRef.current = false;
    setDraggingId(null);
    setDragOverDest(null);
    void loadBoardRef.current();
  }, []);

  const handleDropOnDest = useCallback(
    (event: DragEvent<HTMLElement>, dest: DropTarget) => {
      event.preventDefault();
      const pid = event.dataTransfer.getData('text/plain') || draggingId;
      handleDragEnd();
      if (pid) moveCardTo(pid, dest);
    },
    [draggingId, handleDragEnd, moveCardTo],
  );

  const openMoveDialog = useCallback((item: TierCardItem) => {
    setMobilePoolOpen(false);
    setActiveMoveTarget({ profileId: item.profileId, fallback: item });
  }, []);

  const activeMoveLocation = useMemo<ActiveMoveLocation | null>(() => {
    if (!activeMoveTarget || !board) return null;
    const { tiers, unplaced } = board;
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
  }, [activeMoveTarget, board]);

  const unplaced = board?.unplaced ?? [];
  const totalPlaced = board ? Object.values(board.tiers).flat().length : 0;

  const reducedMotion = effectiveMotion === 'reduced';

  const headerActions = (
    <div className="flex flex-wrap items-center gap-2">
      <div aria-live="polite" className="flex items-center">
        {saveStatus.kind === 'saving' && (
          <span className="inline-flex min-h-9 items-center gap-1.5 px-1 text-sm text-[var(--facet-text-muted)]">
            <Loader2 aria-hidden="true" className={`size-3.5 ${reducedMotion ? '' : 'animate-spin'}`} />
            Saving...
          </span>
        )}
        {saveStatus.kind === 'saved' && (
          <span className="inline-flex min-h-9 items-center gap-1.5 px-1 text-sm text-[var(--app-status-success-fg)]">
            <Check aria-hidden="true" className="size-3.5" />
            Saved
          </span>
        )}
      </div>

      {isCompactViewport && board && (
        <button
          type="button"
          onClick={() => setMobilePoolOpen(true)}
          className="app-btn-secondary inline-flex min-h-10 items-center gap-2 px-3.5 text-sm lg:hidden"
        >
          <Layers aria-hidden="true" className="size-3.5 text-[var(--app-accent-fg)]" />
          <span>Waiting ({unplaced.length})</span>
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-10">
      <PageHeader
        title="Tier List"
        object="/tiers"
        description="One list for the whole group. Anyone can move anyone, and everyone sees it happen. Drag people between blocks, or tap one to place it."
        actions={headerActions}
      />

      {saveStatus.kind === 'error' && (
        <StatusBanner
          tone="danger"
          title="That move was not saved"
          action={
            <button
              type="button"
              onClick={() => setSaveStatus({ kind: 'idle' })}
              className="app-btn-secondary min-h-9 shrink-0 px-3 text-sm"
            >
              Dismiss
            </button>
          }
        >
          {saveStatus.message}
        </StatusBanner>
      )}

      {!board && !loadError ? (
        <div
          aria-busy="true"
          aria-label="Loading tier list"
          className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12"
        >
          <div className="space-y-4 lg:col-span-8">
            {TIER_SPECS.map((spec) => (
              <div key={spec.letter} className={`tray h-[104px] ${reducedMotion ? '' : 'animate-pulse'}`} />
            ))}
          </div>
          <div
            className={`app-panel h-[420px] lg:col-span-4 ${reducedMotion ? '' : 'animate-pulse'}`}
          />
        </div>
      ) : !board ? (
        <StatusBanner
          tone="danger"
          title="Tier list unavailable"
          action={
            <button
              type="button"
              onClick={() => void loadBoard()}
              className="app-btn-secondary min-h-9 shrink-0 px-3.5 text-sm"
            >
              Retry
            </button>
          }
        >
          {loadError}
        </StatusBanner>
      ) : (
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          <section aria-label="Tier board" className="lg:col-span-8">
            <div className="space-y-4">
              {TIER_SPECS.map((spec) => {
                const items = board.tiers[spec.letter];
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
                    className={`flex min-h-[104px] gap-2 rounded-xl transition-shadow sm:gap-3 ${
                      isDropActive ? 'shadow-[0_0_0_3px_var(--app-accent-fg)]' : ''
                    }`}
                  >
                    <div
                      aria-label={`Tier ${spec.letter}`}
                      style={foamStyle(spec.foam)}
                      className="foam mb-[7px] grid w-16 shrink-0 place-items-center select-none sm:w-28"
                    >
                      <span className="font-display text-[44px] leading-none font-black tracking-[-0.04em] sm:text-[64px]">
                        {spec.letter}
                      </span>
                    </div>

                    <div className="tray flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-3 px-3 py-3 sm:px-4">
                      {items.length === 0 ? (
                        <span
                          className={`px-1 text-[15px] ${
                            draggingId ? 'font-semibold text-[var(--app-accent-fg)]' : 'text-[var(--facet-text-muted)]'
                          }`}
                        >
                          {draggingId ? 'Drop here' : 'Nobody here yet'}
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
                              className={`group relative w-[76px] sm:w-[84px] ${draggingId === item.profileId ? 'opacity-40' : ''}`}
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
                                title={`${item.displayName}. Click to move, arrow keys to reorder.`}
                                className="paper sheet block w-full cursor-grab p-1.5 pb-1 transition-transform duration-150 hover:-translate-y-1 hover:rotate-[-1.5deg] active:cursor-grabbing"
                              >
                                <Avatar
                                  decorative
                                  seed={item.avatarSeed}
                                  name={item.displayName}
                                  avatarUrl={item.avatarUrl}
                                  hasAvatar={item.hasAvatar}
                                  className="!aspect-square !h-auto !w-full"
                                />
                                <span className="mt-1 block truncate text-center text-[13px] leading-tight font-bold">
                                  {item.displayName.split(' ')[0]}
                                </span>
                              </button>
                              {idx > 0 && (
                                <button
                                  type="button"
                                  onClick={() => nudgeWithinTier(spec.letter, item.profileId, -1)}
                                  aria-label={`Move ${item.displayName} left in Tier ${spec.letter}`}
                                  className={`${nudgeClass} -left-2.5`}
                                >
                                  <ArrowLeft aria-hidden="true" className="size-3.5" />
                                </button>
                              )}
                              {idx < items.length - 1 && (
                                <button
                                  type="button"
                                  onClick={() => nudgeWithinTier(spec.letter, item.profileId, 1)}
                                  aria-label={`Move ${item.displayName} right in Tier ${spec.letter}`}
                                  className={`${nudgeClass} -right-2.5`}
                                >
                                  <ArrowRight aria-hidden="true" className="size-3.5" />
                                </button>
                              )}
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
            className="hidden lg:sticky lg:top-6 lg:col-span-4 lg:block"
          >
            <div
              className={`paper sheet p-5 ${
                dragOverDest === 'unplaced' ? 'shadow-[0_0_0_3px_var(--facet-accent)]' : ''
              }`}
            >
              <div className="rule mb-4 flex items-baseline justify-between gap-2 pb-2.5">
                <h2 className="font-display text-xl font-extrabold tracking-[-0.03em]">Waiting</h2>
                <span className="text-[15px]">
                  {unplaced.length} left, {totalPlaced} placed
                </span>
              </div>
              <UnplacedPoolContent
                items={unplaced}
                query={poolQuery}
                onQueryChange={setPoolQuery}
                searching={poolSearching}
                error={loadError}
                onRetrySearch={() => void loadBoard()}
                onPlace={openMoveDialog}
                onDragStartItem={handleDragStart}
                onDragEndItem={handleDragEnd}
              />
            </div>
          </aside>
        </div>
      )}

      {isCompactViewport && (
        <Dialog
          open={mobilePoolOpen}
          onClose={() => setMobilePoolOpen(false)}
          variant="sheet"
          size="md"
          title="Waiting"
          description="Select any profile to assign it to a tier."
        >
          <UnplacedPoolContent
            items={unplaced}
            query={poolQuery}
            onQueryChange={setPoolQuery}
            searching={poolSearching}
            error={loadError}
            onRetrySearch={() => void loadBoard()}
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
                  <p className="truncate text-sm text-[var(--facet-text-muted)]">
                    {currentTier === null
                      ? activeMoveLocation.item.categoryName || 'Unplaced'
                      : `Tier ${currentTier} · #${activeMoveLocation.index + 1} of ${activeMoveLocation.siblingCount}`}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-x-2.5 gap-y-4 pb-2">
                {TIER_SPECS.map((spec) => {
                  const isCurrent = currentTier === spec.letter;
                  return (
                    <button
                      key={spec.letter}
                      type="button"
                      aria-pressed={isCurrent}
                      onClick={() => moveCardTo(activeMoveLocation.item.profileId, spec.letter)}
                      className={`foam font-display flex min-h-14 cursor-pointer items-center justify-center text-lg font-extrabold transition-transform active:translate-y-1 ${
                        isCurrent
                          ? 'outline-3 outline-offset-2 outline-[var(--facet-text)]'
                          : ''
                      }`}
                      style={foamStyle(spec.foam)}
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
                      className="app-btn-secondary inline-flex min-h-10 items-center justify-center gap-1.5 px-3 text-sm"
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
                      className="app-btn-secondary inline-flex min-h-10 items-center justify-center gap-1.5 px-3 text-sm"
                    >
                      Move later
                      <ArrowRight aria-hidden="true" className="size-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => moveCardTo(activeMoveLocation.item.profileId, 'unplaced')}
                    className="app-btn-secondary min-h-10 w-full px-3 text-sm"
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
