import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Link2, LogOut, RefreshCw, UserCheck, UserX } from 'lucide-react';
import { apiFetch, ApiError } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { Dialog } from '../ui/Dialog';
import { StatusBanner } from '../ui/StatusBanner';

interface AdminMember {
  id: string;
  username: string;
  displayName: string;
  role: 'admin' | 'member';
  isActive: boolean;
  linkedProfileId: string;
  linkedProfileName: string;
  createdAt: string;
}

export function MembersPanel() {
  const { member: currentMember, effectiveMotion, toast } = useApp();
  const [members, setMembers] = useState<AdminMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<AdminMember | null>(null);
  const [revokingSessions, setRevokingSessions] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  const controllerRef = useRef<AbortController | null>(null);

  const loadMembers = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    setLoadError(null);
    try {
      const res = await apiFetch<{ members: AdminMember[] }>('/api/admin/members', {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setMembers(res.members || []);
    } catch (err) {
      if (controller.signal.aborted) return;
      setLoadError(err instanceof ApiError ? err.message : 'Could not load members.');
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadMembers();
    return () => {
      controllerRef.current?.abort();
    };
  }, [loadMembers]);

  const handleToggleActive = async (target: AdminMember) => {
    if (target.id === currentMember?.id) return;
    setTogglingId(target.id);
    try {
      const nextActive = !target.isActive;
      await apiFetch(`/api/admin/members/${target.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextActive }),
      });
      toast(
        nextActive
          ? `${target.displayName} reactivated.`
          : `${target.displayName} deactivated and active sessions ended.`,
        'info',
      );
      void loadMembers();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not update member status.', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleCloseRevokeDialog = () => {
    if (revokingSessions) return;
    setRevokeTarget(null);
    setRevokeError(null);
  };

  const handleConfirmRevokeSessions = async () => {
    if (!revokeTarget) return;
    setRevokingSessions(true);
    setRevokeError(null);
    try {
      await apiFetch(`/api/admin/members/${revokeTarget.id}/revoke-sessions`, { method: 'POST' });
      const name = revokeTarget.displayName;
      setRevokeTarget(null);
      toast(`Ended all active sessions for ${name}.`, 'info');
    } catch (err) {
      setRevokeError(err instanceof ApiError ? err.message : 'Failed to revoke member sessions.');
    } finally {
      setRevokingSessions(false);
    }
  };

  const activeCount = members.filter((item) => item.isActive).length;
  const reducedMotion = effectiveMotion === 'reduced';

  return (
    <div className="space-y-4">
      {loadError && (
        <StatusBanner
          tone="danger"
          title="Could not load members"
          action={(
            <button
              type="button"
              onClick={() => {
                if (members.length === 0) setLoading(true);
                void loadMembers();
              }}
              className="app-btn-secondary inline-flex min-h-9 items-center gap-1.5 px-3 text-xs"
            >
              <RefreshCw aria-hidden="true" className="size-3.5" />
              Retry
            </button>
          )}
        >
          {loadError}
        </StatusBanner>
      )}

      <section aria-label="Group members" className="app-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--app-edge)] px-5 py-3.5">
          <div className="flex items-baseline gap-2.5">
            <h2 className="font-display text-sm font-bold">Member Accounts</h2>
            {!loading && (
              <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">
                {activeCount} active · {members.length} total
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => void loadMembers()}
            className="app-btn-ghost inline-flex min-h-9 items-center gap-1.5 px-3 text-xs"
          >
            <RefreshCw aria-hidden="true" className="size-3.5" />
            Refresh
          </button>
        </div>

        {loading ? (
          <div aria-busy="true" aria-label="Loading members" className={`divide-y divide-[var(--app-edge)] ${reducedMotion ? '' : 'animate-pulse'}`}>
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="flex items-center justify-between gap-4 px-5 py-4">
                <div className="space-y-2">
                  <div className="h-4 w-48 rounded bg-[var(--facet-surface-elevated)]" />
                  <div className="h-3 w-36 rounded bg-[var(--facet-surface-elevated)]/60" />
                </div>
                <div className="flex gap-2">
                  <div className="h-9 w-28 rounded-lg bg-[var(--facet-surface-elevated)]" />
                  <div className="h-9 w-24 rounded-lg bg-[var(--facet-surface-elevated)]" />
                </div>
              </div>
            ))}
          </div>
        ) : members.length === 0 ? (
          <div className="px-5 py-8 text-sm text-[var(--facet-text-muted)]">
            No member accounts found.
          </div>
        ) : (
          <div className="divide-y divide-[var(--app-edge)]">
            {members.map((item) => {
              const isSelf = item.id === currentMember?.id;
              const busy = togglingId === item.id;
              return (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-bold text-[var(--facet-text)]">
                        {item.displayName}
                      </span>
                      <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">
                        @{item.username}
                      </span>
                      {isSelf && (
                        <span className="font-mono-score rounded-md border border-[var(--app-edge)] bg-[var(--facet-surface-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--facet-text-muted)]">
                          You
                        </span>
                      )}
                      <span
                        data-tone={item.role === 'admin' ? 'info' : undefined}
                        className={
                          item.role === 'admin'
                            ? 'app-status-colors font-mono-score rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase'
                            : 'font-mono-score rounded-md border border-[var(--app-edge)] bg-[var(--facet-surface-elevated)] px-2 py-0.5 text-[11px] uppercase text-[var(--facet-text-muted)]'
                        }
                      >
                        {item.role}
                      </span>
                      <span
                        data-tone={item.isActive ? 'success' : 'danger'}
                        className="app-status-colors font-mono-score rounded-md border px-2 py-0.5 text-[11px] font-semibold"
                      >
                        {item.isActive ? 'Active' : 'Disabled'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--facet-text-muted)]">
                      {item.linkedProfileId ? (
                        <>
                          <Link2 aria-hidden="true" className="size-3.5 text-[var(--app-secondary-fg)]" />
                          <span>Linked profile:</span>
                          <Link
                            to={`/profiles/${item.linkedProfileId}`}
                            className="font-medium text-[var(--app-accent-fg)] hover:underline"
                          >
                            {item.linkedProfileName || 'Open profile'}
                          </Link>
                        </>
                      ) : (
                        <span>No linked profile</span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRevokeError(null);
                        setRevokeTarget(item);
                      }}
                      className="app-btn-secondary inline-flex min-h-9 items-center gap-1.5 px-3 text-xs"
                    >
                      <LogOut aria-hidden="true" className="size-3.5" />
                      Revoke Sessions
                    </button>

                    <button
                      type="button"
                      disabled={isSelf || busy}
                      title={isSelf ? 'You cannot deactivate your own admin account' : undefined}
                      onClick={() => void handleToggleActive(item)}
                      className={`inline-flex min-h-9 items-center gap-1.5 px-3 text-xs ${
                        item.isActive ? 'app-btn-danger' : 'app-btn-secondary'
                      }`}
                    >
                      {item.isActive ? (
                        <UserX aria-hidden="true" className="size-3.5" />
                      ) : (
                        <UserCheck aria-hidden="true" className="size-3.5 text-[var(--app-accent-fg)]" />
                      )}
                      {busy
                        ? 'Saving...'
                        : item.isActive
                          ? 'Deactivate'
                          : 'Reactivate'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <Dialog
        open={revokeTarget !== null}
        onClose={handleCloseRevokeDialog}
        dismissible={!revokingSessions}
        size="sm"
        title="Revoke Active Sessions"
        description="Every signed-in browser and live event stream for this member will be terminated immediately."
        footer={(
          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={revokingSessions}
              onClick={handleCloseRevokeDialog}
              className="app-btn-secondary min-h-10 px-4 text-sm"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={revokingSessions}
              onClick={() => void handleConfirmRevokeSessions()}
              className="app-btn-danger min-h-10 px-4 text-sm"
            >
              {revokingSessions ? 'Revoking...' : 'Revoke Sessions'}
            </button>
          </div>
        )}
      >
        {revokeTarget && (
          <div className="space-y-3 text-sm">
            <div className="app-panel-subtle space-y-1 p-3.5 text-xs">
              <div className="font-semibold text-[var(--facet-text)]">
                {revokeTarget.displayName}{' '}
                <span className="font-mono-score font-normal text-[var(--facet-text-muted)]">
                  @{revokeTarget.username}
                </span>
              </div>
              <div className="text-[var(--facet-text-muted)]">
                {revokeTarget.id === currentMember?.id
                  ? 'Warning: this will sign out your own current session as well.'
                  : 'They will need to sign in again with their password.'}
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
