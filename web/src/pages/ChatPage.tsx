import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDown, AtSign, Check, Loader2, Paperclip, Pencil, Reply, Send, X } from 'lucide-react';
import { apiFetch, ApiError, uploadForm } from '../lib/api';
import { useApp } from '../context/AppContext';
import { MentionInput } from '../components/chat/MentionInput';
import { MessageMenu } from '../components/chat/MessageMenu';
import { MessageRow, QuoteText } from '../components/chat/MessageRow';
import { PendingFiles } from '../components/chat/PendingFiles';
import { Dialog } from '../components/ui/Dialog';
import { StatusBanner } from '../components/ui/StatusBanner';
import { prepareFile } from '../lib/chatFiles';
import { flashMessage, popEmoji } from '../lib/tagEffects';
import type { ChatMention, ChatMessage, ChatPage as ChatPageData, ChatQuote } from '../types/facet';

const GROUP_GAP_MS = 5 * 60 * 1000;
/** Close enough to the end that new messages should keep the view pinned there. */
const NEAR_BOTTOM_PX = 80;

const errorText = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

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

const quoteOf = (message: ChatMessage): ChatQuote => ({
  id: message.id,
  author: message.author,
  body: message.body.slice(0, 200),
  mentions: message.mentions,
  attachmentName: message.attachments.at(0)?.name,
});

/** Puts a changed message in place, also where it is quoted. */
function withUpdated(prev: ChatPageData | null, message: ChatMessage): ChatPageData | null {
  return prev && {
    ...prev,
    messages: prev.messages.map((m) => {
      if (m.id === message.id) return message;
      return m.replyTo?.id === message.id ? { ...m, replyTo: quoteOf(message) } : m;
    }),
  };
}

function withoutMessage(prev: ChatPageData | null, id: number | undefined): ChatPageData | null {
  return prev && {
    ...prev,
    messages: prev.messages
      .filter((m) => m.id !== id)
      .map((m) => (m.replyTo?.id === id ? { ...m, replyTo: { ...m.replyTo!, author: null, body: '' } } : m)),
  };
}

/** What the message box is for, when it is not for a new message. An edit keeps the draft it pushed aside. */
type Compose = { kind: 'reply'; message: ChatMessage } | { kind: 'edit'; message: ChatMessage; stash: string };

export function ChatPage() {
  const { member, subscribeLive, sseConnected, markChatRead, unseenMentions, markMentionSeen, effectiveMotion, toast } = useApp();
  const [chat, setChat] = useState<ChatPageData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [draft, setDraft] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [preparing, setPreparing] = useState(0);
  const [upload, setUpload] = useState<{ percent: number; cancel: () => void } | null>(null);
  const [dropping, setDropping] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ChatMessage | null>(null);
  const [newBelow, setNewBelow] = useState(false);
  const [menu, setMenu] = useState<{ id: number; anchor: HTMLElement } | null>(null);
  const [compose, setCompose] = useState<Compose | null>(null);
  const [saving, setSaving] = useState(false);
  const [taggable, setTaggable] = useState<ChatMention[]>([]);

  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const pickerRef = useRef<HTMLInputElement>(null);
  const requestRef = useRef<AbortController | null>(null);
  const atBottomRef = useRef(true);
  const lastIdRef = useRef(0);
  /** Distance from the end to hold while older messages are added above. */
  const holdRef = useRef<number | null>(null);
  /** Message to scroll to once it has been loaded. */
  const jumpRef = useRef<number | null>(null);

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
      if (!ev.type.startsWith('chat_')) return;
      if (ev.type === 'chat_deleted') setChat((prev) => withoutMessage(prev, ev.chatId));
      if (ev.type === 'chat_updated' && ev.chatId) {
        // The message can be further back than the newest page.
        void apiFetch<ChatPageData>(`/api/chat?before=${ev.chatId + 1}&limit=1`)
          .then(({ messages: [message] }) => {
            if (message?.id === ev.chatId) setChat((prev) => withUpdated(prev, message));
          })
          .catch(() => undefined);
      }
      void loadNewest();
    });
    return () => {
      unsubscribe();
      requestRef.current?.abort();
    };
  }, [loadNewest, subscribeLive, sseConnected]);

  useEffect(() => {
    apiFetch<{ members: ChatMention[] }>('/api/chat/members')
      .then((res) => setTaggable(res.members))
      .catch(() => undefined);
  }, [sseConnected]);

  const scrollToMessage = useCallback(
    (id: number) => {
      atBottomRef.current = false;
      const row = document.getElementById(`message-${id}`);
      if (!row) return;
      row.scrollIntoView({ block: 'center', behavior: effectiveMotion === 'reduced' ? 'auto' : 'smooth' });
      flashMessage(row);
    },
    [effectiveMotion],
  );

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
    if (jumpRef.current !== null) {
      scrollToMessage(jumpRef.current);
      jumpRef.current = null;
    }
  }, [chat, scrollToMessage]);

  // The list shrinks when the composer grows or a keyboard opens. Keep the newest message in view.
  useEffect(() => {
    const list = listRef.current!;
    const observer = new ResizeObserver(() => {
      if (atBottomRef.current) list.scrollTop = list.scrollHeight;
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (chat) markChatRead();
  }, [chat, markChatRead]);

  const messages = chat?.messages ?? [];

  const scrollToEnd = () => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  };

  const handleScroll = () => {
    const list = listRef.current!;
    atBottomRef.current = list.scrollHeight - list.scrollTop - list.clientHeight < NEAR_BOTTOM_PX;
    if (atBottomRef.current) setNewBelow(false);
  };

  const reportMissing = (id: number) => {
    if (unseenMentions.includes(id)) markMentionSeen(id);
    toast('That message was deleted.', 'info');
  };

  /** Loads one more page, or as many as it takes to reach the message "until". */
  const loadOlder = async (until?: number) => {
    const firstId = chat?.messages.at(0)?.id;
    if (!firstId || loadingOlder) return;
    setLoadingOlder(true);
    try {
      let page = await apiFetch<ChatPageData>(`/api/chat?before=${firstId}`);
      while (until && page.hasMore && page.messages[0].id > until) {
        const older = await apiFetch<ChatPageData>(`/api/chat?before=${page.messages[0].id}`);
        page = { messages: [...older.messages, ...page.messages], hasMore: older.hasMore };
      }
      if (until) {
        if (page.messages.some((m) => m.id === until)) jumpRef.current = until;
        else reportMissing(until);
      }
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

  const showMessage = (id: number) => {
    if (messages.some((m) => m.id === id)) scrollToMessage(id);
    else if (chat?.hasMore) void loadOlder(id);
    else reportMissing(id);
  };

  const addFiles = async (picked: File[]) => {
    if (picked.length === 0) return;
    setSendError(null);
    setPreparing((n) => n + 1);
    // One at a time: decoding a whole album at once can crash a phone browser.
    for (const file of picked) {
      const ready = await prepareFile(file);
      setFiles((prev) => [...prev, ready]);
    }
    setPreparing((n) => n - 1);
  };

  // Text can still be sent while files upload. A second batch of files waits its turn.
  const canSend =
    compose?.kind === 'edit'
      ? !saving && (draft.trim() !== '' || compose.message.attachments.length > 0)
      : preparing === 0 && (files.length > 0 ? !upload : draft.trim() !== '');

  const focusInput = () => {
    // After the new text is in, so the caret lands at its end.
    requestAnimationFrame(() => {
      const input = inputRef.current;
      input?.focus();
      input?.setSelectionRange(input.value.length, input.value.length);
    });
  };

  const cancelCompose = () => {
    if (compose?.kind === 'edit') setDraft(compose.stash);
    setCompose(null);
    setSendError(null);
  };

  const startReply = (message: ChatMessage) => {
    cancelCompose();
    setCompose({ kind: 'reply', message });
    focusInput();
  };

  const startEdit = (message: ChatMessage) => {
    setCompose({ kind: 'edit', message, stash: compose?.kind === 'edit' ? compose.stash : draft });
    setDraft(message.body);
    setSendError(null);
    focusInput();
  };

  const saveEdit = async ({ message, stash }: Extract<Compose, { kind: 'edit' }>) => {
    setSaving(true);
    setSendError(null);
    try {
      const res = await apiFetch<{ message: ChatMessage }>(`/api/chat/${message.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ body: draft.trim() }),
      });
      setChat((prev) => withUpdated(prev, res.message));
      setDraft(stash);
      setCompose(null);
    } catch (err) {
      setSendError(errorText(err, 'Could not save that change.'));
    } finally {
      setSaving(false);
    }
  };

  const react = async (message: ChatMessage, emoji: string, on: boolean, from: HTMLElement) => {
    if (on) popEmoji(from, emoji, effectiveMotion);
    try {
      const res = await apiFetch<{ message: ChatMessage }>(`/api/chat/${message.id}/reactions`, {
        method: 'POST',
        body: JSON.stringify({ emoji, on }),
      });
      setChat((prev) => withUpdated(prev, res.message));
    } catch (err) {
      toast(errorText(err, 'Could not save that reaction.'), 'error');
    }
  };

  const copyText = async (message: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(message.body);
      toast('Copied.', 'success');
    } catch {
      toast('This browser did not allow copying.', 'error');
    }
  };

  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!canSend) return;
    if (compose?.kind === 'edit') {
      await saveEdit(compose);
      return;
    }
    const replyTo = compose?.message.id;
    const body = draft.trim();
    const sent = files;
    setDraft('');
    setFiles([]);
    setCompose(null);
    setSendError(null);
    atBottomRef.current = true;
    const cancel = new AbortController();
    try {
      if (sent.length > 0) {
        const form = new FormData();
        form.append('body', body);
        if (replyTo) form.append('replyTo', String(replyTo));
        for (const file of sent) form.append('files', file, file.name);
        const showProgress = (done: number) =>
          setUpload({ percent: Math.floor(done * 100), cancel: () => cancel.abort() });
        showProgress(0);
        await uploadForm('/api/chat', form, showProgress, cancel.signal);
      } else {
        await apiFetch('/api/chat', { method: 'POST', body: JSON.stringify({ body, replyTo }) });
      }
      void loadNewest();
    } catch (err) {
      setDraft((current) => current || body);
      setCompose((current) => current ?? compose);
      setFiles((current) => (current.length > 0 ? current : sent));
      if (!cancel.signal.aborted) setSendError(errorText(err, 'Could not send that message.'));
    } finally {
      if (sent.length > 0) setUpload(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    const { id } = deleting;
    setDeleting(null);
    try {
      await apiFetch(`/api/chat/${id}`, { method: 'DELETE' });
      setChat((prev) => withoutMessage(prev, id));
      if (compose?.message.id === id) cancelCompose();
    } catch (err) {
      toast(errorText(err, 'Could not delete that message.'), 'error');
    }
  };

  // A tag on screen counts as seen at once, so whatever is left is out of view.
  const hiddenTag = chat ? unseenMentions.at(-1) : undefined;
  const menuMessage = menu && messages.find((m) => m.id === menu.id);
  const editing = compose?.kind === 'edit';

  return (
    <>
      <h1 className="sr-only">Chat</h1>

      <section
        aria-label="Group chat"
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes('Files')) return;
          event.preventDefault();
          setDropping(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false);
        }}
        onDrop={(event) => {
          if (!event.dataTransfer.types.includes('Files')) return;
          event.preventDefault();
          setDropping(false);
          void addFiles([...event.dataTransfer.files]);
        }}
        className={`${dropping ? 'outline-3 outline-[var(--app-accent-fg)]' : ''} tray relative flex min-h-0 flex-1 flex-col max-lg:rounded-none`}
      >
        <div
          ref={listRef}
          onScroll={handleScroll}
          role="log"
          aria-label="Messages"
          aria-busy={!chat && !loadError}
          tabIndex={0}
          className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-3 py-3 lg:rounded-t-xl [overflow-anchor:none] sm:px-6"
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
              One room for the whole group, under your own names. Nobody has said anything yet.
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

              return (
                <li key={message.id} id={`message-${message.id}`}>
                  {newDay && (
                    <p className="flex items-center gap-3 py-4 text-sm font-semibold text-[var(--facet-text-muted)] before:h-px before:flex-1 before:bg-[var(--app-edge)] after:h-px after:flex-1 after:bg-[var(--app-edge)]">
                      {dayLabel(message.createdAt)}
                    </p>
                  )}
                  <MessageRow
                    message={message}
                    startsGroup={startsGroup}
                    menuOpen={menu?.id === message.id}
                    onMenu={(anchor) => setMenu({ id: message.id, anchor })}
                    onReply={() => startReply(message)}
                    onReact={(emoji, on, from) => void react(message, emoji, on, from)}
                    onShowOriginal={showMessage}
                  />
                </li>
              );
            })}
          </ol>
        </div>

        <AnimatePresence>
          {hiddenTag !== undefined && (
            <motion.button
              key="tag"
              type="button"
              disabled={loadingOlder}
              onClick={() => showMessage(hiddenTag)}
              initial={{ opacity: 0, x: '-50%', y: -30, scale: 0.8 }}
              animate={{ opacity: 1, x: '-50%', y: 0, scale: 1, transition: { delay: 0.35, type: 'spring', stiffness: 460, damping: 18 } }}
              exit={{ opacity: 0, x: '-50%', y: -20, scale: 0.9, transition: { duration: 0.16 } }}
              className="app-btn-primary absolute top-4 left-1/2 z-10 inline-flex min-h-10 items-center gap-1.5 px-4 text-sm"
            >
              <AtSign aria-hidden="true" className="tag-wiggle size-4" />
              {unseenMentions.length > 1 ? `${unseenMentions.length} messages for you` : 'Message for you'}
            </motion.button>
          )}
        </AnimatePresence>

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

        <form onSubmit={(event) => void send(event)} className="border-t border-[var(--app-edge)] p-3 sm:px-6">
          {sendError && (
            <p role="alert" className="mb-2 text-sm text-[var(--app-status-danger-fg)]">
              {sendError}
            </p>
          )}
          {preparing > 0 && (
            <p role="status" className="mb-2 flex items-center gap-2 text-sm text-[var(--facet-text-muted)]">
              <Loader2 aria-hidden="true" className="size-3.5 animate-spin motion-reduce:animate-none" />
              Preparing files...
            </p>
          )}
          {upload && (
            <div className="mb-2 flex items-center gap-3 text-sm">
              <progress
                aria-label="Upload progress"
                value={upload.percent}
                max={100}
                className="h-2 min-w-0 flex-1 accent-[var(--facet-accent)]"
              />
              <span className="w-24 text-right tabular-nums">
                {upload.percent < 100 ? `${upload.percent}%` : 'Finishing...'}
              </span>
              <button type="button" onClick={upload.cancel} className="app-btn-ghost min-h-9 px-2.5 text-sm">
                Cancel
              </button>
            </div>
          )}
          <AnimatePresence initial={false}>
            {compose && (
              <motion.div
                key={compose.kind + compose.message.id}
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                className="overflow-hidden"
              >
                <div className="mb-2 flex items-center gap-3 border-l-3 border-[var(--app-accent-fg)] pl-3">
                  {editing ? <Pencil aria-hidden="true" className="size-4 shrink-0" /> : <Reply aria-hidden="true" className="size-4 shrink-0" />}
                  <p className="min-w-0 flex-1 text-sm">
                    <span className="block font-bold">
                      {editing ? 'Editing your message' : `Replying to ${compose.message.author.isMine ? 'yourself' : compose.message.author.displayName}`}
                    </span>
                    <span className="block truncate text-[var(--facet-text-muted)]">
                      <QuoteText quote={quoteOf(compose.message)} />
                    </span>
                  </p>
                  <button type="button" onClick={cancelCompose} aria-label={editing ? 'Cancel editing' : 'Cancel reply'} className="app-btn-ghost grid size-10 shrink-0 place-items-center">
                    <X aria-hidden="true" className="size-4" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <PendingFiles files={files} onRemove={(file) => setFiles((prev) => prev.filter((item) => item !== file))} />
          <div className="flex items-end gap-2">
            <input
              ref={pickerRef}
              type="file"
              multiple
              hidden
              onChange={(event) => {
                void addFiles([...(event.target.files ?? [])]);
                // Lets the same file be picked again after it was removed.
                event.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={editing}
              onClick={() => pickerRef.current?.click()}
              aria-label="Attach files"
              title="Attach files"
              className="app-btn-secondary grid size-12 shrink-0 place-items-center"
            >
              <Paperclip aria-hidden="true" className="size-4.5" />
            </button>
            <MentionInput
              value={draft}
              onChange={setDraft}
              onSubmit={() => void send()}
              members={taggable}
              inputRef={inputRef}
              onCancel={cancelCompose}
              onEditLast={() => {
                const last = [...messages].reverse().find((m) => m.author.isMine);
                if (last && !compose) startEdit(last);
              }}
              onPaste={(event) => {
                const pasted = [...event.clipboardData.files];
                // Office apps put a picture of copied text next to the text itself. The text wins.
                if (pasted.length === 0 || event.clipboardData.types.includes('text/plain')) return;
                event.preventDefault();
                void addFiles(pasted);
              }}
            />
            <button
              type="submit"
              disabled={!canSend}
              aria-label={editing ? 'Save' : 'Send'}
              className="app-btn-primary grid size-12 shrink-0 place-items-center"
            >
              {editing ? <Check aria-hidden="true" className="size-5" /> : <Send aria-hidden="true" className="size-4.5" />}
            </button>
          </div>
        </form>
      </section>

      {menu && menuMessage && (
        <MessageMenu
          key={menu.id}
          message={menuMessage}
          anchor={menu.anchor}
          canDelete={menuMessage.author.isMine || member?.role === 'admin'}
          onClose={() => setMenu(null)}
          onReact={(emoji, on, from) => void react(menuMessage, emoji, on, from)}
          onReply={() => startReply(menuMessage)}
          onCopy={() => void copyText(menuMessage)}
          onEdit={() => startEdit(menuMessage)}
          onDelete={() => setDeleting(menuMessage)}
        />
      )}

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
        <p className="line-clamp-4 text-base whitespace-pre-wrap [overflow-wrap:anywhere]">{deleting?.body || deleting?.attachments.map((a) => a.name).join(', ')}</p>
      </Dialog>
    </>
  );
}
