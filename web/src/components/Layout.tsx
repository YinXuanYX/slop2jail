import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Compass, LogOut, MoreHorizontal, Plus, WifiOff, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Member } from '../types/facet';
import { FacetLogo } from './FacetLogo';
import { QuickAddModal } from './QuickAddModal';
import { destinations, type Route } from './tabletop/tabletopConfig';
import { Dialog } from './ui/Dialog';
import { StatusBanner } from './ui/StatusBanner';

type NavRoute = '/' | Route;

const NAV_GROUPS = [
  { label: 'Core', routes: ['/', '/dashboard', '/people', '/random', '/leaderboard'] },
  { label: 'Compare & Lists', routes: ['/versus', '/tiers', '/achievements'] },
  { label: 'Workspace', routes: ['/settings', '/admin'] },
] as const satisfies readonly { label: string; routes: readonly NavRoute[] }[];

function navItem(to: NavRoute) {
  if (to === '/') return { to, label: 'Desk', icon: Compass, adminOnly: false };
  const destination = destinations.find(item => item.to === to)!;
  return { ...destination, adminOnly: to === '/admin' };
}

const DESKTOP_NAV = NAV_GROUPS.map(({ label, routes }) => ({ label, items: routes.map(navItem) }));
const MOBILE_PRIMARY_ROUTES: readonly NavRoute[] = ['/', '/dashboard', '/people', '/leaderboard'];
const MOBILE_PRIMARY = MOBILE_PRIMARY_ROUTES.map(navItem);
const MOBILE_MORE = DESKTOP_NAV.flatMap(group => group.items).filter(item => !MOBILE_PRIMARY_ROUTES.includes(item.to));

const railLinkClass = 'app-nav-link flex min-h-9 items-center gap-2.5 rounded-[10px] border-l-2 border-transparent px-2.5 text-sm font-medium aria-[current=page]:border-l-[var(--app-accent-fg)] aria-[current=page]:font-semibold';
const mobileLinkClass = 'app-nav-link flex min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-[10px] text-[11px] leading-none font-medium focus-visible:outline-offset-0';

export function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <>
      {pathname === '/' ? children : <DashboardLayout>{children}</DashboardLayout>}
      <GlobalOverlays />
    </>
  );
}

function MemberIdentity({ member, connected }: { member: Member | null; connected: boolean }) {
  if (!member) return null;
  const initial = [...(member.displayName.trim() || member.username)][0]?.toUpperCase();

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span aria-hidden="true" className="relative grid size-8 shrink-0 place-items-center rounded-full border border-[var(--app-edge)] bg-[var(--facet-surface-elevated)] text-xs font-semibold text-[var(--app-secondary-fg)]">
        {initial}
        <span className={`absolute -right-0.5 bottom-0 size-2.5 rounded-full border-2 border-[var(--facet-surface)] ${connected ? 'bg-[var(--app-accent-fg)]' : 'bg-[var(--app-status-warning-fg)]'}`} />
      </span>
      <div className="min-w-0" title={connected ? 'Live updates connected' : 'Reconnecting live updates'}>
        <div className="truncate text-sm font-semibold">{member.displayName}</div>
        <div className="truncate text-xs text-[var(--facet-text-muted)]">@{member.username}</div>
        <span className="sr-only">{connected ? 'Live updates connected' : 'Reconnecting live updates'}</span>
      </div>
    </div>
  );
}

function DashboardLayout({ children }: { children: ReactNode }) {
  const { member, isOnline, sseConnected, setQuickAddOpen, logout } = useApp();
  const isAdmin = member?.role === 'admin';

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[var(--facet-bg)] text-[var(--facet-text)] lg:flex-row">
      <aside className="sticky top-0 hidden h-[100dvh] shrink-0 flex-col border-r border-[var(--app-edge)] bg-[var(--facet-surface)] p-3 lg:flex lg:w-[232px]">
        <NavLink to="/" className="flex min-h-10 min-w-0 items-center rounded-[10px] px-2 focus-visible:outline-[var(--app-accent-fg)]">
          <FacetLogo size="sm" variant="rail" animate={false} />
        </NavLink>
        <button
          type="button"
          onClick={() => setQuickAddOpen(true)}
          className="app-btn-primary mt-3 flex min-h-[42px] shrink-0 items-center justify-center gap-2 px-3 text-sm"
        >
          <Plus aria-hidden="true" size={16} /> Quick Add
        </button>

        <nav aria-label="Primary navigation" className="mt-4 min-h-0 flex-1 space-y-3 overflow-y-auto p-1">
          {DESKTOP_NAV.map(({ label, items }) => (
            <div key={label} className="space-y-0.5">
              <div className="font-mono-score px-2.5 pb-1 text-[11px] font-medium text-[var(--facet-text-muted)]">{label}</div>
              {items.filter(item => isAdmin || !item.adminOnly).map(({ to, label: name, icon: Icon }) => (
                <NavLink key={to} to={to} end={to === '/'} className={railLinkClass}>
                  <Icon aria-hidden="true" className="size-4 shrink-0" /> {name}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="mt-2 flex shrink-0 items-center justify-between gap-2 border-t border-[var(--app-edge)] px-1 pt-3">
          <MemberIdentity member={member} connected={sseConnected} />
          <button type="button" onClick={() => void logout()} aria-label="Sign Out" title="Sign Out" className="app-btn-ghost grid size-9 shrink-0 place-items-center">
            <LogOut aria-hidden="true" size={16} />
          </button>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--app-edge)] bg-[var(--facet-surface)] px-4 lg:hidden">
        <NavLink to="/" className="flex min-w-0 items-center rounded-[10px] focus-visible:outline-[var(--app-accent-fg)]">
          <FacetLogo size="sm" variant="rail" animate={false} />
        </NavLink>
        <button
          type="button"
          onClick={() => setQuickAddOpen(true)}
          className="app-btn-primary inline-flex min-h-10 shrink-0 items-center gap-1.5 px-3 text-xs"
        >
          <Plus aria-hidden="true" size={15} /> Quick Add
        </button>
      </header>

      <main className="min-w-0 flex-1 pb-[calc(5rem+max(0.75rem,env(safe-area-inset-bottom)))] lg:pb-10">
        {!isOnline && (
          <StatusBanner tone="warning" compact className="rounded-none border-x-0 border-t-0">
            <div className="flex items-center justify-center gap-2">
              <WifiOff aria-hidden="true" className="size-3.5 shrink-0" />
              <span>Offline. Reconnect to save ratings and sync updates.</span>
            </div>
          </StatusBanner>
        )}
        <div className="mx-auto w-full max-w-[1380px] px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
          {children}
        </div>
      </main>

      <MobileNavigation />
    </div>
  );
}

function MobileNavigation() {
  const { member, sseConnected, logout } = useApp();
  const { pathname, key } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = MOBILE_MORE.some(item => pathname === item.to || pathname.startsWith(`${item.to}/`));

  useEffect(() => { setMoreOpen(false); }, [key]);

  useEffect(() => {
    if (!moreOpen) return;
    const desktop = window.matchMedia('(min-width: 64rem)');
    const closeOnDesktop = () => { if (desktop.matches) setMoreOpen(false); };
    closeOnDesktop();
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, [moreOpen]);

  return (
    <>
      <nav aria-label="Mobile navigation" className="safe-pb fixed inset-x-0 bottom-0 z-30 border-t border-[var(--app-edge)] bg-[var(--facet-surface)] lg:hidden">
        <div className="mx-auto grid min-h-14 max-w-lg grid-cols-5 gap-0.5 px-2 pt-1">
          {MOBILE_PRIMARY.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className={mobileLinkClass}>
              <Icon aria-hidden="true" size={19} /> <span>{label}</span>
            </NavLink>
          ))}
          <button
            type="button"
            className={mobileLinkClass}
            data-active={moreOpen || moreActive}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen(true)}
          >
            <MoreHorizontal aria-hidden="true" size={19} /> <span>More</span>
          </button>
        </div>
      </nav>

      <Dialog
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="Navigation"
        variant="sheet"
        footer={(
          <button type="button" className="app-btn-danger flex min-h-11 w-full items-center gap-2.5 px-3 text-sm" onClick={() => {
            setMoreOpen(false);
            void logout();
          }}>
            <LogOut aria-hidden="true" size={16} /> Sign Out
          </button>
        )}
      >
        <div className="border-b border-[var(--app-edge)] px-2.5 pb-3">
          <MemberIdentity member={member} connected={sseConnected} />
        </div>
        <nav aria-label="More destinations" className="space-y-0.5 pt-2">
          {MOBILE_MORE.filter(item => !item.adminOnly || member?.role === 'admin').map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} onClick={() => setMoreOpen(false)} className={`${railLinkClass} min-h-11`}>
              <Icon aria-hidden="true" className="size-4 shrink-0" /> {label}
            </NavLink>
          ))}
        </nav>
      </Dialog>
    </>
  );
}

function GlobalOverlays() {
  const { toasts, dismissToast, effectiveMotion } = useApp();
  const reducedMotion = effectiveMotion === 'reduced';
  return (
    <>
      <QuickAddModal />
      <div aria-live="polite" className="pointer-events-none fixed right-4 bottom-20 left-4 z-50 ml-auto flex max-w-sm flex-col items-end gap-2 lg:bottom-6">
        <AnimatePresence>
          {toasts.map(({ id, tone, message }) => (
            <motion.div
              key={id}
              data-tone={tone === 'error' ? 'danger' : tone}
              initial={reducedMotion ? false : { opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: 8, scale: 0.96 }}
              className="app-status-colors pointer-events-auto flex min-w-0 items-center justify-between gap-3 rounded-xl border py-1.5 pr-1.5 pl-3 text-xs font-medium shadow-[var(--app-shadow-floating)]"
            >
              <span className="min-w-0 [overflow-wrap:anywhere]">{message}</span>
              <button
                type="button"
                onClick={() => dismissToast(id)}
                aria-label="Dismiss notification"
                className="app-btn-ghost grid h-8 w-8 shrink-0 place-items-center text-inherit hover:bg-[color-mix(in_srgb,currentColor_10%,transparent)] hover:text-inherit"
              >
                <X aria-hidden="true" size={14} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
