import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Download, Redo2, RotateCcw, Shuffle, Undo2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/api';
import { AVATAR_OPTIONS, baseAvatarSeed, buildAvatarSpec, defaultAvatarStyle, movableFeatures, readAvatarStyle, type AvatarFeature, type AvatarStyle } from '../lib/avatar';
import { drawPortrait } from '../lib/pixelPortrait';
import { PlayerPortrait } from '../components/PlayerPortrait';
import type { ProfileSummary } from '../types/facet';

const labels: Record<AvatarFeature, string> = {
  eyes: 'Eyes', lashes: 'Lashes', iris: 'Eye colour', brows: 'Brows', hair: 'Hair & headwear', hairColor: 'Hair colour',
  face: 'Face shape', skin: 'Skin tone', nose: 'Nose', mouth: 'Mouth', cheeks: 'Cheeks', beard: 'Facial hair',
  glasses: 'Glasses', earrings: 'Earrings', accessory: 'Accessories', outfit: 'Outfit', fabric: 'Clothing colour',
  background: 'Background', effect: 'Effects',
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
  const [history, setHistory] = useState<AvatarStyle[]>([original]);
  const [cursor, setCursor] = useState(0);
  const style = history[cursor];
  function setStyle(next: AvatarStyle) {
    const states = [...history.slice(0, cursor + 1), next].slice(-80);
    setHistory(states);
    setCursor(states.length - 1);
  }
  const [animate, setAnimate] = useState(true);
  const [feature, setFeature] = useState<AvatarFeature>('eyes');
  const position = style.positions[feature] ?? { x: 0, y: 0 };
  const movable = movableFeatures.includes(feature) && !['none', 'bald'].includes(style[feature]);
  const swatches = ['hairColor', 'skin', 'fabric', 'iris'].includes(feature);

  function move(point: { x: number; y: number; size?: number }) {
    setStyle({ ...style, positions: { ...style.positions, [feature]: point } });
  }
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const palette = buildAvatarSpec(baseAvatarSeed(profile.avatarSeed), profile.displayName);

  function download() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(8, 8);
    drawPortrait(ctx, style, palette.primary);
    const link = document.createElement('a');
    link.download = profile.displayName + '-portrait.png';
    link.href = canvas.toDataURL();
    link.click();
  }

  function shuffle() {
    const next = { ...style, positions: {} };
    for (const feature of Object.keys(AVATAR_OPTIONS) as AvatarFeature[]) {
      const choices = AVATAR_OPTIONS[feature].slice(1);
      if (['beard', 'effect', 'accessory', 'glasses', 'earrings', 'lashes'].includes(feature) && Math.random() < 0.7) {
        next[feature] = 'none';
        continue;
      }
      next[feature] = choices[Math.floor(Math.random() * choices.length)].value;
    }
    setStyle(next);
  }

  async function save() {
    setSaving(true);
    setError('');
    try {
      await apiFetch(`/api${path}/avatar-style`, { method: 'PUT', body: JSON.stringify(style) });
      toast('Avatar saved.', 'success');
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
            <PlayerPortrait animate={animate} style={style} palette={palette} name={profile.displayName} />
          </div>
          <div className="flex min-w-0 flex-1 flex-col items-center gap-3 text-center">
            <h1 className="w-full break-words font-display text-xl font-bold tracking-tight lg:text-2xl">{profile.displayName}</h1>
            <div className="flex w-full flex-wrap justify-center gap-2">
              <button className="app-btn-secondary inline-flex min-h-9 items-center gap-1.5 px-3 text-xs" disabled={saving} onClick={shuffle}><Shuffle size={14} />Shuffle</button>
              <button className="app-btn-ghost inline-flex min-h-9 items-center gap-1.5 px-2 text-xs" disabled={saving} onClick={() => setStyle(original)}><RotateCcw size={14} />Reset</button>
            </div>
            <div className="flex w-full flex-wrap items-center justify-center gap-1">
              <button aria-label="Undo" title="Undo" disabled={saving || !cursor} onClick={() => setCursor(cursor - 1)} className="app-btn-ghost p-2 disabled:opacity-35"><Undo2 size={16} /></button>
              <button aria-label="Redo" title="Redo" disabled={saving || cursor === history.length - 1} onClick={() => setCursor(cursor + 1)} className="app-btn-ghost p-2 disabled:opacity-35"><Redo2 size={16} /></button>
              <button onClick={download} className="app-btn-ghost inline-flex items-center gap-1.5 p-2 text-xs"><Download size={15} />PNG</button>
            </div>
            <button type="button" className="app-btn-ghost px-2 py-1 text-xs" onClick={() => setAnimate(!animate)}>
              {animate ? 'Pause motion' : 'Play motion'}
            </button>
          </div>
        </section>
        <section className="app-panel min-w-0 overflow-hidden">
          <div className="flex flex-wrap gap-1 border-b border-[var(--app-edge)] p-3" role="group" aria-label="Avatar categories">
            {(Object.keys(labels) as AvatarFeature[]).map(key => (
              <button key={key} aria-pressed={feature === key} onClick={() => setFeature(key)}
                className={`${feature === key ? 'app-btn-primary' : 'app-btn-ghost'} min-h-10 px-3 text-xs font-semibold`}>{labels[key]}</button>
            ))}
          </div>
          <fieldset disabled={saving} className="min-w-0 space-y-4 p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">{labels[feature]}</h2>
              <span className="text-xs text-[var(--facet-text-muted)]">{AVATAR_OPTIONS[feature].length} options</span>
            </div>
            {movable && (
              <div className="flex flex-wrap items-center gap-4 rounded-xl bg-[var(--facet-bg)] p-3">
                {(['x', 'y'] as const).map(axis => (
                  <label key={axis} className="flex min-w-32 flex-1 items-center gap-2 text-xs font-semibold">
                    {axis.toUpperCase()}
                    <input type="range" min="-20" max="20" step="1" value={position[axis]}
                      aria-label={`${labels[feature]} ${axis.toUpperCase()} position`}
                      onChange={event => move({ ...position, [axis]: Number(event.target.value) })}
                      className="min-w-0 flex-1 accent-[var(--facet-accent)]" />
                    <output className="w-6 text-right tabular-nums">{position[axis]}</output>
                  </label>
                ))}
                <label className="flex min-w-44 flex-1 items-center gap-2 text-xs font-semibold">
                  Size
                  <input type="range" min="50" max="150" step="5" value={position.size ?? 100}
                    aria-label={labels[feature] + ' size'}
                    onChange={event => move({ ...position, size: Number(event.target.value) })}
                    className="min-w-0 flex-1 accent-[var(--facet-accent)]" />
                  <output className="w-10 text-right tabular-nums">{position.size ?? 100}%</output>
                </label>
                <button type="button" className="app-btn-ghost px-2 py-1 text-xs" onClick={() => move({ x: 0, y: 0, size: 100 })}>
                  Reset layer
                </button>
              </div>
            )}
            <section key={feature} aria-label={labels[feature]}>
              <div className={swatches ? 'flex flex-wrap gap-3' : 'grid grid-cols-3 gap-2.5 sm:grid-cols-4'}>
                {AVATAR_OPTIONS[feature].map(option => {
                  const selected = style[feature] === option.value;
                  const sample = { ...style, [feature]: option.value };
                  return (
                    <button key={option.value} type="button" aria-pressed={selected} aria-label={option.label}
                      title={option.label} onClick={() => setStyle({ ...style, [feature]: option.value })}
                      className={`relative flex flex-col items-center gap-2 rounded-xl border p-1.5 text-xs transition-colors ${selected ? 'border-[var(--app-accent-fg)] bg-[var(--app-accent-tint)] ring-1 ring-[var(--app-accent-fg)]' : 'border-[var(--app-edge)] hover:border-[var(--app-edge-strong)]'}`}>
                      {swatches && !option.color ? (
                        <span className="grid size-9 place-items-center rounded-full border border-current text-xl" aria-hidden>&#8709;</span>
                      ) : swatches ? (
                        <span className="size-9 rounded-full border border-black/15" style={{ background: option.color }} />
                      ) : (
                        <div className={`${['eyes','lashes','brows','glasses','mouth','beard'].includes(feature) ? 'aspect-[3/2]' : 'aspect-square'} w-full overflow-hidden rounded-lg ${feature === 'effect' ? 'bg-[#625970]' : 'bg-[#FFD5BB]'}`}>
                          <PlayerPortrait item={feature} style={sample} palette={palette} name={option.label} decorative />
                        </div>
                      )}
                      <span className="pb-0.5 text-[11px] font-medium">{option.label}</span>
                      {selected && <span className="absolute right-1 top-1 rounded-full bg-[var(--facet-accent)] p-0.5 text-[var(--app-accent-ink)]"><Check size={13} strokeWidth={3} /></span>}
                    </button>
                  );
                })}
              </div>
            </section>
          </fieldset>
        </section>
      </div>
    </div>
  );
}
