import { GenderIcon } from '../components/GenderIcon';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  History,
  Minus,
  Search,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '../lib/api';
import { ATTRIBUTES, formatScore } from '../lib/attributes';
import { useApp } from '../context/AppContext';
import { Avatar } from '../components/Avatar';
import { GatedNotice } from '../components/GatedNotice';
import { PageHeader } from '../components/ui/PageHeader';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { StatusBanner } from '../components/ui/StatusBanner';
import type { AttributeKey, LeaderboardEntry } from '../types/facet';

type LeaderboardAttribute = AttributeKey | 'overall';
type LeaderboardScope = 'group' | 'personal';

interface LeaderboardResp {
  attribute: string;
  scope?: LeaderboardScope;
  gated: boolean;
  reason?: string;
  entries: LeaderboardEntry[];
  total: number;
  page?: number;
  pageSize?: number;
  totalPages?: number;
}

/** Rows are only ever rendered for the (attribute, scope) query that produced them. */
interface LeaderboardResult {
  key: string;
  data: LeaderboardResp | null;
  error: string | null;
}

interface HistoryPointRaw {
  profileId: string;
  displayName: string;
  rank: number;
  score: number;
  ratingCount: number;
  capturedAt: string;
}

interface HistorySeries {
  profileId: string;
  displayName: string;
  legendLabel: string;
  latestRank: number;
}

type HistoryChartRow = Record<string, string | number> & {
  capturedAt: string;
  label: string;
};

interface HistoryChartData {
  rows: HistoryChartRow[];
  series: HistorySeries[];
}

const PAGE_SIZE = 25;

const SCOPE_OPTIONS = [
  { value: 'group', label: 'Group' },
  { value: 'personal', label: 'Personal' },
] as const;

const HISTORY_SERIES_COLORS = [
  'var(--app-chart-1)',
  'var(--app-chart-2)',
  'var(--app-chart-3)',
  'var(--app-chart-4)',
  'var(--app-secondary-fg)',
] as const;

const LIVE_EVENT_TYPES = new Set([
  'profile_created',
  'profile_updated',
  'profile_deleted',
  'profile_merged',
  'rating_updated',
  'rating_deleted',
]);

const ATTRIBUTE_TAB_OPTIONS: readonly { value: LeaderboardAttribute; label: string }[] = [
  ...ATTRIBUTES.map((attr) => ({ value: attr.key as LeaderboardAttribute, label: attr.label })),
  { value: 'overall', label: 'Overall (Gated)' },
];

function formatSnapshotTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildHistoryChart(points: readonly HistoryPointRaw[]): HistoryChartData {
  if (points.length === 0) {
    return { rows: [], series: [] };
  }

  const byTime = new Map<string, HistoryChartRow>();
  for (const pt of points) {
    const existing = byTime.get(pt.capturedAt) ?? {
      capturedAt: pt.capturedAt,
      label: formatSnapshotTime(pt.capturedAt),
    };
    existing[pt.profileId] = pt.rank;
    byTime.set(pt.capturedAt, existing);
  }

  const rows = Array.from(byTime.values()).slice(-20);
  const visibleTimestamps = new Set(rows.map((row) => row.capturedAt));

  const latestByProfile = new Map<string, { displayName: string; latestRank: number }>();
  for (const pt of points) {
    if (!visibleTimestamps.has(pt.capturedAt)) continue;
    latestByProfile.set(pt.profileId, {
      displayName: pt.displayName,
      latestRank: pt.rank,
    });
  }

  const topProfiles = Array.from(latestByProfile.entries())
    .map(([profileId, meta]) => ({
      profileId,
      displayName: meta.displayName,
      latestRank: meta.latestRank,
    }))
    .sort((a, b) => a.latestRank - b.latestRank || a.displayName.localeCompare(b.displayName))
    .slice(0, 5);

  const nameCounts = new Map<string, number>();
  for (const item of topProfiles) {
    nameCounts.set(item.displayName, (nameCounts.get(item.displayName) ?? 0) + 1);
  }

  const series: HistorySeries[] = topProfiles.map((item) => {
    const isDuplicate = (nameCounts.get(item.displayName) ?? 0) > 1;
    const suffix = item.profileId.slice(-4);
    return {
      ...item,
      legendLabel: isDuplicate ? `${item.displayName} (${suffix})` : item.displayName,
    };
  });

  return { rows, series };
}

function MovementIndicator({ movement }: { movement: number }) {
  if (movement === 0) {
    return (
      <span
        title="Unchanged from prior snapshot"
        className="font-mono-score inline-flex items-center gap-0.5 text-sm text-[var(--facet-text-muted)]"
      >
        <Minus aria-hidden="true" className="h-3 w-3" />
        <span>0</span>
      </span>
    );
  }

  if (movement > 0) {
    return (
      <span
        title={`Up ${movement} from prior snapshot`}
        className="font-mono-score inline-flex items-center gap-0.5 text-sm font-semibold text-[var(--app-status-success-fg)]"
      >
        <ArrowUp aria-hidden="true" className="h-3 w-3" />
        <span>+{movement}</span>
      </span>
    );
  }

  return (
    <span
      title={`Down ${Math.abs(movement)} from prior snapshot`}
      className="font-mono-score inline-flex items-center gap-0.5 text-sm font-semibold text-[var(--app-status-danger-fg)]"
    >
      <ArrowDown aria-hidden="true" className="h-3 w-3" />
      <span>{movement}</span>
    </span>
  );
}

const rankLabel = (entry: LeaderboardEntry) =>
  entry.tied ? `Tied for rank ${entry.rank}` : `Rank ${entry.rank}`;

/** Second, first, third: the order the steps stand in, with first place tallest. */
const PODIUM = [
  { order: 'order-2', step: 'h-36 sm:h-40', photo: 'w-[92%] sm:w-44', digit: 'text-[84px] sm:text-[104px]' },
  { order: 'order-1', step: 'h-24 sm:h-28', photo: 'w-[84%] sm:w-38', digit: 'text-[60px] sm:text-[76px]' },
  { order: 'order-3', step: 'h-16 sm:h-20', photo: 'w-[84%] sm:w-38', digit: 'text-[46px] sm:text-[56px]' },
] as const;

function PodiumPlace({
  entry,
  place,
  showMovement,
}: {
  entry: LeaderboardEntry;
  place: number;
  showMovement: boolean;
}) {
  const spec = PODIUM[place];
  return (
    <li className={`${spec.order} min-w-0`}>
      <Link to={`/profiles/${entry.profileId}`} aria-label={`${rankLabel(entry)}: ${entry.displayName}, ${formatScore(entry.score, 1)}`} className="group flex flex-col items-center">
        <span className={`paper sheet relative z-10 mb-[-6px] block p-2 transition-transform duration-200 group-hover:-translate-y-2 sm:p-3 ${spec.photo}`}>
          <Avatar
            decorative
            seed={entry.avatarSeed}
            name={entry.displayName}
            avatarUrl={entry.avatarUrl}
            hasAvatar={entry.hasAvatar}
            className="!aspect-square !h-auto !w-full"
          />
          <span className="font-display mt-2 block text-center text-[13px] leading-tight font-extrabold tracking-[-0.025em] sm:text-[17px]">
            {entry.displayName} <GenderIcon gender={entry.gender} />
          </span>
          <span className="font-mono-score mt-1 block text-center text-2xl leading-none font-extrabold sm:text-[34px]">
            <span className={place === 0 ? 'marker' : undefined}>{formatScore(entry.score, 1)}</span>
          </span>
        </span>
        <span className={`podium-step flex w-full flex-col items-center justify-center ${spec.step}`}>
          <span className={`font-mono-score leading-[0.85] font-extrabold ${spec.digit}`}>
            {entry.tied ? '=' : ''}
            {entry.rank}
          </span>
          {showMovement && entry.movement !== null && (
            <span className="mt-1.5 rounded bg-black/45 px-1.5">
              <MovementIndicator movement={entry.movement} />
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}

function LadderRow({ entry, showMovement }: { entry: LeaderboardEntry; showMovement: boolean }) {
  return (
    <li className="border-b border-[var(--app-edge)]">
      <Link
        to={`/profiles/${entry.profileId}`}
        className="group flex items-center gap-4 py-3 transition-colors hover:bg-[var(--facet-surface)]/60 sm:gap-6 sm:px-3"
      >
        <span
          aria-label={rankLabel(entry)}
          className="font-mono-score w-11 shrink-0 text-[40px] leading-none font-extrabold text-[var(--facet-text-muted)] sm:w-14"
        >
          {entry.tied ? '=' : ''}
          {entry.rank}
        </span>
        <Avatar
          decorative
          seed={entry.avatarSeed}
          name={entry.displayName}
          avatarUrl={entry.avatarUrl}
          hasAvatar={entry.hasAvatar}
          className="!size-14"
        />
        <span className="min-w-0 flex-1 sm:w-56 sm:flex-none">
          <span className="font-display block truncate text-[17px] font-bold tracking-[-0.025em] group-hover:underline">
            {entry.displayName} <GenderIcon gender={entry.gender} />
          </span>
          <span className="flex items-center gap-2 truncate text-sm text-[var(--facet-text-muted)]">
            {entry.ratingCount} {entry.ratingCount === 1 ? 'rating' : 'ratings'}
            {showMovement && entry.movement !== null && <MovementIndicator movement={entry.movement} />}
          </span>
        </span>
        <span aria-hidden="true" className="scale hidden flex-1 sm:block">
          <i style={{ width: `${Math.max(0, Math.min(100, entry.score))}%`, '--fill': 'var(--app-secondary-fg)' } as CSSProperties} />
        </span>
        <span className="font-mono-score w-20 shrink-0 text-right text-[32px] leading-none font-bold">
          {formatScore(entry.score, 1)}
        </span>
      </Link>
    </li>
  );
}

export function LeaderboardPage() {
  const { categories, effectiveMotion, subscribeLive } = useApp();
  const [attribute, setAttribute] = useState<LeaderboardAttribute>('looks');
  const [scope, setScope] = useState<LeaderboardScope>('group');
  const [q, setQ] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [minCount, setMinCount] = useState('1');
  const [page, setPage] = useState(1);

  const [result, setResult] = useState<LeaderboardResult | null>(null);
  const [isFetching, setIsFetching] = useState(true);

  const [showHistory, setShowHistory] = useState(false);
  const [historyRaw, setHistoryRaw] = useState<HistoryPointRaw[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const leaderboardAbortRef = useRef<AbortController | null>(null);
  const historyAbortRef = useRef<AbortController | null>(null);
  const prevQueryRef = useRef(q);

  const reducedMotion = effectiveMotion === 'reduced';
  const isOverall = attribute === 'overall';
  const queryKey = `${attribute}:${scope}`;

  const loadLeaderboard = useCallback(async () => {
    leaderboardAbortRef.current?.abort();
    if (attribute === 'overall') {
      leaderboardAbortRef.current = null;
      setResult(null);
      setIsFetching(false);
      return;
    }

    const key = `${attribute}:${scope}`;
    const controller = new AbortController();
    leaderboardAbortRef.current = controller;
    setIsFetching(true);

    try {
      const params = new URLSearchParams({
        attribute,
        scope,
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });
      if (scope === 'group') {
        params.set('minCount', minCount);
      }
      if (q.trim()) {
        params.set('q', q.trim());
      }
      if (categoryId) {
        params.set('categoryId', categoryId);
      }

      const res = await apiFetch<LeaderboardResp>(`/api/leaderboard?${params.toString()}`, {
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      const resolvedTotalPages = Math.max(
        1,
        res.totalPages ?? Math.ceil((res.total || 0) / (res.pageSize || PAGE_SIZE)),
      );
      setResult({ key, data: res, error: null });

      if (page > resolvedTotalPages) {
        setPage(resolvedTotalPages);
      }
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      const message = err instanceof Error ? err.message : 'Could not load rankings.';
      // Keep rows only when they already belong to this query; never relabel another query's rows.
      setResult((prev) => ({
        key,
        data: prev && prev.key === key ? prev.data : null,
        error: message,
      }));
    } finally {
      if (!controller.signal.aborted) {
        setIsFetching(false);
      }
    }
  }, [attribute, scope, minCount, page, q, categoryId]);

  const loadHistory = useCallback(async () => {
    historyAbortRef.current?.abort();
    if (scope !== 'group' || !showHistory || attribute === 'overall') {
      historyAbortRef.current = null;
      setHistoryLoading(false);
      return;
    }

    const controller = new AbortController();
    historyAbortRef.current = controller;
    setHistoryLoading(true);
    setHistoryError(null);

    try {
      const res = await apiFetch<{ points?: HistoryPointRaw[] }>(
        `/api/leaderboard/history?attribute=${encodeURIComponent(attribute)}`,
        { signal: controller.signal },
      );

      if (controller.signal.aborted) return;
      setHistoryRaw(res.points || []);
      setHistoryError(null);
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      setHistoryError(err instanceof Error ? err.message : 'Could not load trend history.');
    } finally {
      if (!controller.signal.aborted) {
        setHistoryLoading(false);
      }
    }
  }, [scope, showHistory, attribute]);

  useEffect(() => {
    const queryChanged = prevQueryRef.current !== q;
    prevQueryRef.current = q;

    if (queryChanged) {
      const timer = window.setTimeout(() => {
        void loadLeaderboard();
      }, 150);
      return () => window.clearTimeout(timer);
    }

    void loadLeaderboard();
  }, [loadLeaderboard, q]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    return () => {
      leaderboardAbortRef.current?.abort();
      historyAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    return subscribeLive((ev) => {
      if (!LIVE_EVENT_TYPES.has(ev.type)) return;
      if (attribute !== 'overall') {
        void loadLeaderboard();
      }
      if (scope === 'group' && showHistory && attribute !== 'overall') {
        void loadHistory();
      }
    });
  }, [subscribeLive, attribute, scope, showHistory, loadLeaderboard, loadHistory]);

  const handleScopeChange = (nextScope: LeaderboardScope) => {
    setScope(nextScope);
    setPage(1);
    if (nextScope !== 'group') {
      historyAbortRef.current?.abort();
      setShowHistory(false);
      setHistoryRaw([]);
      setHistoryError(null);
    }
  };

  const handleAttributeChange = (nextAttr: LeaderboardAttribute) => {
    setAttribute(nextAttr);
    setPage(1);
  };

  const resetFilters = () => {
    setQ('');
    setCategoryId('');
    setMinCount('1');
    setPage(1);
  };

  const historyChart = useMemo(() => buildHistoryChart(historyRaw), [historyRaw]);

  const activeAttrMeta = ATTRIBUTES.find((a) => a.key === attribute);
  const resultForQuery = result && result.key === queryKey ? result : null;
  const data = resultForQuery?.data ?? null;
  const error = resultForQuery?.error ?? null;
  const entries = data?.entries ?? [];
  const total = data?.total ?? 0;
  const pageSize = data?.pageSize ?? PAGE_SIZE;
  const totalPages = Math.max(1, data?.totalPages ?? Math.ceil(total / pageSize));
  const rangeStart = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(total, page * pageSize);

  const isSwitchingQuery = resultForQuery === null;
  const isRefreshing = isFetching && !isSwitchingQuery;
  const hasActiveFilters = q.trim() !== '' || categoryId !== '' || (scope === 'group' && minCount !== '1');
  // The podium needs three people and an unfiltered first page to mean anything.
  const hasPodium = page === 1 && !hasActiveFilters && entries.length >= 3;
  const podium = hasPodium ? entries.slice(0, 3) : [];
  const ladder = hasPodium ? entries.slice(3) : entries;

  const isGated = isOverall || Boolean(data?.gated);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Rankings"
        object="/leaderboard"
        description={
          <>
            One ladder per attribute. Ties share a step, and people without ratings wait on the bench.
            {!isGated && isFetching && <span role="status" className="ml-2 text-[var(--app-accent-fg)]">Updating…</span>}
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl<LeaderboardAttribute>
          mode="tabs"
          idPrefix="leaderboard-attr"
          ariaLabel="Leaderboard attribute"
          value={attribute}
          onChange={handleAttributeChange}
          options={ATTRIBUTE_TAB_OPTIONS}
        />
        <SegmentedControl
          mode="radio"
          ariaLabel="Ranking scope"
          value={scope}
          onChange={handleScopeChange}
          options={SCOPE_OPTIONS}
        />
      </div>

      <div
        role="tabpanel"
        id={`leaderboard-attr-panel-${attribute}`}
        aria-labelledby={`leaderboard-attr-tab-${attribute}`}
        className="flex flex-col gap-10"
      >
        {isGated ? (
          <GatedNotice
            title="Overall Ranking Is Disabled"
            description={
              data?.reason ||
              'Overall rankings remain locked until the group agrees on a scoring formula and thresholds. Switch to any of the five attributes above for live group and personal rankings.'
            }
          />
        ) : (
          <>
            <div className="order-2">
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="relative min-w-[180px] flex-1">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--facet-text-muted)]"
                  />
                  <input
                    type="text"
                    inputMode="search"
                    aria-label="Search ranked profiles"
                    value={q}
                    onChange={(e) => {
                      setQ(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search ranked profiles..."
                    className="app-input h-11 w-full pr-9 pl-10 text-[15px] placeholder:text-[var(--facet-text-muted)]"
                  />
                  {q.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setQ('');
                        setPage(1);
                      }}
                      aria-label="Clear search"
                      className="app-btn-ghost absolute top-1/2 right-1 grid h-8 w-8 -translate-y-1/2 place-items-center"
                    >
                      <X aria-hidden="true" className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                  <select
                    aria-label="Filter by category"
                    value={categoryId}
                    onChange={(e) => {
                      setCategoryId(e.target.value);
                      setPage(1);
                    }}
                    className="app-input h-11 min-w-[136px] flex-1 px-3 text-sm sm:flex-none"
                  >
                    <option value="">All Categories</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>

                  {scope === 'group' && (
                    <select
                      aria-label="Minimum raters"
                      value={minCount}
                      onChange={(e) => {
                        setMinCount(e.target.value);
                        setPage(1);
                      }}
                      className="app-input h-11 min-w-[132px] flex-1 px-3 text-sm sm:flex-none"
                    >
                      <option value="1">Min raters: 1+</option>
                      <option value="2">Min raters: 2+</option>
                      <option value="3">Min raters: 3+</option>
                      <option value="5">Min raters: 5+</option>
                    </select>
                  )}

                  {scope === 'group' && (
                    <button
                      type="button"
                      aria-expanded={showHistory}
                      aria-controls="leaderboard-history-panel"
                      onClick={() => setShowHistory((prev) => !prev)}
                      className={`inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-[9px] border px-3.5 text-sm font-semibold transition-colors ${
                        showHistory
                          ? 'border-[var(--app-secondary-fg)]/50 bg-[var(--facet-surface-elevated)] text-[var(--app-secondary-fg)]'
                          : 'app-btn-secondary'
                      }`}
                    >
                      <History aria-hidden="true" className="h-4 w-4" />
                      <span>{showHistory ? 'Hide trend history' : 'Show trend history'}</span>
                      <ChevronDown
                        aria-hidden="true"
                        className={`h-3.5 w-3.5 transition-transform ${showHistory ? 'rotate-180' : ''}`}
                      />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {scope === 'group' && showHistory && (
              <section
                id="leaderboard-history-panel"
                aria-label="Group ranking trend history"
                className="app-panel order-3 space-y-3 p-4 sm:p-6"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="font-display text-xl font-extrabold tracking-[-0.03em]">
                      Top five in {activeAttrMeta?.label ?? attribute}, over time
                    </h2>
                    <p className="mt-1 text-[15px] text-[var(--facet-text-muted)]">
                      First place sits at the top. Each step is a saved rating, up to the last 20.
                    </p>
                  </div>
                </div>

                {historyError ? (
                  <StatusBanner
                    tone="danger"
                    compact
                    title="Could not load trend history"
                    action={
                      <button
                        type="button"
                        disabled={historyLoading}
                        onClick={() => void loadHistory()}
                        className="app-btn-secondary h-8 shrink-0 px-3 text-xs"
                      >
                        {historyLoading ? 'Retrying…' : 'Retry'}
                      </button>
                    }
                  >
                    {historyError}
                  </StatusBanner>
                ) : historyLoading ? (
                  <div
                    aria-busy="true"
                    className={`h-56 w-full rounded-xl bg-[var(--facet-surface-elevated)]/60 ${
                      reducedMotion ? '' : 'animate-pulse'
                    }`}
                  />
                ) : historyChart.rows.length === 0 ? (
                  <div className="app-panel-subtle px-4 py-6 text-center text-xs text-[var(--facet-text-muted)]">
                    Ranking snapshots accumulate automatically as group ratings are saved.
                  </div>
                ) : (
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={historyChart.rows} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--app-edge)" vertical={false} />
                        <XAxis
                          dataKey="label"
                          stroke="var(--facet-text-muted)"
                          tick={{ fill: 'var(--facet-text-muted)', fontSize: 13 }}
                          tickLine={false}
                          axisLine={{ stroke: 'var(--app-edge)' }}
                          minTickGap={24}
                        />
                        <YAxis
                          reversed
                          domain={[1, 5]}
                          ticks={[1, 2, 3, 4, 5]}
                          allowDecimals={false}
                          stroke="var(--facet-text-muted)"
                          tick={{ fill: 'var(--facet-text-muted)', fontSize: 13 }}
                          tickLine={false}
                          axisLine={{ stroke: 'var(--app-edge)' }}
                          tickFormatter={(value) => `#${String(value)}`}
                          width={32}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: 'var(--facet-surface)',
                            border: '1px solid var(--app-edge-strong)',
                            borderRadius: '10px',
                            color: 'var(--facet-text)',
                            fontSize: '14px',
                            boxShadow: 'var(--app-shadow-floating)',
                          }}
                          labelStyle={{
                            color: 'var(--facet-text-muted)',
                            marginBottom: '4px',
                            fontSize: '13px',
                          }}
                          itemStyle={{ color: 'var(--facet-text)', padding: '1px 0' }}
                          formatter={(value, name) => [`#${String(value)}`, String(name)]}
                        />
                        <Legend wrapperStyle={{ fontSize: '14px', paddingTop: '8px' }} />
                        {historyChart.series.map((series, idx) => (
                          <Line
                            key={series.profileId}
                            type="stepAfter"
                            dataKey={series.profileId}
                            name={series.legendLabel}
                            stroke={HISTORY_SERIES_COLORS[idx % HISTORY_SERIES_COLORS.length]}
                            strokeWidth={2}
                            strokeDasharray={idx === 4 ? '4 3' : undefined}
                            dot={{ r: 3, strokeWidth: 1.5, fill: 'var(--facet-surface)' }}
                            activeDot={{ r: 5 }}
                            connectNulls
                            isAnimationActive={effectiveMotion !== 'reduced'}
                          />
                        ))}
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>
            )}

            {error && (
              <StatusBanner
                tone="danger"
                title="Could not load rankings"
                action={
                  <button
                    type="button"
                    disabled={isFetching}
                    onClick={() => void loadLeaderboard()}
                    className="app-btn-secondary h-9 shrink-0 px-3 text-xs"
                  >
                    {isFetching ? 'Retrying…' : 'Retry'}
                  </button>
                }
              >
                {error}
              </StatusBanner>
            )}

            {isSwitchingQuery ? (
              <div
                aria-busy="true"
                aria-label="Loading standings"
                className={`order-1 divide-y divide-[var(--app-edge)] ${
                  reducedMotion ? '' : 'animate-pulse'
                }`}
              >
                {Array.from({ length: 8 }, (_, idx) => (
                  <div key={idx} className="flex items-center gap-3.5 px-4 py-3.5">
                    <div className="h-5 w-10 rounded bg-[var(--facet-surface-elevated)]" />
                    <div className="size-8 rounded-lg bg-[var(--facet-surface-elevated)]" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3.5 w-36 rounded bg-[var(--facet-surface-elevated)]" />
                      <div className="h-3 w-24 rounded bg-[var(--facet-surface-elevated)]/60" />
                    </div>
                    <div className="h-5 w-14 rounded bg-[var(--facet-surface-elevated)]" />
                  </div>
                ))}
              </div>
            ) : entries.length === 0 && !error ? (
              <div className="tray order-3 space-y-3 p-8 text-center sm:p-14">
                <h2 className="font-display text-2xl font-extrabold tracking-[-0.03em]">No ranked profiles match these filters</h2>
                <p className="mx-auto max-w-md text-sm text-[var(--facet-text-muted)]">
                  {scope === 'personal'
                    ? 'Profiles appear here once you have saved a personal rating for them.'
                    : 'Try lowering the minimum rater count or clearing your active search filters.'}
                </p>
                {hasActiveFilters && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="app-btn-secondary h-10 px-4 text-sm"
                    >
                      Reset filters
                    </button>
                  </div>
                )}
              </div>
            ) : entries.length > 0 ? (
              <>
                {podium.length > 0 && (
                  <ol
                    aria-label={`${activeAttrMeta?.label ?? attribute} podium`}
                    className={`order-1 mx-auto grid w-full max-w-4xl grid-cols-3 items-end transition-opacity duration-150 ${
                      isRefreshing ? 'opacity-65' : 'opacity-100'
                    }`}
                  >
                    {podium.map((entry, idx) => (
                      <PodiumPlace key={entry.profileId} entry={entry} place={idx} showMovement={scope === 'group'} />
                    ))}
                  </ol>
                )}
                {ladder.length > 0 && (
                  <ol
                    aria-label={`${activeAttrMeta?.label ?? attribute} standings`}
                    aria-busy={isRefreshing || undefined}
                    className={`order-3 border-t-2 border-[var(--app-edge-strong)] transition-opacity duration-150 ${
                      isRefreshing ? 'opacity-65' : 'opacity-100'
                    }`}
                  >
                    {ladder.map((entry) => (
                      <LadderRow key={entry.profileId} entry={entry} showMovement={scope === 'group'} />
                    ))}
                  </ol>
                )}
              </>
            ) : null}

            {totalPages > 1 && (
              <nav
                aria-label="Rankings pagination"
                className="order-4 flex flex-wrap items-center justify-between gap-3"
              >
                <span className="text-sm text-[var(--facet-text-muted)]">
                  Showing {rangeStart}–{rangeEnd} of {total}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => {
                      setPage((prev) => Math.max(1, prev - 1));
                      window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
                    }}
                    className="app-btn-secondary inline-flex h-11 items-center gap-1 px-3.5 text-sm"
                  >
                    <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                    <span>Prev</span>
                  </button>
                  <span className="px-1 text-sm text-[var(--facet-text-muted)]">
                    Page {page} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => {
                      setPage((prev) => Math.min(totalPages, prev + 1));
                      window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
                    }}
                    className="app-btn-secondary inline-flex h-11 items-center gap-1 px-3.5 text-sm"
                  >
                    <span>Next</span>
                    <ChevronRight aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
              </nav>
            )}
          </>
        )}
      </div>
    </div>
  );
}
