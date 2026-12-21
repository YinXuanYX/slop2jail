import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  History,
  Lock,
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

const ATTRIBUTE_TABS: readonly { key: LeaderboardAttribute; label: string; gated?: boolean }[] = [
  ...ATTRIBUTES.map((attr) => ({ key: attr.key as LeaderboardAttribute, label: attr.label })),
  { key: 'overall', label: 'Overall (Gated)', gated: true },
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

function MovementIndicator({ movement }: { movement: number | null }) {
  if (movement === null) {
    return (
      <span
        title="No prior window data"
        className="font-mono-score inline-flex items-center rounded-md border border-[var(--app-edge)] bg-[var(--facet-surface-elevated)]/65 px-1.5 py-0.5 text-[10px] font-medium text-[var(--facet-text-muted)]"
      >
        New
      </span>
    );
  }

  if (movement === 0) {
    return (
      <span
        title="Unchanged from prior snapshot"
        className="font-mono-score inline-flex items-center gap-0.5 text-[11px] text-[var(--facet-text-muted)]"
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
        className="font-mono-score inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--app-status-success-fg)]"
      >
        <ArrowUp aria-hidden="true" className="h-3 w-3" />
        <span>+{movement}</span>
      </span>
    );
  }

  return (
    <span
      title={`Down ${Math.abs(movement)} from prior snapshot`}
      className="font-mono-score inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--app-status-danger-fg)]"
    >
      <ArrowDown aria-hidden="true" className="h-3 w-3" />
      <span>{movement}</span>
    </span>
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

  const [data, setData] = useState<LeaderboardResp | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [isFetching, setIsFetching] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showHistory, setShowHistory] = useState(false);
  const [historyRaw, setHistoryRaw] = useState<HistoryPointRaw[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const tabRefs = useRef(new Map<LeaderboardAttribute, HTMLButtonElement>());
  const leaderboardAbortRef = useRef<AbortController | null>(null);
  const historyAbortRef = useRef<AbortController | null>(null);
  const prevQueryRef = useRef(q);

  const reducedMotion = effectiveMotion === 'reduced';
  const isOverall = attribute === 'overall';

  const loadLeaderboard = useCallback(async () => {
    leaderboardAbortRef.current?.abort();
    if (attribute === 'overall') {
      leaderboardAbortRef.current = null;
      setIsFetching(false);
      setError(null);
      return;
    }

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
      setData(res);
      setError(null);
      setHasLoaded(true);

      if (page > resolvedTotalPages) {
        setPage(resolvedTotalPages);
      }
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      setError(err instanceof Error ? err.message : 'Could not load rankings.');
      setHasLoaded(true);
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

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, current: LeaderboardAttribute) => {
    const index = ATTRIBUTE_TABS.findIndex((tab) => tab.key === current);
    let next: (typeof ATTRIBUTE_TABS)[number] | undefined;
    switch (event.key) {
      case 'ArrowLeft':
        next = ATTRIBUTE_TABS[(index + ATTRIBUTE_TABS.length - 1) % ATTRIBUTE_TABS.length];
        break;
      case 'ArrowRight':
        next = ATTRIBUTE_TABS[(index + 1) % ATTRIBUTE_TABS.length];
        break;
      case 'Home':
        next = ATTRIBUTE_TABS[0];
        break;
      case 'End':
        next = ATTRIBUTE_TABS[ATTRIBUTE_TABS.length - 1];
        break;
      default:
        return;
    }
    event.preventDefault();
    if (next) {
      tabRefs.current.get(next.key)?.focus();
      if (next.key !== attribute) {
        handleAttributeChange(next.key);
      }
    }
  };

  const resetFilters = () => {
    setQ('');
    setCategoryId('');
    setMinCount('1');
    setPage(1);
  };

  const historyChart = useMemo(() => buildHistoryChart(historyRaw), [historyRaw]);

  const activeAttrMeta = ATTRIBUTES.find((a) => a.key === attribute);
  const entries = data?.entries ?? [];
  const total = data?.total ?? 0;
  const pageSize = data?.pageSize ?? PAGE_SIZE;
  const totalPages = Math.max(1, data?.totalPages ?? Math.ceil(total / pageSize));
  const rangeStart = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(total, page * pageSize);

  const initialColdLoad = isFetching && !hasLoaded;
  const isRefreshing = isFetching && hasLoaded;
  const hasActiveFilters = q.trim() !== '' || categoryId !== '' || (scope === 'group' && minCount !== '1');
  const isGated = isOverall || Boolean(data?.gated);

  return (
    <div className="mx-auto w-full max-w-[1120px] space-y-6">
      <PageHeader
        title="Rankings"
        description={
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>Separate attribute standings with competition ties. Unrated profiles are excluded.</span>
            {!isGated && isRefreshing && (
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
            ariaLabel="Ranking scope"
            value={scope}
            onChange={handleScopeChange}
            options={SCOPE_OPTIONS}
          />
        }
      />

      <div
        role="tablist"
        aria-label="Leaderboard attribute"
        className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--app-edge)] bg-[var(--facet-surface)] p-1"
      >
        {ATTRIBUTE_TABS.map((tab) => {
          const selected = attribute === tab.key;
          return (
            <button
              key={tab.key}
              ref={(node) => {
                if (node) tabRefs.current.set(tab.key, node);
                else tabRefs.current.delete(tab.key);
              }}
              type="button"
              role="tab"
              aria-selected={selected}
              data-active={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => handleAttributeChange(tab.key)}
              onKeyDown={(event) => handleTabKeyDown(event, tab.key)}
              className={`app-segment inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-[10px] border px-3.5 text-xs font-semibold sm:text-sm ${
                selected
                  ? tab.gated
                    ? 'border-[var(--app-secondary-fg)]/45'
                    : 'border-[var(--app-edge-strong)]'
                  : 'border-transparent hover:border-[var(--app-edge)]'
              }`}
            >
              {tab.gated && <Lock aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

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
          <div className="app-panel p-2.5 sm:p-3">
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
                  className="app-input h-10 w-full pr-9 pl-10 text-sm placeholder:text-[var(--facet-text-muted)]"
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
                  className="app-input h-10 min-w-[136px] flex-1 px-3 text-xs sm:flex-none sm:text-sm"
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
                    className="app-input h-10 min-w-[132px] flex-1 px-3 text-xs sm:flex-none sm:text-sm"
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
                    className={`inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-[10px] border px-3 text-xs font-semibold transition-colors ${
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
              className="app-panel space-y-3 p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm font-semibold tracking-[-0.01em] text-[var(--facet-text)]">
                    Top-5 group rank history · {activeAttrMeta?.label ?? attribute}
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--facet-text-muted)]">
                    Rank #1 sits at the top. Tracks group snapshot positions across recent rating updates.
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
                        tick={{ fill: 'var(--facet-text-muted)', fontSize: 11 }}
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
                        tick={{ fill: 'var(--facet-text-muted)', fontSize: 11 }}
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
                          fontSize: '12px',
                          boxShadow: 'var(--app-shadow-floating)',
                        }}
                        labelStyle={{
                          color: 'var(--facet-text-muted)',
                          marginBottom: '4px',
                          fontFamily: 'JetBrains Mono, monospace',
                          fontSize: '11px',
                        }}
                        itemStyle={{ color: 'var(--facet-text)', padding: '1px 0' }}
                        formatter={(value, name) => [`#${String(value)}`, String(name)]}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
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
                          isAnimationActive={!reducedMotion}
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

          {initialColdLoad ? (
            <div
              aria-busy="true"
              aria-label="Loading standings"
              className={`app-panel divide-y divide-[var(--app-edge)] overflow-hidden ${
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
            <div className="app-panel space-y-3 p-8 text-center sm:p-10">
              <h2 className="font-display text-base font-semibold">No ranked profiles match these filters</h2>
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
            <section
              aria-label={`${activeAttrMeta?.label ?? attribute} standings`}
              aria-busy={isRefreshing || undefined}
              className={`app-panel overflow-hidden transition-opacity duration-150 ${
                isRefreshing ? 'opacity-65' : 'opacity-100'
              }`}
            >
              <div className="flex items-center justify-between gap-2 border-b border-[var(--app-edge)] bg-[var(--facet-surface-elevated)]/45 px-4 py-2.5 font-mono-score text-[11px] tracking-[0.06em] text-[var(--facet-text-muted)] uppercase">
                <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
                  <span className="w-12 shrink-0 sm:w-14">Rank</span>
                  {scope === 'group' && <span className="hidden w-14 shrink-0 sm:inline">Move</span>}
                  <span className="min-w-0 flex-1">
                    Profile · {total} {total === 1 ? 'entry' : 'entries'}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-4">
                  <span className="hidden w-24 text-right sm:inline md:w-36 lg:w-44">Scale</span>
                  <span className="w-20 text-right sm:w-24">
                    {scope === 'personal' ? 'Yours' : (activeAttrMeta?.label ?? 'Score')}
                  </span>
                </div>
              </div>

              <ol className="divide-y divide-[var(--app-edge)]">
                {entries.map((entry) => {
                  const isRankOne = entry.rank === 1;
                  const isTopThree = entry.rank <= 3;
                  const clampedScore = Math.max(0, Math.min(100, entry.score));
                  const rowAccentShadow = isRankOne
                    ? 'shadow-[inset_3px_0_0_var(--app-accent-fg)]'
                    : isTopThree
                      ? 'shadow-[inset_3px_0_0_var(--app-secondary-fg)]'
                      : '';
                  const rankToneClass = isRankOne
                    ? 'text-[var(--app-accent-fg)]'
                    : isTopThree
                      ? 'text-[var(--app-secondary-fg)]'
                      : 'text-[var(--facet-text-muted)]';
                  const barColor = isRankOne
                    ? 'var(--app-accent-fg)'
                    : isTopThree
                      ? 'var(--app-secondary-fg)'
                      : 'var(--app-chart-3)';

                  return (
                    <li key={entry.profileId}>
                      <Link
                        to={`/profiles/${entry.profileId}`}
                        className={`group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--facet-surface-elevated)]/60 focus-visible:outline-[var(--app-accent-fg)] sm:gap-4 ${rowAccentShadow}`}
                      >
                        <div
                          className="w-12 shrink-0 sm:w-14"
                          aria-label={entry.tied ? `Tied for rank ${entry.rank}` : `Rank ${entry.rank}`}
                        >
                          <div className={`font-mono-score text-sm leading-tight font-bold ${rankToneClass}`}>
                            {entry.tied ? `T-${entry.rank}` : `#${entry.rank}`}
                          </div>
                          {entry.tied && (
                            <span className="font-mono-score mt-0.5 inline-block text-[10px] tracking-[0.06em] text-[var(--facet-text-muted)] uppercase">
                              Tie
                            </span>
                          )}
                        </div>

                        {scope === 'group' && (
                          <div className="hidden w-14 shrink-0 sm:flex sm:items-center">
                            <MovementIndicator movement={entry.movement} />
                          </div>
                        )}

                        <Avatar
                          decorative
                          seed={entry.avatarSeed}
                          name={entry.displayName}
                          avatarUrl={entry.avatarUrl}
                          hasAvatar={entry.hasAvatar}
                          size="xs"
                        />

                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-baseline gap-2">
                            <span className="font-display truncate text-sm font-semibold tracking-[-0.01em] text-[var(--facet-text)] transition-colors group-hover:text-[var(--app-accent-fg)] sm:text-[15px]">
                              {entry.displayName}
                            </span>
                            {entry.nickname && (
                              <span className="hidden truncate text-xs text-[var(--facet-text-muted)] md:inline">
                                "{entry.nickname}"
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--facet-text-muted)]">
                            <span className="truncate">{entry.categoryName || 'Uncategorized'}</span>
                            {scope === 'group' && (
                              <span className="sm:hidden">
                                <MovementIndicator movement={entry.movement} />
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-4">
                          <div className="hidden w-24 sm:block md:w-36 lg:w-44" aria-hidden="true">
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--facet-surface-elevated)]">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{
                                  width: `${clampedScore}%`,
                                  backgroundColor: barColor,
                                }}
                              />
                            </div>
                          </div>

                          <div className="w-20 text-right sm:w-24">
                            <div
                              className={`font-mono-score text-base leading-none font-bold sm:text-lg ${
                                isRankOne ? 'text-[var(--app-accent-fg)]' : 'text-[var(--facet-text)]'
                              }`}
                            >
                              {formatScore(entry.score, 1)}
                            </div>
                            <div className="font-mono-score mt-1 text-[11px] text-[var(--facet-text-muted)]">
                              n={entry.ratingCount}
                            </div>
                          </div>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </section>
          ) : null}

          {totalPages > 1 && (
            <nav
              aria-label="Rankings pagination"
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
                    setPage((prev) => Math.max(1, prev - 1));
                    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
                  }}
                  className="app-btn-secondary inline-flex h-10 items-center gap-1 px-3 text-xs"
                >
                  <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                  <span>Prev</span>
                </button>
                <span className="font-mono-score px-1 text-xs text-[var(--facet-text-muted)]">
                  Page {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => {
                    setPage((prev) => Math.min(totalPages, prev + 1));
                    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
                  }}
                  className="app-btn-secondary inline-flex h-10 items-center gap-1 px-3 text-xs"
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
  );
}
