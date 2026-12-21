import { useCallback, useEffect, useMemo, useRef, useState, type FocusEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Search, Users, X } from 'lucide-react';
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

function buildShortPairLabels(firstName: string, secondName: string): [string, string] {
  const firstToken = firstName.trim().split(/\s+/)[0] || firstName;
  const secondToken = secondName.trim().split(/\s+/)[0] || secondName;
  if (firstToken.toLowerCase() !== secondToken.toLowerCase()) {
    return [firstToken, secondToken];
  }
  return [firstName, secondName];
}

function participantGridClass(count: number): string {
  if (count <= 2) return 'grid-cols-1 sm:grid-cols-2';
  if (count === 3) return 'grid-cols-1 sm:grid-cols-3';
  return 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4';
}

export function VersusPage() {
  const { effectiveMotion, subscribeLive } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialUrlIds = searchParams.get('ids') || '';
  const [ids, setIds] = useState<string[]>(() => parseIdsParam(initialUrlIds));
  const [scope, setScope] = useState<VersusScope>('group');

  const [profiles, setProfiles] = useState<VersusProfile[]>([]);
  const [missingIds, setMissingIds] = useState<string[]>([]);
  const [versusLoading, setVersusLoading] = useState(false);
  const [versusLoaded, setVersusLoaded] = useState(false);
  const [versusError, setVersusError] = useState<string | null>(null);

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
      setProfiles([]);
      setMissingIds([]);
      setVersusError(null);
      setVersusLoading(false);
      setVersusLoaded(true);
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

      setProfiles(found);
      setMissingIds(unavailable);
      setVersusError(null);
      setVersusLoaded(true);
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      setVersusError(err instanceof Error ? err.message : 'Could not load comparison.');
      setVersusLoaded(true);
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
    setMissingIds([]);
  };

  const handlePickerBlur = (event: FocusEvent<HTMLDivElement>) => {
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

  const pairLabels = useMemo<[string, string] | null>(() => {
    if (profiles.length !== 2) return null;
    return buildShortPairLabels(profiles[0].displayName, profiles[1].displayName);
  }, [profiles]);

  const initialVersusLoad = versusLoading && !versusLoaded && ids.length > 0;
  const isRefreshingVersus = versusLoading && versusLoaded && profiles.length > 0;

  return (
    <div className="mx-auto w-full max-w-[1120px] space-y-6">
      <PageHeader
        title="Versus Compare"
        description={
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>Compare 2 to 4 profiles side by side across all five attributes.</span>
            {isRefreshingVersus && (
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
            ariaLabel="Comparison score scope"
            value={scope}
            onChange={setScope}
            options={SCOPE_OPTIONS}
          />
        }
      />

      <section aria-label="Participant selection" className="app-panel space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-display text-sm font-semibold text-[var(--facet-text)]">
              Participants
            </span>
            <span className="font-mono-score text-[var(--facet-text-muted)]">
              {profiles.length} / {MAX_PARTICIPANTS}
            </span>
          </div>

          {ids.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setIds([]);
                setMissingIds([]);
                setPickerQuery('');
              }}
              className="app-btn-ghost h-8 px-2.5 text-xs"
            >
              Clear all
            </button>
          )}
        </div>

        {profiles.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {profiles.map((profile, idx) => {
              const color = SERIES_COLORS[idx % SERIES_COLORS.length];
              return (
                <div
                  key={profile.id}
                  className="inline-flex max-w-full items-center gap-2 rounded-[10px] border border-[var(--app-edge)] bg-[var(--facet-surface-elevated)] py-0.5 pr-0.5 pl-2.5"
                >
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  <span className="max-w-[180px] truncate text-xs font-semibold text-[var(--facet-text)] sm:text-sm">
                    {profile.displayName}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeProfile(profile.id)}
                    aria-label={`Remove ${profile.displayName}`}
                    className="app-btn-ghost grid h-9 w-9 shrink-0 place-items-center rounded-lg"
                  >
                    <X aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {ids.length < MAX_PARTICIPANTS && (
          <div
            onFocus={() => setPickerOpen(true)}
            onBlur={handlePickerBlur}
            className="space-y-2"
          >
            <div className="relative">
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
                placeholder={
                  profiles.length === 0
                    ? 'Search profiles to compare...'
                    : 'Add another profile (up to 4)...'
                }
                className="app-input h-10 w-full pr-9 pl-10 text-sm placeholder:text-[var(--facet-text-muted)]"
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
                              {candidate.displayName}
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
          </div>
        )}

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

      {initialVersusLoad ? (
        <div
          aria-busy="true"
          aria-label="Loading comparison"
          className={`space-y-6 ${reducedMotion ? '' : 'animate-pulse'}`}
        >
          <div className={`grid gap-4 ${participantGridClass(Math.max(2, ids.length))}`}>
            {Array.from({ length: Math.max(2, ids.length) }, (_, idx) => (
              <div key={idx} className="app-panel h-20" />
            ))}
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="app-panel h-96 lg:col-span-7" />
            <div className="app-panel h-96 lg:col-span-5" />
          </div>
        </div>
      ) : profiles.length < 2 ? (
        <div className="app-panel space-y-3 p-8 text-center sm:p-10">
          <div className="mx-auto grid size-10 place-items-center rounded-xl border border-[var(--app-edge)] bg-[var(--facet-surface-elevated)] text-[var(--facet-text-muted)]">
            <Users aria-hidden="true" className="h-5 w-5" />
          </div>
          <h2 className="font-display text-lg font-semibold">
            {profiles.length === 1
              ? `Add one more profile to compare with ${profiles[0].displayName}`
              : 'Select at least two profiles'}
          </h2>
          <p className="mx-auto max-w-md text-sm text-[var(--facet-text-muted)]">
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
          className={`space-y-6 transition-opacity duration-150 ${
            isRefreshingVersus ? 'opacity-65' : 'opacity-100'
          }`}
        >
          <section
            aria-label="Selected participants"
            className={`grid gap-4 ${participantGridClass(profiles.length)}`}
          >
            {profiles.map((profile, idx) => {
              const color = SERIES_COLORS[idx % SERIES_COLORS.length];
              return (
                <div
                  key={profile.id}
                  className="app-panel flex items-center gap-3.5 border-t-2 p-4"
                  style={{ borderTopColor: color }}
                >
                  <Avatar
                    decorative
                    seed={profile.avatarSeed}
                    name={profile.displayName}
                    avatarUrl={profile.avatarUrl}
                    hasAvatar={profile.hasAvatar}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/profiles/${profile.id}`}
                      className="font-display block truncate text-sm font-semibold text-[var(--facet-text)] transition-colors hover:text-[var(--app-accent-fg)] focus-visible:outline-[var(--app-accent-fg)] sm:text-[15px]"
                    >
                      {profile.displayName}
                    </Link>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[var(--facet-text-muted)]">
                      {profile.categoryName && <span className="truncate">{profile.categoryName}</span>}
                      <span className="font-mono-score">
                        {scope === 'personal'
                          ? profile.scores.ratingCount > 0
                            ? 'Rated by you'
                            : 'Unrated by you'
                          : profile.scores.ratingCount === 0
                            ? 'No ratings'
                            : `n=${profile.scores.ratingCount}`}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </section>

          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            <section
              aria-labelledby="versus-attr-heading"
              className="app-panel overflow-hidden lg:col-span-7"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--app-edge)] px-5 py-3.5">
                <h2
                  id="versus-attr-heading"
                  className="font-display text-base font-semibold tracking-[-0.015em]"
                >
                  Attribute-by-Attribute Comparison
                </h2>
                <span className="font-mono-score text-[11px] tracking-[0.06em] text-[var(--facet-text-muted)] uppercase">
                  {scope === 'personal' ? 'Personal scores' : 'Group means'}
                </span>
              </div>

              <div className="divide-y divide-[var(--app-edge)]">
                {ATTRIBUTES.map((attr) => {
                  const roundedValues = profiles
                    .map((p) => p.scores[attr.key])
                    .filter(isNumericScore)
                    .map((v) => roundToPrecision(v, scoreDigits));
                  const maxScore = roundedValues.length > 0 ? Math.max(...roundedValues) : null;
                  const minScore = roundedValues.length > 0 ? Math.min(...roundedValues) : null;
                  const hasLeader =
                    maxScore !== null &&
                    minScore !== null &&
                    roundedValues.length >= 2 &&
                    maxScore !== minScore;

                  const firstVal = profiles[0]?.scores[attr.key];
                  const secondVal = profiles[1]?.scores[attr.key];
                  const hasPairDelta =
                    profiles.length === 2 && isNumericScore(firstVal) && isNumericScore(secondVal);
                  const pairDelta = hasPairDelta
                    ? roundToPrecision(
                        roundToPrecision(firstVal, scoreDigits) -
                          roundToPrecision(secondVal, scoreDigits),
                        scoreDigits,
                      )
                    : null;
                  const isPairTie = pairDelta !== null && pairDelta === 0;

                  return (
                    <div key={attr.key} className="space-y-3 px-5 py-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-display text-sm font-semibold text-[var(--facet-text)]">
                          {attr.label}
                        </span>

                        {profiles.length === 2 && pairLabels && (
                          pairDelta === null ? (
                            <span
                              title="Delta unavailable until both profiles are rated"
                              aria-label="Delta unavailable"
                              className="font-mono-score text-xs text-[var(--facet-text-muted)]"
                            >
                              —
                            </span>
                          ) : isPairTie ? (
                            <span className="font-mono-score rounded-md border border-[var(--app-edge)] bg-[var(--facet-surface-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--facet-text-muted)]">
                              Tie
                            </span>
                          ) : (
                            <span className="font-mono-score inline-flex items-center gap-1 rounded-md border border-[var(--app-edge)] bg-[var(--facet-surface)] px-2 py-0.5 text-[11px] text-[var(--facet-text-muted)]">
                              <span>
                                {pairLabels[0]} − {pairLabels[1]}:
                              </span>
                              <span
                                className="font-semibold"
                                style={{
                                  color: pairDelta > 0 ? SERIES_COLORS[0] : SERIES_COLORS[1],
                                }}
                              >
                                {pairDelta > 0
                                  ? `+${pairDelta.toFixed(scoreDigits)}`
                                  : pairDelta.toFixed(scoreDigits)}
                              </span>
                            </span>
                          )
                        )}
                      </div>

                      <div className="space-y-2.5">
                        {profiles.map((profile, idx) => {
                          const val = profile.scores[attr.key];
                          const isSet = isNumericScore(val);
                          const roundedVal = isSet ? roundToPrecision(val, scoreDigits) : null;
                          const isLeader = hasLeader && roundedVal !== null && roundedVal === maxScore;
                          const color = SERIES_COLORS[idx % SERIES_COLORS.length];
                          const clamped = isSet ? Math.max(0, Math.min(100, val)) : 0;

                          return (
                            <div key={profile.id} className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <div className="flex min-w-0 items-center gap-2">
                                  <span
                                    aria-hidden="true"
                                    className="h-2 w-2 shrink-0 rounded-full"
                                    style={{ backgroundColor: color }}
                                  />
                                  <span
                                    className={`truncate ${
                                      isLeader
                                        ? 'font-semibold text-[var(--facet-text)]'
                                        : 'text-[var(--facet-text-muted)]'
                                    }`}
                                  >
                                    {profile.displayName}
                                  </span>
                                  {isLeader && (
                                    <span className="font-mono-score shrink-0 rounded bg-[var(--facet-surface-elevated)] px-1.5 py-0.5 text-[10px] font-semibold tracking-[0.04em] text-[var(--facet-text)] uppercase">
                                      Lead
                                    </span>
                                  )}
                                </div>

                                {isSet ? (
                                  <span
                                    className="font-mono-score shrink-0 text-xs font-bold"
                                    style={{ color }}
                                  >
                                    {formatScore(val, scoreDigits)}
                                  </span>
                                ) : (
                                  <span
                                    title="No score recorded yet"
                                    className="font-mono-score shrink-0 text-xs text-[var(--facet-text-muted)]"
                                  >
                                    Unrated · —
                                  </span>
                                )}
                              </div>

                              {isSet ? (
                                <div
                                  aria-hidden="true"
                                  className="h-2 w-full overflow-hidden rounded-full bg-[var(--facet-surface-elevated)]"
                                >
                                  <div
                                    className="h-full rounded-full transition-all duration-300"
                                    style={{
                                      width: `${clamped}%`,
                                      backgroundColor: color,
                                    }}
                                  />
                                </div>
                              ) : (
                                <div
                                  aria-hidden="true"
                                  className="h-2 w-full rounded-full border border-dashed border-[var(--app-edge)] bg-transparent"
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section
              aria-label="Radar comparison overlay"
              className="app-panel space-y-4 p-5 lg:sticky lg:top-6 lg:col-span-5"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-display text-sm font-semibold tracking-[-0.01em] text-[var(--facet-text)]">
                  Shape overlay
                </h2>
                <span className="font-mono-score text-[11px] text-[var(--facet-text-muted)]">
                  0–100 scale
                </span>
              </div>

              <RadarChart series={radarSeries} />

              <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 border-t border-[var(--app-edge)] pt-3 text-xs">
                {profiles.map((profile, idx) => {
                  const color = SERIES_COLORS[idx % SERIES_COLORS.length];
                  const dashed = idx % 2 === 1;
                  return (
                    <span
                      key={profile.id}
                      className="inline-flex max-w-[180px] items-center gap-2 text-[var(--facet-text)]"
                    >
                      <span
                        aria-hidden="true"
                        className="w-4 shrink-0 border-t-2"
                        style={{
                          borderTopColor: color,
                          borderTopStyle: dashed ? 'dashed' : 'solid',
                        }}
                      />
                      <span className="truncate">{profile.displayName}</span>
                    </span>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
