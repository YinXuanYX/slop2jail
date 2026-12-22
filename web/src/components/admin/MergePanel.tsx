import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, GitMerge, Link2, RefreshCw, Search, X } from 'lucide-react';
import { apiFetch, ApiError } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import type { AuthorView, ProfileSummary } from '../../types/facet';
import { Avatar } from '../Avatar';
import { Dialog } from '../ui/Dialog';
import { StatusBanner } from '../ui/StatusBanner';

interface ProfileListResponse {
  profiles: ProfileSummary[];
  total: number;
}

interface MergeProfileBrief {
  id: string;
  displayName: string;
  ratingCount: number;
  linkedMemberId: string;
}

interface MergeRatingScores {
  looks: number;
  competence: number;
  real: number;
  humble: number;
  normality: number;
  updatedAt: string;
}

interface MergeConflict {
  conflictKey: string;
  author: AuthorView;
  sourceRating: MergeRatingScores;
  targetRating: MergeRatingScores;
}

interface MergePreviewResponse {
  source: MergeProfileBrief;
  target: MergeProfileBrief;
  conflicts: MergeConflict[];
  nonConflictingMoveCount: number;
  linkedMemberConflict: boolean;
  selfRatingRemovedCount: number;
}

type ConflictChoice = 'keep_target' | 'keep_source';
type LinkChoice = '' | 'target' | 'source' | 'none';

/**
 * The preview endpoint counts self-ratings against the surviving member link it assumes
 * (target's, or source's when target has none). That assumption only holds while the
 * target link survives, so the count is only exact for those outcomes.
 */
type SelfRatingOutcome =
  | { kind: 'exact'; count: number }
  | { kind: 'unlinked' }
  | { kind: 'sourceLink' }
  | { kind: 'pending' };

function resolveSelfRatingOutcome(
  preview: MergePreviewResponse,
  keepLinkFrom: LinkChoice,
): SelfRatingOutcome {
  if (!preview.linkedMemberConflict || keepLinkFrom === 'target') {
    return { kind: 'exact', count: preview.selfRatingRemovedCount };
  }
  if (keepLinkFrom === 'none') return { kind: 'unlinked' };
  if (keepLinkFrom === 'source') return { kind: 'sourceLink' };
  return { kind: 'pending' };
}

interface ProfileSearchPickerProps {
  id: string;
  label: string;
  roleDescription: string;
  selected: ProfileSummary | null;
  excludedId?: string;
  excludedReason: string;
  refreshKey: number;
  onSelect: (profile: ProfileSummary | null) => void;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatConflictAuthor(author: AuthorView): string {
  if (author.isAnonymous) {
    return author.isMine ? 'Anonymous (You)' : 'Anonymous member';
  }
  return author.displayName || 'Member';
}

function ScoreRow({ scores }: { scores: MergeRatingScores }) {
  return (
    <div className="font-mono-score flex flex-wrap gap-x-3 gap-y-1 text-sm text-[var(--facet-text)]">
      <span>L:{scores.looks}</span>
      <span>C:{scores.competence}</span>
      <span>R:{scores.real}</span>
      <span>H:{scores.humble}</span>
      <span>N:{scores.normality}</span>
    </div>
  );
}

function ProfileSearchPicker({
  id,
  label,
  roleDescription,
  selected,
  excludedId,
  excludedReason,
  refreshKey,
  onSelect,
}: ProfileSearchPickerProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ProfileSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (selected) return;

    const controller = new AbortController();
    controllerRef.current?.abort();
    controllerRef.current = controller;

    const trimmed = query.trim();
    const delayMs = trimmed.length === 0 ? 0 : 220;

    setLoading(true);
    setError(null);

    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          page: '1',
          pageSize: '20',
          sort: 'name',
          dir: 'asc',
        });
        if (trimmed) params.set('q', trimmed);
        const res = await apiFetch<ProfileListResponse>(`/api/profiles?${params.toString()}`, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setResults(res.profiles || []);
        setTotal(res.total || 0);
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof ApiError ? err.message : 'Could not search profiles.');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, selected, refreshKey, retryToken]);

  return (
    <div className="space-y-2">
      <div className="space-y-0.5">
        <label htmlFor={id} className="block text-sm font-semibold text-[var(--facet-text)]">
          {label}
        </label>
        <p className="text-sm text-[var(--facet-text-muted)]">{roleDescription}</p>
      </div>

      {selected ? (
        <div className="app-panel-subtle flex items-center justify-between gap-3 p-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar
              decorative
              seed={selected.avatarSeed}
              name={selected.displayName}
              avatarUrl={selected.avatarUrl}
              hasAvatar={selected.hasAvatar}
              size="sm"
            />
            <div className="min-w-0">
              <div className="truncate text-[15px] font-semibold text-[var(--facet-text)]">
                {selected.displayName}
              </div>
              <div className="flex flex-wrap items-center gap-x-2 text-sm text-[var(--facet-text-muted)]">
                <span className="font-mono-score">
                  {selected.stats.ratingCount} {selected.stats.ratingCount === 1 ? 'rating' : 'ratings'}
                </span>
                {selected.categoryName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{selected.categoryName}</span>
                  </>
                )}
                {selected.linkedMemberId && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-[var(--app-secondary-fg)]">
                      <Link2 aria-hidden="true" className="size-3" />
                      Linked
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setQuery('');
              onSelect(null);
            }}
            aria-label={`Clear ${label}`}
            className="app-btn-secondary inline-flex min-h-9 shrink-0 items-center gap-1 px-3 text-sm"
          >
            <X aria-hidden="true" className="size-3.5" />
            Change
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[var(--facet-text-muted)]"
            />
            <input
              id={id}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search any profile by name, nickname, or tag..."
              className="app-input h-11 w-full pr-3.5 pl-10 text-[15px]"
            />
          </div>

          {error ? (
            <StatusBanner
              tone="danger"
              compact
              action={(
                <button
                  type="button"
                  onClick={() => setRetryToken((count) => count + 1)}
                  className="app-btn-secondary min-h-8 px-2.5 text-sm"
                >
                  Retry
                </button>
              )}
            >
              {error}
            </StatusBanner>
          ) : (
            <div className="overflow-hidden rounded-xl border border-[var(--app-edge)] bg-[var(--facet-bg)]">
              <div className="max-h-56 divide-y divide-[var(--app-edge)] overflow-y-auto">
                {loading && results.length === 0 ? (
                  <div className="px-3.5 py-4 text-sm text-[var(--facet-text-muted)]">
                    Searching profiles...
                  </div>
                ) : results.length === 0 ? (
                  <div className="px-3.5 py-4 text-sm text-[var(--facet-text-muted)]">
                    No matching profiles found.
                  </div>
                ) : (
                  results.map((profile) => {
                    const isExcluded = profile.id === excludedId;
                    return (
                      <button
                        key={profile.id}
                        type="button"
                        disabled={isExcluded}
                        onClick={() => onSelect(profile)}
                        className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-[var(--facet-surface-elevated)] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Avatar
                          decorative
                          seed={profile.avatarSeed}
                          name={profile.displayName}
                          avatarUrl={profile.avatarUrl}
                          hasAvatar={profile.hasAvatar}
                          size="xs"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[15px] font-medium text-[var(--facet-text)]">
                            {profile.displayName}
                            {profile.nickname ? (
                              <span className="ml-1.5 text-sm font-normal text-[var(--facet-text-muted)]">
                                ({profile.nickname})
                              </span>
                            ) : null}
                          </div>
                          <div className="truncate text-sm text-[var(--facet-text-muted)]">
                            <span className="font-mono-score">
                              {profile.stats.ratingCount} {profile.stats.ratingCount === 1 ? 'rating' : 'ratings'}
                            </span>
                            {profile.categoryName ? ` · ${profile.categoryName}` : ''}
                            {profile.linkedMemberId ? ' · Linked member' : ''}
                          </div>
                        </div>
                        {isExcluded && (
                          <span className="font-mono-score shrink-0 text-sm text-[var(--facet-text-muted)]">
                            {excludedReason}
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              {total > results.length && (
                <div className="border-t border-[var(--app-edge)] bg-[var(--facet-surface)] px-3 py-1.5 text-sm text-[var(--facet-text-muted)]">
                  Showing {results.length} of {total} profiles. Type to narrow results.
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function MergePanel() {
  const { toast } = useApp();
  const [source, setSource] = useState<ProfileSummary | null>(null);
  const [target, setTarget] = useState<ProfileSummary | null>(null);
  const [pickerRefreshKey, setPickerRefreshKey] = useState(0);

  const [preview, setPreview] = useState<MergePreviewResponse | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [resolutions, setResolutions] = useState<Record<string, ConflictChoice>>({});
  const [keepLinkFrom, setKeepLinkFrom] = useState<LinkChoice>('');

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [staleError, setStaleError] = useState<string | null>(null);

  const previewControllerRef = useRef<AbortController | null>(null);

  const clearPreviewState = useCallback(() => {
    previewControllerRef.current?.abort();
    previewControllerRef.current = null;
    // The aborted fetch skips its own finally block, so reset the spinner here.
    setPreviewLoading(false);
    setPreview(null);
    setResolutions({});
    setKeepLinkFrom('');
    setPreviewError(null);
    setStaleError(null);
    setConfirmOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      previewControllerRef.current?.abort();
    };
  }, []);

  const handleSelectSource = (profile: ProfileSummary | null) => {
    setSource(profile);
    clearPreviewState();
  };

  const handleSelectTarget = (profile: ProfileSummary | null) => {
    setTarget(profile);
    clearPreviewState();
  };

  const handleSwap = () => {
    if (!source || !target) return;
    setSource(target);
    setTarget(source);
    clearPreviewState();
  };

  const runPreview = useCallback(async () => {
    if (!source || !target || source.id === target.id) return;

    previewControllerRef.current?.abort();
    const controller = new AbortController();
    previewControllerRef.current = controller;

    setPreviewLoading(true);
    setPreviewError(null);
    setStaleError(null);

    try {
      const res = await apiFetch<MergePreviewResponse>('/api/admin/profiles/merge/preview', {
        method: 'POST',
        body: JSON.stringify({
          sourceProfileId: source.id,
          targetProfileId: target.id,
        }),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setPreview(res);
      setResolutions({});
      setKeepLinkFrom('');
    } catch (err) {
      if (controller.signal.aborted) return;
      setPreview(null);
      setPreviewError(err instanceof ApiError ? err.message : 'Could not preview merge.');
    } finally {
      if (!controller.signal.aborted) {
        setPreviewLoading(false);
      }
    }
  }, [source, target]);

  const handleConfirmExecute = async () => {
    if (!preview || !source || !target) return;
    setExecuting(true);
    setStaleError(null);

    try {
      await apiFetch('/api/admin/profiles/merge', {
        method: 'POST',
        body: JSON.stringify({
          sourceProfileId: source.id,
          targetProfileId: target.id,
          resolutions,
          keepLinkFrom: preview.linkedMemberConflict ? keepLinkFrom : 'target',
        }),
      });
      toast(`Merged ${preview.source.displayName} into ${preview.target.displayName}.`, 'success');
      setConfirmOpen(false);
      setSource(null);
      setTarget(null);
      clearPreviewState();
      setPickerRefreshKey((count) => count + 1);
    } catch (err) {
      setConfirmOpen(false);
      if (err instanceof ApiError) {
        if (err.status === 409 || err.status === 404 || err.status === 400) {
          setStaleError(
            `${err.message} Run a fresh preview to inspect the latest ratings and links before merging.`,
          );
        } else {
          setStaleError(err.message);
        }
      } else {
        setStaleError('Merge failed. Run a fresh preview and try again.');
      }
    } finally {
      setExecuting(false);
    }
  };

  const totalConflicts = preview?.conflicts.length ?? 0;
  const resolvedCount = preview
    ? preview.conflicts.filter((c) => {
        const choice = resolutions[c.conflictKey];
        return choice === 'keep_target' || choice === 'keep_source';
      }).length
    : 0;
  const unresolvedCount = totalConflicts - resolvedCount;
  const needsLinkChoice = Boolean(preview?.linkedMemberConflict && !keepLinkFrom);
  const canExecute = Boolean(preview && unresolvedCount === 0 && !needsLinkChoice);
  const selfRatingOutcome = preview ? resolveSelfRatingOutcome(preview, keepLinkFrom) : null;

  const keepTargetCount = preview
    ? preview.conflicts.filter((c) => resolutions[c.conflictKey] === 'keep_target').length
    : 0;
  const keepSourceCount = preview
    ? preview.conflicts.filter((c) => resolutions[c.conflictKey] === 'keep_source').length
    : 0;

  return (
    <div className="space-y-5">
      <section className="paper sheet space-y-6 p-5 sm:p-8">
        <div className="space-y-1">
          <h2 className="font-display flex items-center gap-2 text-xl font-extrabold tracking-[-0.03em]">
            <GitMerge aria-hidden="true" className="size-4 text-[var(--app-accent-fg)]" />
            Merge Duplicate Profiles
          </h2>
          <p className="text-sm leading-relaxed text-[var(--facet-text-muted)]">
            Search the full roster to pick a duplicate source and primary target. Preview conflicts before committing;
            score values are never rewritten.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <ProfileSearchPicker
            id="merge-source-search"
            label="Duplicate Source"
            roleDescription="Will be archived after its ratings and notes move to target."
            selected={source}
            excludedId={target?.id}
            excludedReason="Selected as target"
            refreshKey={pickerRefreshKey}
            onSelect={handleSelectSource}
          />

          <ProfileSearchPicker
            id="merge-target-search"
            label="Primary Target"
            roleDescription="Remains active and receives combined ratings, comments, and tags."
            selected={target}
            excludedId={source?.id}
            excludedReason="Selected as source"
            refreshKey={pickerRefreshKey}
            onSelect={handleSelectTarget}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 border-t border-[var(--app-edge)] pt-4">
          <button
            type="button"
            disabled={!source || !target || source.id === target.id || previewLoading}
            onClick={() => void runPreview()}
            className="app-btn-primary inline-flex min-h-10 items-center gap-2 px-4 text-[15px]"
          >
            {previewLoading ? 'Loading Preview...' : preview ? 'Refresh Preview' : 'Preview Merge'}
          </button>

          {source && target && (
            <button
              type="button"
              disabled={previewLoading}
              onClick={handleSwap}
              className="app-btn-secondary inline-flex min-h-10 items-center gap-1.5 px-3.5 text-sm"
            >
              <ArrowLeftRight aria-hidden="true" className="size-3.5" />
              Swap Source &amp; Target
            </button>
          )}
        </div>

        {previewError && (
          <StatusBanner
            tone="danger"
            title="Preview failed"
            action={(
              <button
                type="button"
                onClick={() => void runPreview()}
                className="app-btn-secondary inline-flex min-h-9 items-center gap-1.5 px-3 text-sm"
              >
                <RefreshCw aria-hidden="true" className="size-3.5" />
                Retry
              </button>
            )}
          >
            {previewError}
          </StatusBanner>
        )}

        {staleError && (
          <StatusBanner
            tone="warning"
            title="Merge preview out of date"
            action={(
              <button
                type="button"
                onClick={() => void runPreview()}
                className="app-btn-secondary inline-flex min-h-9 items-center gap-1.5 px-3 text-sm"
              >
                <RefreshCw aria-hidden="true" className="size-3.5" />
                Refresh Preview
              </button>
            )}
          >
            {staleError}
          </StatusBanner>
        )}
      </section>

      {preview && (
        <section aria-label="Merge preview" className="paper sheet space-y-6 p-5 sm:p-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--app-edge)] pb-3.5">
            <h3 className="font-display text-xl font-extrabold tracking-[-0.03em]">
              Merge Plan: {preview.source.displayName} into {preview.target.displayName}
            </h3>
            <span className="text-[15px] text-[var(--facet-text-muted)]">
              {preview.source.ratingCount} source ratings · {preview.target.ratingCount} target ratings
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="app-panel-subtle p-3.5">
              <div className="text-sm text-[var(--facet-text-muted)]">Non-conflicting moves</div>
              <div className="font-mono-score mt-1 text-xl font-bold text-[var(--facet-text)]">
                {preview.nonConflictingMoveCount}
              </div>
            </div>
            <div className="app-panel-subtle p-3.5">
              <div className="text-sm text-[var(--facet-text-muted)]">Duplicate rating conflicts</div>
              <div className="font-mono-score mt-1 text-xl font-bold text-[var(--facet-text)]">
                {totalConflicts}
              </div>
            </div>
            <div className="app-panel-subtle p-3.5">
              <div className="text-sm text-[var(--facet-text-muted)]">Self-ratings removed</div>
              <div className="font-mono-score mt-1 text-xl font-bold text-[var(--facet-text)]">
                {selfRatingOutcome?.kind === 'exact'
                  ? selfRatingOutcome.count
                  : selfRatingOutcome?.kind === 'unlinked'
                    ? 0
                    : '—'}
              </div>
            </div>
          </div>

          {selfRatingOutcome?.kind === 'exact' && selfRatingOutcome.count > 0 && (
            <StatusBanner tone="warning" title="Self-rating rule enforcement">
              {selfRatingOutcome.count}{' '}
              {selfRatingOutcome.count === 1 ? 'self-rating' : 'self-ratings'} will be removed automatically
              when member links are combined.
            </StatusBanner>
          )}

          {selfRatingOutcome?.kind === 'unlinked' && (
            <StatusBanner tone="info" compact>
              0 self-ratings removed (both member links unlinked)
            </StatusBanner>
          )}

          {selfRatingOutcome?.kind === 'sourceLink' && (
            <StatusBanner tone="warning" title="Self-rating count is not exact">
              Keeping the source member link may remove that member's existing rating on the target profile
              (preview counts assume the target link).
            </StatusBanner>
          )}

          {selfRatingOutcome?.kind === 'pending' && (
            <StatusBanner tone="info" compact>
              Preview counts assume the target member link survives. Choose a member-link resolution to see the exact
              removal count.
            </StatusBanner>
          )}

          <div className="app-panel-subtle space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--facet-text)]">
                <Link2 aria-hidden="true" className="size-4 text-[var(--app-secondary-fg)]" />
                Member Account Link
              </div>
              {preview.linkedMemberConflict && (
                <span
                  data-tone={keepLinkFrom ? 'success' : 'warning'}
                  className="app-status-colors rounded-md border px-2 py-0.5 text-sm font-semibold"
                >
                  {keepLinkFrom ? 'Selected' : 'Choice required'}
                </span>
              )}
            </div>

            {preview.linkedMemberConflict ? (
              <fieldset className="space-y-2.5">
                <legend className="text-sm text-[var(--facet-text-muted)]">
                  Both profiles are linked to different member accounts. Select which link to keep on{' '}
                  {preview.target.displayName}:
                </legend>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {(
                    [
                      ['target', `Keep ${preview.target.displayName}'s link`],
                      ['source', `Keep ${preview.source.displayName}'s link`],
                      ['none', 'Unlink both profiles'],
                    ] as const
                  ).map(([value, label]) => {
                    const selected = keepLinkFrom === value;
                    return (
                      <label
                        key={value}
                        className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-sm font-medium transition-colors ${
                          selected
                            ? 'border-[var(--app-accent-fg)] bg-[var(--facet-surface)] text-[var(--facet-text)]'
                            : 'border-[var(--app-edge)] bg-[var(--facet-bg)] text-[var(--facet-text-muted)] hover:border-[var(--app-edge-strong)]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="merge-keep-link"
                          checked={selected}
                          onChange={() => setKeepLinkFrom(value)}
                        />
                        <span>{label}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ) : (
              <p className="text-sm text-[var(--facet-text-muted)]">
                {preview.target.linkedMemberId
                  ? `${preview.target.displayName} keeps its existing linked member account.`
                  : preview.source.linkedMemberId
                    ? `${preview.source.displayName}'s member link transfers to ${preview.target.displayName}.`
                    : 'Neither profile is linked to a member account.'}
              </p>
            )}
          </div>

          {totalConflicts > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="font-display text-xl font-extrabold tracking-[-0.03em]">
                  Resolve Duplicate Ratings ({resolvedCount} / {totalConflicts})
                </h4>
                <span className="text-sm text-[var(--facet-text-muted)]">
                  Explicitly choose which existing rating to keep for each member who rated both profiles.
                </span>
              </div>

              <div className="space-y-3">
                {preview.conflicts.map((conflict, index) => {
                  const choice = resolutions[conflict.conflictKey];
                  const authorLabel = formatConflictAuthor(conflict.author);
                  return (
                    <fieldset
                      key={conflict.conflictKey}
                      className={`space-y-3 rounded-xl border p-4 ${
                        choice
                          ? 'border-[var(--app-edge)] bg-[var(--facet-bg)]'
                          : 'border-[var(--app-status-warning-border)] bg-[var(--facet-bg)]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <legend className="text-sm font-semibold text-[var(--facet-text)]">
                          Conflict #{index + 1} · {authorLabel}
                        </legend>
                        <span
                          data-tone={choice ? 'success' : 'warning'}
                          className="app-status-colors rounded-md border px-2 py-0.5 text-sm font-semibold"
                        >
                          {choice === 'keep_target'
                            ? 'Keep Target'
                            : choice === 'keep_source'
                              ? 'Keep Source'
                              : 'Choice required'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <label
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                            choice === 'keep_target'
                              ? 'border-[var(--app-accent-fg)] bg-[var(--facet-surface)]'
                              : 'border-[var(--app-edge)] bg-[var(--facet-surface)]/50 hover:border-[var(--app-edge-strong)]'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`conflict-${conflict.conflictKey}`}
                            checked={choice === 'keep_target'}
                            onChange={() =>
                              setResolutions((prev) => ({
                                ...prev,
                                [conflict.conflictKey]: 'keep_target',
                              }))
                            }
                            className="mt-1"
                          />
                          <div className="min-w-0 space-y-1">
                            <div className="text-sm font-semibold text-[var(--facet-text)]">
                              Keep Target ({preview.target.displayName})
                            </div>
                            <ScoreRow scores={conflict.targetRating} />
                            <div className="text-sm text-[var(--facet-text-muted)]">
                              Updated {formatDate(conflict.targetRating.updatedAt)}
                            </div>
                          </div>
                        </label>

                        <label
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                            choice === 'keep_source'
                              ? 'border-[var(--app-accent-fg)] bg-[var(--facet-surface)]'
                              : 'border-[var(--app-edge)] bg-[var(--facet-surface)]/50 hover:border-[var(--app-edge-strong)]'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`conflict-${conflict.conflictKey}`}
                            checked={choice === 'keep_source'}
                            onChange={() =>
                              setResolutions((prev) => ({
                                ...prev,
                                [conflict.conflictKey]: 'keep_source',
                              }))
                            }
                            className="mt-1"
                          />
                          <div className="min-w-0 space-y-1">
                            <div className="text-sm font-semibold text-[var(--facet-text)]">
                              Keep Source ({preview.source.displayName})
                            </div>
                            <ScoreRow scores={conflict.sourceRating} />
                            <div className="text-sm text-[var(--facet-text-muted)]">
                              Updated {formatDate(conflict.sourceRating.updatedAt)}
                            </div>
                          </div>
                        </label>
                      </div>
                    </fieldset>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--app-edge)] pt-4">
            <div className="text-sm text-[var(--facet-text-muted)]">
              {unresolvedCount > 0
                ? `Choose Keep Target or Keep Source for ${unresolvedCount} remaining ${unresolvedCount === 1 ? 'conflict' : 'conflicts'}.`
                : needsLinkChoice
                  ? 'Select a member-link resolution above to continue.'
                  : 'All choices recorded. Review the final summary before merging.'}
            </div>
            <button
              type="button"
              disabled={!canExecute}
              onClick={() => setConfirmOpen(true)}
              className="app-btn-primary min-h-11 px-5 text-[15px]"
            >
              Review &amp; Execute Merge
            </button>
          </div>
        </section>
      )}

      <Dialog
        open={confirmOpen && preview !== null}
        onClose={() => {
          if (!executing) setConfirmOpen(false);
        }}
        dismissible={!executing}
        size="md"
        title="Confirm Permanent Merge"
        description="The duplicate source profile will be archived and cannot be automatically restored."
        footer={(
          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={executing}
              onClick={() => setConfirmOpen(false)}
              className="app-btn-secondary min-h-10 px-4 text-[15px]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={executing}
              onClick={() => void handleConfirmExecute()}
              className="app-btn-danger min-h-10 px-4 text-[15px]"
            >
              {executing ? 'Merging...' : 'Confirm Permanent Merge'}
            </button>
          </div>
        )}
      >
        {preview && (
          <div className="space-y-3 text-[15px]">
            <div className="app-panel-subtle space-y-2 p-4 text-sm">
              <div>
                <span className="text-[var(--facet-text-muted)]">Archive source:</span>{' '}
                <strong className="text-[var(--facet-text)]">{preview.source.displayName}</strong>
              </div>
              <div>
                <span className="text-[var(--facet-text-muted)]">Keep target:</span>{' '}
                <strong className="text-[var(--facet-text)]">{preview.target.displayName}</strong>
              </div>
              <div>
                <span className="text-[var(--facet-text-muted)]">Non-conflicting ratings moved:</span>{' '}
                <strong className="font-mono-score text-[var(--facet-text)]">{preview.nonConflictingMoveCount}</strong>
              </div>
              {totalConflicts > 0 && (
                <div>
                  <span className="text-[var(--facet-text-muted)]">Conflict resolutions:</span>{' '}
                  <strong className="font-mono-score text-[var(--facet-text)]">
                    {keepTargetCount} keep target · {keepSourceCount} keep source
                  </strong>
                </div>
              )}
              {preview.linkedMemberConflict && (
                <div>
                  <span className="text-[var(--facet-text-muted)]">Member link decision:</span>{' '}
                  <strong className="text-[var(--facet-text)]">
                    {keepLinkFrom === 'target'
                      ? 'Keep target link'
                      : keepLinkFrom === 'source'
                        ? 'Keep source link'
                        : 'Unlink both'}
                  </strong>
                </div>
              )}
              {selfRatingOutcome?.kind === 'exact' && (
                <div>
                  <span className="text-[var(--facet-text-muted)]">Self-ratings removed:</span>{' '}
                  <strong className="font-mono-score text-[var(--facet-text)]">{selfRatingOutcome.count}</strong>
                </div>
              )}
              {selfRatingOutcome?.kind === 'unlinked' && (
                <div>
                  <span className="text-[var(--facet-text-muted)]">Self-ratings:</span>{' '}
                  <strong className="text-[var(--facet-text)]">
                    0 self-ratings removed (both member links unlinked)
                  </strong>
                </div>
              )}
            </div>
            {selfRatingOutcome?.kind === 'sourceLink' && (
              <StatusBanner tone="warning" compact>
                Keeping the source member link may remove that member's existing rating on the target profile
                (preview counts assume the target link).
              </StatusBanner>
            )}
            <p className="text-sm leading-relaxed text-[var(--facet-text-muted)]">
              Original score values are preserved without modification, and profile stats and leaderboard snapshots will
              recompute immediately.
            </p>
          </div>
        )}
      </Dialog>
    </div>
  );
}
