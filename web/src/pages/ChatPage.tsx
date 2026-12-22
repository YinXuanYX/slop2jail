import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowDown, Send, Trash2 } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { useApp } from '../context/AppContext';
import { Dialog } from '../components/ui/Dialog';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusBanner } from '../components/ui/StatusBanner';
import type { ChatMessage, ChatPage as ChatPageData } from '../types/facet';

const MAX_LENGTH = 1000;
const GROUP_GAP_MS = 5 * 60 * 1000;
/** Close enough to the end that new messages should keep the view pinned there. */
const NEAR_BOTTOM_PX = 80;

const errorText = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { timeStyle: 'short' });

const dayLabel = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

/**
 * Puts the newest page after the history already on screen. If so much was missed that the two
 * no longer touch, the old history goes, because "Show older" can only continue from one end.
 */
function mergeNewest(prev: ChatPageData | null, page: ChatPageData): ChatPageData {
  const firstId = page.messages.at(0)?.id;
  const lastKnownId = prev?.messages.at(-1)?.id;
  if (!prev || firstId === undefined || lastKnownId === undefined) return page;
  if (page.hasMore && lastKnownId < firstId) return page;
  const older = prev.messages.filter((m) => m.id < firstId);
  return { messages: [...older, ...page.messages], hasMore: older.length > 0 ? prev.hasMore : page.hasMore };
}

export function ChatPage() {
  const { member, subscribeLive, sseConnected, markChatRead, toast } = useApp();
  const [chat, setChat] = useState<ChatPageData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [draft, setDraft] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ChatMessage | null>(null);
  const [newBelow, setNewBelow] = useState(false);

  const listRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef<AbortController | null>(null);
  const atBottomRef = useRef(true);
  const lastIdRef = useRef(0);
  /** Distance from the end to hold while older messages are added above. */
  const holdRef = useRef<number | null>(null);

  const loadNewest = useCallback(async () => {
    requestRef.current?.abort();
    const controller = (requestRef.current = new AbortController());
    try {
      const page = await apiFetch<ChatPageData>('/api/chat', { signal: controller.signal });
      if (controller.signal.aborted) return;
      setChat((prev) => mergeNewest(prev, page));
      setLoadError(null);
    } catch (err) {
      if (!controller.signal.aborted) setLoadError(errorText(err, 'Could not load the chat.'));
    }
  }, []);

  // Reruns when the live connection returns, to pick up messages sent while it was down.
  useEffect(() => {
    void loadNewest();
    const unsubscribe = subscribeLive((ev) => {
      if (ev.type !== 'chat_message' && ev.type !== 'chat_deleted') return;
      if (ev.type === 'chat_deleted') {
        setChat((prev) => prev && { ...prev, messages: prev.messages.filter((m) => m.id !== ev.chatId) });
      }
      void loadNewest();
    });
    return () => {
      unsubscribe();
      requestRef.current?.abort();
    };
  }, [loadNewest, subscribeLive, sseConnected]);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || !chat) return;
    const lastId = chat.messages.at(-1)?.id ?? 0;
    if (holdRef.current !== null) {
      list.scrollTop = list.scrollHeight - holdRef.current;
      holdRef.current = null;
    } else if (atBottomRef.current) {
      list.scrollTop = list.scrollHeight;
    } else if (lastId > lastIdRef.current) {
      setNewBelow(true);
    }
    lastIdRef.current = lastId;
  }, [chat]);

  useEffect(() => {
    if (chat) markChatRead();
  }, [chat, markChatRead]);

  const scrollToEnd = () => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  };

  const handleScroll = () => {
    const list = listRef.current!;
    atBottomRef.current = list.scrollHeight - list.scrollTop - list.clientHeight < NEAR_BOTTOM_PX;
    if (atBottomRef.current) setNewBelow(false);
  };

  const loadOlder = async () => {
    const firstId = chat?.messages.at(0)?.id;
    if (!firstId || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await apiFetch<ChatPageData>(`/api/chat?before=${firstId}`);
      const list = listRef.current;
      if (list) holdRef.current = list.scrollHeight - list.scrollTop;
      setChat((prev) =>
        prev && prev.messages.at(0)?.id === firstId
          ? { messages: [...page.messages, ...prev.messages], hasMore: page.hasMore }
          : prev,
      );
    } catch (err) {
      toast(errorText(err, 'Could not load older messages.'), 'error');
    } finally {
      setLoadingOlder(false);
    }
  };

  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    setSendError(null);
    atBottomRef.current = true;
    try {
      await apiFetch('/api/chat', { method: 'POST', body: JSON.stringify({ body }) });
      void loadNewest();
    } catch (err) {
      setDraft((current) => current || body);
      setSendError(errorText(err, 'Could not send that message.'));
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    const { id } = deleting;
    setDeleting(null);
    try {
      await apiFetch(`/api/chat/${id}`, { method: 'DELETE' });
      setChat((prev) => prev && { ...prev, messages: prev.messages.filter((m) => m.id !== id) });
    } catch (err) {
      toast(errorText(err, 'Could not delete that message.'), 'error');
    }
  };

  const messages = chat?.messages ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title="Chat" description="One room for the whole group. Everyone here reads everything, under their own name." />

      <section aria-label="Group chat" className="tray relative flex h-[max(340px,calc(100dvh-330px))] flex-col lg:h-[max(420px,calc(100dvh-390px))]">
        <div
          ref={listRef}
          onScroll={handleScroll}
          role="log"
          aria-label="Messages"
          aria-busy={!chat && !loadError}
          tabIndex={0}
          className="flex-1 overflow-y-auto overscroll-contain rounded-t-xl px-3 py-4 [overflow-anchor:none] sm:px-6"
        >
          {loadError && (
            <StatusBanner
              tone="danger"
              compact
              action={
                <button type="button" onClick={() => void loadNewest()} className="app-btn-secondary min-h-8 shrink-0 px-3 text-xs">
                  Retry
                </button>
              }
            >
              {loadError}
            </StatusBanner>
          )}

          {chat?.hasMore && (
            <div className="pb-2 text-center">
              <button
                type="button"
                disabled={loadingOlder}
                onClick={() => void loadOlder()}
                className="app-btn-secondary min-h-9 px-4 text-sm"
              >
                {loadingOlder ? 'Loading...' : 'Show older'}
              </button>
            </div>
          )}

          {chat && messages.length === 0 && (
            <p className="grid h-full place-items-center text-center text-base text-[var(--facet-text-muted)]">
              Nobody has said anything yet. Go first.
            </p>
          )}

          <ol>
            {messages.map((message, index) => {
              const previous = messages.at(index - 1);
              const newDay = index === 0 || dayLabel(previous!.createdAt) !== dayLabel(message.createdAt);
              const startsGroup =
                newDay ||
                previous!.author.username !== message.author.username ||
                Date.parse(message.createdAt) - Date.parse(previous!.createdAt) > GROUP_GAP_MS;
              const { isMine, displayName } = message.author;
              const canDelete = isMine || member?.role === 'admin';

              return (
                <li key={message.id}>
                  {newDay && (
                    <p className="flex items-center gap-3 py-4 text-sm font-semibold text-[var(--facet-text-muted)] before:h-px before:flex-1 before:bg-[var(--app-edge)] after:h-px after:flex-1 after:bg-[var(--app-edge)]">
                      {dayLabel(message.createdAt)}
                    </p>
                  )}
                  <div className={`group flex gap-2.5 ${isMine ? 'flex-row-reverse' : ''} ${startsGroup ? 'mt-4' : 'mt-1'}`}>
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
                      <p
                        title={new Date(message.createdAt).toLocaleString()}
                        className={`rounded-lg px-3.5 py-2 text-base leading-snug whitespace-pre-wrap [overflow-wrap:anywhere] ${
                          isMine ? 'bg-[var(--facet-accent)] text-[var(--app-accent-ink)]' : 'paper sheet'
                        }`}
                      >
                        {message.body}
                      </p>
                    </div>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleting(message)}
                        aria-label={`Delete message from ${isMine ? 'you' : displayName}`}
                        className="app-btn-ghost grid size-8 shrink-0 place-items-center self-end opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-60"
                      >
                        <Trash2 aria-hidden="true" className="size-3.5" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        {newBelow && (
          <button
            type="button"
            onClick={scrollToEnd}
            className="app-btn-primary absolute bottom-24 left-1/2 inline-flex min-h-9 -translate-x-1/2 items-center gap-1.5 px-4 text-sm"
          >
            <ArrowDown aria-hidden="true" className="size-3.5" />
            New messages
          </button>
        )}

        <form onSubmit={(event) => void send(event)} className="border-t border-[var(--app-edge)] p-3 sm:px-6 sm:py-4">
          {sendError && (
            <p role="alert" className="mb-2 text-sm text-[var(--app-status-danger-fg)]">
              {sendError}
            </p>
          )}
          <div className="flex items-end gap-2">
            <textarea
              aria-label="Message the group"
              rows={1}
              maxLength={MAX_LENGTH}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                // Enter also confirms a candidate in Chinese and Japanese keyboards. That must not send.
                if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
                event.preventDefault();
                void send();
              }}
              placeholder="Message everyone"
              className="app-input field-sizing-content max-h-36 min-h-12 flex-1 resize-none px-4 py-3 text-base leading-snug placeholder:text-[var(--facet-text-muted)]"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              aria-label="Send"
              className="app-btn-primary grid size-12 shrink-0 place-items-center"
            >
              <Send aria-hidden="true" className="size-4.5" />
            </button>
          </div>
        </form>
      </section>

      <Dialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        size="sm"
        title="Delete message"
        description="It disappears for everyone and cannot be restored."
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDeleting(null)} className="app-btn-secondary min-h-11 px-4 text-sm">
              Cancel
            </button>
            <button type="button" onClick={() => void confirmDelete()} className="app-btn-danger min-h-11 px-4 text-sm">
              Delete
            </button>
          </div>
        }
      >
        <p className="line-clamp-4 text-base whitespace-pre-wrap [overflow-wrap:anywhere]">{deleting?.body}</p>
      </Dialog>
    </div>
  );
}
