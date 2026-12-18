import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { Plus, Search, Swords, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { ATTRIBUTES, formatScore } from '../lib/attributes';
import { useApp } from '../context/AppContext';
import { Avatar } from '../components/Avatar';
import { RadarChart, type RadarSeries } from '../components/RadarChart';
import type { ProfileStats, ProfileSummary } from '../types/facet';

interface VersusProfile {
  id: string;
  displayName: string;
  nickname: string;
  categoryName: string;
  categoryColor: string;
  avatarSeed: string;
  hasAvatar: boolean;
  avatarUrl: string;
  scores: ProfileStats;
}

const SERIES_COLORS = ['#D1FF65', '#B29AFF', '#60A5FA', '#FB923C'];

export function VersusPage() {
  const { effectiveMotion } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const [ids, setIds] = useState<string[]>(() =>
    (searchParams.get('ids') || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4),
  );
  const [scope, setScope] = useState<'group' | 'personal'>('group');
  const [profiles, setProfiles] = useState<VersusProfile[]>([]);
  const [loading, setLoading] = useState(false);

  // Picker search
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerResults, setPickerResults] = useState<ProfileSummary[]>([]);

  const loadVersus = useCallback(async () => {
    if (ids.length === 0) {
      setProfiles([]);
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ profiles: VersusProfile[] }>(
        `/api/versus?ids=${encodeURIComponent(ids.join(','))}&scope=${scope}`,
      );
      setProfiles(res.profiles || []);
    } finally {
      setLoading(false);
    }
  }, [ids, scope]);

  useEffect(() => {
    void loadVersus();
    if (ids.length > 0) {
      setSearchParams({ ids: ids.join(',') }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  }, [ids, loadVersus, setSearchParams]);

  useEffect(() => {
    const t = window.setTimeout(async () => {
      try {
        const res = await apiFetch<{ profiles: ProfileSummary[] }>(
          `/api/profiles?page=1&pageSize=8&q=${encodeURIComponent(pickerQuery.trim())}`,
        );
        setPickerResults((res.profiles || []).filter((p) => !ids.includes(p.id)));
      } catch {
        setPickerResults([]);
      }
    }, 160);
    return () => window.clearTimeout(t);
  }, [pickerQuery, ids]);

  const addProfile = (pid: string) => {
    if (ids.includes(pid) || ids.length >= 4) return;
    setIds((prev) => [...prev, pid]);
  };

  const removeProfile = (pid: string) => {
    setIds((prev) => prev.filter((x) => x !== pid));
  };

  const radarSeries: RadarSeries[] = profiles.map((p, idx) => ({
    id: p.id,
    label: p.displayName,
    scores: p.scores,
    color: SERIES_COLORS[idx % SERIES_COLORS.length],
    dashed: idx % 2 === 1,
    fillOpacity: 0.16,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
            <Swords className="h-7 w-7 text-[var(--facet-accent)]" />
            Versus
          </h1>
          <p className="text-xs sm:text-sm text-[var(--facet-text-muted)]">
            Compare 2 to 4 profiles side by side across all five attributes without horizontal overflow.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[var(--facet-border)] bg-[var(--facet-surface)] p-1">
          {(['group', 'personal'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setScope(s)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold capitalize min-h-[38px] ${
                scope === s
                  ? 'bg-[var(--facet-accent)] text-[var(--facet-accent-ink)]'
                  : 'text-[var(--facet-text-muted)]'
              }`}
            >
              {s} Scores
            </button>
          ))}
        </div>
      </div>

      {/* Selected Chips + Quick Picker */}
      <div className="facet-glass rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {profiles.map((p, idx) => (
            <span
              key={p.id}
              className="inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold bg-[var(--facet-bg)]/70"
              style={{ borderColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
              />
              <span>{p.displayName}</span>
              <button
                type="button"
                onClick={() => removeProfile(p.id)}
                aria-label={`Remove ${p.displayName}`}
                className="text-[var(--facet-text-muted)] hover:text-[var(--facet-text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
          {ids.length < 4 && (
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--facet-text-muted)]" />
              <input
                type="search"
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder="Search to add a profile to compare..."
                className="h-10 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)]/80 pl-9 pr-3 text-xs sm:text-sm"
              />
            </div>
          )}
        </div>

        {ids.length < 4 && pickerResults.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {pickerResults.slice(0, 6).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => addProfile(p.id)}
                className="facet-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs"
              >
                <Plus className="h-3 w-3 text-[var(--facet-accent)]" />
                {p.displayName}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="h-80 rounded-3xl bg-[var(--facet-surface)] animate-pulse" />
      ) : profiles.length < 2 ? (
        <div className="facet-glass rounded-3xl p-10 text-center space-y-2">
          <h2 className="font-display text-lg font-bold">Select at least two profiles</h2>
          <p className="text-sm text-[var(--facet-text-muted)]">
            Pick profiles above or multi-select cards on the People page to launch a Versus matchup.
          </p>
        </div>
      ) : (
        <>
          {/* Opposing Slide-In Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {profiles.map((p, idx) => {
              const color = SERIES_COLORS[idx % SERIES_COLORS.length];
              const slideX = idx % 2 === 0 ? -24 : 24;
              return (
                <motion.div
                  key={p.id}
                  initial={effectiveMotion === 'reduced' ? false : { opacity: 0, x: slideX }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                  className="facet-glass rounded-2xl p-4 flex items-center gap-3 border-t-2"
                  style={{ borderTopColor: color }}
                >
                  <Avatar seed={p.avatarSeed} name={p.displayName} avatarUrl={p.avatarUrl} hasAvatar={p.hasAvatar} size="sm" />
                  <div className="min-w-0 flex-1">
                    <Link to={`/profiles/${p.id}`} className="truncate block font-display text-sm font-bold hover:underline">
                      {p.displayName}
                    </Link>
                    <div className="text-[11px] font-mono-score text-[var(--facet-text-muted)]">
                      {scope === 'personal'
                        ? p.scores.ratingCount > 0
                          ? 'Rated by you'
                          : 'Unrated by you'
                        : `${p.scores.ratingCount} raters`}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Overlapping Radar + Stacked Mobile-Safe Score Bars & Numerical Deltas */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-5 facet-glass facet-grid-bg rounded-3xl p-5 flex flex-col items-center justify-center">
              <RadarChart series={radarSeries} />
              <div className="mt-3 flex flex-wrap justify-center gap-3 text-xs">
                {profiles.map((p, idx) => (
                  <span key={p.id} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
                    />
                    <span>{p.displayName}</span>
                  </span>
                ))}
              </div>
            </section>

            <section className="lg:col-span-7 facet-glass rounded-3xl p-5 space-y-5">
              <h2 className="font-display text-base font-bold">Attribute-by-Attribute Comparison</h2>
              <div className="space-y-4">
                {ATTRIBUTES.map((attr) => {
                  const firstVal = profiles[0]?.scores[attr.key];
                  const secondVal = profiles[1]?.scores[attr.key];
                  const delta =
                    profiles.length === 2 &&
                    firstVal !== null &&
                    firstVal !== undefined &&
                    secondVal !== null &&
                    secondVal !== undefined
                      ? firstVal - secondVal
                      : null;

                  return (
                    <div key={attr.key} className="rounded-2xl bg-[var(--facet-bg)]/50 p-3.5 border border-[var(--facet-border)] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold">{attr.label}</span>
                        {delta !== null && (
                          <span className="font-mono-score text-xs rounded-md bg-[var(--facet-surface-elevated)] px-2 py-0.5 text-[var(--facet-text-muted)]">
                            Δ {delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)} ({profiles[0].displayName.split(' ')[0]} vs {profiles[1].displayName.split(' ')[0]})
                          </span>
                        )}
                      </div>

                      <div className="space-y-2">
                        {profiles.map((p, idx) => {
                          const v = p.scores[attr.key];
                          const color = SERIES_COLORS[idx % SERIES_COLORS.length];
                          return (
                            <div key={p.id} className="space-y-1">
                              <div className="flex items-center justify-between text-xs gap-2">
                                <span className="truncate text-[var(--facet-text-muted)]">{p.displayName}</span>
                                <span className="font-mono-score font-bold shrink-0" style={{ color }}>
                                  {formatScore(v, scope === 'personal' ? 0 : 1)}
                                </span>
                              </div>
                              <div className="h-2 w-full rounded-full bg-[var(--facet-surface-elevated)] overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all duration-300"
                                  style={{
                                    width: v !== null && v !== undefined ? `${Math.max(2, v)}%` : '0%',
                                    backgroundColor: color,
                                  }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
