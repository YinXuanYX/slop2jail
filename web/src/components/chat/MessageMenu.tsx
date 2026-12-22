import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { Copy, Pencil, Reply, Trash2, type LucideIcon } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { ChatMessage } from '../../types/facet';

/** Keep in step with chatEmoji in internal/api/chat_action_handlers.go. */
const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🔥', '💀'];
const EDGE = 8;

interface MessageMenuProps {
  message: ChatMessage;
  /** The button or bubble the menu belongs to. */
  anchor: HTMLElement;
  canDelete: boolean;
  onClose: () => void;
  onReact: (emoji: string, on: boolean, from: HTMLElement) => void;
  onReply: () => void;
  onCopy: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function MessageMenu({ message, anchor, canDelete, onClose, onReact, onReply, onCopy, onEdit, onDelete }: MessageMenuProps) {
  const { effectiveMotion } = useApp();
  const menuRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ left: 0, top: 0, origin: 'top left' });
  const reduced = effectiveMotion === 'reduced';

  useLayoutEffect(() => {
    const menu = menuRef.current!;
    const at = anchor.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = menu;
    const alignRight = message.author.isMine;
    const left = alignRight ? at.right - width : at.left;
    const below = at.bottom + 6;
    const fitsBelow = below + height <= window.innerHeight - EDGE;
    setPlace({
      left: Math.max(EDGE, Math.min(left, window.innerWidth - width - EDGE)),
      top: fitsBelow ? below : Math.max(EDGE, at.top - height - 6),
      origin: `${fitsBelow ? 'top' : 'bottom'} ${alignRight ? 'right' : 'left'}`,
    });
    menu.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true });
  }, [anchor, message.author.isMine]);

  const dismiss = () => {
    onClose();
    anchor.focus({ preventScroll: true });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      dismiss();
      return;
    }
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const items = [...menuRef.current!.querySelectorAll<HTMLElement>('button')];
    const next = items.indexOf(document.activeElement as HTMLElement) + step;
    items[(next + items.length) % items.length].focus();
  };

  const item = (label: string, Icon: LucideIcon, action: () => void, className = '') => (
    <button
      type="button"
      role="menuitem"
      data-first={label === 'Reply' || undefined}
      onClick={() => {
        onClose();
        action();
      }}
      className={`flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-left text-sm font-semibold hover:bg-[var(--facet-surface-elevated)] focus-visible:bg-[var(--facet-surface-elevated)] focus-visible:outline-offset-[-2px] ${className}`}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {label}
    </button>
  );

  return createPortal(
    <div className="fixed inset-0 z-50" onKeyDown={onKeyDown}>
      <div
        aria-hidden="true"
        className="absolute inset-0"
        onClick={dismiss}
        onContextMenu={(event) => {
          event.preventDefault();
          dismiss();
        }}
      />
      <motion.div
        ref={menuRef}
        role="menu"
        aria-label="Message actions"
        style={{ left: place.left, top: place.top, transformOrigin: place.origin }}
        initial={reduced ? false : { opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 620, damping: 30 }}
        className="app-overlay absolute rounded-2xl p-1.5"
      >
        <div role="group" aria-label="React" className="mb-1 flex border-b border-[var(--app-edge)] pb-1.5">
          {REACTIONS.map((emoji, index) => {
            const mine = message.reactions.some((r) => r.emoji === emoji && r.mine);
            return (
              <motion.button
                key={emoji}
                type="button"
                role="menuitemcheckbox"
                aria-checked={mine}
                aria-label={`React with ${emoji}`}
                initial={reduced ? false : { opacity: 0, y: 12, scale: 0.4 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 560, damping: 20, delay: index * 0.022 }}
                whileHover={reduced ? undefined : { scale: 1.3, y: -5 }}
                whileTap={reduced ? undefined : { scale: 0.85 }}
                onClick={(event) => {
                  onReact(emoji, !mine, event.currentTarget);
                  onClose();
                }}
                className={`grid size-11 cursor-pointer place-items-center rounded-full text-[22px] leading-none ${mine ? 'bg-[var(--app-accent-tint)]' : ''}`}
              >
                {emoji}
              </motion.button>
            );
          })}
        </div>
        {item('Reply', Reply, onReply)}
        {message.body && item('Copy text', Copy, onCopy)}
        {message.author.isMine && item('Edit', Pencil, onEdit)}
        {canDelete && item('Delete', Trash2, onDelete, 'text-[var(--app-status-danger-fg)]')}
      </motion.div>
    </div>,
    document.body,
  );
}
