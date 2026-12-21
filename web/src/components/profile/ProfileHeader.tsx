import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  Camera,
  CheckCircle2,
  Edit3,
  Flag,
  Link2,
  MoreHorizontal,
  Swords,
} from 'lucide-react';
import { Avatar } from '../Avatar';
import { GenderIcon } from '../GenderIcon';
import { genderLabel } from '../../lib/genders';
import type { MyRating, ProfileBadge, ProfileDetailResponse, ProfileStats } from '../../types/facet';

interface ProfileHeaderProps {
  profile: ProfileDetailResponse['profile'];
  stats: ProfileStats | null;
  myRating: MyRating | null;
  badges: ProfileBadge[];
  blindMode: boolean;
  showEditor: boolean;
  isAdmin: boolean;
  onToggleEditor: () => void;
  onOpenEdit: () => void;
  onOpenPhoto: () => void;
  onOpenAvatar: () => void;
  onOpenReport: () => void;
  onOpenLinkMember: () => void;
  actionsTriggerRef?: RefObject<HTMLElement | null>;
}

export function ProfileHeader({
  profile,
  stats,
  myRating,
  badges,
  blindMode,
  showEditor,
  isAdmin,
  onToggleEditor,
  onOpenEdit,
  onOpenPhoto,
  onOpenAvatar,
  onOpenReport,
  onOpenLinkMember,
  actionsTriggerRef,
}: ProfileHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);

  const setTriggerRef = (node: HTMLButtonElement | null) => {
    menuTriggerRef.current = node;
    if (actionsTriggerRef) {
      actionsTriggerRef.current = node;
    }
  };

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuTriggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  // Menu items unmount when a dialog opens, so dialogs restore focus to the trigger instead.
  useEffect(() => {
    if (!menuOpen) return;
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [menuOpen]);

  const focusMenuItem = (event: ReactKeyboardEvent<HTMLElement>) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    if (items.length === 0) return;

    const activeIndex = items.indexOf(document.activeElement as HTMLElement);
    let nextIndex: number;
    switch (event.key) {
      case 'ArrowDown':
        nextIndex = activeIndex < 0 ? 0 : (activeIndex + 1) % items.length;
        break;
      case 'ArrowUp':
        nextIndex = activeIndex <= 0 ? items.length - 1 : activeIndex - 1;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = items.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    items[nextIndex]?.focus();
  };

  const ratingCount = stats?.ratingCount ?? 0;
  const earnedBadges = blindMode ? [] : badges.filter((b) => b.earned);
  const metaLabels = [
    profile.categoryName || '',
    profile.gender && !['male', 'female', 'unspecified'].includes(profile.gender) ? genderLabel(profile.gender) : '',
  ].filter(Boolean);

  const runMenuAction = (action: () => void) => {
    setMenuOpen(false);
    // Menu items unmount as soon as a dialog opens, so park focus on the persistent
    // trigger first — that is what the dialog restores to when it closes.
    menuTriggerRef.current?.focus({ preventScroll: true });
    action();
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/people"
          className="app-btn-ghost inline-flex min-h-9 items-center gap-1.5 px-2.5 text-xs font-semibold"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to People
        </Link>

        <div className="flex items-center gap-2">
          <Link
            to={`/versus?ids=${encodeURIComponent(profile.id)}`}
            className="app-btn-secondary inline-flex min-h-9 items-center gap-1.5 px-3 text-xs"
          >
            <Swords aria-hidden="true" className="size-3.5 text-[var(--app-secondary-fg)]" />
            Compare
          </Link>

          <div ref={menuContainerRef} className="relative">
            <button
              ref={setTriggerRef}
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                  event.preventDefault();
                  setMenuOpen(true);
                }
              }}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="app-btn-secondary inline-flex min-h-9 items-center gap-1.5 px-3 text-xs"
            >
              <MoreHorizontal aria-hidden="true" className="size-4" />
              Actions
            </button>

            {menuOpen && (
              <div
                ref={menuRef}
                role="menu"
                aria-label="Profile actions"
                onKeyDown={focusMenuItem}
                className="app-overlay absolute right-0 z-30 mt-1.5 w-52 rounded-xl p-1.5"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onOpenAvatar)}
                  className="app-btn-ghost flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-xs font-medium text-[var(--facet-text)]"
                >
                  <Edit3 aria-hidden="true" className="size-3.5 text-[var(--facet-text-muted)]" />
                  Customize Avatar
                </button>
                {profile.canEdit && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(onOpenEdit)}
                      className="app-btn-ghost flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-xs font-medium text-[var(--facet-text)]"
                    >
                      <Edit3 aria-hidden="true" className="size-3.5 text-[var(--facet-text-muted)]" />
                      Edit Profile
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(onOpenPhoto)}
                      className="app-btn-ghost flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-xs font-medium text-[var(--facet-text)]"
                    >
                      <Camera aria-hidden="true" className="size-3.5 text-[var(--facet-text-muted)]" />
                      Photo
                    </button>
                  </>
                )}

                {isAdmin && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(onOpenLinkMember)}
                    className="app-btn-ghost flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-xs font-medium text-[var(--facet-text)]"
                  >
                    <Link2 aria-hidden="true" className="size-3.5 text-[var(--app-secondary-fg)]" />
                    Link Member
                  </button>
                )}

                {(profile.canEdit || isAdmin) && (
                  <div className="my-1 border-t border-[var(--app-edge)]" role="separator" />
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onOpenReport)}
                  className="app-btn-ghost flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-xs font-medium text-[var(--app-status-danger-fg)]"
                >
                  <Flag aria-hidden="true" className="size-3.5" />
                  Report / Remove
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <section className="app-panel">
        <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
          <div className="flex min-w-0 flex-1 items-start gap-4">
            <button
              type="button"
              onClick={onOpenAvatar}
              aria-label={`Customize avatar for ${profile.displayName}`}
              className="group flex shrink-0 flex-col items-center gap-1.5 rounded-xl focus-visible:outline-[var(--app-accent-fg)]"
            >
              <Avatar
                decorative
                seed={profile.avatarSeed}
                name={profile.displayName}
                avatarUrl={profile.avatarUrl}
                hasAvatar={profile.hasAvatar}
                size="lg"
              />
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--app-accent-fg)]">
                <Edit3 aria-hidden="true" className="size-3" /> Edit avatar
              </span>
            </button>

            <div className="min-w-0 flex-1">
              {metaLabels.length > 0 && (
                <p className="font-mono-score mb-1 text-[11px] font-medium tracking-[0.06em] text-[var(--facet-text-muted)] uppercase">
                  {metaLabels.join(' · ')}
                </p>
              )}

              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <h1 className="font-display text-2xl leading-tight font-bold tracking-[-0.025em] [overflow-wrap:anywhere] sm:text-3xl">
                  {profile.displayName}{' '}<GenderIcon gender={profile.gender} />
                </h1>
                {profile.nickname && (
                  <span className="text-sm text-[var(--facet-text-muted)] sm:text-base">
                    "{profile.nickname}"
                  </span>
                )}
              </div>

              {profile.description && (
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--facet-text-muted)]">
                  {profile.description}
                </p>
              )}

              {(profile.tags.length > 0 || earnedBadges.length > 0) && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {profile.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md border border-[var(--app-edge)] bg-[var(--facet-bg)] px-2 py-0.5 text-xs text-[var(--facet-text-muted)]"
                    >
                      #{tag}
                    </span>
                  ))}
                  {earnedBadges.map((badge) => (
                    <span
                      key={badge.key}
                      title={badge.description}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--app-edge)] bg-[var(--app-accent-tint)] px-2 py-0.5 text-xs font-semibold text-[var(--app-accent-tint-fg)]"
                    >
                      <Award aria-hidden="true" className="size-3.5" />
                      {badge.title}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {!profile.isSelfLinked && (
            <div className="flex shrink-0 sm:flex-col sm:items-end">
              <button
                type="button"
                onClick={onToggleEditor}
                className="app-btn-primary inline-flex min-h-11 w-full items-center justify-center px-5 text-sm whitespace-nowrap sm:w-auto"
              >
                {showEditor ? 'Hide Rating Editor' : myRating ? 'Edit Your Rating' : 'Rate Profile'}
              </button>
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-[var(--app-edge)] px-5 py-3 text-xs text-[var(--facet-text-muted)] sm:px-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-mono-score font-medium text-[var(--facet-text)]">
              {blindMode
                ? 'Group count hidden (Blind Mode)'
                : `${ratingCount} active ${ratingCount === 1 ? 'rating' : 'ratings'}`}
            </span>
            <span aria-hidden="true">·</span>
            <span>Added by {profile.creatorName}</span>
            {profile.linkedMemberId && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-medium text-[var(--app-secondary-fg)]">
                  <Link2 aria-hidden="true" className="size-3.5" />
                  Linked member
                </span>
              </>
            )}
          </div>

          {myRating && (
            <span className="inline-flex items-center gap-1 font-medium text-[var(--app-accent-fg)]">
              <CheckCircle2 aria-hidden="true" className="size-3.5" />
              Rated by you
            </span>
          )}
        </footer>
      </section>
    </div>
  );
}
