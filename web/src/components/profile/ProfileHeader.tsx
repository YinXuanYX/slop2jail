import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Camera,
  Edit3,
  Flag,
  Link2,
  MoreHorizontal,
  Swords,
} from 'lucide-react';
import { Avatar } from '../Avatar';
import { Medal } from '../studio/Medal';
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
    <div className="space-y-5">
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/people"
          className="app-btn-ghost inline-flex min-h-10 items-center gap-1.5 px-2.5 text-[15px] font-semibold"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to People
        </Link>

        <div className="flex items-center gap-2">
          <Link
            to={`/versus?ids=${encodeURIComponent(profile.id)}`}
            className="app-btn-secondary inline-flex min-h-10 items-center gap-1.5 px-3.5 text-sm"
          >
            <Swords aria-hidden="true" className="size-4 text-[var(--app-secondary-fg)]" />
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
              className="app-btn-secondary inline-flex min-h-10 items-center gap-1.5 px-3.5 text-sm"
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
                className="paper sheet absolute right-0 z-30 mt-1.5 w-60 p-1.5"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runMenuAction(onOpenAvatar)}
                  className="app-btn-ghost flex min-h-11 w-full items-center gap-2.5 px-3 text-left text-[15px] font-medium text-[var(--facet-text)]"
                >
                  <Edit3 aria-hidden="true" className="size-4 text-[var(--facet-text-muted)]" />
                  Customize Avatar
                </button>
                {profile.canEdit && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(onOpenEdit)}
                      className="app-btn-ghost flex min-h-11 w-full items-center gap-2.5 px-3 text-left text-[15px] font-medium text-[var(--facet-text)]"
                    >
                      <Edit3 aria-hidden="true" className="size-4 text-[var(--facet-text-muted)]" />
                      Edit Profile
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuAction(onOpenPhoto)}
                      className="app-btn-ghost flex min-h-11 w-full items-center gap-2.5 px-3 text-left text-[15px] font-medium text-[var(--facet-text)]"
                    >
                      <Camera aria-hidden="true" className="size-4 text-[var(--facet-text-muted)]" />
                      Photo
                    </button>
                  </>
                )}

                {isAdmin && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => runMenuAction(onOpenLinkMember)}
                    className="app-btn-ghost flex min-h-11 w-full items-center gap-2.5 px-3 text-left text-[15px] font-medium text-[var(--facet-text)]"
                  >
                    <Link2 aria-hidden="true" className="size-4 text-[var(--app-secondary-fg)]" />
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
                  className="app-btn-ghost flex min-h-11 w-full items-center gap-2.5 px-3 text-left text-[15px] font-medium text-[var(--app-status-danger-fg)]"
                >
                  <Flag aria-hidden="true" className="size-3.5" />
                  Report / Remove
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <section
        data-still
        className="roster-card paper"
        style={{ '--stock': profile.categoryColor || undefined } as CSSProperties}
      >
        <div className="sheet p-5 sm:p-8">
          <div className="rule flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pb-2 text-[15px] font-semibold">
            <span>{metaLabels.join(', ') || 'Uncategorized'}</span>
            <span>
              {blindMode
                ? 'Group count hidden (Blind Mode)'
                : `${ratingCount} active ${ratingCount === 1 ? 'rating' : 'ratings'}`}
            </span>
          </div>

          <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:gap-8">
            <button
              type="button"
              onClick={onOpenAvatar}
              aria-label={`Customize avatar for ${profile.displayName}`}
              className="group relative size-36 shrink-0 cursor-pointer self-start rounded sm:size-52"
            >
              <Avatar
                decorative
                seed={profile.avatarSeed}
                name={profile.displayName}
                avatarUrl={profile.avatarUrl}
                hasAvatar={profile.hasAvatar}
                className="!size-full"
              />
              <span className="absolute inset-x-0 bottom-0 rounded-b bg-[#232437]/85 py-1.5 text-center text-sm font-semibold text-[#f8f5ec] transition-opacity group-focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                Edit avatar
              </span>
            </button>

            <div className="flex min-w-0 flex-1 flex-col">
              <h1 className="font-display text-[clamp(2rem,5vw,3.75rem)] leading-[0.98] font-extrabold tracking-[-0.04em] [overflow-wrap:anywhere]">
                {profile.displayName} <GenderIcon gender={profile.gender} />
              </h1>
              {profile.nickname && (
                <p className="mt-2 text-lg text-[var(--facet-text-muted)]">“{profile.nickname}”</p>
              )}

              {profile.description && (
                <p className="mt-4 max-w-[60ch] text-[17px] leading-relaxed">{profile.description}</p>
              )}

              {profile.tags.length > 0 && (
                <p className="mt-3 flex flex-wrap gap-x-3 text-[15px] text-[var(--facet-text-muted)]">
                  {profile.tags.map((tag) => (
                    <span key={tag}>#{tag}</span>
                  ))}
                </p>
              )}

              <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-4 pt-6">
                {!profile.isSelfLinked && (
                  <button
                    type="button"
                    onClick={onToggleEditor}
                    className="app-btn-primary inline-flex min-h-12 items-center justify-center px-6 text-base whitespace-nowrap"
                  >
                    {showEditor ? 'Hide Rating Editor' : myRating ? 'Edit Your Rating' : 'Rate Profile'}
                  </button>
                )}
                {myRating && <span className="stamp text-base">Rated</span>}
                <span className="text-sm text-[var(--facet-text-muted)]">
                  Added by {profile.creatorName}
                  {profile.linkedMemberId ? ', linked to a member account' : ''}
                </span>
              </div>
            </div>
          </div>

          {earnedBadges.length > 0 && (
            <ul className="mt-7 flex flex-wrap gap-x-7 gap-y-3 border-t border-[var(--app-edge-strong)] pt-5">
              {earnedBadges.map((badge, index) => (
                <li key={badge.key} title={badge.description} className="flex items-center gap-2.5 text-[15px] font-semibold">
                  <Medal earned index={index} className="size-9" />
                  {badge.title}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
