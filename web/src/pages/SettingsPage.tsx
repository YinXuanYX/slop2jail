import React, { useState } from 'react';
import { EyeOff, Palette, Settings, Shield, Sparkles } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { contrastRatio, pickReadableInk, THEMES } from '../lib/theme';
import { useApp } from '../context/AppContext';
import type { MotionMode, ThemeName } from '../types/facet';

const ACCENT_PRESETS = ['#D1FF65', '#B29AFF', '#60A5FA', '#34D399', '#FACC15', '#FB923C', '#F472B6'];

export function SettingsPage() {
  const { member, preferences, effectiveMotion, updatePreferences, refreshAuth, toast } = useApp();
  const [displayName, setDisplayName] = useState(member?.displayName || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);

  const activePalette = THEMES[preferences.theme] || THEMES.charcoal;
  const activeAccent = preferences.customAccent || activePalette.defaultAccent;
  const accentInk = pickReadableInk(activeAccent);
  const accentContrast = contrastRatio(activeAccent, accentInk);

  const savePref = async (patch: Partial<typeof preferences>) => {
    try {
      await updatePreferences({ ...preferences, ...patch });
      toast('Preferences saved.', 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to save preferences.', 'error');
    }
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAccount(true);
    try {
      await apiFetch('/api/me', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: displayName.trim(),
          currentPassword: currentPassword || undefined,
          newPassword: newPassword || undefined,
        }),
      });
      setCurrentPassword('');
      setNewPassword('');
      await refreshAuth();
      toast('Account updated.', 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Account update failed.', 'error');
    } finally {
      setSavingAccount(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
          <Settings className="h-7 w-7 text-[var(--facet-accent)]" />
          Settings &amp; Appearance
        </h1>
        <p className="text-xs sm:text-sm text-[var(--facet-text-muted)]">
          Customize theme, custom accent contrast, animation level, default Blind Mode, and account details.
        </p>
      </div>

      {/* Theme & Accent */}
      <section className="facet-glass rounded-3xl p-5 space-y-4">
        <h2 className="font-display text-base font-bold flex items-center gap-2">
          <Palette className="h-4 w-4 text-[var(--facet-accent)]" />
          Theme &amp; Custom Accent
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(Object.keys(THEMES) as ThemeName[]).map((key) => {
            const t = THEMES[key];
            const active = preferences.theme === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => void savePref({ theme: key })}
                className={`flex items-center gap-3 rounded-2xl p-3.5 text-left border transition-colors ${
                  active ? 'border-[var(--facet-accent)] bg-[var(--facet-accent)]/10' : 'border-[var(--facet-border)] bg-[var(--facet-bg)]/50'
                }`}
              >
                <div
                  className="h-10 w-10 rounded-xl border border-white/15 shrink-0 flex items-center justify-center"
                  style={{ backgroundColor: t.bg }}
                >
                  <span className="h-4 w-4 rounded-full" style={{ backgroundColor: t.defaultAccent }} />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-sm font-bold">{t.name}</div>
                  <div className="text-[11px] text-[var(--facet-text-muted)] truncate">{t.description}</div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="pt-2 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold">Custom Accent Color</span>
            <span className="font-mono-score text-[11px] text-[var(--facet-text-muted)]">
              Button contrast: {accentContrast.toFixed(1)}:1 (auto-ink)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {ACCENT_PRESETS.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Select accent ${hex}`}
                onClick={() => void savePref({ customAccent: hex })}
                className={`h-9 w-9 rounded-xl border-2 transition-transform ${
                  activeAccent.toLowerCase() === hex.toLowerCase() ? 'scale-110 border-white' : 'border-transparent'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
            <input
              type="color"
              aria-label="Pick custom accent hex color"
              value={activeAccent}
              onChange={(e) => void savePref({ customAccent: e.target.value })}
              className="h-9 w-12 cursor-pointer rounded-lg border border-[var(--facet-border)] bg-transparent"
            />
            {preferences.customAccent && (
              <button
                type="button"
                onClick={() => void savePref({ customAccent: '' })}
                className="text-xs text-[var(--facet-text-muted)] hover:text-[var(--facet-text)] underline"
              >
                Reset to theme default
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Motion & Blind Mode */}
      <section className="facet-glass rounded-3xl p-5 space-y-4">
        <h2 className="font-display text-base font-bold flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[var(--facet-secondary)]" />
          Motion &amp; Entry Defaults
        </h2>

        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ['full', 'Full', '3D tilt, particles, pack flip'],
              ['balanced', 'Balanced', 'Crisp transitions, subtle physics'],
              ['reduced', 'Reduced', 'Minimal motion, instant reveals'],
            ] as [MotionMode, string, string][]
          ).map(([mode, label, desc]) => (
            <button
              key={mode}
              type="button"
              onClick={() => void savePref({ motionMode: mode })}
              className={`rounded-2xl p-3 text-left border transition-colors ${
                preferences.motionMode === mode
                  ? 'border-[var(--facet-accent)] bg-[var(--facet-accent)]/10'
                  : 'border-[var(--facet-border)] bg-[var(--facet-bg)]/50'
              }`}
            >
              <div className="font-display text-sm font-bold">{label}</div>
              <div className="text-[11px] text-[var(--facet-text-muted)] mt-0.5">{desc}</div>
            </button>
          ))}
        </div>
        <p className="text-[11px] text-[var(--facet-text-muted)]">
          Effective motion mode: <strong className="uppercase">{effectiveMotion}</strong> (automatically respects your operating system's Reduced Motion setting).
        </p>

        <label className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--facet-bg)]/50 border border-[var(--facet-border)] p-3.5 cursor-pointer">
          <div className="flex items-center gap-2.5">
            <EyeOff className="h-4 w-4 text-[var(--facet-secondary)]" />
            <div>
              <div className="text-sm font-semibold">Start Ratings in Blind Mode</div>
              <div className="text-xs text-[var(--facet-text-muted)]">
                Hide group means, reviews, and live updates until you save or reveal manually.
              </div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={preferences.defaultBlindMode}
            onChange={(e) => void savePref({ defaultBlindMode: e.target.checked })}
            className="h-5 w-5"
          />
        </label>
      </section>

      {/* Account Settings */}
      <form onSubmit={handleSaveAccount} className="facet-glass rounded-3xl p-5 space-y-4">
        <h2 className="font-display text-base font-bold">Account</h2>
        <div className="space-y-1">
          <label className="block text-xs font-semibold">Display Name</label>
          <input
            required
            maxLength={60}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="h-11 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)] px-3 text-sm"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="block text-xs font-semibold">Current Password (only to change)</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="h-11 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)] px-3 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold">New Password (min 8 chars)</label>
            <input
              type="password"
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="h-11 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)] px-3 text-sm"
            />
          </div>
        </div>
        <button type="submit" disabled={savingAccount} className="facet-btn-primary rounded-xl px-5 py-2.5 text-sm min-h-[44px]">
          {savingAccount ? 'Saving...' : 'Update Account'}
        </button>
      </form>

      {/* Privacy & Deletion Disclosure */}
      <section className="facet-glass rounded-3xl p-5 space-y-2 text-xs text-[var(--facet-text-muted)] leading-relaxed">
        <h2 className="font-display text-sm font-bold text-[var(--facet-text)] flex items-center gap-2">
          <Shield className="h-4 w-4 text-[var(--facet-secondary)]" />
          Privacy, Deletion &amp; Backups
        </h2>
        <p>
          Deleting your rating immediately removes its contribution from all live statistics, leaderboards, and views.
          Uploaded avatars are re-encoded to strip EXIF metadata and served only to signed-in group members. Encrypted
          daily backups retain historical snapshots according to your Raspberry Pi backup retention policy (default 14 days).
        </p>
      </section>
    </div>
  );
}
