import { useId, useState, type FormEvent } from 'react';
import { MessageSquare, Send, Shield } from 'lucide-react';
import { apiFetch, ApiError } from '../../lib/api';
import { StatusBanner } from '../ui/StatusBanner';
import type { CommentItem } from '../../types/facet';

interface DiscussionSectionProps {
  profileId: string;
  profileName: string;
  comments: CommentItem[];
  isAdmin: boolean;
  onChanged: () => Promise<void>;
  onToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
  onRequestDelete: (comment: CommentItem) => void;
  onReportComment: (commentId: string) => void;
  onModerateComment: (commentId: string) => void;
  className?: string;
}

export function DiscussionSection({
  profileId,
  profileName,
  comments,
  isAdmin,
  onChanged,
  onToast,
  onRequestDelete,
  onReportComment,
  onModerateComment,
  className = '',
}: DiscussionSectionProps) {
  const idPrefix = useId();
  const [commentBody, setCommentBody] = useState('');
  const [commentAnon, setCommentAnon] = useState(false);
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);

  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentBody, setEditingCommentBody] = useState('');
  const [editingCommentAnon, setEditingCommentAnon] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const handlePostComment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = commentBody.trim();
    if (!trimmed || posting) return;

    setPosting(true);
    setPostError(null);
    try {
      await apiFetch(`/api/profiles/${encodeURIComponent(profileId)}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: trimmed, isAnonymous: commentAnon }),
      });
      setCommentBody('');
      onToast('Comment posted.', 'success');
      await onChanged();
    } catch (err) {
      setPostError(err instanceof ApiError ? err.message : 'Failed to post comment.');
    } finally {
      setPosting(false);
    }
  };

  const startEditing = (comment: CommentItem) => {
    setEditingCommentId(comment.id);
    setEditingCommentBody(comment.body);
    setEditingCommentAnon(Boolean(comment.author.isAnonymous));
    setEditError(null);
  };

  const cancelEditing = () => {
    setEditingCommentId(null);
    setEditingCommentBody('');
    setEditingCommentAnon(false);
    setEditError(null);
  };

  const handleSaveCommentEdit = async (commentId: string) => {
    const trimmed = editingCommentBody.trim();
    if (!trimmed || savingEdit) return;

    setSavingEdit(true);
    setEditError(null);
    try {
      await apiFetch(`/api/comments/${encodeURIComponent(commentId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ body: trimmed, isAnonymous: editingCommentAnon }),
      });
      setEditingCommentId(null);
      onToast('Comment updated.', 'success');
      await onChanged();
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : 'Failed to update comment.');
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <section className={`app-panel flex flex-col overflow-hidden ${className}`}>
      <header className="flex items-center justify-between gap-2 border-b border-[var(--app-edge)] px-5 py-3.5">
        <h2 className="font-display flex items-center gap-2 text-base font-bold">
          <MessageSquare aria-hidden="true" className="size-4 text-[var(--app-secondary-fg)]" />
          Discussion
        </h2>
        <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">
          {comments.length}
        </span>
      </header>

      <div className="max-h-[420px] flex-1 divide-y divide-[var(--app-edge)] overflow-y-auto">
        {comments.length === 0 ? (
          <p className="px-5 py-6 text-sm text-[var(--facet-text-muted)]">
            Start the conversation about {profileName}.
          </p>
        ) : (
          comments.map((comment) => {
            const isEditing = editingCommentId === comment.id;
            const editTextareaId = `${idPrefix}-edit-${comment.id}`;

            return (
              <div key={comment.id} className="space-y-2 px-5 py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-[var(--facet-text)]">
                      {comment.author.isAnonymous ? 'Anonymous' : comment.author.displayName}
                    </span>
                    {comment.author.isAnonymous && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[var(--app-edge)] bg-[var(--app-status-info-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--app-secondary-fg)]">
                        <Shield aria-hidden="true" className="size-2.5" />
                        Hidden
                      </span>
                    )}
                    {comment.author.isMine && (
                      <span className="rounded-md bg-[var(--app-accent-tint)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--app-accent-tint-fg)]">
                        You
                      </span>
                    )}
                  </div>
                  <time className="font-mono-score text-[11px] text-[var(--facet-text-muted)]">
                    {new Date(comment.createdAt).toLocaleString()}
                  </time>
                </div>

                {isEditing ? (
                  <div className="space-y-2.5">
                    <label htmlFor={editTextareaId} className="sr-only">
                      Edit comment
                    </label>
                    <textarea
                      id={editTextareaId}
                      rows={2}
                      maxLength={2000}
                      value={editingCommentBody}
                      onChange={(e) => setEditingCommentBody(e.target.value)}
                      className="app-input w-full resize-y p-2.5 text-sm"
                    />

                    {editError && (
                      <StatusBanner tone="danger" compact>
                        {editError}
                      </StatusBanner>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--facet-text-muted)]">
                        <input
                          type="checkbox"
                          checked={editingCommentAnon}
                          onChange={(e) => setEditingCommentAnon(e.target.checked)}
                          className="rounded"
                        />
                        Post anonymously
                      </label>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={cancelEditing}
                          className="app-btn-secondary min-h-8 px-3 text-xs"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={savingEdit || !editingCommentBody.trim()}
                          onClick={() => void handleSaveCommentEdit(comment.id)}
                          className="app-btn-primary min-h-8 px-3 text-xs"
                        >
                          {savingEdit ? 'Saving...' : 'Save'}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <p
                      className={`text-sm leading-relaxed [overflow-wrap:anywhere] ${
                        comment.moderatedRemoved ? 'italic text-[var(--facet-text-muted)]' : 'text-[var(--facet-text)]'
                      }`}
                    >
                      {comment.body}
                    </p>

                    {comment.moderatedRemoved && comment.moderatedReason && (
                      <p className="text-xs leading-snug text-[var(--facet-text-muted)] [overflow-wrap:anywhere]">
                        Reason: {comment.moderatedReason}
                      </p>
                    )}
                  </>
                )}

                {!comment.moderatedRemoved && !isEditing && (
                  <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
                    {comment.author.isMine && (
                      <>
                        <button
                          type="button"
                          onClick={() => startEditing(comment)}
                          className="app-btn-ghost min-h-8 px-2 text-xs font-medium"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestDelete(comment)}
                          className="app-btn-ghost min-h-8 px-2 text-xs font-medium text-[var(--app-status-danger-fg)] hover:text-[var(--app-status-danger-fg)]"
                        >
                          Delete
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onReportComment(comment.id)}
                      className="app-btn-ghost min-h-8 px-2 text-xs font-medium"
                    >
                      Report
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => onModerateComment(comment.id)}
                        className="app-btn-ghost min-h-8 px-2 text-xs font-medium text-[var(--app-status-danger-fg)] hover:text-[var(--app-status-danger-fg)]"
                      >
                        Moderate
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <form
        onSubmit={handlePostComment}
        className="space-y-2.5 border-t border-[var(--app-edge)] bg-[var(--facet-bg)]/45 px-5 py-4"
      >
        <label htmlFor={`${idPrefix}-new-comment`} className="sr-only">
          Write a comment about {profileName}
        </label>
        <textarea
          id={`${idPrefix}-new-comment`}
          rows={2}
          maxLength={2000}
          value={commentBody}
          onChange={(e) => setCommentBody(e.target.value)}
          placeholder="Write a comment..."
          className="app-input w-full resize-y p-3 text-sm placeholder:text-[var(--facet-text-muted)]"
        />

        {postError && (
          <StatusBanner tone="danger" compact>
            {postError}
          </StatusBanner>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--facet-text-muted)]">
            <input
              type="checkbox"
              checked={commentAnon}
              onChange={(e) => setCommentAnon(e.target.checked)}
              className="rounded"
            />
            Post anonymously
          </label>
          <button
            type="submit"
            disabled={posting || !commentBody.trim()}
            className="app-btn-primary inline-flex min-h-10 items-center gap-1.5 px-4 text-xs"
          >
            <Send aria-hidden="true" className="size-3.5" />
            {posting ? 'Posting...' : 'Post'}
          </button>
        </div>
      </form>
    </section>
  );
}
