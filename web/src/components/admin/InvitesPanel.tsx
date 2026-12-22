import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, Copy, KeyRound, Plus, RefreshCw } from 'lucide-react';
import { apiFetch, ApiError } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import type { StatusTone } from '../../lib/theme';
import { Dialog } from '../ui/Dialog';
import { StatusBanner } from '../ui/StatusBanner';

interface AdminInvitation {
  id: string;
  note: string;
  role: 'member' | 'admin';
  status: 'active' | 'used' | 'expired' | 'revoked';
  creatorName: string;
  usedByName: string;
  expiresAt: string;
  usedAt: string;
  revokedAt: string;
  createdAt: string;
}

interface CreateInviteResponse {
  id: string;
  token: string;
  inviteUrl: string;
  role: 'member' | 'admin';
  note: string;
  expiresAt: string;
  createdAt: string;
}

const STATUS_META: Record<AdminInvitation['status'], { label: string; tone: StatusTone }> = {
  active: { label: 'Active', tone: 'success' },
  used: { label: 'Used', tone: 'info' },
  expired: { label: 'Expired', tone: 'warning' },
  revoked: { label: 'Revoked', tone: 'danger' },
};

/**
 * The only copy of a freshly generated single-use link. It lives in AdminPage so switching
 * admin tabs never unmounts it out of existence.
 */
export interface LatestInvite {
  id: string;
  url: string;
  note: string;
  role: 'member' | 'admin';
  expiresAt: string;
}

interface InvitesPanelProps {
  latestInvite: LatestInvite | null;
  onLatestInviteChange: (invite: LatestInvite | null) => void;
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function InvitesPanel({ latestInvite, onLatestInviteChange }: InvitesPanelProps) {
  const { effectiveMotion, toast } = useApp();
  const [invitations, setInvitations] = useState<AdminInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [note, setNote] = useState('');
  const [role, setRole] = useState<'member' | 'admin'>('member');
  const [expiresHours, setExpiresHours] = useState('72');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  const [revokeTarget, setRevokeTarget] = useState<AdminInvitation | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  const controllerRef = useRef<AbortController | null>(null);
  const copiedTimerRef = useRef<number | null>(null);

  const loadInvitations = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    setLoadError(null);
    try {
      const res = await apiFetch<{ invitations: AdminInvitation[] }>('/api/admin/invitations', {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setInvitations(res.invitations || []);
    } catch (err) {
      if (controller.signal.aborted) return;
      setLoadError(err instanceof ApiError ? err.message : 'Could not load invitations.');
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadInvitations();
    return () => {
      controllerRef.current?.abort();
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, [loadInvitations]);

  const handleCreateInvite = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsedHours = Math.trunc(Number(expiresHours));
    if (!Number.isFinite(parsedHours) || parsedHours < 1 || parsedHours > 720) {
      setCreateError('Expiry must be between 1 and 720 hours.');
      return;
    }

    setCreating(true);
    setCreateError(null);
    try {
      const res = await apiFetch<CreateInviteResponse>('/api/admin/invitations', {
        method: 'POST',
        body: JSON.stringify({
          note: note.trim(),
          role,
          expiresHours: parsedHours,
        }),
      });
      onLatestInviteChange({
        id: res.id,
        url: res.inviteUrl,
        note: res.note,
        role: res.role,
        expiresAt: res.expiresAt,
      });
      setCopyState('idle');
      setNote('');
      toast('Single-use invitation created.', 'success');
      void loadInvitations();
    } catch (err) {
      setCreateError(err instanceof ApiError ? err.message : 'Failed to create invitation.');
    } finally {
      setCreating(false);
    }
  };

  const handleCopyInvite = async () => {
    if (!latestInvite) return;
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = null;
    }
    if (!navigator.clipboard?.writeText) {
      setCopyState('failed');
      toast('Clipboard access unavailable. Select and copy the link manually.', 'error');
      return;
    }
    try {
      await navigator.clipboard.writeText(latestInvite.url);
      setCopyState('copied');
      toast('Copied invite link.', 'success');
      copiedTimerRef.current = window.setTimeout(() => {
        setCopyState((current) => (current === 'copied' ? 'idle' : current));
      }, 2400);
    } catch {
      setCopyState('failed');
      toast('Could not write to clipboard. Copy the link manually.', 'error');
    }
  };

  const handleCloseRevokeDialog = () => {
    if (revoking) return;
    setRevokeTarget(null);
    setRevokeError(null);
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;
    const revokedId = revokeTarget.id;
    setRevoking(true);
    setRevokeError(null);
    try {
      await apiFetch(`/api/admin/invitations/${revokedId}`, { method: 'DELETE' });
      setRevokeTarget(null);
      if (latestInvite?.id === revokedId) onLatestInviteChange(null);
      toast('Invitation revoked.', 'info');
      void loadInvitations();
    } catch (err) {
      setRevokeError(err instanceof ApiError ? err.message : 'Failed to revoke invitation.');
    } finally {
      setRevoking(false);
    }
  };

  const activeCount = invitations.filter((inv) => inv.status === 'active').length;
  const reducedMotion = effectiveMotion === 'reduced';

  return (
    <div className="space-y-5">
      <form onSubmit={handleCreateInvite} className="paper sheet space-y-5 p-5 sm:p-8">
        <div className="space-y-1">
          <h2 className="font-display flex items-center gap-2 text-xl font-extrabold tracking-[-0.03em]">
            <KeyRound aria-hidden="true" className="size-4 text-[var(--app-accent-fg)]" />
            Generate Single-Use Invitation
          </h2>
          <p className="text-sm text-[var(--facet-text-muted)]">
            Invite links expire automatically and can only be claimed once.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
          <div className="space-y-1.5 sm:col-span-6">
            <label htmlFor="invite-note" className="block text-sm font-semibold text-[var(--facet-text)]">
              Note
            </label>
            <input
              id="invite-note"
              type="text"
              maxLength={120}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="e.g. For Sam"
              className="app-input h-11 w-full px-3.5 text-[15px]"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-3">
            <label htmlFor="invite-role" className="block text-sm font-semibold text-[var(--facet-text)]">
              Role
            </label>
            <select
              id="invite-role"
              value={role}
              onChange={(event) => setRole(event.target.value as 'member' | 'admin')}
              className="app-input h-11 w-full px-3 text-[15px]"
            >
              <option value="member">Member</option>
              <option value="admin">Admin</option>
            </select>
          </div>

          <div className="space-y-1.5 sm:col-span-3">
            <label htmlFor="invite-hours" className="block text-sm font-semibold text-[var(--facet-text)]">
              Expiry (hours)
            </label>
            <input
              id="invite-hours"
              type="number"
              required
              min={1}
              max={720}
              value={expiresHours}
              onChange={(event) => setExpiresHours(event.target.value)}
              className="app-input font-mono-score h-11 w-full px-3.5 text-[15px]"
            />
          </div>
        </div>

        {createError && (
          <StatusBanner tone="danger" compact>
            {createError}
          </StatusBanner>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-[var(--facet-text-muted)]">
            Allowed window: 1 to 720 hours (up to 30 days).
          </span>
          <button
            type="submit"
            disabled={creating}
            className="app-btn-primary inline-flex min-h-11 items-center gap-2 px-4 text-[15px]"
          >
            <Plus aria-hidden="true" className="size-4" />
            {creating ? 'Generating...' : 'Generate Invite'}
          </button>
        </div>

        {latestInvite && (
          <div className="app-panel-subtle space-y-2.5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold text-[var(--facet-text)]">
                New {latestInvite.role} invitation link
                {latestInvite.note ? ` · ${latestInvite.note}` : ''}
              </div>
              <span className="text-[15px] text-[var(--facet-text-muted)]">
                Expires {formatDateTime(latestInvite.expiresAt)}
              </span>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="text"
                readOnly
                aria-label="Generated invitation URL"
                value={latestInvite.url}
                onFocus={(event) => event.currentTarget.select()}
                className="app-input font-mono-score h-10 min-w-0 flex-1 px-3 text-sm text-[var(--app-accent-fg)]"
              />
              <button
                type="button"
                onClick={() => void handleCopyInvite()}
                className="app-btn-secondary inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 px-3.5 text-sm"
              >
                {copyState === 'copied' ? (
                  <>
                    <Check aria-hidden="true" className="size-3.5 text-[var(--app-accent-fg)]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy aria-hidden="true" className="size-3.5" />
                    Copy Link
                  </>
                )}
              </button>
            </div>

            {copyState === 'failed' && (
              <StatusBanner tone="warning" compact>
                Clipboard access was blocked by the browser. Select the URL field above and press Ctrl+C or Cmd+C.
              </StatusBanner>
            )}
          </div>
        )}
      </form>

      {loadError && (
        <StatusBanner
          tone="danger"
          title="Could not load invitations"
          action={(
            <button
              type="button"
              onClick={() => {
                if (invitations.length === 0) setLoading(true);
                void loadInvitations();
              }}
              className="app-btn-secondary inline-flex min-h-9 items-center gap-1.5 px-3 text-sm"
            >
              <RefreshCw aria-hidden="true" className="size-3.5" />
              Retry
            </button>
          )}
        >
          {loadError}
        </StatusBanner>
      )}

      <section aria-label="Invitation list" className="paper sheet overflow-hidden px-2 pt-1 pb-3 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mx-3 border-b-[3px] border-[var(--facet-text)] py-3 sm:mx-4">
          <div className="flex items-baseline gap-2.5">
            <h3 className="font-display text-xl font-extrabold tracking-[-0.03em]">Issued Invitations</h3>
            {!loading && (
              <span className="text-[15px] text-[var(--facet-text-muted)]">
                {activeCount} active · {invitations.length} total
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => void loadInvitations()}
            className="app-btn-ghost inline-flex min-h-9 items-center gap-1.5 px-3 text-sm"
          >
            <RefreshCw aria-hidden="true" className="size-3.5" />
            Refresh
          </button>
        </div>

        {loading ? (
          <div aria-busy="true" aria-label="Loading invitations" className={`divide-y divide-[var(--app-edge)] ${reducedMotion ? '' : 'animate-pulse'}`}>
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="flex items-center justify-between gap-4 px-5 py-4">
                <div className="space-y-2">
                  <div className="h-4 w-44 rounded bg-[var(--facet-surface-elevated)]" />
                  <div className="h-3 w-64 rounded bg-[var(--facet-surface-elevated)]/60" />
                </div>
                <div className="h-9 w-20 rounded-lg bg-[var(--facet-surface-elevated)]" />
              </div>
            ))}
          </div>
        ) : invitations.length === 0 ? (
          <div className="px-5 py-8 text-[15px] text-[var(--facet-text-muted)]">
            No invitations have been generated yet.
          </div>
        ) : (
          <div className="divide-y divide-[var(--app-edge)]">
            {invitations.map((inv) => {
              const statusMeta = STATUS_META[inv.status] ?? { label: inv.status, tone: 'info' as StatusTone };
              return (
                <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-semibold text-[var(--facet-text)]">
                        {inv.note || 'Untitled invite'}
                      </span>
                      <span
                        data-tone={statusMeta.tone}
                        className="app-status-colors rounded-md border px-2 py-0.5 text-sm font-semibold"
                      >
                        {statusMeta.label}
                      </span>
                      <span className="rounded-md border border-[var(--app-edge)] bg-[var(--facet-surface-elevated)] px-2 py-0.5 text-sm uppercase text-[var(--facet-text-muted)]">
                        {inv.role}
                      </span>
                    </div>
                    <div className="text-sm text-[var(--facet-text-muted)]">
                      Expires {formatDateTime(inv.expiresAt)}
                      {inv.creatorName ? ` · Created by ${inv.creatorName}` : ''}
                      {inv.usedByName ? ` · Used by ${inv.usedByName}` : ''}
                    </div>
                  </div>

                  {inv.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => {
                        setRevokeError(null);
                        setRevokeTarget(inv);
                      }}
                      className="app-btn-danger min-h-9 shrink-0 px-3.5 text-sm"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <Dialog
        open={revokeTarget !== null}
        onClose={handleCloseRevokeDialog}
        dismissible={!revoking}
        size="sm"
        title="Revoke Invitation"
        description="This link will immediately stop working and cannot be reactivated."
        footer={(
          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={revoking}
              onClick={handleCloseRevokeDialog}
              className="app-btn-secondary min-h-10 px-4 text-[15px]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={revoking}
              onClick={() => void handleConfirmRevoke()}
              className="app-btn-danger min-h-10 px-4 text-[15px]"
            >
              {revoking ? 'Revoking...' : 'Revoke Invitation'}
            </button>
          </div>
        )}
      >
        {revokeTarget && (
          <div className="space-y-3 text-[15px]">
            <div className="app-panel-subtle space-y-1 p-3.5 text-sm">
              <div className="font-semibold text-[var(--facet-text)]">
                {revokeTarget.note || 'Untitled invite'}
              </div>
              <div className="text-[var(--facet-text-muted)]">
                Role: <span className="uppercase">{revokeTarget.role}</span> · Expires {formatDateTime(revokeTarget.expiresAt)}
              </div>
            </div>
            {revokeError && (
              <StatusBanner tone="danger" compact>
                {revokeError}
              </StatusBanner>
            )}
          </div>
        )}
      </Dialog>
    </div>
  );
}
