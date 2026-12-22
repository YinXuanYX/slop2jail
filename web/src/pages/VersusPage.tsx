import { GenderIcon } from '../components/GenderIcon';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Search, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { ATTRIBUTES, formatScore } from '../lib/attributes';
import { useApp } from '../context/AppContext';
import { Avatar } from '../components/Avatar';
import { RadarChart, type RadarSeries } from '../components/RadarChart';
import { PageHeader } from '../components/ui/PageHeader';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { StatusBanner } from '../components/ui/StatusBanner';
import type { ProfileStats, ProfileSummary } from '../types/facet';

type VersusScope = 'group' | 'personal';

interface VersusProfile {
  gender?: string;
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

/** Scores are only ever rendered for the scope that produced them. */
interface VersusResult {
  scope: VersusScope;
  profiles: VersusProfile[];
  missingIds: string[];
  error: string | null;
}

const MAX_PARTICIPANTS = 4;

const SCOPE_OPTIONS = [
  { value: 'group', label: 'Group' },
  { value: 'personal', label: 'Personal' },
] as const;

const SERIES_COLORS = [
  'var(--app-chart-1)',
  'var(--app-chart-2)',
  'var(--app-chart-3)',
  'var(--app-chart-4)',
] as const;

// Raw theme colours: the chart tokens re-ink themselves on paper, and the stock must not.
const STOCK_COLORS = ['var(--facet-accent)', 'var(--facet-secondary)', '#78cbe7', '#f4bd76'] as const;

const LIVE_EVENT_TYPES = new Set([
  'profile_updated',
  'profile_deleted',
  'profile_merged',
  'rating_updated',
  'rating_deleted',
]);

function parseIdsParam(raw: string | null): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(',')) {
    const id = part.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= MAX_PARTICIPANTS) break;
  }
  return out;
}

function isNumericScore(val: number | null | undefined): val is number {
  return val !== null && val !== undefined && !Number.isNaN(val);
}

function roundToPrecision(val: number, digits: number): number {
  const factor = digits === 0 ? 1 : 10 ** digits;
  return Math.round(val * factor) / factor;
}

export function VersusPage() {
  const { effectiveMotion, subscribeLive } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialUrlIds = searchParams.get('ids') || '';
  const [ids, setIds] = useState<string[]>(() => parseIdsParam(initialUrlIds));
  const [scope, setScope] = useState<VersusScope>('group');

  const [result, setResult] = useState<VersusResult | null>(null);
  const [versusLoading, setVersusLoading] = useState(false);

  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [rawSearchResults, setRawSearchResults] = useState<ProfileSummary[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchLoaded, setSearchLoaded] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const lastUrlIdsRef = useRef(initialUrlIds);
  const versusAbortRef = useRef<AbortController | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const prevQueryRef = useRef(pickerQuery);

  const reducedMotion = effectiveMotion === 'reduced';
  const scoreDigits = scope === 'personal' ? 0 : 1;

  const resultForScope = result && result.scope === scope ? result : null;
  const profiles = useMemo(
    () => (result && result.scope === scope ? result.profiles : []),
    [result, scope],
  );
  const missingIds = resultForScope?.missingIds ?? [];
  const versusError = resultForScope?.error ?? null;
  const versusLoaded = result !== null;
  const isSwitchingScope = ids.length > 0 && resultForScope === null;
  const isRefreshingVersus = versusLoading && profiles.length > 0;

  useEffect(() => {
    const currentParam = searchParams.get('ids') || '';
    if (currentParam === lastUrlIdsRef.current) return;
    lastUrlIdsRef.current = currentParam;
    setIds(parseIdsParam(currentParam));
  }, [searchParams]);

  useEffect(() => {
    const serialized = ids.join(',');
    if (serialized === lastUrlIdsRef.current) return;
    lastUrlIdsRef.current = serialized;
    if (serialized) {
      setSearchParams({ ids: serialized }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  }, [ids, setSearchParams]);

  const loadVersus = useCallback(async () => {
    versusAbortRef.current?.abort();
    if (ids.length === 0) {
      versusAbortRef.current = null;
      setResult(null);
      setVersusLoading(false);
      return;
    }

    const controller = new AbortController();
    versusAbortRef.current = controller;
    setVersusLoading(true);

    try {
      const res = await apiFetch<{ profiles?: VersusProfile[] }>(
        `/api/versus?ids=${encodeURIComponent(ids.join(','))}&scope=${scope}`,
        { signal: controller.signal },
      );

      if (controller.signal.aborted) return;

      const found = res.profiles || [];
      const foundSet = new Set(found.map((item) => item.id));
      const unavailable = ids.filter((id) => !foundSet.has(id));

      setResult({ scope, profiles: found, missingIds: unavailable, error: null });
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      const message = err instanceof Error ? err.message : 'Could not load comparison.';
      // Keep rows only when they already belong to this scope; never relabel the other scope's scores.
      setResult((prev) => ({
        scope,
        profiles: prev && prev.scope === scope ? prev.profiles : [],
        missingIds: prev && prev.scope === scope ? prev.missingIds : [],
        error: message,
      }));
    } finally {
      if (!controller.signal.aborted) {
        setVersusLoading(false);
      }
    }
  }, [ids, scope]);

  const showSuggestions =
    ids.length < MAX_PARTICIPANTS &&
    (pickerOpen || pickerQuery.trim() !== '' || ids.length < 2 || (versusLoaded && profiles.length < 2));

  const loadSearch = useCallback(async () => {
    searchAbortRef.current?.abort();
    if (!showSuggestions) {
      searchAbortRef.current = null;
      setSearchLoading(false);
      return;
    }

    const controller = new AbortController();
    searchAbortRef.current = controller;
    setSearchLoading(true);

    try {
      const res = await apiFetch<{ profiles?: ProfileSummary[] }>(
        `/api/profiles?page=1&pageSize=8&q=${encodeURIComponent(pickerQuery.trim())}`,
        { signal: controller.signal },
      );

      if (controller.signal.aborted) return;

      setRawSearchResults(res.profiles || []);
      setSearchError(null);
      setSearchLoaded(true);
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      setSearchError(err instanceof Error ? err.message : 'Could not search profiles.');
      setSearchLoaded(true);
    } finally {
      if (!controller.signal.aborted) {
        setSearchLoading(false);
      }
    }
  }, [pickerQuery, showSuggestions]);

  useEffect(() => {
    void loadVersus();
  }, [loadVersus]);

  useEffect(() => {
    const queryChanged = prevQueryRef.current !== pickerQuery;
    prevQueryRef.current = pickerQuery;

    if (queryChanged) {
      const timer = window.setTimeout(() => {
        void loadSearch();
      }, 150);
      return () => window.clearTimeout(timer);
    }

    void loadSearch();
  }, [loadSearch, pickerQuery]);

  useEffect(() => {
    return () => {
      versusAbortRef.current?.abort();
      searchAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    return subscribeLive((ev) => {
      if (!LIVE_EVENT_TYPES.has(ev.type)) return;
      if (ids.length === 0) return;
      if (ev.type === 'profile_merged' || !ev.profileId || ids.includes(ev.profileId)) {
        void loadVersus();
      }
    });
  }, [subscribeLive, ids, loadVersus]);

  const addProfile = (pid: string) => {
    if (ids.includes(pid) || ids.length >= MAX_PARTICIPANTS) return;
    const nextCount = ids.length + 1;
    setIds((prev) => [...prev, pid]);
    setPickerQuery('');
    if (nextCount >= MAX_PARTICIPANTS) {
      setPickerOpen(false);
    }
  };

  const removeProfile = (pid: string) => {
    setIds((prev) => prev.filter((item) => item !== pid));
  };

  const removeMissingIds = () => {
    const missingSet = new Set(missingIds);
    setIds((prev) => prev.filter((item) => !missingSet.has(item)));
  };

  const handlePickerBlur = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setPickerOpen(false);
    }
  };

  const selectedIdSet = useMemo(() => new Set(ids), [ids]);
  const availableResults = useMemo(
    () => rawSearchResults.filter((item) => !selectedIdSet.has(item.id)),
    [rawSearchResults, selectedIdSet],
  );

  const radarSeries = useMemo<RadarSeries[]>(
    () =>
      profiles.map((profile, idx) => ({
        id: profile.id,
        label: profile.displayName,
        scores: profile.scores,
        color: SERIES_COLORS[idx % SERIES_COLORS.length],
        dashed: idx % 2 === 1,
        fillOpacity: profiles.length <= 2 ? 0.16 : 0.12,
      })),
    [profiles],
  );

  const objectStats = useMemo(
    () => ({ people: profiles.map(({ scores, ...profile }) => ({ ...profile, stats: scores })) }),
    [profiles],
  );

  return (
    <div className="space-y-10">
      <PageHeader
        title="Versus"
        object="/versus"
        objectStats={objectStats}
        description={
          <>
            Stand two to four people next to each other and see who takes each attribute.
            {isRefreshingVersus && <span role="status" className="ml-2 text-[var(--app-accent-fg)]">Updating…</span>}
          </>
        }
      />

      <section
        aria-label="Participant selection"
        onFocus={() => setPickerOpen(true)}
        onBlur={handlePickerBlur}
        className="space-y-6"
      >
        <div className="flex flex-wrap items-center gap-2">
          {ids.length < MAX_PARTICIPANTS && (
            <div className="relative order-last w-full sm:order-none sm:min-w-[200px] sm:flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--facet-text-muted)]"
              />
              <input
                type="text"
                inputMode="search"
                aria-label="Search profiles to add"
                value={pickerQuery}
                onChange={(e) => {
                  setPickerQuery(e.target.value);
                  setPickerOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && profiles.length >= 2) {
                    setPickerQuery('');
                    setPickerOpen(false);
                  }
                }}
                placeholder={ids.length === 0 ? 'Pick the first contender' : 'Add another contender'}
                className="app-input h-11 w-full pr-9 pl-10 text-[15px] placeholder:text-[var(--facet-text-muted)]"
              />
              {pickerQuery.length > 0 && (
                <button
                  type="button"
                  onClick={() => setPickerQuery('')}
                  aria-label="Clear participant search"
                  className="app-btn-ghost absolute top-1/2 right-1 grid h-8 w-8 -translate-y-1/2 place-items-center"
                >
                  <X aria-hidden="true" className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          {ids.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setIds([]);
                setPickerQuery('');
              }}
              className="app-btn-ghost h-11 px-3 text-sm"
            >
              Clear all
            </button>
          )}
          <SegmentedControl
            mode="radio"
            ariaLabel="Comparison score scope"
            value={scope}
            onChange={setScope}
            options={SCOPE_OPTIONS}
          />
        </div>

        {showSuggestions && (
          <div className="space-y-2">
            {searchError ? (
              <StatusBanner
                tone="danger"
                compact
                title="Profile search failed"
                action={
                  <button
                    type="button"
                    disabled={searchLoading}
                    onClick={() => void loadSearch()}
                    className="app-btn-secondary h-8 shrink-0 px-3 text-xs"
                  >
                    {searchLoading ? 'Retrying…' : 'Retry'}
                  </button>
                }
              >
                {searchError}
              </StatusBanner>
            ) : searchLoading && !searchLoaded ? (
              <div className="app-panel-subtle px-3 py-2.5 text-xs text-[var(--facet-text-muted)]">
                Loading profiles…
              </div>
            ) : availableResults.length > 0 ? (
              <ul
                aria-label="Suggested profiles"
                className="divide-y divide-[var(--app-edge)] overflow-hidden rounded-xl border border-[var(--app-edge)] bg-[var(--facet-bg)]"
              >
                {availableResults.slice(0, 6).map((candidate) => (
                  <li key={candidate.id}>
                    <button
                      type="button"
                      onClick={() => addProfile(candidate.id)}
                      className="flex min-h-11 w-full cursor-pointer items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-[var(--facet-surface-elevated)] focus-visible:outline-[var(--app-accent-fg)]"
                    >
                      <Avatar
                        decorative
                        seed={candidate.avatarSeed}
                        name={candidate.displayName}
                        avatarUrl={candidate.avatarUrl}
                        hasAvatar={candidate.hasAvatar}
                        size="xs"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-[var(--facet-text)]">
                          {candidate.displayName}{' '}<GenderIcon gender={candidate.gender} />
                        </div>
                        <div className="truncate text-[11px] text-[var(--facet-text-muted)]">
                          {candidate.categoryName || 'Uncategorized'}
                          {candidate.stats && ` · n=${candidate.stats.ratingCount}`}
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--app-edge)] bg-[var(--facet-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--app-accent-fg)]">
                        <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                        <span>Add</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : searchLoaded && !searchLoading ? (
              <div className="app-panel-subtle px-3.5 py-2.5 text-xs text-[var(--facet-text-muted)]">
                {pickerQuery.trim() !== ''
                  ? rawSearchResults.length > 0
                    ? `All profiles matching "${pickerQuery.trim()}" are already selected.`
                    : `No profiles match "${pickerQuery.trim()}".`
                  : 'No additional profiles available to add.'}
              </div>
            ) : null}
          </div>
        )}

        {isSwitchingScope ? (
          <div
            aria-busy="true"
            aria-label="Loading participants"
            className={`h-72 rounded-md bg-[var(--facet-surface)]/60 ${reducedMotion ? '' : 'animate-pulse'}`}
          />
        ) : profiles.length > 0 ? (
          <ul
            aria-label="Selected participants"
            className={`relative grid gap-4 sm:gap-8 ${
              profiles.length <= 2 ? 'mx-auto max-w-[680px] grid-cols-2' : `grid-cols-2 ${profiles.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'}`
            }`}
          >
            {profiles.map((profile, idx) => (
              <li
                key={profile.id}
                data-still
                className={`roster-card paper ${
                  profiles.length === 2 ? (idx === 0 ? 'rotate-[-2deg]' : 'rotate-[2deg]') : ''
                }`}
                style={{ '--stock': STOCK_COLORS[idx % STOCK_COLORS.length] } as CSSProperties}
              >
                <div className="sheet h-full p-3 sm:p-5">
                  <Avatar
                    decorative
                    seed={profile.avatarSeed}
                    name={profile.displayName}
                    avatarUrl={profile.avatarUrl}
                    hasAvatar={profile.hasAvatar}
                    className="!aspect-square !h-auto !w-full"
                  />
                  <Link
                    to={`/profiles/${profile.id}`}
                    className="font-display mt-3 block text-lg leading-tight font-extrabold tracking-[-0.03em] hover:underline sm:text-2xl"
                  >
                    {profile.displayName} <GenderIcon gender={profile.gender} />
                  </Link>
                  <p className="mt-0.5 text-sm text-[var(--facet-text-muted)] sm:text-[15px]">
                    {profile.categoryName || 'Uncategorized'}
                    {scope === 'group' &&
                      `, ${profile.scores.ratingCount} ${profile.scores.ratingCount === 1 ? 'rating' : 'ratings'}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeProfile(profile.id)}
                  aria-label={`Remove ${profile.displayName}`}
                  className="absolute top-1.5 right-1.5 grid size-9 cursor-pointer place-items-center rounded-full bg-[#232437] text-[#f8f5ec] hover:bg-[var(--app-status-danger-fg)] sm:top-2.5 sm:right-2.5"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              </li>
            ))}
            {profiles.length === 2 && (
              <li
                aria-hidden="true"
                className="font-display pointer-events-none absolute top-[38%] left-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-lg border border-white/10 bg-[#16161f] px-3 py-1 text-2xl font-black tracking-[-0.06em] text-white italic shadow-[0_14px_24px_-6px_rgb(0_0_0/0.8)] sm:px-6 sm:py-2 sm:text-6xl"
              >
                VS
              </li>
            )}
          </ul>
        ) : null}

        {missingIds.length > 0 && (
          <StatusBanner
            tone="warning"
            compact
            title="Some profiles in this comparison link are unavailable"
            action={
              <button
                type="button"
                onClick={removeMissingIds}
                className="app-btn-secondary h-8 shrink-0 px-3 text-xs"
              >
                Remove unavailable
              </button>
            }
          >
            {missingIds.length === 1
              ? '1 requested profile could not be found or was deleted.'
              : `${missingIds.length} requested profiles could not be found or were deleted.`}
          </StatusBanner>
        )}
      </section>

      {versusError && (
        <StatusBanner
          tone="danger"
          title="Could not load comparison"
          action={
            <button
              type="button"
              disabled={versusLoading}
              onClick={() => void loadVersus()}
              className="app-btn-secondary h-9 shrink-0 px-3 text-xs"
            >
              {versusLoading ? 'Retrying…' : 'Retry'}
            </button>
          }
        >
          {versusError}
        </StatusBanner>
      )}

      {isSwitchingScope ? (
        <div
          aria-busy="true"
          aria-label="Loading comparison"
          className={`space-y-6 ${reducedMotion ? '' : 'animate-pulse'}`}
        >
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="app-panel h-96 lg:col-span-7" />
            <div className="app-panel h-96 lg:col-span-5" />
          </div>
        </div>
      ) : profiles.length < 2 ? (
        <div className="tray space-y-3 p-8 text-center sm:p-14">
          <h2 className="font-display text-2xl font-extrabold tracking-[-0.03em]">
            {profiles.length === 1
              ? `Add one more profile to compare with ${profiles[0].displayName}`
              : 'Select at least two profiles'}
          </h2>
          <p className="mx-auto max-w-lg text-base text-[var(--facet-text-muted)]">
            Search and add up to four profiles above, or multi-select cards on the People page to open a side-by-side comparison.
          </p>
          <div className="pt-1">
            <Link to="/people" className="app-btn-secondary inline-flex h-10 items-center px-4 text-sm">
              Browse People
            </Link>
          </div>
        </div>
      ) : (
        <div
          aria-busy={isRefreshingVersus || undefined}
          className={`transition-opacity duration-150 ${
            isRefreshingVersus ? 'opacity-65' : 'opacity-100'
          }`}
        >
          <div className="grid grid-cols-1 items-start gap-x-12 gap-y-10 lg:grid-cols-12">
            <section aria-labelledby="versus-attr-heading" className="lg:col-span-8">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-[var(--app-edge-strong)] pb-3">
                <h2 id="versus-attr-heading" className="font-display text-2xl font-extrabold tracking-[-0.03em]">
                  Attribute by attribute
                </h2>
                <span className="text-[15px] text-[var(--facet-text-muted)]">
                  {tally(profiles, scoreDigits)}
                </span>
              </div>

              {ATTRIBUTES.map((attr) => {
                const scores = profiles.map((profile) => {
                  const raw = profile.scores[attr.key];
                  return isNumericScore(raw) ? roundToPrecision(raw, scoreDigits) : null;
                });
                const leaders = leadersOf(scores);
                return (
                  <div key={attr.key} className="border-b border-[var(--app-edge)] py-4">
                    {profiles.length === 2 ? (
                      <TaleOfTheTape label={attr.label} profiles={profiles} scores={scores} leaders={leaders} digits={scoreDigits} />
                    ) : (
                      <>
                        <h3 className="mb-2.5 text-[17px] font-bold">{attr.label}</h3>
                        <div className="space-y-2">
                          {profiles.map((profile, idx) => (
                            <div key={profile.id} className="grid grid-cols-[minmax(0,130px)_minmax(0,1fr)_64px] items-center gap-4">
                              <span className="truncate text-[15px]">{profile.displayName}</span>
                              <span aria-hidden="true" className="scale">
                                <i style={{ width: `${scores[idx] ?? 0}%`, '--fill': SERIES_COLORS[idx] } as CSSProperties} />
                              </span>
                              <ScoreFigure score={scores[idx]} digits={scoreDigits} leads={leaders.includes(idx)} className="text-right text-2xl" />
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </section>

            <section aria-label="Radar comparison overlay" className="lg:sticky lg:top-6 lg:col-span-4">
              <h2 className="font-display border-b-2 border-[var(--app-edge-strong)] pb-3 text-2xl font-extrabold tracking-[-0.03em]">
                Shape
              </h2>
              <RadarChart series={radarSeries} className="mt-4" />
              <div className="mt-2 flex flex-wrap justify-center gap-x-5 gap-y-2 text-[15px]">
                {profiles.map((profile, idx) => (
                  <span key={profile.id} className="inline-flex max-w-[200px] items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="w-5 shrink-0 border-t-[3px]"
                      style={{
                        borderTopColor: SERIES_COLORS[idx % SERIES_COLORS.length],
                        borderTopStyle: idx % 2 === 1 ? 'dashed' : 'solid',
                      }}
                    />
                    <span className="truncate">{profile.displayName}</span>
                  </span>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

/** Indexes holding the top score. Empty when nobody leads: fewer than two scores, or all level. */
function leadersOf(scores: readonly (number | null)[]): number[] {
  const set = scores.filter((score): score is number => score !== null);
  if (set.length < 2) return [];
  const best = Math.max(...set);
  if (best === Math.min(...set)) return [];
  return scores.flatMap((score, idx) => (score === best ? [idx] : []));
}

function tally(profiles: readonly VersusProfile[], digits: number): string {
  const wins = profiles.map(() => 0);
  for (const attr of ATTRIBUTES) {
    const scores = profiles.map((profile) => {
      const raw = profile.scores[attr.key];
      return isNumericScore(raw) ? roundToPrecision(raw, digits) : null;
    });
    for (const idx of leadersOf(scores)) wins[idx] += 1;
  }
  const best = Math.max(...wins);
  if (best === 0) return 'Nobody leads yet';
  const top = profiles.filter((_, idx) => wins[idx] === best);
  if (top.length > 1) return `Level at ${best} each`;
  return `${top[0].displayName} takes ${best} of ${ATTRIBUTES.length}`;
}

function ScoreFigure({
  score,
  digits,
  leads,
  className = '',
}: {
  score: number | null;
  digits: number;
  leads: boolean;
  className?: string;
}) {
  return (
    <span className={`font-mono-score leading-none font-extrabold ${leads ? '' : 'text-[var(--facet-text-muted)]'} ${className}`}>
      {formatScore(score, digits)}
      {leads && <span className="sr-only"> leads</span>}
    </span>
  );
}

/** Two contenders: bars grow outward from the attribute name, so the longer reach wins. */
function TaleOfTheTape({
  label,
  profiles,
  scores,
  leaders,
  digits,
}: {
  label: string;
  profiles: readonly VersusProfile[];
  scores: readonly (number | null)[];
  leaders: readonly number[];
  digits: number;
}) {
  const [left, right] = scores;
  const gap = left !== null && right !== null ? Math.abs(roundToPrecision(left - right, digits)) : null;
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-3 sm:gap-x-6">
      {[0, 1].map((side) => (
        <div
          key={profiles[side].id}
          className={`flex min-w-0 items-center gap-3 sm:gap-5 ${side === 0 ? 'order-1' : 'order-3 flex-row-reverse'}`}
        >
          <ScoreFigure
            score={scores[side]}
            digits={digits}
            leads={leaders.includes(side)}
            className={`w-[74px] shrink-0 text-[34px] sm:w-[104px] sm:text-[48px] ${side === 0 ? 'text-left' : 'text-right'}`}
          />
          <span aria-hidden="true" className={`flex h-4 min-w-0 flex-1 bg-black/20 ${side === 0 ? 'justify-end' : ''}`}>
            <span
              className={`h-full transition-[width] duration-500 ${leaders.length > 0 && !leaders.includes(side) ? 'opacity-50' : ''} ${
                side === 0 ? 'rounded-l-[4px]' : 'rounded-r-[4px]'
              }`}
              style={{ width: `${scores[side] ?? 0}%`, backgroundColor: SERIES_COLORS[side] }}
            />
          </span>
        </div>
      ))}
      <div className="order-2 w-[92px] text-center sm:w-[120px]">
        <h3 className="text-[15px] font-bold sm:text-[17px]">{label}</h3>
        <p className="text-sm text-[var(--facet-text-muted)]">
          {gap === null ? 'not rated' : gap === 0 ? 'level' : `by ${gap.toFixed(digits)}`}
        </p>
      </div>
    </div>
  );
}
