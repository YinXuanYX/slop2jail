import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Home, LampDesk, LogOut, MessagesSquare, Move, PackageOpen, Plus, RotateCcw, Sun, WifiOff } from 'lucide-react';
import { FacetLogo } from '../components/FacetLogo';
import { UnreadDot } from '../components/Layout';
import { changesRoster, useApp } from '../context/AppContext';
import { apiFetch } from '../lib/api';
import { deskBackdropOn, setDeskBackdrop } from '../lib/deskBackdrop';
import { deskStats, destinations, statFor, type StudioStats, type Target } from '../components/tabletop/tabletopConfig';
import type { HomeData } from './HomePage';
import type { TabletopScene } from '../components/tabletop/tabletopScene';
import '../components/tabletop/tabletop.css';

export function TabletopPage() {
  const { member, preferences, effectiveMotion, isOnline, sseConnected, subscribeLive, chatUnread, unseenMentions, quickAddOpen,
    setQuickAddOpen, logout, toast } = useApp();
  const navigate = useNavigate();
  const admin = member?.role === 'admin';
  const items = destinations.filter(item => admin || item.to !== '/admin');
  const stage = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLElement>(null);
  const dock = useRef<HTMLElement>(null);
  const labels = useRef(new Map<Target, HTMLElement>());
  const scene = useRef<TabletopScene | null>(null);
  const [view, setView] = useState<'loading' | 'ready' | 'fallback'>('loading');
  const [stats, setStats] = useState<StudioStats | null>(null);
  const [hover, setHover] = useState<Target | null>(null);
  const [away, setAway] = useState(false);
  const [bright, setBright] = useState(false);
  const [backdrop, setBackdrop] = useState(deskBackdropOn);

  useEffect(() => {
    let request: AbortController | undefined;
    async function refresh() {
      request?.abort();
      const controller = request = new AbortController();
      try {
        const data = await apiFetch<HomeData>('/api/home', { signal: controller.signal });
        if (!controller.signal.aborted) setStats(deskStats(data));
      } catch {
        // Keep the last good counts while offline. Navigation remains available.
      }
    }
    void refresh();
    const unsubscribe = subscribeLive(ev => { if (changesRoster(ev)) void refresh(); });
    return () => {
      request?.abort();
      unsubscribe();
    };
  }, [subscribeLive, isOnline, sseConnected]);

  useEffect(() => {
    let cancelled = false;
    setView('loading');
    setAway(false);
    setHover(null);
    const fallback = () => {
      if (cancelled) return;
      scene.current?.dispose();
      scene.current = null;
      setAway(false);
      setHover(null);
      setView('fallback');
    };
    // Keep WebGL and all procedural assets out of login and dashboard startup.
    void import('../components/tabletop/tabletopScene').then(({ createTabletop }) => {
      if (cancelled) return;
      scene.current = createTabletop({
        stage: stage.current!, header: header.current!, dock: dock.current!, labels: labels.current,
        motion: effectiveMotion, admin, backdrop, onOpen: navigate, onHover: setHover, onOrbit: setAway,
        onLight: setBright, onUnavailable: fallback,
        onBackdropFailed() {
          setDeskBackdrop(false);
          setBackdrop(false);
          toast('Space background turned off: too heavy for this device. You can turn it back on in Settings.');
        },
      });
      setView('ready');
    }).catch(fallback);
    return () => {
      cancelled = true;
      scene.current?.dispose();
      scene.current = null;
    };
  }, [admin, preferences.theme, preferences.customAccent, effectiveMotion, backdrop, navigate, toast]);

  useEffect(() => {
    if (view === 'ready') scene.current?.update(stats);
  }, [stats, view]);

  const reduced = effectiveMotion === 'reduced';
  const rated = stats?.summary.myRatedCount;
  const total = stats?.summary.eligibleCount;
  const percent = total && rated ? Math.min(100, 100 * rated / total) : 0;
  const bind = (id: Target) => ({
    onPointerEnter: () => scene.current?.highlight(id),
    onPointerLeave: () => scene.current?.highlight(null),
    onFocus: () => scene.current?.highlight(id),
    onBlur: () => scene.current?.highlight(null),
    onClick: () => {
      if (scene.current) scene.current.activate(id);
      else if (id !== 'lamp') navigate(id);
    },
  });

  return (
    <main className="desk" data-reduced={reduced} data-view={view} data-backdrop={backdrop} inert={quickAddOpen}>
      <header ref={header} className="desk-header">
        <Link to="/" className="desk-brand" aria-label="FACET Desk"><FacetLogo size="sm" /></Link>
        <div className="desk-welcome">
          <h1>Welcome back, {member?.displayName}</h1>
          <div className="desk-summary">
            <span className="desk-meter"><span style={{ width: percent + '%' }} /></span>
            {!isOnline && <WifiOff size={13} aria-label="Offline" />}
            {rated ?? '—'} / {total ?? '—'} rated
          </div>
        </div>
        <div className="desk-actions">
          {away && (
            <button className="desk-action" aria-label="Reset View" onClick={() => scene.current?.reset()}>
              <RotateCcw /><span>Reset View</span>
            </button>
          )}
          <Link className="desk-action" to="/dashboard" aria-label="Dashboard">
            <Home /><span>Dashboard</span>
          </Link>
          <Link className="desk-action" to="/chat" aria-label={unseenMentions.length > 0 ? 'Chat, someone tagged you or replied to you' : chatUnread ? 'Chat, unread messages' : 'Chat'}>
            <span className="desk-icon"><MessagesSquare />{(chatUnread || unseenMentions.length > 0) && <UnreadDot />}</span><span>Chat</span>
          </Link>
          <Link className="desk-action" to="/gacha" aria-label="Gacha Packs">
            <PackageOpen /><span>Gacha</span>
          </Link>
          <button className="desk-action facet-btn-primary" onClick={() => setQuickAddOpen(true)} aria-label="Quick Add">
            <Plus /><span>Quick Add</span>
          </button>
          <button className="desk-action desk-account" aria-label="Sign Out" onClick={() => void logout()}
            title={`${member?.displayName} · ${sseConnected ? 'Live' : 'Reconnecting'} · Sign Out`}>
            <span className="desk-avatar">{member?.displayName.slice(0, 1).toUpperCase()}
              <i data-connected={sseConnected} />
            </span>
            <LogOut />
          </button>
        </div>
      </header>

      <div ref={stage} className="desk-stage">
        {view === 'loading' && <div className="desk-loading" role="status">Opening studio…</div>}
        {view === 'ready' && <>
          {items.map(({ to, label, detail, icon: Icon }) => (
            <button key={to} className="desk-label" data-active={hover === to}
              ref={el => { if (el) labels.current.set(to, el); else labels.current.delete(to); }}
              tabIndex={-1} aria-label={label} {...bind(to)}>
              <span className="desk-dot" />{label}
              {hover === to && <span className="desk-preview">
                <span className="desk-title"><Icon size={18} />{to === '/random' ? 'Random Draw' : label}</span>
                <span>{detail}</span>
                <strong>{statFor(to, stats, preferences.theme)}</strong>
                <span className="desk-cta">Click to open <ArrowRight size={14} /></span>
              </span>}
            </button>
          ))}
          <button className="desk-label desk-lamp" {...bind('lamp')} data-active={hover === 'lamp'}
            ref={el => { if (el) labels.current.set('lamp', el); else labels.current.delete('lamp'); }}
            aria-label="Bright studio lighting" aria-pressed={bright} title={bright ? 'Switch to warm focus light' : 'Switch to bright studio light'}>
            {bright ? <Sun size={14} /> : <LampDesk size={14} />}
            {bright ? 'Studio' : 'Warm'}
          </button>
        </>}
      </div>

      {view === 'fallback' && <section className="desk-fallback facet-grid-bg" aria-label="Studio desk">
        {items.map(({ to, label, detail, icon: Icon }) => (
          <Link to={to} key={to} className="facet-glass">
            <Icon size={26} /><h2>{label}</h2><p>{detail}</p>
            <strong>{statFor(to, stats, preferences.theme)}</strong>
            <ArrowRight size={16} />
          </Link>
        ))}
      </section>}

      <nav ref={dock} className="desk-dock" aria-label="Quick jump">
        {view === 'ready' && <span className="desk-hint"><Move size={13} />
          <span className="mouse">Drag to orbit · Scroll to zoom · Right-drag to move</span>
          <span className="touch">Drag to orbit · Pinch to zoom</span>
        </span>}
        {items.map(({ to, label, icon: Icon }) => (
          <button key={to} data-active={hover === to} {...bind(to)} aria-label={label}
            aria-description={statFor(to, stats, preferences.theme)}>
            <Icon size={17} />{label}
          </button>
        ))}
      </nav>
    </main>
  );
}
