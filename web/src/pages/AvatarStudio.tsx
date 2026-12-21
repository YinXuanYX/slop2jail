import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, RotateCcw, Shuffle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/api';
import { AVATAR_OPTIONS, baseAvatarSeed, buildAvatarSpec, defaultAvatarStyle, readAvatarStyle, type AvatarFeature, type AvatarStyle } from '../lib/avatar';
import { PlayerPortrait } from '../components/PlayerPortrait';
import type { ProfileSummary } from '../types/facet';

const groups = {
  Hair: ['hairColor', 'hair'],
  Face: ['skin', 'face', 'nose'],
  Eyes: ['eyes', 'glasses'],
  Mouth: ['mouth'],
  Accessories: ['accessory'],
  Background: ['background'],
} satisfies Record<string, AvatarFeature[]>;

const labels: Record<AvatarFeature, string> = {
  hair: 'Hair & headwear', hairColor: 'Hair & scarf colour', face: 'Face shape', skin: 'Skin tone',
  eyes: 'Eyes', nose: 'Nose', mouth: 'Expression', glasses: 'Glasses', accessory: 'Accessories', background: 'Background',
};

export default function AvatarStudio() {
  const { id = '' } = useParams();
  const [profile, setProfile] = useState<ProfileSummary>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setError('');
    apiFetch<{ profile: ProfileSummary }>(`/api/profiles/${encodeURIComponent(id)}?blind=true`)
      .then(result => { if (active) setProfile(result.profile); })
      .catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [id]);
  if (error) return <p role="alert">{error} <Link className="underline" to="/people">Back to People</Link></p>;
  if (profile?.id !== id) return <p role="status">Loading avatar...</p>;
  return <Studio key={id} profile={profile} />;
}

function Studio({ profile }: { profile: ProfileSummary }) {
  const navigate = useNavigate();
  const { toast } = useApp();
  const path = `/profiles/${encodeURIComponent(profile.id)}`;
  const saved = readAvatarStyle(profile.avatarSeed);
  const original = saved ?? defaultAvatarStyle(profile.avatarSeed);
  const [style, setStyle] = useState(original);
  const [group, setGroup] = useState<keyof typeof groups>('Hair');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const palette = buildAvatarSpec(baseAvatarSeed(profile.avatarSeed), profile.displayName);

  function shuffle() {
    const next = { ...style };
    for (const feature of Object.keys(AVATAR_OPTIONS) as AvatarFeature[]) {
      const choices = AVATAR_OPTIONS[feature];
      next[feature] = choices[Math.floor(Math.random() * choices.length)].value;
    }
    setStyle(next);
  }

  async function save(restore = false) {
    setSaving(true);
    setError('');
    try {
      await apiFetch(`/api${path}/avatar-style`, restore
        ? { method: 'DELETE' }
        : { method: 'PUT', body: JSON.stringify(style) });
      toast(restore ? 'Original avatar restored.' : 'Avatar saved.', 'success');
      navigate(path, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save avatar.');
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1120px] space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Link to={path} className="app-btn-ghost inline-flex min-w-0 items-center gap-2 p-2 text-sm">
          <ArrowLeft size={16} className="shrink-0" /><span className="truncate">{profile.displayName}</span>
        </Link>
        <button className="app-btn-primary inline-flex min-h-10 shrink-0 items-center gap-2 px-4 text-sm" disabled={saving} onClick={() => void save()}>
          <Check size={16} />{saving ? 'Saving...' : 'Save avatar'}
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-[var(--app-status-danger-fg)]">{error}</p>}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(280px,0.85fr)_1.45fr]">
        <section className="sticky top-16 z-10 flex items-center gap-3 rounded-2xl border border-[var(--app-edge)] bg-[var(--facet-surface)] p-3 lg:top-20 lg:block lg:space-y-4 lg:p-5">
          <div className="aspect-square w-[min(32vw,21dvh)] shrink-0 overflow-hidden rounded-xl lg:w-full">
            <PlayerPortrait style={style} palette={palette} name={profile.displayName} />
          </div>
          <div className="min-w-0 space-y-3">
            <h1 className="font-display text-xl font-bold tracking-tight lg:text-2xl">Avatar studio</h1>
            <div className="flex flex-wrap gap-2">
              <button className="app-btn-secondary inline-flex min-h-9 items-center gap-1.5 px-3 text-xs" disabled={saving} onClick={shuffle}><Shuffle size={14} />Shuffle</button>
              <button className="app-btn-ghost inline-flex min-h-9 items-center gap-1.5 px-2 text-xs" disabled={saving} onClick={() => setStyle(original)}><RotateCcw size={14} />Reset</button>
            </div>
            {saved && <button className="text-xs text-[var(--facet-text-muted)] underline underline-offset-4" disabled={saving} onClick={() => void save(true)}>{profile.hasAvatar ? 'Restore photo' : 'Restore default avatar'}</button>}
          </div>
        </section>
        <section className="app-panel min-w-0 overflow-hidden">
          <div className="flex flex-wrap gap-1 border-b border-[var(--app-edge)] p-3" role="group" aria-label="Avatar categories">
            {(Object.keys(groups) as (keyof typeof groups)[]).map(key => (
              <button key={key} aria-pressed={group === key} onClick={() => setGroup(key)}
                className={`${group === key ? 'app-btn-primary' : 'app-btn-ghost'} min-h-10 px-3 text-xs font-semibold`}>{key}</button>
            ))}
          </div>
          <fieldset disabled={saving} className="min-w-0 space-y-6 p-4 sm:p-5">
            {groups[group].map(feature => {
              const swatches = feature === 'hairColor' || feature === 'skin';
              return (
                <section key={feature} aria-label={labels[feature]}>
                  <h2 className="mb-3 text-sm font-semibold">{labels[feature]}</h2>
                  <div className={swatches ? 'flex flex-wrap gap-3' : 'grid grid-cols-3 gap-2.5 sm:grid-cols-4'}>
                    {AVATAR_OPTIONS[feature].map(option => {
                      const selected = style[feature] === option.value;
                      const sample = { ...style, [feature]: option.value };
                      if (feature === 'hair') sample.accessory = 'none';
                      if (feature === 'eyes') sample.glasses = 'none';
                      return (
                        <button key={option.value} type="button" aria-pressed={selected} aria-label={option.label}
                          title={option.label} onClick={() => setStyle({ ...style, [feature]: option.value })}
                          className={`relative flex flex-col items-center gap-2 rounded-xl border p-1.5 text-xs transition-colors ${selected ? 'border-[var(--app-accent-fg)] bg-[var(--app-accent-tint)] ring-1 ring-[var(--app-accent-fg)]' : 'border-[var(--app-edge)] hover:border-[var(--app-edge-strong)]'}`}>
                          {swatches && 'color' in option ? (
                            <span className="size-9 rounded-full border border-black/15" style={{ background: option.color }} />
                          ) : (
                            <div className="aspect-square w-full overflow-hidden rounded-lg">
                              <PlayerPortrait style={sample} palette={palette} name={option.label} decorative />
                            </div>
                          )}
                          <span className="pb-0.5 text-[11px] font-medium">{option.label}</span>
                          {selected && <span className="absolute right-1 top-1 rounded-full bg-[var(--facet-accent)] p-0.5 text-[var(--app-accent-ink)]"><Check size={13} strokeWidth={3} /></span>}
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </fieldset>
        </section>
      </div>
    </div>
  );
}
