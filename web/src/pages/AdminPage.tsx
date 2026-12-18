import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Copy,
  Flag,
  GitMerge,
  KeyRound,
  Settings2,
  ShieldCheck,
  UserX,
  Users,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { useApp } from '../context/AppContext';
import type { ProfileSummary } from '../types/facet';

export function AdminPage() {
  const { member, settings, refreshAuth, toast } = useApp();
  const [tab, setTab] = useState<'invites' | 'members' | 'merge' | 'reports' | 'settings'>('invites');

  // Invitations
  const [invitations, setInvitations] = useState<any[]>([]);
  const [inviteNote, setInviteNote] = useState('');
  const [inviteRole, setInviteRole] = useState<'member' | 'admin'>('member');
  const [inviteHours, setInviteHours] = useState(72);
  const [latestInviteUrl, setLatestInviteUrl] = useState('');

  // Members
  const [members, setMembers] = useState<any[]>([]);

  // Reports
  const [reports, setReports] = useState<any[]>([]);

  // Settings
  const [appTitle, setAppTitle] = useState(settings.app_title);
  const [normDesc, setNormDesc] = useState(settings.normality_description);
  const [trendDays, setTrendDays] = useState(Number(settings.trend_window_days || 14));

  // Merge state
  const [allProfiles, setAllProfiles] = useState<ProfileSummary[]>([]);
  const [sourceId, setSourceId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [mergePreview, setMergePreview] = useState<any | null>(null);
  const [resolutions, setResolutions] = useState<Record<string, 'keep_target' | 'keep_source'>>({});
  const [keepLinkFrom, setKeepLinkFrom] = useState<'target' | 'source' | 'none'>('target');

  const loadAll = useCallback(async () => {
    const [invRes, memRes, repRes, profRes] = await Promise.all([
      apiFetch<{ invitations: any[] }>('/api/admin/invitations'),
      apiFetch<{ members: any[] }>('/api/admin/members'),
      apiFetch<{ reports: any[] }>('/api/admin/reports'),
      apiFetch<{ profiles: ProfileSummary[] }>('/api/profiles?page=1&pageSize=60&sort=name&dir=asc'),
    ]);
    setInvitations(invRes.invitations || []);
    setMembers(memRes.members || []);
    setReports(repRes.reports || []);
    setAllProfiles(profRes.profiles || []);
  }, []);

  useEffect(() => {
    if (member?.role === 'admin') {
      void loadAll();
    }
  }, [member?.role, loadAll]);

  useEffect(() => {
    setAppTitle(settings.app_title);
    setNormDesc(settings.normality_description);
    setTrendDays(Number(settings.trend_window_days || 14));
  }, [settings]);

  if (member?.role !== 'admin') {
    return (
      <div className="facet-glass rounded-3xl p-8 text-center space-y-2">
        <h1 className="font-display text-xl font-bold">Admin Permission Required</h1>
        <p className="text-sm text-[var(--facet-text-muted)]">Only group admins can access this console.</p>
      </div>
    );
  }

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ inviteUrl: string }>('/api/admin/invitations', {
        method: 'POST',
        body: JSON.stringify({ note: inviteNote, role: inviteRole, expiresHours: inviteHours }),
      });
      setLatestInviteUrl(res.inviteUrl);
      setInviteNote('');
      toast('Single-use invitation created.', 'success');
      void loadAll();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to create invite.', 'error');
    }
  };

  const handleRevokeInvite = async (id: string) => {
    await apiFetch(`/api/admin/invitations/${id}`, { method: 'DELETE' });
    toast('Invitation revoked.', 'info');
    void loadAll();
  };

  const handleToggleMember = async (id: string, isActive: boolean) => {
    try {
      await apiFetch(`/api/admin/members/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      });
      toast(isActive ? 'Member reactivated.' : 'Member deactivated and sessions ended.', 'info');
      void loadAll();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Update failed.', 'error');
    }
  };

  const handleRevokeSessions = async (id: string) => {
    await apiFetch(`/api/admin/members/${id}/revoke-sessions`, { method: 'POST' });
    toast('All active sessions ended for member.', 'info');
  };

  const handlePreviewMerge = async () => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    try {
      const res = await apiFetch('/api/admin/profiles/merge/preview', {
        method: 'POST',
        body: JSON.stringify({ sourceProfileId: sourceId, targetProfileId: targetId }),
      });
      setMergePreview(res);
      const defaults: Record<string, 'keep_target' | 'keep_source'> = {};
      for (const c of res.conflicts || []) {
        defaults[c.conflictKey] = 'keep_target';
      }
      setResolutions(defaults);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Preview failed.', 'error');
    }
  };

  const handleExecuteMerge = async () => {
    if (!mergePreview) return;
    if (!window.confirm('Merge these profiles? Source profile will be archived and ratings combined per your resolution.')) {
      return;
    }
    try {
      await apiFetch('/api/admin/profiles/merge', {
        method: 'POST',
        body: JSON.stringify({
          sourceProfileId: sourceId,
          targetProfileId: targetId,
          resolutions,
          keepLinkFrom,
        }),
      });
      toast('Profiles merged successfully.', 'success');
      setMergePreview(null);
      setSourceId('');
      setTargetId('');
      void loadAll();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Merge failed.', 'error');
    }
  };

  const handleResolveReport = async (id: string, status: 'resolved' | 'dismissed') => {
    const note = window.prompt('Resolution note (optional):', '') ?? '';
    await apiFetch(`/api/admin/reports/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, resolutionNote: note }),
    });
    toast(`Report marked ${status}.`, 'success');
    void loadAll();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          appTitle: appTitle.trim(),
          normalityDescription: normDesc.trim(),
          trendWindowDays: trendDays,
        }),
      });
      await refreshAuth();
      toast('Group settings updated.', 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not save settings.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
          <ShieldCheck className="h-7 w-7 text-[var(--facet-accent)]" />
          Admin Console
        </h1>
        <p className="text-xs sm:text-sm text-[var(--facet-text-muted)]">
          Manage invitations, member access, duplicate profile merges, moderation queue, and group definitions.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['invites', 'Invitations', KeyRound],
            ['members', 'Members', Users],
            ['merge', 'Merge Duplicates', GitMerge],
            ['reports', `Reports (${reports.filter((r) => r.status === 'open').length})`, Flag],
            ['settings', 'Group Config', Settings2],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold min-h-[42px] border ${
              tab === key
                ? 'border-[var(--facet-accent)] bg-[var(--facet-accent)] text-[var(--facet-accent-ink)]'
                : 'border-[var(--facet-border)] bg-[var(--facet-surface)] text-[var(--facet-text-muted)]'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Invitations Tab */}
      {tab === 'invites' && (
        <div className="space-y-5">
          <form onSubmit={handleCreateInvite} className="facet-glass rounded-3xl p-5 space-y-4">
            <h2 className="font-display text-base font-bold">Generate Single-Use Invitation</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                value={inviteNote}
                onChange={(e) => setInviteNote(e.target.value)}
                placeholder="Note (e.g. For Sam)"
                className="h-11 rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)] px-3 text-sm"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as 'member' | 'admin')}
                className="h-11 rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)] px-3 text-sm"
              >
                <option value="member">Role: Member</option>
                <option value="admin">Role: Admin</option>
              </select>
              <input
                type="number"
                min={1}
                max={720}
                value={inviteHours}
                onChange={(e) => setInviteHours(Number(e.target.value))}
                aria-label="Expiry hours"
                className="h-11 rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)] px-3 text-sm font-mono-score"
              />
            </div>
            <button type="submit" className="facet-btn-primary rounded-xl px-5 py-2.5 text-sm min-h-[44px]">
              Create Invite Link
            </button>

            {latestInviteUrl && (
              <div className="rounded-2xl bg-[var(--facet-accent)]/12 border border-[var(--facet-accent)]/40 p-3.5 flex flex-wrap items-center justify-between gap-2">
                <code className="text-xs break-all font-mono-score text-[var(--facet-accent)]">
                  {latestInviteUrl}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(latestInviteUrl);
                    toast('Copied invite URL.', 'success');
                  }}
                  className="facet-btn-secondary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy
                </button>
              </div>
            )}
          </form>

          <div className="facet-glass rounded-3xl divide-y divide-[var(--facet-border)]">
            {invitations.map((inv) => (
              <div key={inv.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-sm">
                    {inv.note || 'Untitled invite'}{' '}
                    <span className="uppercase font-mono-score text-[11px] text-[var(--facet-secondary)]">
                      [{inv.status}]
                    </span>
                  </div>
                  <div className="text-[var(--facet-text-muted)]">
                    Role: {inv.role} · Expires {new Date(inv.expiresAt).toLocaleString()}
                    {inv.usedByName && ` · Used by ${inv.usedByName}`}
                  </div>
                </div>
                {inv.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => void handleRevokeInvite(inv.id)}
                    className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-red-300 font-semibold"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Members Tab */}
      {tab === 'members' && (
        <div className="facet-glass rounded-3xl divide-y divide-[var(--facet-border)]">
          {members.map((m) => (
            <div key={m.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-display font-bold text-sm flex items-center gap-2">
                  {m.displayName}
                  <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">@{m.username}</span>
                  <span className="rounded-full bg-[var(--facet-surface-elevated)] px-2 py-0.5 text-[10px] uppercase">
                    {m.role}
                  </span>
                  {!m.isActive && (
                    <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] text-red-300">
                      Deactivated
                    </span>
                  )}
                </div>
                <div className="text-xs text-[var(--facet-text-muted)] mt-0.5">
                  {m.linkedProfileId ? (
                    <>
                      Linked profile:{' '}
                      <Link to={`/profiles/${m.linkedProfileId}`} className="text-[var(--facet-accent)] hover:underline">
                        {m.linkedProfileName}
                      </Link>
                    </>
                  ) : (
                    'No linked profile'
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleRevokeSessions(m.id)}
                  className="facet-btn-secondary rounded-xl px-3 py-1.5 text-xs"
                >
                  End Sessions
                </button>
                {m.id !== member.id && (
                  <button
                    type="button"
                    onClick={() => void handleToggleMember(m.id, !m.isActive)}
                    className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold ${
                      m.isActive
                        ? 'border border-red-500/35 bg-red-500/10 text-red-300'
                        : 'bg-[var(--facet-accent)]/15 text-[var(--facet-accent)]'
                    }`}
                  >
                    {m.isActive ? <UserX className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
                    {m.isActive ? 'Deactivate' : 'Reactivate'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Duplicate Merge Tab */}
      {tab === 'merge' && (
        <div className="facet-glass rounded-3xl p-5 space-y-5">
          <div>
            <h2 className="font-display text-base font-bold">Merge Duplicate Profiles</h2>
            <p className="text-xs text-[var(--facet-text-muted)] mt-0.5">
              Preview conflicts first, explicitly choose which duplicate rating to keep (scores are never rewritten), and recheck self-rating links.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold">Duplicate Source (will be archived)</label>
              <select
                value={sourceId}
                onChange={(e) => {
                  setSourceId(e.target.value);
                  setMergePreview(null);
                }}
                className="h-11 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)] px-3 text-sm"
              >
                <option value="">Select source...</option>
                {allProfiles.map((p) => (
                  <option key={p.id} value={p.id}>{p.displayName} ({p.stats.ratingCount} ratings)</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">Primary Target (will remain)</label>
              <select
                value={targetId}
                onChange={(e) => {
                  setTargetId(e.target.value);
                  setMergePreview(null);
                }}
                className="h-11 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)] px-3 text-sm"
              >
                <option value="">Select target...</option>
                {allProfiles.map((p) => (
                  <option key={p.id} value={p.id}>{p.displayName} ({p.stats.ratingCount} ratings)</option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            disabled={!sourceId || !targetId || sourceId === targetId}
            onClick={() => void handlePreviewMerge()}
            className="facet-btn-secondary rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-45"
          >
            Preview Merge Conflicts
          </button>

          {mergePreview && (
            <div className="rounded-2xl bg-[var(--facet-bg)]/60 border border-[var(--facet-border)] p-4 space-y-4">
              <div className="text-xs space-y-1">
                <div>Non-conflicting ratings to move: <strong>{mergePreview.nonConflictingMoveCount}</strong></div>
                <div>Duplicate rating conflicts: <strong>{mergePreview.conflicts.length}</strong></div>
                {mergePreview.selfRatingRemovedCount > 0 && (
                  <div className="text-amber-300">
                    Self-rating rule: {mergePreview.selfRatingRemovedCount} self-rating(s) will be removed automatically.
                  </div>
                )}
              </div>

              {mergePreview.linkedMemberConflict && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-amber-300">Both profiles are linked to different members:</label>
                  <select
                    value={keepLinkFrom}
                    onChange={(e) => setKeepLinkFrom(e.target.value as any)}
                    className="h-10 rounded-xl border border-[var(--facet-border)] bg-[var(--facet-surface)] px-3 text-xs"
                  >
                    <option value="target">Keep target's member link</option>
                    <option value="source">Keep source's member link</option>
                    <option value="none">Unlink both</option>
                  </select>
                </div>
              )}

              {mergePreview.conflicts.map((c: any) => (
                <div key={c.conflictKey} className="rounded-xl border border-[var(--facet-border)] p-3 space-y-2 text-xs">
                  <div className="font-semibold">
                    Conflict for {c.author.isAnonymous ? 'Anonymous member' : c.author.displayName}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono-score">
                    <label className="flex items-start gap-2 rounded-lg bg-[var(--facet-surface)] p-2 cursor-pointer">
                      <input
                        type="radio"
                        name={c.conflictKey}
                        checked={resolutions[c.conflictKey] === 'keep_target'}
                        onChange={() => setResolutions((prev) => ({ ...prev, [c.conflictKey]: 'keep_target' }))}
                      />
                      <div>
                        <div className="font-sans font-semibold">Keep Target</div>
                        <div>L:{c.targetRating.looks} C:{c.targetRating.competence} R:{c.targetRating.real} H:{c.targetRating.humble} N:{c.targetRating.normality}</div>
                      </div>
                    </label>
                    <label className="flex items-start gap-2 rounded-lg bg-[var(--facet-surface)] p-2 cursor-pointer">
                      <input
                        type="radio"
                        name={c.conflictKey}
                        checked={resolutions[c.conflictKey] === 'keep_source'}
                        onChange={() => setResolutions((prev) => ({ ...prev, [c.conflictKey]: 'keep_source' }))}
                      />
                      <div>
                        <div className="font-sans font-semibold">Keep Source</div>
                        <div>L:{c.sourceRating.looks} C:{c.sourceRating.competence} R:{c.sourceRating.real} H:{c.sourceRating.humble} N:{c.sourceRating.normality}</div>
                      </div>
                    </label>
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={() => void handleExecuteMerge()}
                className="facet-btn-primary rounded-xl px-5 py-2.5 text-sm min-h-[44px]"
              >
                Execute Merge
              </button>
            </div>
          )}
        </div>
      )}

      {/* Reports Tab */}
      {tab === 'reports' && (
        <div className="facet-glass rounded-3xl divide-y divide-[var(--facet-border)]">
          {reports.length === 0 ? (
            <p className="p-6 text-sm text-[var(--facet-text-muted)]">No moderation reports or removal requests.</p>
          ) : (
            reports.map((rp) => (
              <div key={rp.id} className="p-4 flex flex-wrap items-start justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="font-semibold text-sm flex items-center gap-2">
                    <span className="uppercase font-mono-score text-[11px] text-[var(--facet-secondary)]">
                      {rp.targetType}
                    </span>
                    <span>{rp.reason}</span>
                    <span className="rounded-full bg-[var(--facet-surface-elevated)] px-2 py-0.5 text-[10px]">
                      {rp.status}
                    </span>
                  </div>
                  {rp.details && <p className="text-[var(--facet-text-muted)]">{rp.details}</p>}
                  <div className="text-[var(--facet-text-muted)]">
                    Reported by {rp.reporterName} ·{' '}
                    {rp.profileId && (
                      <Link to={`/profiles/${rp.profileId}`} className="text-[var(--facet-accent)] hover:underline">
                        Open {rp.profileName || 'profile'}
                      </Link>
                    )}
                  </div>
                </div>
                {rp.status === 'open' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleResolveReport(rp.id, 'resolved')}
                      className="facet-btn-primary rounded-lg px-3 py-1.5 text-xs"
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleResolveReport(rp.id, 'dismissed')}
                      className="facet-btn-secondary rounded-lg px-3 py-1.5 text-xs"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Group Settings Tab (including configurable Normality description!) */}
      {tab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="facet-glass rounded-3xl p-5 space-y-4 max-w-2xl">
          <h2 className="font-display text-base font-bold">Group Configuration</h2>
          <div className="space-y-1">
            <label className="block text-xs font-semibold">Application Title</label>
            <input
              required
              maxLength={40}
              value={appTitle}
              onChange={(e) => setAppTitle(e.target.value)}
              className="h-11 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)] px-3 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold">
              "Normality" Attribute Explanatory Text
            </label>
            <textarea
              rows={3}
              maxLength={300}
              value={normDesc}
              onChange={(e) => setNormDesc(e.target.value)}
              className="w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)] p-3 text-sm"
            />
            <p className="text-[11px] text-[var(--facet-text-muted)]">
              The attribute label "Normality" stays fixed; customize its helper text here once the group agrees on what it measures.
            </p>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold">Trending Window (days of recent distinct raters)</label>
            <input
              type="number"
              min={1}
              max={365}
              value={trendDays}
              onChange={(e) => setTrendDays(Number(e.target.value))}
              className="h-11 w-32 rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)] px-3 text-sm font-mono-score"
            />
          </div>
          <button type="submit" className="facet-btn-primary rounded-xl px-5 py-2.5 text-sm min-h-[44px]">
            Save Group Config
          </button>
        </form>
      )}
    </div>
  );
}
