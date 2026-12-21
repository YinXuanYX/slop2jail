import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import { Check, EyeOff, KeyRound, Palette, RotateCcw, Shield, Sparkles, User } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import {
  applyTheme,
  contrastRatio,
  ensureReadableForeground,
  pickReadableInk,
  THEMES,
  worstContrast,
} from '../lib/theme';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/ui/PageHeader';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { StatusBanner } from '../components/ui/StatusBanner';
import type { MotionMode, Preferences, ThemeName } from '../types/facet';

const ACCENT_PRESETS = ['#D1FF65', '#B29AFF', '#60A5FA', '#34D399', '#FACC15', '#FB923C', '#F472B6'] as const;
const ACCENT_DEBOUNCE_MS = 350;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const MOTION_OPTIONS: readonly { value: MotionMode; label: string; description: string }[] = [
  { value: 'full', label: 'Full', description: '3D tilt, ambient depth, and full card transitions.' },
  { value: 'balanced', label: 'Balanced', description: 'Crisp transitions with restrained motion.' },
  { value: 'reduced', label: 'Reduced', description: 'Minimal motion with instant state reveals.' },
];

type PrefSaveState =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'saved' }
  | { kind: 'error'; message: string };

type FormFeedback = { tone: 'success' | 'danger'; message: string } | null;

function wcagBadge(ratio: number): string {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  return 'Low';
}

export function SettingsPage() {
  const { member, preferences, effectiveMotion, updatePreferences, refreshAuth, toast } = useApp();

  const [draftAccent, setDraftAccent] = useState(preferences.customAccent);
  const [prefSaveState, setPrefSaveState] = useState<PrefSaveState>({ kind: 'idle' });

  const [displayName, setDisplayName] = useState(member?.displayName || '');
  const [savingName, setSavingName] = useState(false);
  const [nameFeedback, setNameFeedback] = useState<FormFeedback>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<FormFeedback>(null);

  const latestPrefsRef = useRef<Preferences>(preferences);
  const draftAccentRef = useRef(draftAccent);
  const accentDebounceRef = useRef<number | null>(null);
  const savedResetTimerRef = useRef<number | null>(null);
  const prefSaveSeqRef = useRef(0);

  latestPrefsRef.current = preferences;
  draftAccentRef.current = draftAccent;

  useEffect(() => {
    setDraftAccent(preferences.customAccent);
  }, [preferences.customAccent]);

  useEffect(() => {
    if (member?.displayName !== undefined) {
      setDisplayName(member.displayName);
    }
  }, [member?.displayName]);

  useEffect(() => {
    return () => {
      if (accentDebounceRef.current !== null) {
        window.clearTimeout(accentDebounceRef.current);
      }
      if (savedResetTimerRef.current !== null) {
        window.clearTimeout(savedResetTimerRef.current);
      }
      if (draftAccentRef.current.toLowerCase() !== latestPrefsRef.current.customAccent.toLowerCase()) {
        applyTheme(latestPrefsRef.current.theme, latestPrefsRef.current.customAccent);
      }
    };
  }, []);

  const clearAccentDebounce = useCallback(() => {
    if (accentDebounceRef.current !== null) {
      window.clearTimeout(accentDebounceRef.current);
      accentDebounceRef.current = null;
    }
  }, []);

  const persistPreferences = useCallback(
    async (next: Preferences) => {
      const seq = ++prefSaveSeqRef.current;
      const rollbackAccent = latestPrefsRef.current.customAccent;
      if (savedResetTimerRef.current !== null) {
        window.clearTimeout(savedResetTimerRef.current);
        savedResetTimerRef.current = null;
      }
      setPrefSaveState({ kind: 'saving' });
      try {
        await updatePreferences(next);
        // A newer save owns the indicator; never let an older response overwrite it.
        if (seq !== prefSaveSeqRef.current) return;
        setPrefSaveState({ kind: 'saved' });
        savedResetTimerRef.current = window.setTimeout(() => {
          setPrefSaveState((current) => (current.kind === 'saved' ? { kind: 'idle' } : current));
        }, 2400);
      } catch (err) {
        if (seq !== prefSaveSeqRef.current) return;
        const message = err instanceof ApiError ? err.message : 'Failed to save preferences.';
        setDraftAccent(rollbackAccent);
        setPrefSaveState({ kind: 'error', message });
        toast(message, 'error');
      }
    },
    [toast, updatePreferences],
  );

  const commitDraftAccent = useCallback(
    (candidate: string) => {
      clearAccentDebounce();
      const normalized = HEX_COLOR_RE.test(candidate) ? candidate.toUpperCase() : '';
      if (normalized.toLowerCase() === latestPrefsRef.current.customAccent.toLowerCase()) {
        return;
      }
      void persistPreferences({ ...latestPrefsRef.current, customAccent: normalized });
    },
    [clearAccentDebounce, persistPreferences],
  );

  const handleThemeSelect = (theme: ThemeName) => {
    if (theme === latestPrefsRef.current.theme) return;
    clearAccentDebounce();
    const committedAccent = latestPrefsRef.current.customAccent;
    setDraftAccent(committedAccent);
    void persistPreferences({ ...latestPrefsRef.current, theme, customAccent: committedAccent });
  };

  const handlePresetAccent = (hex: string) => {
    clearAccentDebounce();
    const normalized = hex.toUpperCase();
    setDraftAccent(normalized);
    if (normalized.toLowerCase() === latestPrefsRef.current.customAccent.toLowerCase()) {
      return;
    }
    void persistPreferences({ ...latestPrefsRef.current, customAccent: normalized });
  };

  const handleColorInputChange = (rawHex: string) => {
    const normalized = rawHex.toUpperCase();
    setDraftAccent(normalized);
    applyTheme(latestPrefsRef.current.theme, normalized);
    clearAccentDebounce();
    accentDebounceRef.current = window.setTimeout(() => {
      accentDebounceRef.current = null;
      commitDraftAccent(normalized);
    }, ACCENT_DEBOUNCE_MS);
  };

  const handleResetAccent = () => {
    clearAccentDebounce();
    setDraftAccent('');
    if (latestPrefsRef.current.customAccent === '') {
      applyTheme(latestPrefsRef.current.theme, '');
      return;
    }
    void persistPreferences({ ...latestPrefsRef.current, customAccent: '' });
  };

  const handleMotionChange = (motionMode: MotionMode) => {
    void persistPreferences({ ...latestPrefsRef.current, motionMode });
  };

  const handleBlindModeChange = (defaultBlindMode: boolean) => {
    void persistPreferences({ ...latestPrefsRef.current, defaultBlindMode });
  };

  const handleSaveDisplayName = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed) {
      setNameFeedback({ tone: 'danger', message: 'Display name cannot be empty.' });
      return;
    }
    setSavingName(true);
    setNameFeedback(null);
    try {
      await apiFetch('/api/me', {
        method: 'PATCH',
        body: JSON.stringify({ displayName: trimmed }),
      });
      await refreshAuth();
      setNameFeedback({ tone: 'success', message: 'Display name updated.' });
    } catch (err) {
      setNameFeedback({
        tone: 'danger',
        message: err instanceof ApiError ? err.message : 'Could not update display name.',
      });
    } finally {
      setSavingName(false);
    }
  };

  const handleChangePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSavingPassword(true);
    setPasswordFeedback(null);
    try {
      await apiFetch('/api/me', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setPasswordFeedback({ tone: 'success', message: 'Password updated.' });
    } catch (err) {
      setPasswordFeedback({
        tone: 'danger',
        message: err instanceof ApiError ? err.message : 'Could not update password.',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const activePalette = THEMES[preferences.theme] || THEMES.charcoal;
  const appSurfaces = [activePalette.bg, activePalette.surface, activePalette.surfaceElevated] as const;
  const effectiveAccent = HEX_COLOR_RE.test(draftAccent)
    ? draftAccent.toUpperCase()
    : activePalette.defaultAccent;
  const buttonInk = ensureReadableForeground(pickReadableInk(effectiveAccent), effectiveAccent);
  const buttonContrast = contrastRatio(effectiveAccent, buttonInk);
  const surfaceAccentFg = ensureReadableForeground(effectiveAccent, appSurfaces);
  const surfaceTextContrast = worstContrast(surfaceAccentFg, appSurfaces);
  const accentAdjustedForSurface = surfaceAccentFg.toUpperCase() !== effectiveAccent.toUpperCase();
  const hasUnsavedAccent =
    draftAccent.toLowerCase() !== preferences.customAccent.toLowerCase();

  const activeMotionOption =
    MOTION_OPTIONS.find((option) => option.value === preferences.motionMode) ?? MOTION_OPTIONS[0];
  const osOverridingMotion = effectiveMotion === 'reduced' && preferences.motionMode !== 'reduced';
  const trimmedName = displayName.trim();
  const nameUnchanged = trimmedName === (member?.displayName || '').trim();
  const reducedMotion = effectiveMotion === 'reduced';

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
      className="mx-auto w-full max-w-[1120px] space-y-8"
    >
      <PageHeader
        title="Settings & Appearance"
        description="Configure studio theme, custom accent contrast, motion preference, default Blind Mode, and account credentials."
        actions={(
          <div aria-live="polite" className="min-h-8 flex items-center">
            {prefSaveState.kind === 'saving' && (
              <span className="font-mono-score rounded-md border border-[var(--app-edge)] bg-[var(--facet-surface)] px-2.5 py-1 text-xs text-[var(--facet-text-muted)]">
                Saving...
              </span>
            )}
            {prefSaveState.kind === 'saved' && (
              <span
                data-tone="success"
                className="app-status-colors font-mono-score inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold"
              >
                <Check aria-hidden="true" className="size-3.5" />
                Saved
              </span>
            )}
          </div>
        )}
      />

      {prefSaveState.kind === 'error' && (
        <StatusBanner tone="danger" compact>
          {prefSaveState.message} Previous preference restored.
        </StatusBanner>
      )}

      <section aria-labelledby="settings-appearance-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="settings-appearance-heading" className="flex items-baseline gap-2">
            <span className="font-mono-score text-xs font-semibold text-[var(--app-accent-fg)]">01</span>
            <span aria-hidden="true" className="font-mono-score text-xs text-[var(--facet-text-muted)]">/</span>
            <span className="font-display text-sm font-bold tracking-[0.06em] uppercase">
              Theme &amp; Custom Accent
            </span>
          </h2>
          <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">
            {activePalette.name} · {effectiveAccent}
          </span>
        </div>

        <div className="app-panel overflow-hidden">
          <div className="border-b border-[var(--app-edge)] bg-[var(--facet-bg)]/60 p-4 sm:p-5">
            <div className="app-panel p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--app-edge)] pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-score rounded-md border border-[var(--app-edge)] bg-[var(--facet-surface-elevated)] px-2 py-0.5 text-[10px] font-semibold tracking-[0.08em] text-[var(--facet-text-muted)] uppercase">
                    Studio Preview
                  </span>
                  <span className="font-display text-sm font-semibold text-[var(--facet-text)]">
                    {activePalette.name}
                  </span>
                </div>
                <span
                  data-tone="success"
                  className="app-status-colors font-mono-score rounded-md border px-2 py-0.5 text-[11px] font-semibold"
                >
                  Live
                </span>
              </div>

              <div className="mt-3.5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-[var(--app-accent-fg)]">Competence</span>
                    <span className="font-mono-score font-bold text-[var(--facet-text)]">84 / 100</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--facet-surface-elevated)]">
                    <div
                      className="h-full w-[84%] rounded-full"
                      style={{ backgroundColor: 'var(--app-accent-fg)' }}
                    />
                  </div>
                </div>

                <span
                  aria-hidden="true"
                  className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--app-edge-strong)] px-3.5 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--facet-accent)',
                    color: 'var(--app-accent-ink)',
                  }}
                >
                  Rate Profile
                </span>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-2 border-t border-[var(--app-edge)] pt-3 sm:grid-cols-2">
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--app-edge)] bg-[var(--facet-bg)] px-2.5 py-1.5 text-xs">
                  <span className="flex items-center gap-2 text-[var(--facet-text-muted)]">
                    <span
                      aria-hidden="true"
                      className="font-mono-score inline-flex h-5 w-7 items-center justify-center rounded border border-[var(--app-edge-strong)] text-[10px] font-bold"
                      style={{ backgroundColor: effectiveAccent, color: buttonInk }}
                    >
                      Aa
                    </span>
                    Button ink
                  </span>
                  <span className="font-mono-score font-semibold text-[var(--facet-text)]">
                    {buttonContrast.toFixed(1)}:1 · {wcagBadge(buttonContrast)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--app-edge)] bg-[var(--facet-bg)] px-2.5 py-1.5 text-xs">
                  <span className="flex items-center gap-2 text-[var(--facet-text-muted)]">
                    <span
                      aria-hidden="true"
                      className="font-mono-score inline-flex h-5 w-7 items-center justify-center rounded border border-[var(--app-edge)] text-[10px] font-bold"
                      style={{ backgroundColor: activePalette.surface, color: surfaceAccentFg }}
                    >
                      Aa
                    </span>
                    <span>
                      Accent text{accentAdjustedForSurface ? ' (calibrated)' : ''}
                    </span>
                  </span>
                  <span className="font-mono-score font-semibold text-[var(--facet-text)]">
                    {surfaceTextContrast.toFixed(1)}:1 · {wcagBadge(surfaceTextContrast)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="divide-y divide-[var(--app-edge)]">
            <div className="space-y-3 p-4 sm:p-5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--facet-text)]">
                <Palette aria-hidden="true" className="size-4 text-[var(--app-accent-fg)]" />
                <span>Studio Theme</span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(Object.keys(THEMES) as ThemeName[]).map((key) => {
                  const theme = THEMES[key];
                  const active = preferences.theme === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleThemeSelect(key)}
                      className={`flex cursor-pointer items-start gap-3.5 rounded-xl border p-3.5 text-left transition-colors ${
                        active
                          ? 'border-[var(--app-accent-fg)] bg-[var(--facet-surface-elevated)]/65 ring-2 ring-[var(--app-accent-fg)]'
                          : 'border-[var(--app-edge)] bg-[var(--facet-bg)] hover:border-[var(--app-edge-strong)]'
                      }`}
                    >
                      <div
                        aria-hidden="true"
                        className="mt-0.5 flex h-11 w-11 shrink-0 flex-col justify-between overflow-hidden rounded-[10px] border border-[var(--app-edge-strong)] p-1.5"
                        style={{ backgroundColor: theme.bg }}
                      >
                        <span
                          className="block h-2.5 w-full rounded-[3px]"
                          style={{ backgroundColor: theme.surface }}
                        />
                        <span className="flex items-center justify-between">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: theme.defaultAccent }}
                          />
                          <span
                            className="h-1.5 w-4 rounded-full"
                            style={{ backgroundColor: theme.secondary }}
                          />
                        </span>
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-bold text-[var(--facet-text)]">
                            {theme.name}
                          </span>
                          {active && (
                            <span className="font-mono-score inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--app-accent-fg)]">
                              <Check aria-hidden="true" className="size-3.5" />
                              Active
                            </span>
                          )}
                        </div>
                        <p className="text-xs leading-relaxed text-[var(--facet-text-muted)]">
                          {theme.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="custom-accent-picker" className="text-xs font-semibold text-[var(--facet-text)]">
                  Custom Accent Color
                </label>
                <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">
                  {preferences.customAccent ? 'Custom override' : 'Theme default'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {ACCENT_PRESETS.map((hex) => {
                  const selected = effectiveAccent.toLowerCase() === hex.toLowerCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Select accent ${hex}`}
                      aria-pressed={selected}
                      onClick={() => handlePresetAccent(hex)}
                      className={`h-9 w-9 cursor-pointer rounded-[10px] border border-[var(--app-edge-strong)] transition-transform ${
                        selected
                          ? 'ring-2 ring-[var(--facet-text)] ring-offset-2 ring-offset-[var(--facet-surface)]'
                          : 'hover:scale-105'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  );
                })}

                <div className="flex items-center gap-2 rounded-[10px] border border-[var(--app-edge)] bg-[var(--facet-bg)] px-2 py-1">
                  <input
                    id="custom-accent-picker"
                    type="color"
                    aria-label="Pick custom accent hex color"
                    value={effectiveAccent}
                    onChange={(event) => handleColorInputChange(event.target.value)}
                    onBlur={() => commitDraftAccent(draftAccent)}
                    className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                  <span className="font-mono-score pr-1 text-xs font-medium text-[var(--facet-text)]">
                    {effectiveAccent}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={!hasUnsavedAccent || prefSaveState.kind === 'saving'}
                  onClick={() => commitDraftAccent(draftAccent)}
                  className="app-btn-primary min-h-9 px-3 text-xs"
                >
                  Apply
                </button>

                {(preferences.customAccent || draftAccent) && (
                  <button
                    type="button"
                    onClick={handleResetAccent}
                    className="app-btn-secondary inline-flex min-h-9 items-center gap-1.5 px-3 text-xs"
                  >
                    <RotateCcw aria-hidden="true" className="size-3.5" />
                    Reset to theme default
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="settings-motion-heading" className="space-y-4">
        <h2 id="settings-motion-heading" className="flex items-baseline gap-2">
          <span className="font-mono-score text-xs font-semibold text-[var(--app-accent-fg)]">02</span>
          <span aria-hidden="true" className="font-mono-score text-xs text-[var(--facet-text-muted)]">/</span>
          <span className="font-display text-sm font-bold tracking-[0.06em] uppercase">
            Motion &amp; Entry Defaults
          </span>
        </h2>

        <div className="app-panel divide-y divide-[var(--app-edge)]">
          <div className="space-y-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--facet-text)]">
                <Sparkles aria-hidden="true" className="size-4 text-[var(--app-secondary-fg)]" />
                <span>Animation Level</span>
              </div>
              <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">
                Effective: <strong className="text-[var(--facet-text)] uppercase">{effectiveMotion}</strong>
              </span>
            </div>

            <SegmentedControl
              mode="radio"
              ariaLabel="Animation level"
              value={preferences.motionMode}
              onChange={handleMotionChange}
              options={MOTION_OPTIONS.map(({ value, label }) => ({ value, label }))}
            />

            <p className="text-xs leading-relaxed text-[var(--facet-text-muted)]">
              {activeMotionOption.description}{' '}
              {osOverridingMotion
                ? 'Your operating system Reduced Motion preference is currently active and takes priority.'
                : 'Respects your operating system Reduced Motion setting automatically.'}
            </p>
          </div>

          <div className="p-4 sm:p-5">
            <label
              htmlFor="pref-blind-mode"
              className="flex cursor-pointer items-center justify-between gap-4"
            >
              <div className="flex min-w-0 items-start gap-3">
                <EyeOff
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-[var(--app-secondary-fg)]"
                />
                <div className="min-w-0 space-y-0.5">
                  <div className="text-sm font-semibold text-[var(--facet-text)]">
                    Start Ratings in Blind Mode
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--facet-text-muted)]">
                    Hide group averages, reviews, and live updates on profile pages until you save or reveal manually.
                  </p>
                </div>
              </div>

              <span className="relative inline-flex shrink-0 items-center">
                <input
                  id="pref-blind-mode"
                  type="checkbox"
                  role="switch"
                  checked={preferences.defaultBlindMode}
                  onChange={(event) => handleBlindModeChange(event.target.checked)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className="flex h-7 w-12 items-center rounded-full border border-[var(--app-edge-strong)] bg-[var(--facet-surface-elevated)] p-0.5 transition-colors peer-checked:bg-[var(--facet-accent)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--app-accent-fg)]"
                >
                  <span
                    className={`size-5 rounded-full transition-transform ${
                      preferences.defaultBlindMode
                        ? 'translate-x-5 bg-[var(--app-accent-ink)]'
                        : 'translate-x-0 bg-[var(--facet-text-muted)]'
                    }`}
                  />
                </span>
              </span>
            </label>
          </div>
        </div>
      </section>

      <section aria-labelledby="settings-account-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="settings-account-heading" className="flex items-baseline gap-2">
            <span className="font-mono-score text-xs font-semibold text-[var(--app-accent-fg)]">03</span>
            <span aria-hidden="true" className="font-mono-score text-xs text-[var(--facet-text-muted)]">/</span>
            <span className="font-display text-sm font-bold tracking-[0.06em] uppercase">
              Account &amp; Password
            </span>
          </h2>
          {member && (
            <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">
              @{member.username} · {member.role}
            </span>
          )}
        </div>

        <div className="app-panel divide-y divide-[var(--app-edge)]">
          <form onSubmit={handleSaveDisplayName} className="space-y-4 p-4 sm:p-5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--facet-text)]">
              <User aria-hidden="true" className="size-4 text-[var(--app-accent-fg)]" />
              <span>Public Identity</span>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1 space-y-1.5">
                <label
                  htmlFor="account-display-name"
                  className="block text-xs font-semibold text-[var(--facet-text)]"
                >
                  Display Name
                </label>
                <input
                  id="account-display-name"
                  name="displayName"
                  type="text"
                  autoComplete="name"
                  required
                  maxLength={60}
                  value={displayName}
                  onChange={(event) => {
                    setDisplayName(event.target.value);
                    if (nameFeedback) setNameFeedback(null);
                  }}
                  className="app-input h-11 w-full px-3.5 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={savingName || !trimmedName || nameUnchanged}
                className="app-btn-primary min-h-11 shrink-0 px-4 text-sm"
              >
                {savingName ? 'Saving...' : 'Save Display Name'}
              </button>
            </div>

            {nameFeedback && (
              <StatusBanner tone={nameFeedback.tone} compact>
                {nameFeedback.message}
              </StatusBanner>
            )}
          </form>

          <form onSubmit={handleChangePassword} className="space-y-4 p-4 sm:p-5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--facet-text)]">
              <KeyRound aria-hidden="true" className="size-4 text-[var(--app-secondary-fg)]" />
              <span>Change Password</span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="account-current-password"
                  className="block text-xs font-semibold text-[var(--facet-text)]"
                >
                  Current Password
                </label>
                <input
                  id="account-current-password"
                  name="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(event) => {
                    setCurrentPassword(event.target.value);
                    if (passwordFeedback) setPasswordFeedback(null);
                  }}
                  className="app-input h-11 w-full px-3.5 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="account-new-password"
                  className="block text-xs font-semibold text-[var(--facet-text)]"
                >
                  New Password
                </label>
                <input
                  id="account-new-password"
                  name="newPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  aria-describedby="account-new-password-hint"
                  value={newPassword}
                  onChange={(event) => {
                    setNewPassword(event.target.value);
                    if (passwordFeedback) setPasswordFeedback(null);
                  }}
                  className="app-input h-11 w-full px-3.5 text-sm"
                />
                <p id="account-new-password-hint" className="text-xs text-[var(--facet-text-muted)]">
                  Minimum 8 characters.
                </p>
              </div>
            </div>

            {passwordFeedback && (
              <StatusBanner tone={passwordFeedback.tone} compact>
                {passwordFeedback.message}
              </StatusBanner>
            )}

            <div className="flex justify-start">
              <button
                type="submit"
                disabled={savingPassword || !currentPassword || newPassword.length < 8}
                className="app-btn-primary min-h-11 px-4 text-sm"
              >
                {savingPassword ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        </div>
      </section>

      <section
        aria-labelledby="settings-privacy-heading"
        className="app-panel-subtle space-y-2 p-4 text-xs leading-relaxed text-[var(--facet-text-muted)] sm:p-5"
      >
        <h2
          id="settings-privacy-heading"
          className="font-display flex items-center gap-2 text-sm font-bold text-[var(--facet-text)]"
        >
          <Shield aria-hidden="true" className="size-4 shrink-0 text-[var(--app-secondary-fg)]" />
          Privacy, Deletion &amp; Backups
        </h2>
        <p>
          Deleting your rating immediately removes its contribution from all live statistics, leaderboards, and views.
          Uploaded avatars are re-encoded to strip EXIF metadata and served only to signed-in group members. Encrypted
          daily backups retain historical snapshots according to your Raspberry Pi backup retention policy (default 14 days).
        </p>
      </section>
    </motion.div>
  );
}
