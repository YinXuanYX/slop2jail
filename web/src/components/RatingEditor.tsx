import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  Info,
  RefreshCw,
  Shield,
  Shuffle,
  Trash2,
  UserCheck,
  WifiOff,
} from 'lucide-react';
import { ATTRIBUTES, getAttributeDescription } from '../lib/attributes';
import { apiFetch, ApiError } from '../lib/api';
import { useApp } from '../context/AppContext';
import { RadarChart, type ScoreMap } from './RadarChart';
import { RollingNumber } from './RollingNumber';
import type { AttributeKey, MyRating, ProfileStats } from '../types/facet';

export interface RatingDraftState {
  scores: Record<AttributeKey, number | null>;
  rawInputs: Record<AttributeKey, string>;
  review: string;
  isAnonymous: boolean;
}

interface RatingEditorProps {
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
}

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
}: RatingEditorProps) {
  const { settings, isOnline, toast } = useApp();
  const [draft, setDraft] = useState<RatingDraftState>(() => makeInitialDraft(initialRating));
  const [version, setVersion] = useState<number | undefined>(initialRating?.version);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [celebrateKey, setCelebrateKey] = useState(0);
  const [justSaved, setJustSaved] = useState(false);
  const [dirty, setDirty] = useState(false);

  // Sync only when switching to a different profile (preserves local draft across live SSE updates!)
  useEffect(() => {
    setDraft(makeInitialDraft(initialRating));
    setVersion(initialRating?.version);
    setErrorMsg(null);
    setJustSaved(false);
    setDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const setAxisScore = (key: AttributeKey, val: number | null, rawOverride?: string) => {
    setDirty(true);
    setJustSaved(false);
    setErrorMsg(null);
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
    setDirty(true);
    setJustSaved(false);
    setErrorMsg(null);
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
    // Keep user's typed text intact so validation highlights it without losing input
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

  const canSubmit = !isSelfLinked && !saving && missingAxes.length === 0 && invalidAxes.length === 0;

  const submitSave = async (drawNext: boolean) => {
    if (isSelfLinked) return;
    if (invalidAxes.length > 0) {
      setErrorMsg(`Enter whole integers from 0 to 100 for: ${invalidAxes.map((a) => a.label).join(', ')}.`);
      return;
    }
    if (missingAxes.length > 0) {
      setErrorMsg(
        `Set all five attributes before saving. Missing: ${missingAxes.map((a) => a.label).join(', ')} (0 is valid if intentional).`,
      );
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ rating: MyRating; stats: ProfileStats }>(
        `/api/profiles/${profileId}/rating`,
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

      // Reveal results after confirmed save if blind mode was active
      if (blindMode) {
        onToggleBlindMode(false);
      }
      setVersion(res.rating.version);
      setDirty(false);
      setJustSaved(true);
      // Celebration animation fires ONLY after server confirms save!
      setCelebrateKey((k) => k + 1);
      toast(`Saved rating for ${profileName}.`, 'success');
      onSaved?.(res);

      if (drawNext && onSaveAndDrawNext) {
        onSaveAndDrawNext();
      }
    } catch (err) {
      // Preserve draft completely on error!
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Failed to save rating. Your draft has been kept intact.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!initialRating && !version) return;
    if (!window.confirm(`Delete your rating and attached review for ${profileName}?`)) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await apiFetch(`/api/profiles/${profileId}/rating`, { method: 'DELETE' });
      setDraft(makeInitialDraft(null));
      setVersion(undefined);
      setDirty(false);
      setJustSaved(false);
      toast(`Removed your rating for ${profileName}.`, 'info');
      onDeleted?.();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Could not delete rating.');
    } finally {
      setDeleting(false);
    }
  };

  const groupRadarScores: ScoreMap | null =
    !blindMode && groupStats && groupStats.ratingCount > 0 ? groupStats : null;

  if (isSelfLinked) {
    return (
      <div className="facet-glass rounded-2xl p-5 border-[var(--facet-secondary)]/35">
        <div className="flex items-start gap-3">
          <Shield className="h-5 w-5 text-[var(--facet-secondary)] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3 className="font-display text-base font-semibold">Self-rating is blocked</h3>
            <p className="text-sm text-[var(--facet-text-muted)]">
              This profile is linked to your signed-in account, so you cannot rate it. You can still view group
              results and join the discussion below.
            </p>
            <p className="text-xs text-[var(--facet-text-muted)]/80">
              Note: Self-rating blocks rely strictly on explicit admin links — unlinked aliases cannot be detected
              reliably by name.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="facet-glass rounded-3xl p-4 sm:p-6">
      {/* Header + Blind Mode Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--facet-border)]">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight">
            {version ? 'Edit Your Rating' : 'Rate ' + profileName}
          </h2>
          <p className="text-xs text-[var(--facet-text-muted)] mt-0.5">
            All five attributes are integers from 0 to 100. Unset fields stay empty until you choose a score.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onToggleBlindMode(!blindMode)}
          aria-pressed={blindMode}
          className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all min-h-[40px] ${
            blindMode
              ? 'bg-[var(--facet-secondary)]/20 text-[var(--facet-secondary)] border border-[var(--facet-secondary)]/50'
              : 'facet-btn-secondary'
          }`}
        >
          {blindMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          <span>{blindMode ? 'Blind Mode On' : 'Blind Mode'}</span>
        </button>
      </div>

      {blindMode && (
        <div className="mt-4 flex items-center gap-2.5 rounded-xl bg-[var(--facet-secondary)]/12 border border-[var(--facet-secondary)]/30 px-3.5 py-2.5 text-xs text-[var(--facet-secondary)]">
          <EyeOff className="h-4 w-4 shrink-0" />
          <span>
            Group scores, reviews, comments, and live updates for this profile are hidden until you save or exit Blind Mode.
          </span>
        </div>
      )}

      {/* Desktop: Large Radar Left | 5 Aligned Controls Right. Mobile: Stacked */}
      <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Live Radar Stage */}
        <div className="lg:col-span-5 flex flex-col items-center rounded-2xl bg-[var(--facet-bg)]/65 p-4 facet-grid-bg border border-[var(--facet-border)]">
          <RadarChart
            draftScores={draft.scores}
            groupScores={groupRadarScores}
            blindMode={blindMode}
            celebrateKey={celebrateKey}
          />
          <div className="mt-2 flex flex-wrap items-center justify-center gap-4 text-xs text-[var(--facet-text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--facet-accent)]" />
              Your draft (solid)
            </span>
            {!blindMode && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-4 rounded-sm border border-dashed border-[#B29AFF]" />
                Group mean ({groupStats?.ratingCount ?? 0})
              </span>
            )}
          </div>
          {missingAxes.length > 0 && (
            <p className="mt-2 text-[11px] text-[var(--facet-text-muted)] text-center">
              Unset ({missingAxes.length}): {missingAxes.map((a) => a.label).join(', ')}
            </p>
          )}
        </div>

        {/* Five Synchronized Slider + Numeric Controls */}
        <div className="lg:col-span-7 space-y-3.5">
          {ATTRIBUTES.map((attr) => {
            const val = draft.scores[attr.key];
            const raw = draft.rawInputs[attr.key];
            const isUnset = val === null;
            const isInvalid =
              raw.trim() !== '' && (!/^\d+$/.test(raw.trim()) || parseInt(raw.trim(), 10) > 100);
            const desc = getAttributeDescription(attr.key, settings.normality_description);
            const groupVal = !blindMode && groupStats ? groupStats[attr.key] : null;

            return (
              <div
                key={attr.key}
                className={`rounded-2xl p-3.5 border transition-colors ${
                  isInvalid
                    ? 'border-red-500/60 bg-red-500/5'
                    : isUnset
                      ? 'border-[var(--facet-border)] bg-[var(--facet-bg)]/35'
                      : 'border-[var(--facet-accent)]/25 bg-[var(--facet-bg)]/55'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor={`score-num-${attr.key}`}
                        className="font-display text-sm font-semibold"
                      >
                        {attr.label}
                      </label>
                      {isUnset ? (
                        <span className="rounded-md border border-dashed border-[var(--facet-border)] px-1.5 py-0.5 text-[10px] font-mono-score text-[var(--facet-text-muted)]">
                          unset
                        </span>
                      ) : (
                        <RollingNumber
                          value={val}
                          className="text-xs font-bold text-[var(--facet-accent)]"
                        />
                      )}
                      {groupVal !== null && groupVal !== undefined && (
                        <span className="text-[11px] font-mono-score text-[#B29AFF]">
                          avg {groupVal.toFixed(1)}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--facet-text-muted)] mt-0.5 leading-snug">
                      {desc}
                    </p>
                  </div>

                  {/* Synchronized numeric input + explicit 0 helper */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isUnset && (
                      <button
                        type="button"
                        onClick={() => setAxisScore(attr.key, 0)}
                        title={`Set ${attr.label} deliberately to 0`}
                        className="h-10 px-2 rounded-lg border border-[var(--facet-border)] text-[11px] font-mono-score text-[var(--facet-text-muted)] hover:text-[var(--facet-text)] hover:border-[var(--facet-accent)]"
                      >
                        0
                      </button>
                    )}
                    <input
                      id={`score-num-${attr.key}`}
                      type="text"
                      inputMode="numeric"
                      aria-label={`${attr.label} numeric score (0 to 100)`}
                      placeholder="—"
                      value={raw}
                      onChange={(e) => handleNumericInput(attr.key, e.target.value)}
                      className="h-10 w-16 rounded-xl border border-[var(--facet-border)] bg-[var(--facet-surface)] px-2 text-center font-mono-score text-sm font-bold text-[var(--facet-text)] focus:border-[var(--facet-accent)]"
                    />
                  </div>
                </div>

                <div className="mt-2.5 flex items-center gap-3">
                  <span className="text-[10px] font-mono-score text-[var(--facet-text-muted)] w-4">0</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    aria-label={`${attr.label} slider`}
                    aria-valuetext={isUnset ? 'Unset' : `${val} out of 100`}
                    value={val ?? 50}
                    onChange={(e) => setAxisScore(attr.key, parseInt(e.target.value, 10))}
                    onPointerDown={(e) => {
                      if (isUnset) {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                        setAxisScore(attr.key, Math.round(ratio * 100));
                      }
                    }}
                    className={`facet-slider flex-1 ${isUnset ? 'is-unset' : ''}`}
                    style={
                      !isUnset
                        ? {
                            background: `linear-gradient(to right, var(--facet-accent) 0%, var(--facet-accent) ${val}%, var(--facet-surface-elevated) ${val}%, var(--facet-surface-elevated) 100%)`,
                          }
                        : undefined
                    }
                  />
                  <span className="text-[10px] font-mono-score text-[var(--facet-text-muted)] w-6 text-right">
                    100
                  </span>
                </div>

                {isInvalid && (
                  <p className="mt-1.5 text-xs text-red-400">
                    Enter a whole integer from 0 through 100.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Review + Identity Choice */}
      <div className="mt-6 grid grid-cols-1 md:grid-cols-12 gap-4 pt-5 border-t border-[var(--facet-border)]">
        <div className="md:col-span-7 space-y-1.5">
          <label htmlFor={`review-${profileId}`} className="block text-xs font-semibold text-[var(--facet-text)]">
            Written Review <span className="font-normal text-[var(--facet-text-muted)]">(optional)</span>
          </label>
          <textarea
            id={`review-${profileId}`}
            rows={3}
            maxLength={2000}
            placeholder={`Add context for ${profileName} (optional)...`}
            value={draft.review}
            onChange={(e) => {
              setDirty(true);
              setDraft((prev) => ({ ...prev, review: e.target.value }));
            }}
            className="w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)]/60 p-3 text-sm text-[var(--facet-text)] placeholder:text-[var(--facet-text-muted)]/70 focus:border-[var(--facet-accent)] resize-y"
          />
        </div>

        <div className="md:col-span-5 flex flex-col justify-between gap-3 rounded-2xl bg-[var(--facet-bg)]/50 p-3.5 border border-[var(--facet-border)]">
          <div className="space-y-2">
            <span className="block text-xs font-semibold">Attribution on this submission</span>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Rating identity">
              <button
                type="button"
                role="radio"
                aria-checked={!draft.isAnonymous}
                onClick={() => {
                  setDirty(true);
                  setDraft((prev) => ({ ...prev, isAnonymous: false }));
                }}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold min-h-[42px] border transition-colors ${
                  !draft.isAnonymous
                    ? 'border-[var(--facet-accent)] bg-[var(--facet-accent)]/15 text-[var(--facet-accent)]'
                    : 'border-[var(--facet-border)] text-[var(--facet-text-muted)]'
                }`}
              >
                <UserCheck className="h-3.5 w-3.5" />
                Show Name
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={draft.isAnonymous}
                onClick={() => {
                  setDirty(true);
                  setDraft((prev) => ({ ...prev, isAnonymous: true }));
                }}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold min-h-[42px] border transition-colors ${
                  draft.isAnonymous
                    ? 'border-[var(--facet-secondary)] bg-[var(--facet-secondary)]/18 text-[var(--facet-secondary)]'
                    : 'border-[var(--facet-border)] text-[var(--facet-text-muted)]'
                }`}
              >
                <Shield className="h-3.5 w-3.5" />
                Anonymous
              </button>
            </div>
          </div>
          <p className="flex items-start gap-1.5 text-[11px] text-[var(--facet-text-muted)] leading-snug">
            <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            <span>
              Anonymous hides your name from other members, while keeping your ownership for edits. Database operators
              can identify authors, and friends in a small group may still guess.
            </span>
          </p>
        </div>
      </div>

      {/* Offline / Error Banner (preserves draft!) */}
      {!isOnline && (
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-amber-500/15 border border-amber-500/35 px-3.5 py-2.5 text-xs text-amber-300">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>You are offline. Reconnect to save — your current draft stays intact.</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-red-500/12 border border-red-500/35 px-3.5 py-2.5 text-xs text-red-300"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => void submitSave(false)}
            className="inline-flex items-center gap-1 rounded-lg bg-red-500/20 px-2.5 py-1 text-xs font-semibold hover:bg-red-500/30"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      )}

      {/* Action Bar — Sticky-ready on mobile above bottom nav */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--facet-border)]">
        <div className="flex items-center gap-2">
          {(initialRating || version) && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting || saving}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs font-semibold text-red-300 hover:bg-red-500/20 min-h-[44px]"
            >
              <Trash2 className="h-4 w-4" />
              {deleting ? 'Removing...' : 'Delete Rating'}
            </button>
          )}
          {justSaved && (
            <motion.span
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--facet-accent)]"
            >
              <CheckCircle2 className="h-4 w-4" /> Saved
            </motion.span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 ml-auto">
          {onSaveAndDrawNext && (
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => void submitSave(true)}
              className="facet-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold min-h-[44px] disabled:opacity-45 whitespace-nowrap"
            >
              <Shuffle className="h-4 w-4" />
              Save &amp; Draw Next
            </button>
          )}
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => void submitSave(false)}
            className="facet-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm min-h-[44px] disabled:opacity-45 whitespace-nowrap"
          >
            <Flame className="h-4 w-4" />
            {saving ? 'Saving...' : version ? 'Update Rating' : 'Save Rating'}
          </button>
        </div>
      </div>
    </div>
  );
}
