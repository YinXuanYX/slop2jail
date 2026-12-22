import { useEffect, useRef, type ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import { splitMentions } from '../../lib/mentions';
import { strikeTag } from '../../lib/tagEffects';
import type { ChatMessage } from '../../types/facet';

/** A message with its "@username" tags drawn as names. */
export function MessageText({ message }: { message: ChatMessage }) {
  const parts = splitMentions(message.body, message.mentions.map((m) => m.username));
  return parts.map((part, index) => {
    if (index % 2 === 0) return part;
    const mention = message.mentions.find((m) => m.username.toLowerCase() === part.toLowerCase())!;
    return (
      <span key={index} title={`@${mention.username}`} className={`tag-name ${mention.isMe ? 'marker' : ''}`}>
        @{mention.displayName}
      </span>
    );
  });
}

/** Highlights the viewer's name the first time a message that tags them is on screen. */
export function TagReveal({ message, children }: { message: ChatMessage; children: ReactNode }) {
  const { unseenMentions, markMentionSeen, effectiveMotion } = useApp();
  const ref = useRef<HTMLSpanElement>(null);
  const unseen = unseenMentions.includes(message.id);

  useEffect(() => {
    const name = ref.current?.querySelector<HTMLElement>('.marker');
    if (!unseen || !name) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        strikeTag(name, effectiveMotion);
        markMentionSeen(message.id);
      },
      { threshold: 0.9 },
    );
    observer.observe(name);
    return () => observer.disconnect();
  }, [unseen, message.id, markMentionSeen, effectiveMotion]);

  return <span ref={ref}>{children}</span>;
}
