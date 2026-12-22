import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import maple from '../assets/maple.webp';
import walnut from '../assets/walnut.webp';
import { apiFetch, ApiError } from '../lib/api';
import {
  applyTheme,
  ensureReadableForeground,
  THEMES,
  type ThemePalette,
} from '../lib/theme';
import { deskBackdropOn, setDeskBackdrop } from '../lib/deskBackdrop';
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

export function SettingsPage() {
  const { member, preferences, effectiveMotion, updatePreferences, refreshAuth, toast } = useApp();

  const [draftAccent, setDraftAccent] = useState(preferences.customAccent);
  const [deskSpace, setDeskSpace] = useState(deskBackdropOn);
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
  const appSurfaces = [activePalette.bg, activePalette.surface, activePalette.surfaceElevated, activePalette.mat] as const;
  const effectiveAccent = HEX_COLOR_RE.test(draftAccent)
    ? draftAccent.toUpperCase()
    : activePalette.defaultAccent;
  const surfaceAccentFg = ensureReadableForeground(effectiveAccent, appSurfaces);
  const accentAdjustedForSurface = surfaceAccentFg.toUpperCase() !== effectiveAccent.toUpperCase();
  const hasUnsavedAccent =
    draftAccent.toLowerCase() !== preferences.customAccent.toLowerCase();

  const activeMotionOption =
    MOTION_OPTIONS.find((option) => option.value === preferences.motionMode) ?? MOTION_OPTIONS[0];
  const osOverridingMotion = effectiveMotion === 'reduced' && preferences.motionMode !== 'reduced';
  const trimmedName = displayName.trim();
  const nameUnchanged = trimmedName === (member?.displayName || '').trim();

  return (
    <div>
      <PageHeader
        title="Settings"
        object="/settings"
        description="How the studio looks, how much it moves, and how you sign in. Everything here is just for you."
        actions={(
          <div aria-live="polite" className="flex min-h-8 items-center text-[15px]">
            {prefSaveState.kind === 'saving' && <span className="text-[var(--facet-text-muted)]">Saving…</span>}
            {prefSaveState.kind === 'saved' && (
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--app-accent-fg)]">
                <Check aria-hidden="true" className="size-4" />
                Saved
              </span>
            )}
          </div>
        )}
      />

      {prefSaveState.kind === 'error' && (
        <StatusBanner tone="danger" compact className="mt-6">
          {prefSaveState.message} Previous preference restored.
        </StatusBanner>
      )}

      <div className="mt-10">
        <SettingsGroup title="Theme" note="Changes the desk too.">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            {(Object.keys(THEMES) as ThemeName[]).map((key) => (
              <ThemeSwatch
                key={key}
                theme={THEMES[key]}
                active={preferences.theme === key}
                onSelect={() => handleThemeSelect(key)}
              />
            ))}
          </div>
        </SettingsGroup>

        <SettingsGroup
          title="Accent"
          note={
            accentAdjustedForSurface
              ? 'Text in this colour is nudged so it stays readable here.'
              : 'Buttons, highlights, and the lights on the desk.'
          }
        >
          <div className="flex flex-wrap items-center gap-3">
            {ACCENT_PRESETS.map((hex) => {
              const selected = effectiveAccent.toLowerCase() === hex.toLowerCase();
              return (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Select accent ${hex}`}
                  aria-pressed={selected}
                  onClick={() => handlePresetAccent(hex)}
                  className={`foam grid size-14 cursor-pointer place-items-center transition-transform active:translate-y-1 ${
                    selected ? 'translate-y-1 !shadow-[0_3px_0_rgb(0_0_0/0.45)]' : ''
                  }`}
                  style={{ '--foam': hex } as CSSProperties}
                >
                  {selected && <Check aria-hidden="true" className="size-6 stroke-3" />}
                </button>
              );
            })}

                <div className="flex items-center gap-2 tray h-14 px-3">
                  <input
                    id="custom-accent-picker"
                    type="color"
                    aria-label="Pick custom accent hex color"
                    value={effectiveAccent}
                    onChange={(event) => handleColorInputChange(event.target.value)}
                    onBlur={() => commitDraftAccent(draftAccent)}
                    className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                  <span className="font-mono-score pr-1 text-base font-semibold text-[var(--facet-text)]">
                    {effectiveAccent}
                  </span>
                </div>

            <button
              type="button"
              disabled={!hasUnsavedAccent || prefSaveState.kind === 'saving'}
              onClick={() => commitDraftAccent(draftAccent)}
              className="app-btn-primary min-h-11 px-5 text-[15px]"
            >
              Apply
            </button>

            {(preferences.customAccent || draftAccent) && (
              <button
                type="button"
                onClick={handleResetAccent}
                className="app-btn-secondary inline-flex min-h-11 items-center gap-2 px-4 text-[15px]"
              >
                <RotateCcw aria-hidden="true" className="size-4" />
                Use theme default
              </button>
            )}
          </div>
        </SettingsGroup>

        <SettingsGroup title="Motion" note="Your system's reduced motion setting always wins.">
          <SegmentedControl
            mode="radio"
            ariaLabel="Animation level"
            value={preferences.motionMode}
            onChange={handleMotionChange}
            options={MOTION_OPTIONS.map(({ value, label }) => ({ value, label }))}
          />
          <p className="mt-3 text-[15px] text-[var(--facet-text-muted)]">
            {osOverridingMotion
              ? 'Your system has reduced motion switched on, so that is what you get.'
              : activeMotionOption.description}
          </p>
        </SettingsGroup>

        <SettingsGroup title="Desk background" note="Saved on this device only.">
          <SettingSwitch
            id="pref-desk-space"
            label="Galaxies and Stars"
            description="Deep space behind the 3D desk. Turn it off if the desk is slow or crashes here. It also switches itself off if this device cannot handle it."
            checked={deskSpace}
            onChange={(on) => {
              setDeskBackdrop(on);
              setDeskSpace(on);
            }}
          />
        </SettingsGroup>

        <SettingsGroup title="Blind Mode" note="Score first, compare after.">
          <SettingSwitch
            id="pref-blind-mode"
            label="Start Ratings in Blind Mode"
            description="Hide group averages, reviews, and live updates on profile pages until you save or reveal manually."
            checked={preferences.defaultBlindMode}
            onChange={handleBlindModeChange}
          />
        </SettingsGroup>

        <SettingsGroup title="Your name" note={member ? `Signed in as @${member.username}` : undefined}>
          <form onSubmit={handleSaveDisplayName} className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1 space-y-1.5">
                <label
                  htmlFor="account-display-name"
                  className="block text-[15px] font-semibold text-[var(--facet-text)]"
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
                  className="app-input h-11 w-full px-3.5 text-base"
                />
              </div>

              <button
                type="submit"
                disabled={savingName || !trimmedName || nameUnchanged}
                className="app-btn-primary min-h-11 shrink-0 px-5 text-[15px]"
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

        </SettingsGroup>

        <SettingsGroup title="Password">
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="account-current-password"
                  className="block text-[15px] font-semibold text-[var(--facet-text)]"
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
                  className="app-input h-11 w-full px-3.5 text-base"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="account-new-password"
                  className="block text-[15px] font-semibold text-[var(--facet-text)]"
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
                  className="app-input h-11 w-full px-3.5 text-base"
                />
                <p id="account-new-password-hint" className="text-sm text-[var(--facet-text-muted)]">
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
                className="app-btn-primary min-h-11 px-5 text-[15px]"
              >
                {savingPassword ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        </SettingsGroup>

        <SettingsGroup title="Your data">
          <p className="max-w-[68ch] text-base leading-relaxed text-[var(--facet-text-muted)]">
            Deleting a rating removes it from every average and ranking right away. Photos are re-encoded to strip
            location data and only signed-in members can see them. Encrypted daily backups keep older snapshots for as
            long as the server is set to hold them, 14 days by default.
          </p>
        </SettingsGroup>
      </div>
    </div>
  );
}

function SettingSwitch({ id, label, description, checked, onChange }: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center justify-between gap-4">
      <div className="min-w-0 space-y-1">
        <div className="text-base font-semibold text-[var(--facet-text)]">{label}</div>
        <p className="text-[15px] leading-relaxed text-[var(--facet-text-muted)]">{description}</p>
      </div>
      <span className="relative inline-flex shrink-0 items-center">
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className="flex h-7 w-12 items-center rounded-full border border-[var(--app-edge-strong)] bg-[var(--facet-surface-elevated)] p-0.5 transition-colors peer-checked:bg-[var(--facet-accent)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--app-accent-fg)]"
        >
          <span
            className={`size-5 rounded-full transition-transform ${
              checked ? 'translate-x-5 bg-[var(--app-accent-ink)]' : 'translate-x-0 bg-[var(--facet-text-muted)]'
            }`}
          />
        </span>
      </span>
    </label>
  );
}

function SettingsGroup({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section
      aria-label={title}
      className="grid grid-cols-1 gap-x-12 gap-y-5 border-t border-[var(--app-edge-strong)] py-8 lg:grid-cols-[250px_minmax(0,1fr)]"
    >
      <div>
        <h2 className="font-display text-xl font-extrabold tracking-[-0.03em]">{title}</h2>
        {note && <p className="mt-1.5 text-[15px] leading-snug text-[var(--facet-text-muted)]">{note}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/** A thumbnail of the desk in that theme: timber, mat, a card, and the two accent lights. */
function ThemeSwatch({ theme, active, onSelect }: { theme: ThemePalette; active: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onSelect}
      className={`group cursor-pointer overflow-hidden rounded-xl text-left shadow-[var(--lift)] transition-transform active:translate-y-0.5 ${
        active ? 'outline-3 outline-offset-3 outline-[var(--app-accent-fg)]' : ''
      }`}
      style={{ backgroundColor: theme.surface, color: theme.text }}
    >
      <span
        aria-hidden="true"
        className="relative block h-28 overflow-hidden bg-cover"
        style={{ backgroundImage: `url(${theme.isLight ? maple : walnut})` }}
      >
        <span
          className="absolute inset-x-[7%] top-[18%] bottom-[-20%] rounded-sm"
          style={{ backgroundColor: theme.mat, boxShadow: '0 4px 10px rgb(0 0 0 / 0.4)' }}
        />
        <span className="absolute top-[36%] left-[15%] h-16 w-12 -rotate-6 rounded-[3px] bg-[#eeeadd] shadow-md" />
        <span
          className="absolute top-[30%] left-[27%] h-16 w-12 rotate-6 rounded-[3px] shadow-md transition-transform duration-200 group-hover:rotate-12"
          style={{ backgroundColor: theme.secondary }}
        />
        <span
          className="absolute top-[44%] left-[52%] size-12 rounded-md shadow-md"
          style={{ backgroundColor: theme.defaultAccent }}
        />
        <span
          className="absolute top-[44%] right-[14%] h-12 w-16 rounded-md shadow-md"
          style={{ backgroundColor: theme.bg }}
        />
      </span>
      <span className="flex items-center justify-between gap-3 px-4 py-3">
        <span>
          <span className="block text-[17px] font-bold">{theme.name}</span>
          <span className="block text-sm leading-snug" style={{ color: theme.textMuted }}>
            {theme.description}
          </span>
        </span>
        {active && <Check aria-hidden="true" className="size-5 shrink-0 stroke-3" />}
      </span>
    </button>
  );
}
