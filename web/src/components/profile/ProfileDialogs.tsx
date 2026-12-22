import { useId, useState, type FormEvent, type RefObject } from 'react';
import { Trash2 } from 'lucide-react';
import { apiFetch, ApiError } from '../../lib/api';
import { GENDERS } from '../../lib/genders';
import { Dialog } from '../ui/Dialog';
import { AvatarEditor } from './AvatarEditor';
import { StatusBanner } from '../ui/StatusBanner';
import type { Category, CommentItem, ProfileDetailResponse } from '../../types/facet';
import type { AdminMemberOption } from './useProfileDetail';

export type ProfileDialogState =
  | null
  | { kind: 'edit' }
  | { kind: 'photo' }
  | { kind: 'avatar' }
  | { kind: 'link' }
  | {
      kind: 'report';
      targetType: 'profile' | 'review' | 'comment' | 'profile_removal';
      targetId: string;
      label: string;
    }
  | { kind: 'deleteComment'; comment: CommentItem }
  | { kind: 'moderate'; targetKind: 'reviews' | 'comments'; targetId: string };

interface ProfileDialogsProps {
  dialog: ProfileDialogState;
  profile: ProfileDetailResponse['profile'];
  categories: Category[];
  adminMembers: AdminMemberOption[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function ProfileDialogs({
  dialog,
  profile,
  categories,
  adminMembers,
  onClose,
  onRefresh,
  onToast,
  returnFocusRef,
}: ProfileDialogsProps) {
  if (!dialog) return null;

  switch (dialog.kind) {
    case 'edit':
      return (
        <EditProfileDialog
          profile={profile}
          categories={categories}
          onClose={onClose}
          onRefresh={onRefresh}
          onToast={onToast}
          returnFocusRef={returnFocusRef}
        />
      );
    case 'avatar':
      return (
        <AvatarEditor
          profile={profile}
          onClose={onClose}
          onRefresh={onRefresh}
          onToast={onToast}
          returnFocusRef={returnFocusRef}
        />
      );
    case 'photo':
      return (
        <PhotoDialog
          profile={profile}
          onClose={onClose}
          onRefresh={onRefresh}
          onToast={onToast}
          returnFocusRef={returnFocusRef}
        />
      );
    case 'link':
      return (
        <LinkMemberDialog
          profile={profile}
          adminMembers={adminMembers}
          onClose={onClose}
          onRefresh={onRefresh}
          onToast={onToast}
          returnFocusRef={returnFocusRef}
        />
      );
    case 'report':
      return (
        <ReportDialog
          profileId={profile.id}
          targetType={dialog.targetType}
          targetId={dialog.targetId}
          label={dialog.label}
          onClose={onClose}
          onToast={onToast}
          returnFocusRef={returnFocusRef}
        />
      );
    case 'deleteComment':
      return (
        <DeleteCommentDialog
          comment={dialog.comment}
          onClose={onClose}
          onRefresh={onRefresh}
          onToast={onToast}
          returnFocusRef={returnFocusRef}
        />
      );
    case 'moderate':
      return (
        <ModerateDialog
          targetKind={dialog.targetKind}
          targetId={dialog.targetId}
          onClose={onClose}
          onRefresh={onRefresh}
          onToast={onToast}
          returnFocusRef={returnFocusRef}
        />
      );
  }
}

function EditProfileDialog({
  profile,
  categories,
  onClose,
  onRefresh,
  onToast,
  returnFocusRef,
}: {
  profile: ProfileDetailResponse['profile'];
  categories: Category[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const idPrefix = useId();
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [nickname, setNickname] = useState(profile.nickname || '');
  const [gender, setGender] = useState<string>(profile.gender || 'unspecified');
  const [categoryId, setCategoryId] = useState(profile.categoryId || '');
  const [tagsRaw, setTagsRaw] = useState((profile.tags || []).join(', '));
  const [description, setDescription] = useState(profile.description || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const formId = `${idPrefix}-edit-profile-form`;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setError('Display name is required.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/api/profiles/${encodeURIComponent(profile.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: trimmedName,
          nickname: nickname.trim(),
          gender,
          categoryId,
          description: description.trim(),
          tags: tagsRaw
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
        }),
      });
      onClose();
      onToast('Profile updated.', 'success');
      await onRefresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Edit Profile"
      size="md"
      dismissible={!saving}
      returnFocusRef={returnFocusRef}
      footer={(
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="app-btn-secondary min-h-10 px-4 text-[15px]"
          >
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            disabled={saving || !displayName.trim()}
            className="app-btn-primary min-h-10 px-4 text-[15px]"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      )}
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}-name`} className="block text-sm font-semibold">
            Display Name
          </label>
          <input
            id={`${idPrefix}-name`}
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="app-input h-10 w-full px-3 text-[15px]"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor={`${idPrefix}-nick`} className="block text-sm font-semibold">
              Nickname
            </label>
            <input
              id={`${idPrefix}-nick`}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="app-input h-10 w-full px-3 text-[15px]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor={`${idPrefix}-category`} className="block text-sm font-semibold">
              Category
            </label>
            <select
              id={`${idPrefix}-category`}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="app-input h-10 w-full px-3 text-[15px]"
            >
              <option value="">None</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}-gender`} className="block text-sm font-semibold">
            Gender
          </label>
          <select
            id={`${idPrefix}-gender`}
            value={gender}
            onChange={(e) => setGender(e.target.value)}
            className="app-input h-10 w-full px-3 text-[15px]"
          >
            {GENDERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}-tags`} className="block text-sm font-semibold">
            Tags (comma-separated)
          </label>
          <input
            id={`${idPrefix}-tags`}
            value={tagsRaw}
            onChange={(e) => setTagsRaw(e.target.value)}
            className="app-input h-10 w-full px-3 text-[15px]"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}-desc`} className="block text-sm font-semibold">
            Description
          </label>
          <textarea
            id={`${idPrefix}-desc`}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="app-input w-full resize-y p-3 text-[15px]"
          />
        </div>

        {error && (
          <StatusBanner tone="danger" compact>
            {error}
          </StatusBanner>
        )}
      </form>
    </Dialog>
  );
}

function PhotoDialog({
  profile,
  onClose,
  onRefresh,
  onToast,
  returnFocusRef,
}: {
  profile: ProfileDetailResponse['profile'];
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const idPrefix = useId();
  const [file, setFile] = useState<File | null>(null);
  const [permissionConfirmed, setPermissionConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const formId = `${idPrefix}-photo-form`;

  const handleUpload = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!file || !permissionConfirmed) return;

    setSubmitting(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('permissionConfirmed', 'true');
      await apiFetch(`/api/profiles/${encodeURIComponent(profile.id)}/avatar`, {
        method: 'POST',
        body: fd,
      });
      onClose();
      onToast('Photo uploaded (EXIF metadata stripped).', 'success');
      await onRefresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Photo upload failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch(`/api/profiles/${encodeURIComponent(profile.id)}/avatar`, {
        method: 'DELETE',
      });
      onClose();
      onToast('Reverted to generated avatar.', 'info');
      await onRefresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not remove photo.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Profile Photo"
      description="JPEG or PNG up to 5 MB. Images are re-encoded to strip EXIF and GPS metadata."
      size="md"
      dismissible={!submitting}
      returnFocusRef={returnFocusRef}
      footer={(
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            {profile.hasAvatar && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleRemove()}
                className="app-btn-danger inline-flex min-h-10 items-center gap-1.5 px-3 text-sm"
              >
                <Trash2 aria-hidden="true" className="size-3.5" />
                Remove Photo
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="app-btn-secondary min-h-10 px-4 text-[15px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              form={formId}
              disabled={!file || !permissionConfirmed || submitting}
              className="app-btn-primary min-h-10 px-4 text-[15px]"
            >
              {submitting ? 'Uploading...' : 'Upload'}
            </button>
          </div>
        </div>
      )}
    >
      <form id={formId} onSubmit={handleUpload} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}-file`} className="block text-sm font-semibold">
            Choose Image File
          </label>
          <input
            id={`${idPrefix}-file`}
            type="file"
            accept="image/jpeg,image/png"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="app-input block w-full p-2 text-sm text-[var(--facet-text-muted)]"
          />
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 text-sm leading-relaxed text-[var(--facet-text)]">
          <input
            type="checkbox"
            checked={permissionConfirmed}
            onChange={(e) => setPermissionConfirmed(e.target.checked)}
            className="mt-0.5 rounded"
          />
          <span>
            I confirm I have permission to share this identifiable photo within our private group.
          </span>
        </label>

        {error && (
          <StatusBanner tone="danger" compact>
            {error}
          </StatusBanner>
        )}
      </form>
    </Dialog>
  );
}

function LinkMemberDialog({
  profile,
  adminMembers,
  onClose,
  onRefresh,
  onToast,
  returnFocusRef,
}: {
  profile: ProfileDetailResponse['profile'];
  adminMembers: AdminMemberOption[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const idPrefix = useId();
  const [selectedMemberId, setSelectedMemberId] = useState(profile.linkedMemberId || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const formId = `${idPrefix}-link-form`;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch<{ removedSelfRating?: boolean }>(
        `/api/admin/profiles/${encodeURIComponent(profile.id)}/link`,
        {
          method: 'PUT',
          body: JSON.stringify({ memberId: selectedMemberId || null }),
        },
      );
      onClose();
      onToast(
        res.removedSelfRating
          ? 'Linked profile and removed prior self-rating.'
          : selectedMemberId
            ? 'Profile linked to member account.'
            : 'Profile unlinked.',
        'success',
      );
      await onRefresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update member link.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Link Member Account"
      description="Linked members cannot rate their own profile. Linking removes any existing self-rating."
      size="sm"
      dismissible={!saving}
      returnFocusRef={returnFocusRef}
      footer={(
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="app-btn-secondary min-h-10 px-4 text-[15px]"
          >
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            disabled={saving}
            className="app-btn-primary min-h-10 px-4 text-[15px]"
          >
            {saving ? 'Saving...' : 'Save Link'}
          </button>
        </div>
      )}
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}-member`} className="block text-sm font-semibold">
            Group Member
          </label>
          <select
            id={`${idPrefix}-member`}
            value={selectedMemberId}
            onChange={(e) => setSelectedMemberId(e.target.value)}
            className="app-input h-10 w-full px-3 text-[15px]"
          >
            <option value="">Unlinked</option>
            {adminMembers.map((member) => (
              <option key={member.id} value={member.id}>
                {member.displayName} (@{member.username})
              </option>
            ))}
          </select>
        </div>

        {error && (
          <StatusBanner tone="danger" compact>
            {error}
          </StatusBanner>
        )}
      </form>
    </Dialog>
  );
}

function ReportDialog({
  profileId,
  targetType,
  targetId,
  label,
  onClose,
  onToast,
  returnFocusRef,
}: {
  profileId: string;
  targetType: 'profile' | 'review' | 'comment' | 'profile_removal';
  targetId: string;
  label: string;
  onClose: () => void;
  onToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const idPrefix = useId();
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const formId = `${idPrefix}-report-form`;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      setError('Enter a reason for this report.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await apiFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType,
          targetId,
          profileId,
          reason: trimmedReason,
          details: details.trim(),
        }),
      });
      onClose();
      onToast('Report submitted to admins.', 'success');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={
        targetType === 'profile_removal'
          ? 'Request Profile Removal / Report'
          : `Report ${label}`
      }
      size="md"
      dismissible={!submitting}
      returnFocusRef={returnFocusRef}
      footer={(
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="app-btn-secondary min-h-10 px-4 text-[15px]"
          >
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            disabled={submitting || !reason.trim()}
            className="app-btn-primary min-h-10 px-4 text-[15px]"
          >
            {submitting ? 'Submitting...' : 'Submit Report'}
          </button>
        </div>
      )}
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}-reason`} className="block text-sm font-semibold">
            Reason
          </label>
          <input
            id={`${idPrefix}-reason`}
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Duplicate profile, inappropriate text, or removal request"
            className="app-input h-10 w-full px-3 text-[15px]"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}-details`} className="block text-sm font-semibold">
            Additional Details (optional)
          </label>
          <textarea
            id={`${idPrefix}-details`}
            rows={3}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            className="app-input w-full resize-y p-3 text-[15px]"
          />
        </div>

        {error && (
          <StatusBanner tone="danger" compact>
            {error}
          </StatusBanner>
        )}
      </form>
    </Dialog>
  );
}

function DeleteCommentDialog({
  comment,
  onClose,
  onRefresh,
  onToast,
  returnFocusRef,
}: {
  comment: CommentItem;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = async () => {
    setDeleting(true);
    setError(null);
    try {
      await apiFetch(`/api/comments/${encodeURIComponent(comment.id)}`, { method: 'DELETE' });
      onClose();
      onToast('Comment deleted.', 'info');
      await onRefresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete comment.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Delete comment?"
      description="This permanently removes your comment from the discussion thread."
      size="sm"
      dismissible={!deleting}
      returnFocusRef={returnFocusRef}
      footer={(
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={deleting}
            onClick={onClose}
            className="app-btn-secondary min-h-10 px-4 text-[15px]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => void handleConfirm()}
            className="app-btn-danger min-h-10 px-4 text-[15px]"
          >
            {deleting ? 'Deleting...' : 'Delete Comment'}
          </button>
        </div>
      )}
    >
      <div className="space-y-3">
        <p className="app-panel-subtle line-clamp-3 p-3 text-[15px] text-[var(--facet-text-muted)]">
          {comment.body}
        </p>
        {error && (
          <StatusBanner tone="danger" compact>
            {error}
          </StatusBanner>
        )}
      </div>
    </Dialog>
  );
}

function ModerateDialog({
  targetKind,
  targetId,
  onClose,
  onRefresh,
  onToast,
  returnFocusRef,
}: {
  targetKind: 'reviews' | 'comments';
  targetId: string;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const idPrefix = useId();
  const [reason, setReason] = useState('Removed by admin');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const formId = `${idPrefix}-moderate-form`;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      setError('Enter a moderation reason shown to members.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/${targetKind}/${encodeURIComponent(targetId)}/moderate`, {
        method: 'POST',
        body: JSON.stringify({ reason: trimmedReason }),
      });
      onClose();
      onToast('Content moderated.', 'info');
      await onRefresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Moderation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={targetKind === 'reviews' ? 'Moderate Review' : 'Moderate Comment'}
      description="The original text is replaced with a removal notice, and this reason is shown to every member under it."
      size="sm"
      dismissible={!submitting}
      returnFocusRef={returnFocusRef}
      footer={(
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="app-btn-secondary min-h-10 px-4 text-[15px]"
          >
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            disabled={submitting || !reason.trim()}
            className="app-btn-danger min-h-10 px-4 text-[15px]"
          >
            {submitting ? 'Moderating...' : 'Moderate Content'}
          </button>
        </div>
      )}
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor={`${idPrefix}-mod-reason`} className="block text-sm font-semibold">
            Moderation Reason
          </label>
          <input
            id={`${idPrefix}-mod-reason`}
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="app-input h-10 w-full px-3 text-[15px]"
          />
        </div>

        {error && (
          <StatusBanner tone="danger" compact>
            {error}
          </StatusBanner>
        )}
      </form>
    </Dialog>
  );
}
