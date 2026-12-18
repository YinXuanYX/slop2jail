import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowDown, ArrowUp, History, Lock, Minus, Search, Trophy } from 'lucide-react';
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
import type { AttributeKey, LeaderboardEntry } from '../types/facet';

interface LeaderboardResp {
  attribute: string;
  scope: 'group' | 'personal';
  gated: boolean;
  reason?: string;
  podium?: LeaderboardEntry[];
  entries: LeaderboardEntry[];
  total: number;
  page: number;
  totalPages: number;
}

export function LeaderboardPage() {
  const { categories, effectiveMotion, subscribeLive } = useApp();
  const [attribute, setAttribute] = useState<AttributeKey | 'overall'>('looks');
  const [scope, setScope] = useState<'group' | 'personal'>('group');
  const [q, setQ] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [minCount, setMinCount] = useState('1');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<LeaderboardResp | null>(null);
  const [loading, setLoading] = useState(true);
  const [showHistory, setShowHistory] = useState(false);
  const [historyPoints, setHistoryPoints] = useState<any[]>([]);

  const loadLeaderboard = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams({
        attribute,
        scope,
        minCount,
        page: String(page),
        pageSize: '25',
      });
      if (q.trim()) p.set('q', q.trim());
      if (categoryId) p.set('categoryId', categoryId);
      const res = await apiFetch<LeaderboardResp>(`/api/leaderboard?${p.toString()}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [attribute, scope, minCount, page, q, categoryId]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadLeaderboard(), 140);
    return () => window.clearTimeout(t);
  }, [loadLeaderboard]);

  useEffect(() => {
    return subscribeLive(() => void loadLeaderboard());
  }, [subscribeLive, loadLeaderboard]);

  useEffect(() => {
    if (!showHistory || attribute === 'overall') return;
    apiFetch<{ points: { profileId: string; displayName: string; rank: number; capturedAt: string }[] }>(
      `/api/leaderboard/history?attribute=${attribute}`,
    )
      .then((res) => {
        // Group snapshot points by timestamp for multi-line Recharts ranking history
        const byTime = new Map<string, any>();
        for (const pt of res.points || []) {
          const label = new Date(pt.capturedAt).toLocaleString(undefined, {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          });
          const row = byTime.get(pt.capturedAt) || { label };
          row[pt.displayName] = pt.rank;
          byTime.set(pt.capturedAt, row);
        }
        setHistoryPoints(Array.from(byTime.values()).slice(-20));
      })
      .catch(() => setHistoryPoints([]));
  }, [showHistory, attribute]);

  const historyNames = Array.from(
    new Set(historyPoints.flatMap((row) => Object.keys(row).filter((k) => k !== 'label'))),
  ).slice(0, 5);
  const lineColors = ['#D1FF65', '#B29AFF', '#60A5FA', '#34D399', '#FBBF24'];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
            <Trophy className="h-7 w-7 text-[var(--facet-accent)]" />
            Rankings
          </h1>
          <p className="text-xs sm:text-sm text-[var(--facet-text-muted)]">
            Attribute-by-attribute rankings excluding unrated profiles. Ties share identical rank numbers.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[var(--facet-border)] bg-[var(--facet-surface)] p-1">
          {(['group', 'personal'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setScope(s);
                setPage(1);
              }}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold capitalize min-h-[38px] ${
                scope === s
                  ? 'bg-[var(--facet-accent)] text-[var(--facet-accent-ink)]'
                  : 'text-[var(--facet-text-muted)]'
              }`}
            >
              {s} View
            </button>
          ))}
        </div>
      </div>

      {/* Attribute Switcher Tabs + Gated Overall Tab */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Leaderboard attribute">
        {ATTRIBUTES.map((a) => (
          <button
            key={a.key}
            type="button"
            role="tab"
            aria-selected={attribute === a.key}
            onClick={() => {
              setAttribute(a.key);
              setPage(1);
            }}
            className={`rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold min-h-[42px] border transition-colors ${
              attribute === a.key
                ? 'border-[var(--facet-accent)] bg-[var(--facet-accent)] text-[var(--facet-accent-ink)]'
                : 'border-[var(--facet-border)] bg-[var(--facet-surface)] text-[var(--facet-text-muted)] hover:text-[var(--facet-text)]'
            }`}
          >
            {a.label}
          </button>
        ))}
        <button
          type="button"
          role="tab"
          aria-selected={attribute === 'overall'}
          onClick={() => setAttribute('overall')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold min-h-[42px] border border-dashed ${
            attribute === 'overall'
              ? 'border-[var(--facet-secondary)] bg-[var(--facet-secondary)]/18 text-[var(--facet-secondary)]'
              : 'border-[var(--facet-border)] text-[var(--facet-text-muted)]'
          }`}
        >
          <Lock className="h-3.5 w-3.5" />
          Overall (Gated)
        </button>
      </div>

      {attribute === 'overall' || data?.gated ? (
        <GatedNotice
          title="Overall Ranking Is Disabled"
          description={
            data?.reason ||
            'Overall rankings remain locked until the group agrees on a scoring formula and thresholds. Switch to any of the five attributes above for live group and personal rankings.'
          }
        />
      ) : (
        <>
          {/* Filters */}
          <div className="facet-glass rounded-2xl p-3.5 flex flex-col sm:flex-row flex-wrap gap-2.5 items-stretch sm:items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--facet-text-muted)]" />
              <input
                type="search"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder="Search ranked profiles..."
                className="h-10 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)]/80 pl-9 pr-3 text-xs sm:text-sm"
              />
            </div>

            <select
              aria-label="Filter by category"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)]/80 px-3 text-xs"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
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
                className="h-10 rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)]/80 px-3 text-xs"
              >
                <option value="1">Min raters: 1+</option>
                <option value="2">Min raters: 2+</option>
                <option value="3">Min raters: 3+</option>
                <option value="5">Min raters: 5+</option>
              </select>
            )}

            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className={`inline-flex items-center justify-center gap-1.5 h-10 rounded-xl px-3.5 text-xs font-semibold border ${
                showHistory
                  ? 'border-[var(--facet-secondary)] bg-[var(--facet-secondary)]/15 text-[var(--facet-secondary)]'
                  : 'facet-btn-secondary'
              }`}
            >
              <History className="h-4 w-4" />
              Ranking History
            </button>
          </div>

          {showHistory && (
            <section className="facet-glass rounded-3xl p-5 space-y-2">
              <h2 className="font-display text-sm font-bold">Top-5 Ranking History ({attribute})</h2>
              {historyPoints.length === 0 ? (
                <p className="text-xs text-[var(--facet-text-muted)]">
                  Ranking snapshots accumulate automatically as ratings are saved.
                </p>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={historyPoints}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                      <XAxis dataKey="label" stroke="var(--facet-text-muted)" fontSize={10} />
                      <YAxis reversed domain={[1, 5]} allowDecimals={false} stroke="var(--facet-text-muted)" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--facet-surface)',
                          border: '1px solid var(--facet-border)',
                          borderRadius: '12px',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      {historyNames.map((name, i) => (
                        <Line
                          key={name}
                          type="stepAfter"
                          dataKey={name}
                          stroke={lineColors[i % lineColors.length]}
                          strokeWidth={2}
                          dot={{ r: 3 }}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
          )}

          {/* Top-3 Animated Podium */}
          {!loading && data && data.podium && data.podium.length > 0 && page === 1 && (
            <section className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              {data.podium.map((entry, idx) => {
                const orderClass = idx === 0 ? 'md:order-2 md:pb-3' : idx === 1 ? 'md:order-1' : 'md:order-3';
                const accent = idx === 0 ? '#FACC15' : idx === 1 ? '#CBD5E1' : '#FB923C';
                return (
                  <motion.div
                    key={`${attribute}-${scope}-${entry.profileId}`}
                    layout={effectiveMotion !== 'reduced'}
                    initial={effectiveMotion === 'reduced' ? false : { opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.06 }}
                    className={orderClass}
                  >
                    <Link
                      to={`/profiles/${entry.profileId}`}
                      className="facet-glass flex flex-col items-center text-center rounded-3xl p-5 hover:border-[var(--facet-accent)]/50 transition-colors relative overflow-hidden"
                    >
                      <span
                        className="font-mono-score text-xs font-bold px-2.5 py-0.5 rounded-full mb-3"
                        style={{ backgroundColor: `${accent}22`, color: accent }}
                      >
                        #{entry.rank} {entry.tied ? 'TIE' : ''}
                      </span>
                      <Avatar
                        seed={entry.avatarSeed}
                        name={entry.displayName}
                        avatarUrl={entry.avatarUrl}
                        hasAvatar={entry.hasAvatar}
                        size={idx === 0 ? 'lg' : 'md'}
                      />
                      <h3 className="mt-3 font-display text-base font-bold truncate max-w-full">
                        {entry.displayName}
                      </h3>
                      <div className="mt-1 font-mono-score text-2xl font-bold text-[var(--facet-accent)]">
                        {formatScore(entry.score, scope === 'personal' ? 0 : 1)}
                      </div>
                      <div className="text-[11px] font-mono-score text-[var(--facet-text-muted)] mt-0.5">
                        {scope === 'personal' ? 'Your score' : `${entry.ratingCount} raters`}
                      </div>
                    </Link>
                  </motion.div>
                );
              })}
            </section>
          )}

          {/* Ranked Table / List */}
          {loading ? (
            <div className="h-64 rounded-3xl bg-[var(--facet-surface)] animate-pulse" />
          ) : !data || data.entries.length === 0 ? (
            <div className="facet-glass rounded-3xl p-10 text-center text-sm text-[var(--facet-text-muted)]">
              No rated profiles match these filters yet.
            </div>
          ) : (
            <div className="facet-glass rounded-3xl divide-y divide-[var(--facet-border)] overflow-hidden">
              {data.entries.map((entry) => (
                <Link
                  key={entry.profileId}
                  to={`/profiles/${entry.profileId}`}
                  className="flex items-center gap-3 sm:gap-4 px-4 py-3.5 hover:bg-[var(--facet-surface-elevated)]/65 transition-colors"
                >
                  <div className="w-12 shrink-0 text-center">
                    <div className="font-mono-score text-sm font-bold">#{entry.rank}</div>
                    {entry.tied && <div className="text-[9px] uppercase text-[var(--facet-secondary)]">Tie</div>}
                  </div>

                  <div className="w-8 shrink-0 flex justify-center">
                    {entry.movement !== null && entry.movement > 0 ? (
                      <span className="inline-flex items-center text-[11px] font-mono-score text-emerald-400">
                        <ArrowUp className="h-3 w-3" />
                        {entry.movement}
                      </span>
                    ) : entry.movement !== null && entry.movement < 0 ? (
                      <span className="inline-flex items-center text-[11px] font-mono-score text-rose-400">
                        <ArrowDown className="h-3 w-3" />
                        {Math.abs(entry.movement)}
                      </span>
                    ) : (
                      <Minus className="h-3 w-3 text-[var(--facet-text-muted)]/40" />
                    )}
                  </div>

                  <Avatar
                    seed={entry.avatarSeed}
                    name={entry.displayName}
                    avatarUrl={entry.avatarUrl}
                    hasAvatar={entry.hasAvatar}
                    size="xs"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-sm sm:text-base font-semibold">
                      {entry.displayName}
                    </div>
                    <div className="text-[11px] text-[var(--facet-text-muted)]">
                      {entry.categoryName || 'Uncategorized'}
                      {scope === 'group' && ` · n=${entry.ratingCount}`}
                    </div>
                  </div>

                  <div className="font-mono-score text-base sm:text-lg font-bold text-[var(--facet-accent)] shrink-0">
                    {formatScore(entry.score, scope === 'personal' ? 0 : 1)}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
