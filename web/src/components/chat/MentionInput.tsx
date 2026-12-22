import { useEffect, useId, useLayoutEffect, useRef, useState, type ClipboardEvent, type RefObject } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useApp } from '../../context/AppContext';
import { matchMembers, mentionQuery, splitMentions } from '../../lib/mentions';
import { burst } from '../../lib/tagEffects';
import type { ChatMention } from '../../types/facet';

const BOX = 'app-input field-sizing-content max-h-36 min-h-12 min-w-0 px-4 py-3 text-base leading-snug [grid-area:1/1]';

interface MentionInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onPaste: (event: ClipboardEvent<HTMLTextAreaElement>) => void;
  members: ChatMention[];
  inputRef: RefObject<HTMLTextAreaElement | null>;
  /** Escape, while no member list is open. */
  onCancel: () => void;
  /** Arrow up in an empty box. */
  onEditLast: () => void;
}

/** The message box. Typing "@" opens a list of members, and finished tags light up in the text. */
export function MentionInput({ value, onChange, onSubmit, onPaste, members, inputRef, onCancel, onEditLast }: MentionInputProps) {
  const { effectiveMotion } = useApp();
  const listId = useId();
  const mirrorRef = useRef<HTMLDivElement>(null);
  /** Where the caret goes once the picked name is in the text. */
  const caretRef = useRef<number | null>(null);
  const [caret, setCaret] = useState(0);
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(0);
  /** Position of the "@" whose list was closed with Escape. */
  const [closedAt, setClosedAt] = useState<number | null>(null);

  const typing = focused ? mentionQuery(value, caret) : null;
  const matches = typing && typing.start !== closedAt ? matchMembers(members, typing.query) : [];
  const open = matches.length > 0;
  const activeIndex = Math.min(active, matches.length - 1);
  const query = typing?.query;

  useEffect(() => setActive(0), [query]);

  useEffect(() => {
    if (typing === null) setClosedAt(null);
  }, [typing]);

  useEffect(() => {
    if (open) document.getElementById(`${listId}-${activeIndex}`)?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex, listId]);

  useLayoutEffect(() => {
    if (caretRef.current === null) return;
    inputRef.current!.setSelectionRange(caretRef.current, caretRef.current);
    setCaret(caretRef.current);
    caretRef.current = null;
    const tags = mirrorRef.current!.querySelectorAll<HTMLElement>('mark[data-fresh]');
    const tag = tags[tags.length - 1];
    if (tag) burst(tag, effectiveMotion, 8);
  }, [value, effectiveMotion, inputRef]);

  const [freshTag, setFreshTag] = useState<number | null>(null);

  const pick = (member: ChatMention) => {
    if (!typing) return;
    const before = `${value.slice(0, typing.start)}@${member.username} `;
    caretRef.current = before.length;
    setFreshTag(typing.start);
    onChange(before + value.slice(caret).replace(/^ /, ''));
  };

  let offset = 0;
  const mirrored = splitMentions(value, members.map((m) => m.username)).map((part, index) => {
    const start = offset;
    offset += part.length + (index % 2);
    if (index % 2 === 0) return part;
    return (
      <mark key={start} data-fresh={start === freshTag || undefined} className="tag-draft">
        @{part}
      </mark>
    );
  });

  return (
    <div className="relative grid min-w-0 flex-1">
      <AnimatePresence>
        {open && (
          <motion.ul
            id={listId}
            role="listbox"
            aria-label="Members to tag"
            initial={{ opacity: 0, y: 14, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97, transition: { duration: 0.12 } }}
            transition={{ type: 'spring', stiffness: 520, damping: 30 }}
            className="app-overlay absolute bottom-full left-0 z-20 mb-2 max-h-64 w-72 max-w-full origin-bottom-left overflow-y-auto rounded-xl p-1.5"
          >
            {matches.map((member, index) => (
              <li
                key={member.username}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === activeIndex}
                onPointerMove={() => setActive(index)}
                // Keeps the keyboard open and the caret in place.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(member)}
                className={`relative flex min-h-12 cursor-pointer items-center gap-3 px-2.5 ${index === activeIndex ? 'text-[var(--app-accent-ink)]' : ''}`}
              >
                {index === activeIndex && (
                  <motion.span
                    aria-hidden="true"
                    layoutId={`${listId}-active`}
                    transition={
                      effectiveMotion === 'reduced' ? { duration: 0 } : { type: 'spring', stiffness: 620, damping: 38 }
                    }
                    className="absolute inset-0 rounded-lg bg-[var(--facet-accent)]"
                  />
                )}
                <span
                  aria-hidden="true"
                  className="relative grid size-8 shrink-0 place-items-center rounded-full bg-[var(--facet-surface-elevated)] text-sm font-bold text-[var(--app-secondary-fg)]"
                >
                  {[...member.displayName][0]?.toUpperCase()}
                </span>
                <span className="relative min-w-0">
                  <span className="block truncate text-sm font-bold">{member.displayName}</span>
                  <span className="block truncate text-xs opacity-75">@{member.username}</span>
                </span>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>

      {/* A textarea cannot colour part of its text, so an identical box behind it draws the tags. */}
      <div
        ref={mirrorRef}
        aria-hidden="true"
        className={`${BOX} overflow-y-auto whitespace-pre-wrap text-transparent [overflow-wrap:break-word]`}
      >
        {mirrored}
        {'\u200b'}
      </div>
      <textarea
        ref={inputRef}
        aria-label="Message the group"
        aria-autocomplete="list"
        aria-haspopup="listbox"
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${activeIndex}` : undefined}
        rows={1}
        value={value}
        onChange={(event) => {
          setCaret(event.target.selectionStart);
          setFreshTag(null);
          onChange(event.target.value);
        }}
        onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onScroll={(event) => {
          mirrorRef.current!.scrollTop = event.currentTarget.scrollTop;
        }}
        onPaste={onPaste}
        onKeyDown={(event) => {
          // Enter also confirms a candidate in Chinese and Japanese keyboards. That must not send.
          if (event.nativeEvent.isComposing) return;
          if (open) {
            const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
            if (step) {
              event.preventDefault();
              setActive((activeIndex + step + matches.length) % matches.length);
              return;
            }
            if (event.key === 'Tab' || (event.key === 'Enter' && !event.shiftKey)) {
              event.preventDefault();
              pick(matches[activeIndex]);
              return;
            }
            if (event.key === 'Escape') {
              event.preventDefault();
              setClosedAt(typing!.start);
              return;
            }
          }
          if (event.key === 'Escape') onCancel();
          if (event.key === 'ArrowUp' && value === '') {
            event.preventDefault();
            onEditLast();
          }
          if (event.key !== 'Enter' || event.shiftKey) return;
          event.preventDefault();
          onSubmit();
        }}
        placeholder="Message everyone, @ to tag"
        className={`${BOX} resize-none bg-transparent placeholder:text-[var(--facet-text-muted)]`}
      />
    </div>
  );
}
