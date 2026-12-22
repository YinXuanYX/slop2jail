import { useId, useState, type RefObject } from 'react';
import { Avatar } from '../Avatar';
import { Dialog } from '../ui/Dialog';
import { apiFetch, ApiError } from '../../lib/api';
import { AVATAR_OPTIONS, defaultAvatarStyle, readAvatarStyle, type AvatarFeature } from '../../lib/avatar';
import type { ProfileDetailResponse } from '../../types/facet';

const FEATURE_LABELS: Record<AvatarFeature, string> = {
  hair: 'Hair style',
  hairColor: 'Hair color',
  skin: 'Skin tone',
  face: 'Face shape',
  eyes: 'Eyes',
  nose: 'Nose',
  mouth: 'Mouth',
  glasses: 'Glasses',
  background: 'Background',
};

export function AvatarEditor({ profile, onClose, onRefresh, onToast, returnFocusRef }: {
  profile: ProfileDetailResponse['profile'];
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const prefix = useId();
  const saved = readAvatarStyle(profile.avatarSeed);
  const [style, setStyle] = useState(() => saved ?? defaultAvatarStyle(profile.avatarSeed));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const updateFeature = (feature: AvatarFeature, value: string) => {
    setStyle((previous) => ({ ...previous, [feature]: value }));
  };

  const save = async (reset = false) => {
    setSaving(true);
    setError('');
    try {
      await apiFetch(`/api/profiles/${encodeURIComponent(profile.id)}/avatar-style`, {
        method: reset ? 'DELETE' : 'PUT',
        ...(reset ? {} : { body: JSON.stringify(style) }),
      });
      onClose();
      onToast(reset ? 'Original avatar restored.' : 'Avatar updated.', 'success');
      await onRefresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save avatar.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      title="Customize Avatar"
      description="Choose a look for the shared player card. Any member can edit this avatar."
      size="lg"
      onClose={onClose}
      dismissible={!saving}
      returnFocusRef={returnFocusRef}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={saving || !saved}
            onClick={() => void save(true)}
            className="app-btn-ghost min-h-10 px-3 text-sm"
          >
            {profile.hasAvatar ? 'Restore photo' : 'Restore default'}
          </button>
          <div className="flex gap-2">
            <button type="button" disabled={saving} onClick={onClose} className="app-btn-secondary min-h-10 px-4 text-[15px]">
              Cancel
            </button>
            <button type="button" disabled={saving} onClick={() => void save()} className="app-btn-primary min-h-10 px-4 text-[15px]">
              {saving ? 'Saving...' : 'Save Avatar'}
            </button>
          </div>
        </div>
      }
    >
      <div className="grid gap-5 sm:grid-cols-[160px_minmax(0,1fr)]">
        <div className="flex flex-col items-center gap-3 rounded-xl border border-[var(--app-edge)] bg-[var(--facet-bg)] p-4 sm:self-start">
          <Avatar seed={profile.avatarSeed} name={profile.displayName} appearance={style} size="xl" />
          <div className="text-center">
            <p className="font-display text-[15px] font-semibold [overflow-wrap:anywhere]">{profile.displayName}</p>
            <p className="mt-1 text-sm text-[var(--facet-text-muted)]">Live preview</p>
          </div>
        </div>
        <fieldset disabled={saving} className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          {(Object.keys(AVATAR_OPTIONS) as AvatarFeature[]).map((feature) => (
            <div className={`space-y-1.5 ${feature === 'background' ? 'sm:col-span-2' : ''}`} key={feature}>
              {feature === 'skin' || feature === 'hairColor' || feature === 'background' ? (
                <>
                  <span id={`${prefix}-${feature}`} className="block text-sm font-semibold">{FEATURE_LABELS[feature]}</span>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby={`${prefix}-${feature}`}>
                    {AVATAR_OPTIONS[feature].map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        title={option.label}
                        aria-label={option.label}
                        aria-pressed={style[feature] === option.value}
                        onClick={() => updateFeature(feature, option.value)}
                        style={{ background: option.color || 'linear-gradient(135deg, #D1FF65 50%, #B29AFF 50%)' }}
                        className={`size-8 rounded-full border-2 border-[var(--app-edge)] ${style[feature] === option.value ? 'ring-2 ring-[var(--app-accent-fg)] ring-offset-2 ring-offset-[var(--facet-bg)]' : ''}`}
                      />
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <label htmlFor={`${prefix}-${feature}`} className="block text-sm font-semibold">{FEATURE_LABELS[feature]}</label>
                  <select
                    id={`${prefix}-${feature}`}
                    value={style[feature]}
                    onChange={(event) => updateFeature(feature, event.target.value)}
                    className="app-input min-h-10 w-full px-2.5 text-[15px]"
                  >
                    {AVATAR_OPTIONS[feature].map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </>
              )}
            </div>
          ))}
        </fieldset>
      </div>
      {error && <p role="alert" className="mt-3 text-[15px] text-[var(--app-status-danger-fg)]">{error}</p>}
    </Dialog>
  );
}
