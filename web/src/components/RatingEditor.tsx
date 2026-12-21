import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Info,
  RefreshCw,
  Shield,
  Shuffle,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { ATTRIBUTES, getAttributeDescription } from '../lib/attributes';
import { apiFetch, ApiError } from '../lib/api';
import { useApp } from '../context/AppContext';
import { RadarChart, type ScoreMap } from './RadarChart';
import { RollingNumber } from './RollingNumber';
import { Dialog } from './ui/Dialog';
import { SegmentedControl } from './ui/SegmentedControl';
import { StatusBanner } from './ui/StatusBanner';
import type { AttributeKey, MyRating, ProfileStats } from '../types/facet';

export interface RatingDraftState {
  scores: Record<AttributeKey, number | null>;
  rawInputs: Record<AttributeKey, string>;
  review: string;
  isAnonymous: boolean;
}

export interface RatingEditorProps {
  profileId: string;
  profileName: string;
  initialRating: MyRating | null;
  groupStats: ProfileStats | null;
  blindMode: boolean;
  onToggleBlindMode: (next: boolean) => void;
  isSelfLinked?: boolean;
  onSaved?: (res: { rating: MyRating; stats: ProfileStats }) => void;
  onDeleted?: () => void;
  onSaveAndDrawNext?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onBusyChange?: (busy: boolean) => void;
}

type FailedOp = 'save' | 'saveAndDraw' | 'delete' | null;

const ATTRIBUTION_OPTIONS = [
  { value: 'named', label: 'Named' },
  { value: 'anonymous', label: 'Anonymous' },
] as const;

function makeEmptyScores(): Record<AttributeKey, number | null> {
  return {
    looks: null,
    competence: null,
    real: null,
    humble: null,
    normality: null,
  };
}

function makeInitialDraft(rating: MyRating | null): RatingDraftState {
  if (!rating) {
    return {
      scores: makeEmptyScores(),
      rawInputs: { looks: '', competence: '', real: '', humble: '', normality: '' },
      review: '',
      isAnonymous: false,
    };
  }
  return {
    scores: {
      looks: rating.looks,
      competence: rating.competence,
      real: rating.real,
      humble: rating.humble,
      normality: rating.normality,
    },
    rawInputs: {
      looks: String(rating.looks),
      competence: String(rating.competence),
      real: String(rating.real),
      humble: String(rating.humble),
      normality: String(rating.normality),
    },
    review: rating.review || '',
    isAnonymous: Boolean(rating.isAnonymous),
  };
}

export function RatingEditor({
  profileId,
  profileName,
  initialRating,
  groupStats,
  blindMode,
  onToggleBlindMode,
  isSelfLinked = false,
  onSaved,
  onDeleted,
  onSaveAndDrawNext,
  onDirtyChange,
  onBusyChange,
}: RatingEditorProps) {
  const { settings, isOnline, toast } = useApp();
  const fieldPrefix = useId();

  const [trackedProfileId, setTrackedProfileId] = useState(profileId);
  const [draft, setDraft] = useState<RatingDraftState>(() => makeInitialDraft(initialRating));
  const [version, setVersion] = useState<number | undefined>(initialRating?.version);
  const [hasSavedRating, setHasSavedRating] = useState(Boolean(initialRating));
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFailedOp, setLastFailedOp] = useState<FailedOp>(null);
  const [celebrateKey, setCelebrateKey] = useState(0);
  const [justSaved, setJustSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [mobileRadarOpen, setMobileRadarOpen] = useState(false);

  // Monotonic draft revision: bumped on every score, review, or attribution edit.
  const draftRevRef = useRef(0);
  // Always mirrors the profile currently mounted in this editor.
  const mountedProfileIdRef = useRef(profileId);
  const onBusyChangeRef = useRef(onBusyChange);
  onBusyChangeRef.current = onBusyChange;

  if (trackedProfileId !== profileId) {
    mountedProfileIdRef.current = profileId;
    setTrackedProfileId(profileId);
    setDraft(makeInitialDraft(initialRating));
    setVersion(initialRating?.version);
    setHasSavedRating(Boolean(initialRating));
    setErrorMsg(null);
    setLastFailedOp(null);
    setJustSaved(false);
    setDirty(false);
    setDeleteDialogOpen(false);
  }

  const busy = saving || deleting;

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  useEffect(() => {
    return () => {
      onBusyChangeRef.current?.(false);
    };
  }, []);

  const touchDraft = () => {
    draftRevRef.current += 1;
    setDirty(true);
    setJustSaved(false);
    setErrorMsg(null);
    setLastFailedOp(null);
  };

  const setAxisScore = (key: AttributeKey, val: number | null, rawOverride?: string) => {
    touchDraft();
    setDraft((prev) => ({
      ...prev,
      scores: { ...prev.scores, [key]: val },
      rawInputs: {
        ...prev.rawInputs,
        [key]: rawOverride !== undefined ? rawOverride : val === null ? '' : String(val),
      },
    }));
  };

  const handleNumericInput = (key: AttributeKey, text: string) => {
    const trimmed = text.trim();
    if (trimmed === '') {
      setAxisScore(key, null, '');
      return;
    }
    if (/^\d+$/.test(trimmed)) {
      const n = parseInt(trimmed, 10);
      if (n >= 0 && n <= 100) {
        setAxisScore(key, n, trimmed);
        return;
      }
    }
    touchDraft();
    setDraft((prev) => ({
      ...prev,
      rawInputs: { ...prev.rawInputs, [key]: text },
      scores: { ...prev.scores, [key]: null },
    }));
  };

  const missingAxes = useMemo(
    () => ATTRIBUTES.filter((a) => draft.scores[a.key] === null),
    [draft.scores],
  );

  const invalidAxes = useMemo(
    () =>
      ATTRIBUTES.filter((a) => {
        const raw = draft.rawInputs[a.key].trim();
        if (raw === '') return false;
        if (!/^\d+$/.test(raw)) return true;
        const n = parseInt(raw, 10);
        return n < 0 || n > 100;
      }),
    [draft.rawInputs],
  );

  const setCount = ATTRIBUTES.length - missingAxes.length;
  const canSubmit = !isSelfLinked && !saving && !deleting && missingAxes.length === 0 && invalidAxes.length === 0;

  const attributionOptions = useMemo(
    () => ATTRIBUTION_OPTIONS.map((option) => ({ ...option, disabled: busy })),
    [busy],
  );

  const submitSave = async (drawNext: boolean) => {
    if (isSelfLinked) return;
    if (invalidAxes.length > 0) {
      setErrorMsg(`Enter whole integers from 0 to 100 for: ${invalidAxes.map((a) => a.label).join(', ')}.`);
      setLastFailedOp(null);
      return;
    }
    if (missingAxes.length > 0) {
      setErrorMsg(
        `Set all five attributes before saving. Missing: ${missingAxes.map((a) => a.label).join(', ')} (0 is valid if intentional).`,
      );
      setLastFailedOp(null);
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    setLastFailedOp(null);
    const submittedProfileId = profileId;
    const submittedRev = draftRevRef.current;
    try {
      const res = await apiFetch<{ rating: MyRating; stats: ProfileStats }>(
        `/api/profiles/${submittedProfileId}/rating`,
        {
          method: 'PUT',
          body: JSON.stringify({
            looks: draft.scores.looks,
            competence: draft.scores.competence,
            real: draft.scores.real,
            humble: draft.scores.humble,
            normality: draft.scores.normality,
            review: draft.review,
            isAnonymous: draft.isAnonymous,
            blindModeUsed: blindMode,
            expectedVersion: version,
          }),
        },
      );

      // Abandon a completion that no longer belongs to this draft (profile swapped
      // or draft edited mid-flight) so we never clobber newer user input.
      if (mountedProfileIdRef.current !== submittedProfileId) return;
      if (draftRevRef.current !== submittedRev) return;

      if (blindMode) {
        onToggleBlindMode(false);
      }
      setVersion(res.rating.version);
      setHasSavedRating(true);
      setDirty(false);
      setJustSaved(true);
      setCelebrateKey((k) => k + 1);
      toast(`Saved rating for ${profileName}.`, 'success');
      onSaved?.(res);

      if (drawNext && onSaveAndDrawNext) {
        onSaveAndDrawNext();
      }
    } catch (err) {
      setLastFailedOp(drawNext ? 'saveAndDraw' : 'save');
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Failed to save rating. Your draft has been kept intact.');
      }
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!hasSavedRating) return;
    setDeleting(true);
    setErrorMsg(null);
    setLastFailedOp(null);
    const submittedProfileId = profileId;
    const submittedRev = draftRevRef.current;
    try {
      await apiFetch(`/api/profiles/${submittedProfileId}/rating`, { method: 'DELETE' });

      if (mountedProfileIdRef.current !== submittedProfileId) return;
      if (draftRevRef.current !== submittedRev) return;

      setDeleteDialogOpen(false);
      setDraft(makeInitialDraft(null));
      setVersion(undefined);
      setHasSavedRating(false);
      setDirty(false);
      setJustSaved(false);
      toast(`Removed your rating for ${profileName}.`, 'info');
      onDeleted?.();
    } catch (err) {
      setDeleteDialogOpen(false);
      setLastFailedOp('delete');
      setErrorMsg(err instanceof ApiError ? err.message : 'Could not delete rating.');
    } finally {
      setDeleting(false);
    }
  };

  const handleRetry = () => {
    if (lastFailedOp === 'delete') {
      void confirmDelete();
      return;
    }
    void submitSave(lastFailedOp === 'saveAndDraw');
  };

  const groupRadarScores: ScoreMap | null =
    !blindMode && groupStats && groupStats.ratingCount > 0 ? groupStats : null;

  if (isSelfLinked) {
    return (
      <section className="app-panel p-5">
        <div className="flex items-start gap-3">
          <Shield aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[var(--app-secondary-fg)]" />
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold">Self-rating is blocked</h2>
            <p className="text-sm leading-relaxed text-[var(--facet-text-muted)]">
              This profile is linked to your signed-in account, so you cannot rate it. You can still view group
              results and join the discussion below.
            </p>
            <p className="text-xs text-[var(--facet-text-muted)]">
              Self-rating blocks rely on explicit admin links. Unlinked aliases cannot be detected by name.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="app-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--app-edge)] px-4 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold tracking-[-0.02em] sm:text-xl">
            {hasSavedRating ? `Edit Rating · ${profileName}` : `Rate ${profileName}`}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--facet-text-muted)]">
            Score each attribute as a whole integer from 0 to 100. Unset axes stay empty until chosen.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onToggleBlindMode(!blindMode)}
          aria-pressed={blindMode}
          disabled={busy}
          className={`inline-flex min-h-10 items-center gap-2 rounded-[10px] border px-3.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
            blindMode
              ? 'border-[var(--app-secondary-fg)] bg-[var(--app-status-info-bg)] text-[var(--app-secondary-fg)]'
              : 'app-btn-secondary'
          }`}
        >
          {blindMode ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
          <span>{blindMode ? 'Blind Mode On' : 'Blind Mode'}</span>
        </button>
      </div>

      {blindMode && (
        <div className="border-b border-[var(--app-edge)] px-4 py-3 sm:px-6">
          <StatusBanner tone="info" compact>
            <div className="flex items-center gap-2">
              <EyeOff aria-hidden="true" className="size-3.5 shrink-0" />
              <span>
                Group scores, reviews, comments, and live updates for this profile stay hidden until you save or exit Blind Mode.
              </span>
            </div>
          </StatusBanner>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="divide-y divide-[var(--app-edge)] lg:col-span-7">
          {ATTRIBUTES.map((attr) => {
            const val = draft.scores[attr.key];
            const raw = draft.rawInputs[attr.key];
            const isUnset = val === null;
            const trimmedRaw = raw.trim();
            const isInvalid =
              trimmedRaw !== '' && (!/^\d+$/.test(trimmedRaw) || parseInt(trimmedRaw, 10) > 100);
            const desc = getAttributeDescription(attr.key, settings.normality_description);
            const groupVal = !blindMode && groupStats ? groupStats[attr.key] : null;
            const descId = `${fieldPrefix}-desc-${attr.key}`;
            const errId = `${fieldPrefix}-err-${attr.key}`;

            return (
              <div
                key={attr.key}
                className={`px-4 py-3.5 sm:px-6 ${isInvalid ? 'bg-[var(--app-status-danger-bg)]/45' : ''}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <label
                        htmlFor={`score-num-${attr.key}`}
                        className="font-display text-sm font-semibold text-[var(--facet-text)]"
                      >
                        {attr.label}
                      </label>
                      {isUnset ? (
                        <span className="font-mono-score text-[11px] text-[var(--facet-text-muted)]">
                          unset
                        </span>
                      ) : (
                        <RollingNumber
                          value={val}
                          immediate
                          className="text-xs font-bold text-[var(--app-accent-fg)]"
                        />
                      )}
                      {groupVal !== null && groupVal !== undefined && (
                        <span className="font-mono-score text-[11px] text-[var(--app-chart-2)]">
                          group {groupVal.toFixed(1)}
                        </span>
                      )}
                    </div>
                    <p id={descId} className="mt-0.5 text-xs leading-snug text-[var(--facet-text-muted)]">
                      {desc}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {isUnset ? (
                      <button
                        type="button"
                        onClick={() => setAxisScore(attr.key, 0)}
                        disabled={busy}
                        title={`Set ${attr.label} deliberately to 0`}
                        className="app-btn-secondary font-mono-score h-9 min-w-9 px-2 text-xs disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        0
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAxisScore(attr.key, null, '')}
                        disabled={busy}
                        aria-label={`Clear ${attr.label}`}
                        title={`Clear ${attr.label} back to unset`}
                        className="app-btn-ghost grid size-9 place-items-center disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <X aria-hidden="true" className="size-3.5" />
                      </button>
                    )}

                    <input
                      id={`score-num-${attr.key}`}
                      type="text"
                      inputMode="numeric"
                      aria-label={`${attr.label} numeric score (0 to 100)`}
                      aria-invalid={isInvalid || undefined}
                      aria-describedby={isInvalid ? `${descId} ${errId}` : descId}
                      placeholder="—"
                      value={raw}
                      disabled={busy}
                      onChange={(e) => handleNumericInput(attr.key, e.target.value)}
                      className={`app-input font-mono-score h-9 w-16 px-2.5 text-right text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50 ${
                        isInvalid ? 'border-[var(--app-status-danger-border)]' : ''
                      }`}
                    />
                  </div>
                </div>

                <div className="mt-2 flex min-h-[40px] items-center gap-2.5">
                  <span className="font-mono-score w-4 text-[11px] text-[var(--facet-text-muted)]">0</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    aria-label={`${attr.label} slider`}
                    aria-valuetext={isUnset ? 'Unset' : `${val} out of 100`}
                    value={val ?? 50}
                    disabled={busy}
                    onChange={(e) => setAxisScore(attr.key, parseInt(e.target.value, 10))}
                    onPointerDown={(e) => {
                      if (isUnset) {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                        setAxisScore(attr.key, Math.round(ratio * 100));
                      }
                    }}
                    className={`facet-slider flex-1 disabled:cursor-not-allowed disabled:opacity-50 ${isUnset ? 'is-unset' : ''}`}
                    style={
                      !isUnset
                        ? {
                            background: `linear-gradient(to right, var(--app-accent-fg) 0%, var(--app-accent-fg) ${val}%, var(--facet-surface-elevated) ${val}%, var(--facet-surface-elevated) 100%)`,
                          }
                        : undefined
                    }
                  />
                  <span className="font-mono-score w-6 text-right text-[11px] text-[var(--facet-text-muted)]">
                    100
                  </span>
                </div>

                {isInvalid && (
                  <p id={errId} className="mt-1 text-xs font-medium text-[var(--app-status-danger-fg)]">
                    Enter a whole integer from 0 through 100.
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="border-t border-[var(--app-edge)] lg:col-span-5 lg:border-t-0 lg:border-l">
          <button
            type="button"
            onClick={() => setMobileRadarOpen((open) => !open)}
            aria-expanded={mobileRadarOpen}
            className="flex min-h-11 w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-[var(--facet-text)] lg:hidden"
          >
            <span>Live Radar Preview</span>
            <span className="inline-flex items-center gap-2 font-mono-score text-[var(--facet-text-muted)]">
              <span>{setCount}/5 set</span>
              {mobileRadarOpen ? (
                <ChevronUp aria-hidden="true" className="size-4" />
              ) : (
                <ChevronDown aria-hidden="true" className="size-4" />
              )}
            </span>
          </button>

          <div
            className={`${mobileRadarOpen ? 'block' : 'hidden'} px-4 pb-4 lg:sticky lg:top-6 lg:block lg:p-5`}
          >
            <div className="app-panel-subtle flex flex-col items-center p-4">
              <div className="mb-1 flex w-full items-center justify-between text-xs">
                <span className="font-display font-semibold">Live Radar</span>
                <span className="font-mono-score text-[var(--facet-text-muted)]">
                  {setCount}/5 set
                </span>
              </div>

              <RadarChart
                draftScores={draft.scores}
                groupScores={groupRadarScores}
                blindMode={blindMode}
                celebrateKey={celebrateKey}
              />

              <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-[var(--facet-text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-[var(--app-accent-fg)]" />
                  Your draft
                </span>
                {!blindMode && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-3.5 border-t-2 border-dashed border-[var(--app-chart-2)]" />
                    Group ({groupStats?.ratingCount ?? 0})
                  </span>
                )}
              </div>

              {missingAxes.length > 0 && (
                <p className="mt-2 text-center text-[11px] text-[var(--facet-text-muted)]">
                  Unset: {missingAxes.map((a) => a.label).join(', ')}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 border-t border-[var(--app-edge)] px-4 py-4 sm:px-6 md:grid-cols-12">
        <div className="space-y-1.5 md:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`review-${profileId}`} className="text-xs font-semibold text-[var(--facet-text)]">
              Written Review <span className="font-normal text-[var(--facet-text-muted)]">(optional)</span>
            </label>
            {draft.review.length > 0 && (
              <span className="font-mono-score text-[11px] text-[var(--facet-text-muted)]">
                {draft.review.length}/2000
              </span>
            )}
          </div>
          <textarea
            id={`review-${profileId}`}
            rows={3}
            maxLength={2000}
            placeholder="Add context for your scores (optional)..."
            value={draft.review}
            disabled={busy}
            onChange={(e) => {
              touchDraft();
              setDraft((prev) => ({ ...prev, review: e.target.value }));
            }}
            className="app-input w-full resize-y p-3 text-sm placeholder:text-[var(--facet-text-muted)] disabled:cursor-not-allowed disabled:opacity-50"
          />
        </div>

        <div className="flex flex-col justify-between gap-3 md:col-span-5">
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[var(--facet-text)]">Attribution</span>
            <SegmentedControl
              mode="radio"
              ariaLabel="Rating identity"
              value={draft.isAnonymous ? 'anonymous' : 'named'}
              onChange={(next) => {
                touchDraft();
                setDraft((prev) => ({ ...prev, isAnonymous: next === 'anonymous' }));
              }}
              options={attributionOptions}
              className="w-full justify-stretch [&>button]:flex-1 [&>button]:justify-center"
            />
          </div>

          <p className="flex items-start gap-1.5 text-[11px] leading-snug text-[var(--facet-text-muted)]">
            <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            <span>
              Anonymous hides your name from other members while keeping edit ownership. Operators can still identify
              authors, and friends in a small group may guess.
            </span>
          </p>
        </div>
      </div>

      {(!isOnline || errorMsg) && (
        <div className="space-y-2 border-t border-[var(--app-edge)] px-4 py-3 sm:px-6">
          {!isOnline && (
            <StatusBanner tone="warning" compact>
              <div className="flex items-center gap-2">
                <WifiOff aria-hidden="true" className="size-3.5 shrink-0" />
                <span>You are offline. Reconnect to save. Your current draft stays intact.</span>
              </div>
            </StatusBanner>
          )}

          {errorMsg && (
            <StatusBanner
              tone="danger"
              compact
              action={
                lastFailedOp ? (
                  <button
                    type="button"
                    onClick={handleRetry}
                    disabled={saving || deleting}
                    className="app-btn-secondary inline-flex min-h-8 shrink-0 items-center gap-1.5 px-2.5 text-xs"
                  >
                    <RefreshCw aria-hidden="true" className="size-3.5" />
                    Retry
                  </button>
                ) : undefined
              }
            >
              {errorMsg}
            </StatusBanner>
          )}
        </div>
      )}

      <div className="sticky bottom-16 z-20 flex flex-wrap items-center justify-between gap-3 rounded-b-[15px] border-t border-[var(--app-edge)] bg-[var(--facet-surface)]/95 px-4 py-3 backdrop-blur-xs sm:px-6 lg:bottom-0">
        <div className="flex items-center gap-2.5">
          {hasSavedRating && (
            <button
              type="button"
              onClick={() => setDeleteDialogOpen(true)}
              disabled={deleting || saving}
              className="app-btn-ghost inline-flex min-h-10 items-center gap-1.5 px-3 text-xs text-[var(--app-status-danger-fg)] hover:border-[var(--app-status-danger-border)] hover:bg-[var(--app-status-danger-bg)] hover:text-[var(--app-status-danger-fg)]"
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
              {deleting ? 'Removing...' : 'Delete Rating'}
            </button>
          )}
          {justSaved && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--app-accent-fg)]">
              <CheckCircle2 aria-hidden="true" className="size-4" />
              Saved
            </span>
          )}
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {onSaveAndDrawNext && (
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => void submitSave(true)}
              className="app-btn-secondary inline-flex min-h-11 items-center gap-2 px-4 text-sm whitespace-nowrap"
            >
              <Shuffle aria-hidden="true" className="size-4" />
              Save &amp; Draw Next
            </button>
          )}
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => void submitSave(false)}
            className="app-btn-primary inline-flex min-h-11 items-center gap-2 px-5 text-sm whitespace-nowrap"
          >
            {saving ? 'Saving...' : hasSavedRating ? 'Update Rating' : 'Save Rating'}
          </button>
        </div>
      </div>

      <Dialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        title="Delete your rating?"
        description={`This removes your five attribute scores and attached review for ${profileName}.`}
        size="sm"
        dismissible={!deleting}
        footer={(
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteDialogOpen(false)}
              className="app-btn-secondary min-h-10 px-4 text-sm"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void confirmDelete()}
              className="app-btn-danger min-h-10 px-4 text-sm"
            >
              {deleting ? 'Deleting...' : 'Delete Rating'}
            </button>
          </div>
        )}
      >
        <p className="text-sm leading-relaxed text-[var(--facet-text-muted)]">
          Group averages will recalculate immediately once your rating is removed.
        </p>
      </Dialog>
    </section>
  );
}
