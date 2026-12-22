import { AnimatePresence, motion, useMotionValue, useTransform } from 'motion/react';
import { MoreHorizontal, Reply } from 'lucide-react';
import type { ChatMessage, ChatQuote } from '../../types/facet';
import { AttachmentList } from './AttachmentList';
import { MessageText, TagReveal } from './MessageText';

const TOUCH = window.matchMedia('(pointer: coarse)').matches;
/** How far a finger has to pull a message before letting go replies to it. */
const SWIPE_PX = 64;

const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { timeStyle: 'short' });

interface MessageRowProps {
  message: ChatMessage;
  startsGroup: boolean;
  menuOpen: boolean;
  onMenu: (anchor: HTMLElement) => void;
  onReply: () => void;
  onReact: (emoji: string, on: boolean, from: HTMLElement) => void;
  onShowOriginal: (id: number) => void;
}

export function MessageRow({ message, startsGroup, menuOpen, onMenu, onReply, onReact, onShowOriginal }: MessageRowProps) {
  const { isMine, displayName } = message.author;
  const tagsMe = message.mentions.some((m) => m.isMe);
  const from = isMine ? 'you' : displayName;

  // Messages are pulled towards the middle of the screen.
  const direction = isMine ? -1 : 1;
  const pull = useMotionValue(0);
  const hint = useTransform(pull, [0, direction * SWIPE_PX * 0.5], [0, 1]);

  return (
    <div className={`group flex gap-2.5 ${isMine ? 'flex-row-reverse' : ''} ${startsGroup ? 'mt-3' : 'mt-1'}`}>
      {!isMine && (
        <span
          aria-hidden="true"
          className={`grid size-9 shrink-0 place-items-center rounded-full bg-[var(--facet-surface-elevated)] text-sm font-bold text-[var(--app-secondary-fg)] ${startsGroup ? '' : 'invisible'}`}
        >
          {[...displayName][0]?.toUpperCase()}
        </span>
      )}
      <div className={`flex max-w-[82%] min-w-0 flex-col sm:max-w-[70%] ${isMine ? 'items-end' : 'items-start'}`}>
        {startsGroup && (
          <p className="mb-1 text-sm text-[var(--facet-text-muted)]">
            <span className="font-bold text-[var(--facet-text)]">{isMine ? 'You' : displayName}</span>{' '}
            <time dateTime={message.createdAt}>{timeLabel(message.createdAt)}</time>
          </p>
        )}
        {(message.body || message.replyTo) && (
          <div className="relative max-w-full">
            {TOUCH && (
              <motion.span
                aria-hidden="true"
                style={{ opacity: hint, scale: hint }}
                className={`absolute top-1/2 -mt-4 grid size-8 place-items-center rounded-full bg-[var(--facet-accent)] text-[var(--app-accent-ink)] ${isMine ? 'right-0' : 'left-0'}`}
              >
                <Reply className="size-4" />
              </motion.span>
            )}
            <motion.div
              style={{ x: pull }}
              drag={TOUCH ? 'x' : false}
              dragDirectionLock
              dragSnapToOrigin
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={isMine ? { left: 0.5, right: 0 } : { left: 0, right: 0.5 }}
              onDragEnd={(_, info) => {
                if (info.offset.x * direction > SWIPE_PX) onReply();
              }}
              onContextMenu={(event) => {
                // Long press on a phone. A right click keeps the browser's own menu.
                if (!TOUCH) return;
                event.preventDefault();
                onMenu(event.currentTarget);
              }}
              className="relative"
            >
              <div
                data-bubble
                title={new Date(message.createdAt).toLocaleString()}
                className={`rounded-lg px-3.5 py-2 text-base leading-snug whitespace-pre-wrap [overflow-wrap:anywhere] ${
                  isMine ? 'bg-[var(--facet-accent)] text-[var(--app-accent-ink)]' : 'paper sheet'
                } ${tagsMe ? 'tags-me' : ''} ${TOUCH ? 'select-none' : ''}`}
              >
                <TagReveal message={message}>
                  {message.replyTo && <Quote quote={message.replyTo} tagsMe={tagsMe} onShow={onShowOriginal} />}
                  <MessageText message={message} />
                </TagReveal>
                {message.editedAt && (
                  <span title={new Date(message.editedAt).toLocaleString()} className="ml-2 text-xs opacity-65">
                    edited
                  </span>
                )}
              </div>
            </motion.div>
          </div>
        )}
        <AttachmentList attachments={message.attachments} alignEnd={isMine} />
        <Reactions message={message} onReact={onReact} />
      </div>
      <div
        className={`flex shrink-0 items-center self-start focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-60 ${
          isMine ? 'flex-row-reverse' : ''
        } ${startsGroup ? 'mt-6' : ''} ${menuOpen ? '' : 'opacity-0'}`}
      >
        <button
          type="button"
          onClick={onReply}
          aria-label={`Reply to ${from}`}
          title="Reply"
          className="app-btn-ghost grid size-9 place-items-center pointer-coarse:hidden"
        >
          <Reply aria-hidden="true" className="size-4" />
        </button>
        <button
          type="button"
          onClick={(event) => onMenu(event.currentTarget)}
          aria-label={`Actions for message from ${from}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          title="More"
          className="app-btn-ghost grid size-9 place-items-center"
        >
          <MoreHorizontal aria-hidden="true" className="size-4" />
        </button>
      </div>
    </div>
  );
}

function Quote({ quote, tagsMe, onShow }: { quote: ChatQuote; tagsMe: boolean; onShow: (id: number) => void }) {
  if (!quote.author) {
    return <span className="chat-quote block text-sm italic opacity-75">Original message was deleted</span>;
  }
  const { isMine, displayName } = quote.author;
  return (
    <button type="button" onClick={() => onShow(quote.id)} aria-label={`Show the original from ${isMine ? 'you' : displayName}`} className="chat-quote block w-full cursor-pointer text-left text-sm">
      <span className={`tag-name ${isMine && tagsMe ? 'marker' : ''}`}>{isMine ? 'You' : displayName}</span>
      <span className="line-clamp-2 opacity-80">
        <QuoteText quote={quote} />
      </span>
    </button>
  );
}

/** One or two lines standing in for a whole message. */
export function QuoteText({ quote }: { quote: Pick<ChatQuote, 'body' | 'mentions' | 'attachmentName'> }) {
  return quote.body ? <MessageText message={quote} plain /> : quote.attachmentName;
}

function Reactions({ message, onReact }: Pick<MessageRowProps, 'message' | 'onReact'>) {
  return (
    <ul aria-label="Reactions" className="flex flex-wrap gap-1.5 empty:hidden">
      <AnimatePresence initial={false}>
        {message.reactions.map(({ emoji, names, mine }) => (
          <motion.li
            key={emoji}
            initial={{ scale: 0, rotate: -25 }}
            animate={{ scale: 1, rotate: 0 }}
            exit={{ scale: 0, opacity: 0, transition: { duration: 0.12 } }}
            transition={{ type: 'spring', stiffness: 560, damping: 17 }}
            className="mt-1.5"
          >
            <button
              type="button"
              aria-pressed={mine}
              aria-label={`${emoji} from ${names.join(', ')}`}
              title={names.join(', ')}
              onClick={(event) => onReact(emoji, !mine, event.currentTarget)}
              className={`flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-sm font-bold tabular-nums transition-transform active:scale-90 ${
                mine
                  ? 'border-[var(--app-accent-fg)] bg-[var(--app-accent-tint)]'
                  : 'border-[var(--app-edge)] bg-[var(--facet-surface-elevated)] hover:border-[var(--app-edge-strong)]'
              }`}
            >
              <span aria-hidden="true" className="text-base leading-none">{emoji}</span>
              <motion.span key={names.length} initial={{ y: -9, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
                {names.length}
              </motion.span>
            </button>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
