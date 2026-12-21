import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  Compass,
  Layers,
  LogOut,
  MoreHorizontal,
  PackageOpen,
  Plus,
  Settings,
  ShieldCheck,
  Swords,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FacetLogo } from './FacetLogo';
import { QuickAddModal } from './QuickAddModal';
import { destinations } from './tabletop/tabletopConfig';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const BASE_DESTINATIONS: NavItem[] = destinations.map((item) => ({ ...item, adminOnly: item.to === '/admin' }));
const DESKTOP_NAV: NavItem[] = [
  { to: '/', label: 'Desk', icon: Compass },
  ...BASE_DESTINATIONS.slice(0, 4),
  { to: '/gacha', label: 'Gacha', icon: PackageOpen },
  ...BASE_DESTINATIONS.slice(4),
];

const MOBILE_PRIMARY = DESKTOP_NAV.slice(0, 5);

const MOBILE_MORE: NavItem[] = [
  { to: '/gacha', label: 'Gacha Packs', icon: PackageOpen },
  { to: '/versus', label: 'Versus Compare', icon: Swords },
  { to: '/tiers', label: 'Personal Tier List', icon: Layers },
  { to: '/achievements', label: 'Achievements & Badges', icon: Award },
  { to: '/settings', label: 'Themes & Settings', icon: Settings },
  { to: '/admin', label: 'Admin Console', icon: ShieldCheck, adminOnly: true },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  return (
    <>
      {pathname === '/' ? children : <DashboardLayout>{children}</DashboardLayout>}
      <GlobalOverlays />
    </>
  );
}

function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { member, isOnline, sseConnected, setQuickAddOpen, logout, effectiveMotion } = useApp();
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const isAdmin = member?.role === 'admin';
  const desktopItems = DESKTOP_NAV.filter((i) => !i.adminOnly || isAdmin);
  const moreItems = MOBILE_MORE.filter((i) => !i.adminOnly || isAdmin);

  return (
    <div className="min-h-[100dvh] flex flex-col lg:flex-row bg-[var(--facet-bg)] text-[var(--facet-text)]">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-[100dvh] border-r border-[var(--facet-border)] bg-[var(--facet-surface)]/75 backdrop-blur-xl p-4">
        <div className="flex items-center justify-between px-2 py-2">
          <NavLink to="/" aria-label="FACET Home">
            <FacetLogo size="md" />
          </NavLink>
        </div>

        <button
          type="button"
          onClick={() => setQuickAddOpen(true)}
          className="facet-btn-primary mt-4 flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm min-h-[44px]"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          Quick Add
        </button>

        <nav aria-label="Primary navigation" className="mt-5 flex-1 space-y-1 overflow-y-auto">
          {desktopItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors min-h-[42px] ${
                    isActive
                      ? 'bg-[var(--facet-accent)]/14 text-[var(--facet-accent)] font-semibold border border-[var(--facet-accent)]/25'
                      : 'text-[var(--facet-text-muted)] hover:bg-[var(--facet-surface-elevated)] hover:text-[var(--facet-text)]'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Member Footer */}
        <div className="mt-4 pt-3 border-t border-[var(--facet-border)] space-y-2">
          <div className="flex items-center justify-between px-2 text-xs">
            <div className="min-w-0">
              <div className="truncate font-semibold">{member?.displayName}</div>
              <div className="truncate text-[var(--facet-text-muted)]">@{member?.username}</div>
            </div>
            <span
              title={sseConnected ? 'Live updates connected' : 'Reconnecting live updates'}
              className={`h-2 w-2 rounded-full shrink-0 ${
                sseConnected ? 'bg-[var(--facet-accent)]' : 'bg-amber-400'
              }`}
            />
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[var(--facet-text-muted)] hover:bg-[var(--facet-surface-elevated)] hover:text-[var(--facet-text)]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-[var(--facet-border)] bg-[var(--facet-bg)]/90 backdrop-blur-xl px-4 h-14">
        <NavLink to="/" aria-label="FACET Home">
          <FacetLogo size="sm" animate={false} />
        </NavLink>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setQuickAddOpen(true)}
            className="facet-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs min-h-[38px]"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            Quick Add
          </button>
        </div>
      </header>

      {/* Main Content Stage */}
      <main className="flex-1 min-w-0 pb-24 lg:pb-10">
        {!isOnline && (
          <div className="bg-amber-500/15 border-b border-amber-500/35 px-4 py-2 text-xs text-amber-200 flex items-center justify-center gap-2">
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            <span>Offline mode — reconnect to save ratings or sync updates.</span>
          </div>
        )}
        <div className="mx-auto w-full max-w-[1380px] px-4 sm:px-6 lg:px-8 py-5 sm:py-7">
          {children}
        </div>
      </main>

      {/* Mobile Thumb-Friendly Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--facet-border)] bg-[var(--facet-surface)]/95 backdrop-blur-xl safe-pb"
      >
        <div className="grid grid-cols-6 h-16 max-w-lg mx-auto">
          {MOBILE_PRIMARY.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMoreOpen(false)}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 text-[10px] sm:text-[11px] font-medium transition-colors ${
                    isActive ? 'text-[var(--facet-accent)]' : 'text-[var(--facet-text-muted)]'
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
              moreOpen || ['/versus', '/tiers', '/achievements', '/settings', '/admin'].includes(location.pathname)
                ? 'text-[var(--facet-accent)]'
                : 'text-[var(--facet-text-muted)]'
            }`}
          >
            <MoreHorizontal className="h-5 w-5" />
            <span>More</span>
          </button>
        </div>
      </nav>

      {/* Mobile "More" Drawer */}
      <AnimatePresence>
        {moreOpen && (
          <div className="lg:hidden fixed inset-0 z-40 flex items-end" role="dialog" aria-modal="true">
            <motion.div
              initial={effectiveMotion === 'reduced' ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMoreOpen(false)}
              className="absolute inset-0 bg-black/65 backdrop-blur-xs"
            />
            <motion.div
              initial={effectiveMotion === 'reduced' ? false : { y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 340, damping: 32 }}
              className="facet-glass relative z-10 w-full rounded-t-3xl p-5 pb-24 space-y-2"
            >
              <div className="flex items-center justify-between pb-2 border-b border-[var(--facet-border)]">
                <div>
                  <div className="font-display font-bold">{member?.displayName}</div>
                  <div className="text-xs text-[var(--facet-text-muted)]">@{member?.username}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setMoreOpen(false)}
                  aria-label="Close menu"
                  className="flex h-10 w-10 items-center justify-center rounded-xl"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {moreItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.to}
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      navigate(item.to);
                    }}
                    className="flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium hover:bg-[var(--facet-surface-elevated)] min-h-[46px]"
                  >
                    <Icon className="h-5 w-5 text-[var(--facet-accent)]" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  void logout();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium text-red-300 hover:bg-red-500/10 min-h-[46px]"
              >
                <LogOut className="h-5 w-5" />
                <span>Sign Out</span>
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function GlobalOverlays() {
  const { toasts, dismissToast, effectiveMotion } = useApp();
  return (
    <>
      <QuickAddModal />
      <div
        aria-live="polite"
        className="fixed bottom-20 lg:bottom-6 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none"
      >
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={effectiveMotion === 'reduced' ? false : { opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              className={`pointer-events-auto flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-xs font-medium shadow-xl border ${
                t.tone === 'success'
                  ? 'bg-[#162116] border-[var(--facet-accent)]/50 text-[var(--facet-accent)]'
                  : t.tone === 'error'
                    ? 'bg-[#261418] border-red-500/50 text-red-200'
                    : 'bg-[var(--facet-surface-elevated)] border-[var(--facet-border)] text-[var(--facet-text)]'
              }`}
            >
              <span>{t.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss notification"
                className="opacity-70 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
