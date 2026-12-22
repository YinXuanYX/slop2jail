import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Compass, LogOut, MessagesSquare, MoreHorizontal, PackageOpen, Plus, WifiOff, X, type LucideIcon } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Member } from '../types/facet';
import { TagBanner } from './chat/TagBanner';
import { FacetLogo } from './FacetLogo';
import { QuickAddModal } from './QuickAddModal';
import { destinations, type Route } from './tabletop/tabletopConfig';
import { Dialog } from './ui/Dialog';
import { StatusBanner } from './ui/StatusBanner';

type NavRoute = '/' | '/chat' | '/gacha' | Route;

/** Same order as the dock on the desk, so nothing moves when an object is opened. */
const NAV_ROUTES: readonly NavRoute[] = [
  '/',
  '/dashboard',
  '/chat',
  '/people',
  '/random',
  '/gacha',
  '/leaderboard',
  '/versus',
  '/tiers',
  '/achievements',
  '/settings',
  '/admin',
];

function navItem(to: NavRoute) {
  if (to === '/') return { to, label: 'Desk', icon: Compass, adminOnly: false };
  if (to === '/chat') return { to, label: 'Chat', icon: MessagesSquare, adminOnly: false };
  if (to === '/gacha') return { to, label: 'Gacha', icon: PackageOpen, adminOnly: false };
  const destination = destinations.find((item) => item.to === to)!;
  return { ...destination, adminOnly: to === '/admin' };
}

const NAV = NAV_ROUTES.map(navItem);
const MOBILE_PRIMARY_ROUTES: readonly NavRoute[] = ['/', '/dashboard', '/chat', '/people'];
const MOBILE_PRIMARY = MOBILE_PRIMARY_ROUTES.map(navItem);
const MOBILE_MORE = NAV.filter((item) => !MOBILE_PRIMARY_ROUTES.includes(item.to));

const mobileLinkClass =
  'app-nav-link flex min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl text-xs leading-none font-semibold focus-visible:outline-offset-0';

/** Marks the chat icon: "@" and a count when someone tagged you or replied to you, a dot for other new messages. */
export function UnreadDot() {
  const { unseenMentions } = useApp();
  if (unseenMentions.length > 0) {
    return (
      <span
        key={unseenMentions.length}
        className="tag-badge absolute -top-3 -right-2 rounded-full bg-[var(--facet-accent)] px-1.5 text-[11px] leading-[17px] font-extrabold text-[var(--app-accent-ink)]"
      >
        <span aria-hidden="true">@{unseenMentions.length > 1 && unseenMentions.length}</span>
        <span className="sr-only">Someone tagged you or replied to you</span>
      </span>
    );
  }
  return (
    <span className="absolute -top-1 -right-1.5 size-2.5 rounded-full bg-[#ff6b6b] shadow-[0_0_0_2px_var(--facet-surface)]">
      <span className="sr-only">Unread messages</span>
    </span>
  );
}

function NavIcon({ to, icon: Icon, size }: { to: NavRoute; icon: LucideIcon; size: number }) {
  const { chatUnread, unseenMentions } = useApp();
  const { pathname } = useLocation();
  return (
    <span className="relative">
      <Icon aria-hidden="true" size={size} />
      {to === '/chat' && (chatUnread || unseenMentions.length > 0) && pathname !== '/chat' && <UnreadDot />}
    </span>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <>
      {pathname === '/' ? children : <StudioLayout>{children}</StudioLayout>}
      <GlobalOverlays />
    </>
  );
}

function MemberIdentity({ member, connected }: { member: Member | null; connected: boolean }) {
  if (!member) return null;
  const initial = [...(member.displayName.trim() || member.username)][0]?.toUpperCase();

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span
        aria-hidden="true"
        className="relative grid size-9 shrink-0 place-items-center rounded-full border border-[var(--app-edge)] bg-[var(--facet-surface-elevated)] text-sm font-bold text-[var(--app-secondary-fg)]"
      >
        {initial}
        <span
          className={`absolute -right-0.5 bottom-0 size-2.5 rounded-full border-2 border-[var(--facet-surface)] ${
            connected ? 'bg-[var(--app-accent-fg)]' : 'bg-[var(--app-status-warning-fg)]'
          }`}
        />
      </span>
      <div className="min-w-0" title={connected ? 'Live updates connected' : 'Reconnecting live updates'}>
        <div className="truncate text-sm font-semibold">{member.displayName}</div>
        <div className="truncate text-xs text-[var(--facet-text-muted)]">@{member.username}</div>
        <span className="sr-only">{connected ? 'Live updates connected' : 'Reconnecting live updates'}</span>
      </div>
    </div>
  );
}

function StudioLayout({ children }: { children: ReactNode }) {
  const { member, isOnline, sseConnected, setQuickAddOpen, logout, effectiveMotion } = useApp();
  const { pathname } = useLocation();
  // Chat scrolls inside itself, so it gets the whole screen between the top bar and the navigation.
  const fillsScreen = pathname === '/chat';

  return (
    <div data-motion={effectiveMotion} className={`studio flex flex-col ${fillsScreen ? 'h-[100dvh]' : 'min-h-[100dvh]'}`}>
      <header className="timber sticky top-0 z-30 lg:static">
        <div className="mx-auto flex h-14 w-full max-w-[1320px] items-center justify-between gap-3 px-4 sm:px-6 lg:h-[72px] lg:px-10">
          <NavLink to="/" aria-label="Back to the desk" className="flex min-w-0 items-center rounded-lg">
            <FacetLogo size="sm" variant="rail" animate={false} />
          </NavLink>
          <div className="flex items-center gap-3 sm:gap-5">
            <button
              type="button"
              onClick={() => setQuickAddOpen(true)}
              className="app-btn-primary inline-flex min-h-9 shrink-0 items-center gap-1.5 px-3.5 text-sm"
            >
              <Plus aria-hidden="true" className="size-4" />
              <span>Quick Add</span>
            </button>
            <div className="hidden items-center gap-1.5 lg:flex">
              <MemberIdentity member={member} connected={sseConnected} />
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Sign Out"
                title="Sign Out"
                className="app-btn-ghost grid size-9 shrink-0 place-items-center"
              >
                <LogOut aria-hidden="true" size={16} />
              </button>
            </div>
          </div>
        </div>
      </header>

      <main
        className={`mat min-w-0 flex-1 ${
          fillsScreen
            ? 'flex min-h-0 flex-col pb-[calc(57px+max(0.75rem,env(safe-area-inset-bottom)))] lg:pb-[100px]'
            : 'pb-[calc(5.5rem+max(0.75rem,env(safe-area-inset-bottom)))] lg:pb-32'
        }`}
      >
        {!isOnline && (
          <StatusBanner tone="warning" compact className="rounded-none border-x-0 border-t-0">
            <div className="flex items-center justify-center gap-2">
              <WifiOff aria-hidden="true" className="size-3.5 shrink-0" />
              <span>Offline. Reconnect to save ratings and sync updates.</span>
            </div>
          </StatusBanner>
        )}
        {fillsScreen ? (
          <div className="mx-auto flex min-h-0 w-full max-w-[1600px] flex-1 flex-col lg:px-6 lg:pt-4">{children}</div>
        ) : (
          <div className="mx-auto w-full max-w-[1320px] px-4 pt-6 sm:px-6 sm:pt-9 lg:px-10">
            {children}
            <div aria-hidden="true" className="mt-16 hidden items-end gap-5 lg:flex">
              <span className="ruler flex-1" />
              <span className="text-xs font-semibold tracking-[0.08em] text-[var(--print)]">
                FACET // STUDIO 05
              </span>
            </div>
          </div>
        )}
      </main>

      <Dock />
      <MobileNavigation />
    </div>
  );
}

function Dock() {
  const { member, effectiveMotion } = useApp();
  const items = NAV.filter((item) => !item.adminOnly || member?.role === 'admin');

  return (
    <nav
      aria-label="Primary navigation"
      className="dock fixed bottom-[22px] left-1/2 z-30 max-w-[calc(100%-24px)] -translate-x-1/2 max-lg:hidden"
    >
      {items.map(({ to, label, icon }) => (
        <NavLink key={to} to={to} end={to === '/'}>
          {({ isActive }) => (
            <>
              {isActive && (
                <motion.span
                  aria-hidden="true"
                  layoutId="dock-active"
                  className="dock-active"
                  transition={
                    effectiveMotion === 'reduced'
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 420, damping: 36 }
                  }
                />
              )}
              <NavIcon to={to} icon={icon} size={17} />
              <span>{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

function MobileNavigation() {
  const { member, sseConnected, logout } = useApp();
  const { pathname, key } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = MOBILE_MORE.some((item) => pathname === item.to || pathname.startsWith(`${item.to}/`));

  useEffect(() => {
    setMoreOpen(false);
  }, [key]);

  useEffect(() => {
    if (!moreOpen) return;
    const desktop = window.matchMedia('(min-width: 64rem)');
    const closeOnDesktop = () => {
      if (desktop.matches) setMoreOpen(false);
    };
    closeOnDesktop();
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, [moreOpen]);

  return (
    <>
      <nav aria-label="Mobile navigation" className="safe-pb fixed inset-x-0 bottom-0 z-30 border-t border-[var(--app-edge)] bg-[var(--facet-surface)] shadow-[0_-10px_24px_-12px_rgb(0_0_0/0.6)] lg:hidden">
        <div className="mx-auto grid min-h-14 max-w-lg grid-cols-5 gap-0.5 px-2 pt-1">
          {MOBILE_PRIMARY.map(({ to, label, icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className={mobileLinkClass}>
              <NavIcon to={to} icon={icon} size={19} /> <span>{label}</span>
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
          <button
            type="button"
            className="app-btn-danger flex min-h-11 w-full items-center gap-2.5 px-3 text-sm"
            onClick={() => {
              setMoreOpen(false);
              void logout();
            }}
          >
            <LogOut aria-hidden="true" size={16} /> Sign Out
          </button>
        )}
      >
        <div className="border-b border-[var(--app-edge)] px-2.5 pb-3">
          <MemberIdentity member={member} connected={sseConnected} />
        </div>
        <nav aria-label="More destinations" className="grid grid-cols-2 gap-1 pt-3">
          {MOBILE_MORE.filter((item) => !item.adminOnly || member?.role === 'admin').map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} onClick={() => setMoreOpen(false)} className="app-nav-link flex min-h-12 items-center gap-3 rounded-xl px-3 text-base font-semibold">
              <Icon aria-hidden="true" className="size-5 shrink-0" />
              <span className="truncate">{label}</span>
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
      <TagBanner />
      <div aria-live="polite" className="pointer-events-none fixed right-4 bottom-20 left-4 z-50 ml-auto flex max-w-sm flex-col items-end gap-2 lg:bottom-28">
        <AnimatePresence>
          {toasts.map(({ id, tone, message }) => (
            <motion.div
              key={id}
              data-tone={tone === 'error' ? 'danger' : tone}
              initial={reducedMotion ? false : { opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: 8, scale: 0.96 }}
              className="app-status-colors pointer-events-auto flex min-w-0 items-center justify-between gap-3 rounded-xl border py-1.5 pr-1.5 pl-3 text-sm font-medium shadow-[var(--app-shadow-floating)]"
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
