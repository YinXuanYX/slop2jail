import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { burst } from '../../lib/tagEffects';
import type { ChatMessage } from '../../types/facet';
import { MessageText } from './MessageText';

const attachmentNames = (message: ChatMessage) => message.attachments.map((a) => a.name).join(', ');

const SHOWN_MS = 8000;

const watchVisibility = (onChange: () => void) => {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
};

/** Someone tagged you while you were on another page: a paper tag drops in on a string. */
export function TagBanner() {
  const { newTag, dismissTag, unseenMentions } = useApp();
  const { pathname } = useLocation();
  // Waits for the tab to be looked at, so the tag never comes and goes unnoticed.
  const visible = useSyncExternalStore(watchVisibility, () => !document.hidden);
  const shown = newTag && visible && pathname !== '/chat' && unseenMentions.includes(newTag.id) ? newTag : null;

  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-4 top-0 z-60 flex justify-center">
      <AnimatePresence mode="wait">
        {shown && <PaperTag key={shown.id} message={shown} onClose={dismissTag} />}
      </AnimatePresence>
    </div>
  );
}

function PaperTag({ message, onClose }: { message: ChatMessage; onClose: () => void }) {
  const { effectiveMotion } = useApp();
  const navigate = useNavigate();
  const stampRef = useRef<HTMLSpanElement>(null);
  const [held, setHeld] = useState(false);
  const reduced = effectiveMotion === 'reduced';
  const { displayName } = message.author;

  useEffect(() => {
    if (held) return;
    const timer = window.setTimeout(onClose, SHOWN_MS);
    return () => window.clearTimeout(timer);
  }, [held, onClose]);

  useEffect(() => {
    const timer = window.setTimeout(() => stampRef.current && burst(stampRef.current, effectiveMotion, 26), 620);
    return () => window.clearTimeout(timer);
  }, [effectiveMotion]);

  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { y: -260, rotate: -20 }}
      animate={reduced ? { opacity: 1 } : { y: 0, rotate: 0 }}
      exit={reduced ? { opacity: 0 } : { y: -260, rotate: 7, transition: { duration: 0.28, ease: [0.5, 0, 0.9, 0.5] } }}
      transition={{
        y: { type: 'spring', stiffness: 210, damping: 19 },
        rotate: { type: 'spring', stiffness: 62, damping: 4.2 },
      }}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className="paper-tag paper pointer-events-auto relative w-full max-w-88"
    >
      <span aria-hidden="true" className="paper-tag-string" />
      <button
        type="button"
        onClick={() => {
          onClose();
          navigate('/chat');
        }}
        className="paper-tag-card flex w-full cursor-pointer items-start gap-3 px-4 pt-9 pb-4 text-left"
      >
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--facet-surface-elevated)] text-base font-bold text-[var(--app-secondary-fg)]"
        >
          {[...displayName][0]?.toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block pr-6 text-base leading-snug font-bold [overflow-wrap:anywhere]">
            {displayName}{' '}
            <motion.span
              ref={stampRef}
              className="stamp ml-1"
              initial={reduced ? false : { scale: 2.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.5, type: 'spring', stiffness: 700, damping: 24 }}
            >
              {message.replyTo?.author?.isMine ? 'replied to you' : 'tagged you'}
            </motion.span>
          </span>
          <span className="mt-1 line-clamp-2 text-sm leading-relaxed [overflow-wrap:anywhere]">
            {message.body ? <MessageText message={message} /> : attachmentNames(message)}
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={onClose}
        aria-label="Dismiss"
        className="app-btn-ghost absolute top-[calc(var(--string)+6px)] right-1.5 grid size-9 place-items-center"
      >
        <X aria-hidden="true" size={15} />
      </button>
    </motion.div>
  );
}
