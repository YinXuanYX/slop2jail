import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  Camera,
  Edit3,
  EyeOff,
  Flag,
  Link2,
  MessageSquare,
  Send,
  Shield,
  Swords,
  Trash2,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch, ApiError } from '../lib/api';
import { ATTRIBUTES, getAttributeDescription } from '../lib/attributes';
import { useApp } from '../context/AppContext';
import { Avatar } from '../components/Avatar';
import { RadarChart } from '../components/RadarChart';
import { RatingEditor } from '../components/RatingEditor';
import { GatedNotice } from '../components/GatedNotice';
import { GENDERS, genderLabel } from '../lib/genders';
import type { ProfileDetailResponse } from '../types/facet';

export function ProfilePage() {
  const { id = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { member, preferences, settings, categories, subscribeLive, toast } = useApp();

  const [blindMode, setBlindMode] = useState(preferences.defaultBlindMode);
  const [data, setData] = useState<ProfileDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(searchParams.get('rate') === '1');
  const [compareView, setCompareView] = useState<'both' | 'group' | 'personal'>('both');

  // Edit profile modal state
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editNick, setEditNick] = useState('');
  const [editGender, setEditGender] = useState('unspecified');
  const [editCat, setEditCat] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editTags, setEditTags] = useState('');

  // Photo upload modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadPerm, setUploadPerm] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Report modal state
  const [reportTarget, setReportTarget] = useState<{
    type: 'profile' | 'review' | 'comment' | 'profile_removal';
    id: string;
    label: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');

  // Discussion comment state
  const [commentBody, setCommentBody] = useState('');
  const [commentAnon, setCommentAnon] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentBody, setEditingCommentBody] = useState('');

  // Admin member linking
  const [adminMembers, setAdminMembers] = useState<{ id: string; displayName: string; username: string }[]>([]);

  const loadProfile = useCallback(
    async (blindOverride?: boolean) => {
      const b = blindOverride !== undefined ? blindOverride : blindMode;
      try {
        const res = await apiFetch<ProfileDetailResponse>(
          `/api/profiles/${encodeURIComponent(id)}${b ? '?blind=true' : ''}`,
        );
        setData(res);
        setError(null);
      } catch (e: any) {
        setError(e?.message || 'Profile not found.');
      } finally {
        setLoading(false);
      }
    },
    [id, blindMode],
  );

  useEffect(() => {
    setLoading(true);
    void loadProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (searchParams.get('rate') === '1') {
      setShowEditor(true);
    }
  }, [searchParams]);

  // Live SSE updates — suppressed for this profile while Blind Mode is active!
  useEffect(() => {
    return subscribeLive((ev) => {
      if (ev.profileId === id && !blindMode) {
        void loadProfile(false);
      }
    });
  }, [subscribeLive, id, blindMode, loadProfile]);

  useEffect(() => {
    if (member?.role === 'admin') {
      apiFetch<{ members: { id: string; displayName: string; username: string }[] }>('/api/admin/members')
        .then((res) => setAdminMembers(res.members || []))
        .catch(() => {});
    }
  }, [member?.role]);

  const openEditProfile = () => {
    if (!data) return;
    setEditName(data.profile.displayName);
    setEditNick(data.profile.nickname || '');
    setEditGender(data.profile.gender || 'unspecified');
    setEditCat(data.profile.categoryId || '');
    setEditDesc(data.profile.description || '');
    setEditTags((data.profile.tags || []).join(', '));
    setEditOpen(true);
  };

  const handleSaveProfileEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/profiles/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: editName.trim(),
          nickname: editNick.trim(),
          gender: editGender,
          categoryId: editCat,
          description: editDesc.trim(),
          tags: editTags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
        }),
      });
      setEditOpen(false);
      toast('Profile updated.', 'success');
      void loadProfile();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Update failed.', 'error');
    }
  };

  const handleUploadAvatar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile || !uploadPerm) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', uploadFile);
      fd.append('permissionConfirmed', 'true');
      await apiFetch(`/api/profiles/${id}/avatar`, { method: 'POST', body: fd });
      setUploadOpen(false);
      setUploadFile(null);
      setUploadPerm(false);
      toast('Photo uploaded (EXIF metadata stripped).', 'success');
      void loadProfile();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveAvatar = async () => {
    try {
      await apiFetch(`/api/profiles/${id}/avatar`, { method: 'DELETE' });
      toast('Reverted to generated avatar.', 'info');
      void loadProfile();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not remove photo.', 'error');
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    try {
      await apiFetch(`/api/profiles/${id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: commentBody.trim(), isAnonymous: commentAnon }),
      });
      setCommentBody('');
      toast('Comment posted.', 'success');
      void loadProfile();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to post comment.', 'error');
    }
  };

  const handleSaveCommentEdit = async (commentId: string) => {
    try {
      await apiFetch(`/api/comments/${commentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ body: editingCommentBody.trim(), isAnonymous: false }),
      });
      setEditingCommentId(null);
      toast('Comment updated.', 'success');
      void loadProfile();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to update comment.', 'error');
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!window.confirm('Delete this comment?')) return;
    try {
      await apiFetch(`/api/comments/${commentId}`, { method: 'DELETE' });
      toast('Comment deleted.', 'info');
      void loadProfile();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Delete failed.', 'error');
    }
  };

  const handleModerate = async (kind: 'reviews' | 'comments', targetId: string) => {
    const reason = window.prompt('Moderation reason (shown to members):', 'Removed by admin');
    if (reason === null) return;
    try {
      await apiFetch(`/api/admin/${kind}/${targetId}/moderate`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      toast('Content moderated.', 'info');
      void loadProfile();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Moderation failed.', 'error');
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget || !reportReason.trim()) return;
    try {
      await apiFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: reportTarget.type,
          targetId: reportTarget.id,
          profileId: id,
          reason: reportReason.trim(),
          details: reportDetails.trim(),
        }),
      });
      setReportTarget(null);
      setReportReason('');
      setReportDetails('');
      toast('Report submitted to admins.', 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not submit report.', 'error');
    }
  };

  const handleLinkMember = async (memberId: string) => {
    try {
      const res = await apiFetch<{ removedSelfRating?: boolean }>(`/api/admin/profiles/${id}/link`, {
        method: 'PUT',
        body: JSON.stringify({ memberId: memberId || null }),
      });
      toast(
        res.removedSelfRating
          ? 'Linked profile and removed prior self-rating.'
          : memberId
            ? 'Profile linked to member account.'
            : 'Profile unlinked.',
        'success',
      );
      void loadProfile();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to update link.', 'error');
    }
  };

  if (loading) {
    return <div className="h-96 rounded-3xl bg-[var(--facet-surface)] animate-pulse" />;
  }

  if (error || !data) {
    return (
      <div className="facet-glass rounded-3xl p-8 text-center space-y-3">
        <p className="text-sm text-red-300">{error || 'Profile not found.'}</p>
        <Link to="/people" className="facet-btn-secondary inline-flex rounded-xl px-4 py-2 text-sm">
          Back to People
        </Link>
      </div>
    );
  }

  const { profile, stats, myRating, distributions, extremes, history, reviews, comments, badges } = data;
  const earnedBadges = badges.filter((b) => b.earned);

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="facet-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold min-h-[40px]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/versus?ids=${encodeURIComponent(profile.id)}`}
            className="facet-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold min-h-[40px]"
          >
            <Swords className="h-4 w-4 text-[var(--facet-secondary)]" />
            Compare
          </Link>
          {profile.canEdit && (
            <>
              <button
                type="button"
                onClick={openEditProfile}
                className="facet-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold min-h-[40px]"
              >
                <Edit3 className="h-4 w-4" /> Edit
              </button>
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="facet-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold min-h-[40px]"
              >
                <Camera className="h-4 w-4" /> Photo
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() =>
              setReportTarget({ type: 'profile_removal', id: profile.id, label: profile.displayName })
            }
            className="facet-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-[var(--facet-text-muted)] min-h-[40px]"
          >
            <Flag className="h-3.5 w-3.5" /> Report / Remove
          </button>
        </div>
      </div>

      {/* Character Sheet Hero Header */}
      <section className="facet-glass rounded-3xl p-5 sm:p-7">
        <div className="flex flex-col md:flex-row md:items-center gap-5">
          <Avatar
            seed={profile.avatarSeed}
            name={profile.displayName}
            avatarUrl={profile.avatarUrl}
            hasAvatar={profile.hasAvatar}
            size="xl"
          />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight">
                {profile.displayName}
              </h1>
              {profile.nickname && (
                <span className="text-base text-[var(--facet-text-muted)]">"{profile.nickname}"</span>
              )}
              {profile.gender && profile.gender !== 'unspecified' && (
                <span className="rounded-full bg-[var(--facet-surface-elevated)] border border-[var(--facet-border)] px-3 py-1 text-xs font-medium">
                  {genderLabel(profile.gender)}
                </span>
              )}
              {profile.categoryName && (
                <span className="rounded-full bg-[var(--facet-surface-elevated)] border border-[var(--facet-border)] px-3 py-1 text-xs font-medium">
                  {profile.categoryName}
                </span>
              )}
            </div>

            {profile.description && (
              <p className="text-sm text-[var(--facet-text-muted)] max-w-3xl leading-relaxed">
                {profile.description}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {profile.tags?.map((t) => (
                <span
                  key={t}
                  className="rounded-lg bg-[var(--facet-bg)]/70 border border-[var(--facet-border)] px-2.5 py-0.5 text-xs text-[var(--facet-text-muted)]"
                >
                  #{t}
                </span>
              ))}
              {earnedBadges.map((b) => (
                <span
                  key={b.key}
                  title={b.description}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--facet-accent)]/15 border border-[var(--facet-accent)]/35 px-2.5 py-0.5 text-xs font-semibold text-[var(--facet-accent)]"
                >
                  <Award className="h-3.5 w-3.5" />
                  {b.title}
                </span>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-[var(--facet-text-muted)]">
              <span className="font-mono-score">
                {blindMode
                  ? 'Group count hidden (Blind Mode)'
                  : `${stats?.ratingCount ?? 0} active ${stats?.ratingCount === 1 ? 'rating' : 'ratings'}`}
              </span>
              <span>Added by {profile.creatorName}</span>
              {profile.linkedMemberId && (
                <span className="inline-flex items-center gap-1 text-[var(--facet-secondary)]">
                  <Link2 className="h-3.5 w-3.5" /> Linked to group member
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2 shrink-0">
            {!profile.isSelfLinked && (
              <button
                type="button"
                onClick={() => {
                  setShowEditor((v) => !v);
                  if (searchParams.get('rate')) setSearchParams({});
                }}
                className="facet-btn-primary rounded-xl px-5 py-3 text-sm min-h-[46px]"
              >
                {showEditor ? 'Hide Rating Editor' : myRating ? 'Edit Your Rating' : 'Rate Profile'}
              </button>
            )}
            {member?.role === 'admin' && (
              <select
                aria-label="Admin link profile to member"
                value={profile.linkedMemberId || ''}
                onChange={(e) => void handleLinkMember(e.target.value)}
                className="h-10 rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)] px-3 text-xs"
              >
                <option value="">Link to member: Unlinked</option>
                {adminMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    Linked: {m.displayName} (@{m.username})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      </section>

      {/* Rating Editor (auto-expanded after Quick Add or on button click) */}
      {showEditor && (
        <RatingEditor
          profileId={profile.id}
          profileName={profile.displayName}
          initialRating={myRating}
          groupStats={stats}
          blindMode={blindMode}
          onToggleBlindMode={(next) => {
            setBlindMode(next);
            void loadProfile(next);
          }}
          isSelfLinked={profile.isSelfLinked}
          onSaved={() => {
            setBlindMode(false);
            void loadProfile(false);
          }}
          onDeleted={() => void loadProfile(false)}
          onSaveAndDrawNext={() => navigate('/random?autostart=1')}
        />
      )}

      {/* Main Analytics Panel (or Blind Mode Veil) */}
      {blindMode ? (
        <div className="facet-glass rounded-3xl p-8 text-center space-y-3 border-[var(--facet-secondary)]/35">
          <EyeOff className="h-8 w-8 text-[var(--facet-secondary)] mx-auto" />
          <h2 className="font-display text-lg font-bold">Group Results Hidden in Blind Mode</h2>
          <p className="text-sm text-[var(--facet-text-muted)] max-w-md mx-auto">
            Save your rating above or exit Blind Mode to reveal group attribute means, score distributions, history,
            reviews, and discussion.
          </p>
          <button
            type="button"
            onClick={() => {
              setBlindMode(false);
              void loadProfile(false);
            }}
            className="facet-btn-secondary rounded-xl px-4 py-2.5 text-sm font-semibold"
          >
            Exit Blind Mode &amp; Reveal
          </button>
        </div>
      ) : (
        <>
          {/* Radar + 5 Attribute Bars + Personal vs Group Switch */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 facet-glass facet-grid-bg rounded-3xl p-5 flex flex-col items-center justify-between">
              <div className="w-full flex items-center justify-between mb-2">
                <h2 className="font-display text-base font-bold">Attribute Radar</h2>
                <div className="inline-flex rounded-lg border border-[var(--facet-border)] bg-[var(--facet-bg)] p-0.5 text-[11px]">
                  {(['both', 'group', 'personal'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setCompareView(m)}
                      className={`px-2.5 py-1 rounded-md capitalize font-medium ${
                        compareView === m
                          ? 'bg-[var(--facet-accent)] text-[var(--facet-accent-ink)]'
                          : 'text-[var(--facet-text-muted)]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <RadarChart
                groupScores={compareView !== 'personal' && stats && stats.ratingCount > 0 ? stats : null}
                draftScores={compareView !== 'group' && myRating ? myRating : null}
              />
              <p className="text-[11px] text-[var(--facet-text-muted)] text-center mt-2">
                Separate arithmetic means across {stats?.ratingCount ?? 0} active{' '}
                {stats?.ratingCount === 1 ? 'rating' : 'ratings'}. No combined overall score.
              </p>
            </div>

            <div className="lg:col-span-7 facet-glass rounded-3xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold">Five Attributes Breakdown</h2>
                {extremes?.highest && extremes?.lowest && (
                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="rounded-lg bg-[var(--facet-accent)]/12 px-2.5 py-1 font-mono-score text-[var(--facet-accent)]">
                      High: {extremes.highest.label} {extremes.highest.value.toFixed(1)}
                    </span>
                    <span className="rounded-lg bg-[var(--facet-surface-elevated)] px-2.5 py-1 font-mono-score text-[var(--facet-text-muted)]">
                      Low: {extremes.lowest.label} {extremes.lowest.value.toFixed(1)}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-4">
                {ATTRIBUTES.map((attr) => {
                  const gVal = stats && stats.ratingCount > 0 ? stats[attr.key] : null;
                  const pVal = myRating ? myRating[attr.key] : null;
                  const buckets = distributions?.[attr.key] || [];
                  const maxBucket = Math.max(1, ...buckets);

                  return (
                    <div key={attr.key} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <div>
                          <span className="font-display text-sm font-semibold">{attr.label}</span>
                          <span className="ml-2 text-[11px] text-[var(--facet-text-muted)] hidden sm:inline">
                            {getAttributeDescription(attr.key, settings.normality_description)}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 font-mono-score text-xs shrink-0">
                          {pVal !== null && (
                            <span className="text-[var(--facet-accent)] font-bold">You: {pVal}</span>
                          )}
                          <span className="text-[#B29AFF] font-semibold">
                            Group: {gVal !== null && gVal !== undefined ? gVal.toFixed(1) : 'Unrated'}
                          </span>
                        </div>
                      </div>

                      <div className="relative h-2.5 w-full rounded-full bg-[var(--facet-surface-elevated)] overflow-hidden">
                        {gVal !== null && gVal !== undefined && (
                          <div
                            className="absolute inset-y-0 left-0 rounded-full bg-[#B29AFF]/75 transition-all duration-300"
                            style={{ width: `${Math.max(1, gVal)}%` }}
                          />
                        )}
                        {pVal !== null && (
                          <div
                            className="absolute top-0 bottom-0 w-1.5 rounded-full bg-[var(--facet-accent)] shadow"
                            style={{ left: `calc(${pVal}% - 3px)` }}
                            title={`Your score: ${pVal}`}
                          />
                        )}
                      </div>

                      {/* 10-bucket mini distribution histogram */}
                      {stats && stats.ratingCount > 0 && (
                        <div className="flex items-end gap-0.5 h-5 pt-0.5" aria-label={`${attr.label} score distribution`}>
                          {buckets.map((cnt, bIdx) => (
                            <div
                              key={bIdx}
                              title={`${bIdx * 10}-${bIdx === 9 ? 100 : bIdx * 10 + 9}: ${cnt}`}
                              className="flex-1 rounded-t-xs bg-[var(--facet-secondary)]/30"
                              style={{ height: cnt > 0 ? `${Math.max(22, (cnt / maxBucket) * 100)}%` : '12%', opacity: cnt > 0 ? 0.9 : 0.2 }}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Recharts Score History */}
          {history.length > 0 && (
            <section className="facet-glass rounded-3xl p-5 space-y-3">
              <h2 className="font-display text-base font-bold">Score History</h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={history.map((h) => ({
                      ...h,
                      label: new Date(h.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                    <XAxis dataKey="label" stroke="var(--facet-text-muted)" fontSize={11} />
                    <YAxis domain={[0, 100]} stroke="var(--facet-text-muted)" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--facet-surface)',
                        border: '1px solid var(--facet-border)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    {ATTRIBUTES.map((a) => (
                      <Line
                        key={a.key}
                        type="monotone"
                        dataKey={a.key}
                        name={a.label}
                        stroke={a.accent}
                        strokeWidth={2}
                        dot={{ r: 3 }}
                        connectNulls
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          {/* Reviews + Separate Discussion Thread */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Dated Reviews with Individual Scores */}
            <section className="lg:col-span-6 facet-glass rounded-3xl p-5 space-y-4">
              <h2 className="font-display text-base font-bold">
                Reviews ({reviews.length})
              </h2>
              {reviews.length === 0 ? (
                <p className="text-sm text-[var(--facet-text-muted)]">
                  No written reviews yet. Add an optional review inside the rating editor.
                </p>
              ) : (
                <div className="space-y-3">
                  {reviews.map((rv) => (
                    <article
                      key={rv.id}
                      className="rounded-2xl bg-[var(--facet-bg)]/55 border border-[var(--facet-border)] p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">
                            {rv.author.isAnonymous ? 'Anonymous' : rv.author.displayName}
                          </span>
                          {rv.author.isAnonymous && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--facet-secondary)]/15 px-2 py-0.5 text-[10px] text-[var(--facet-secondary)]">
                              <Shield className="h-2.5 w-2.5" /> Hidden
                            </span>
                          )}
                          {rv.author.isMine && (
                            <span className="rounded-full bg-[var(--facet-accent)]/15 px-2 py-0.5 text-[10px] text-[var(--facet-accent)]">
                              You
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-[var(--facet-text-muted)]">
                          {new Date(rv.updatedAt).toLocaleDateString()}
                        </span>
                      </div>

                      <div className="grid grid-cols-5 gap-1.5 text-center">
                        {ATTRIBUTES.map((a) => (
                          <div key={a.key} className="rounded-lg bg-[var(--facet-surface)] py-1 px-1">
                            <div className="text-[9px] text-[var(--facet-text-muted)]">{a.shortLabel}</div>
                            <div className="font-mono-score text-xs font-bold">{rv.scores[a.key]}</div>
                          </div>
                        ))}
                      </div>

                      <p className={`text-sm leading-relaxed ${rv.moderatedRemoved ? 'italic text-[var(--facet-text-muted)]' : ''}`}>
                        {rv.body}
                      </p>

                      <div className="flex items-center justify-end gap-2 pt-1 text-[11px]">
                        {!rv.moderatedRemoved && (
                          <button
                            type="button"
                            onClick={() =>
                              setReportTarget({ type: 'review', id: rv.id, label: 'review' })
                            }
                            className="text-[var(--facet-text-muted)] hover:text-[var(--facet-text)]"
                          >
                            Report
                          </button>
                        )}
                        {member?.role === 'admin' && !rv.moderatedRemoved && (
                          <button
                            type="button"
                            onClick={() => void handleModerate('reviews', rv.id)}
                            className="text-red-300 hover:underline"
                          >
                            Moderate
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Separate Discussion Thread */}
            <section className="lg:col-span-6 facet-glass rounded-3xl p-5 space-y-4">
              <h2 className="font-display text-base font-bold flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-[var(--facet-secondary)]" />
                Discussion ({comments.length})
              </h2>

              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {comments.length === 0 ? (
                  <p className="text-sm text-[var(--facet-text-muted)]">Start the conversation about {profile.displayName}.</p>
                ) : (
                  comments.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-2xl bg-[var(--facet-bg)]/55 border border-[var(--facet-border)] p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">
                          {c.author.isAnonymous ? 'Anonymous' : c.author.displayName}
                          {c.author.isMine && (
                            <span className="ml-1.5 text-[10px] text-[var(--facet-accent)]">(you)</span>
                          )}
                        </span>
                        <span className="text-[11px] text-[var(--facet-text-muted)]">
                          {new Date(c.createdAt).toLocaleString()}
                        </span>
                      </div>

                      {editingCommentId === c.id ? (
                        <div className="space-y-2">
                          <textarea
                            rows={2}
                            value={editingCommentBody}
                            onChange={(e) => setEditingCommentBody(e.target.value)}
                            className="w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-surface)] p-2 text-sm"
                          />
                          <div className="flex gap-2 justify-end">
                            <button
                              type="button"
                              onClick={() => setEditingCommentId(null)}
                              className="text-xs text-[var(--facet-text-muted)]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleSaveCommentEdit(c.id)}
                              className="facet-btn-primary rounded-lg px-3 py-1 text-xs"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className={`text-sm ${c.moderatedRemoved ? 'italic text-[var(--facet-text-muted)]' : ''}`}>
                          {c.body}
                        </p>
                      )}

                      {!c.moderatedRemoved && editingCommentId !== c.id && (
                        <div className="flex items-center justify-end gap-3 text-[11px] text-[var(--facet-text-muted)]">
                          {c.author.isMine && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCommentId(c.id);
                                  setEditingCommentBody(c.body);
                                }}
                                className="hover:text-[var(--facet-text)]"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteComment(c.id)}
                                className="text-red-300 hover:underline"
                              >
                                Delete
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setReportTarget({ type: 'comment', id: c.id, label: 'comment' })}
                            className="hover:text-[var(--facet-text)]"
                          >
                            Report
                          </button>
                          {member?.role === 'admin' && (
                            <button
                              type="button"
                              onClick={() => void handleModerate('comments', c.id)}
                              className="text-red-300 hover:underline"
                            >
                              Moderate
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handlePostComment} className="space-y-2.5 pt-2 border-t border-[var(--facet-border)]">
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Write a comment..."
                  className="w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)]/80 p-3 text-sm"
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--facet-text-muted)] cursor-pointer">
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
                    disabled={!commentBody.trim()}
                    className="facet-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs min-h-[40px] disabled:opacity-45"
                  >
                    <Send className="h-3.5 w-3.5" /> Post
                  </button>
                </div>
              </form>
            </section>
          </div>

          <GatedNotice title="Overall Score & Formula-Dependent Badges" />
        </>
      )}

      {/* Edit Profile Modal */}
      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs" role="dialog" aria-modal="true">
          <form onSubmit={handleSaveProfileEdit} className="facet-glass w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold">Edit Profile</h2>
            <div className="space-y-1">
              <label className="block text-xs font-semibold">Display Name</label>
              <input required value={editName} onChange={(e) => setEditName(e.target.value)} className="h-11 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)] px-3 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold">Nickname</label>
                <input value={editNick} onChange={(e) => setEditNick(e.target.value)} className="h-11 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)] px-3 text-sm" />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold">Category</label>
                <select value={editCat} onChange={(e) => setEditCat(e.target.value)} className="h-11 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)] px-3 text-sm">
                  <option value="">None</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <label htmlFor="edit-gender" className="block text-xs font-semibold">Gender</label>
              <select id="edit-gender" value={editGender} onChange={(e) => setEditGender(e.target.value)} className="h-11 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)] px-3 text-sm">
                {GENDERS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold">Tags (comma-separated)</label>
              <input value={editTags} onChange={(e) => setEditTags(e.target.value)} className="h-11 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)] px-3 text-sm" />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold">Description</label>
              <textarea rows={3} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} className="w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)] p-3 text-sm" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditOpen(false)} className="facet-btn-secondary rounded-xl px-4 py-2 text-sm">Cancel</button>
              <button type="submit" className="facet-btn-primary rounded-xl px-4 py-2 text-sm">Save Changes</button>
            </div>
          </form>
        </div>
      )}

      {/* Photo Upload Modal */}
      {uploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs" role="dialog" aria-modal="true">
          <form onSubmit={handleUploadAvatar} className="facet-glass w-full max-w-md rounded-3xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold">Profile Photo</h2>
            <p className="text-xs text-[var(--facet-text-muted)]">
              JPEG or PNG up to 5 MB. Uploaded images are stored privately outside the web root and re-encoded to strip EXIF/GPS metadata.
            </p>
            <input
              type="file"
              accept="image/jpeg,image/png"
              onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-[var(--facet-text-muted)]"
            />
            <label className="flex items-start gap-2 text-xs text-[var(--facet-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={uploadPerm}
                onChange={(e) => setUploadPerm(e.target.checked)}
                className="mt-0.5"
              />
              <span>I confirm I have permission to share this identifiable photo within our private group.</span>
            </label>
            <div className="flex items-center justify-between gap-2 pt-2">
              {profile.hasAvatar ? (
                <button
                  type="button"
                  onClick={() => {
                    setUploadOpen(false);
                    void handleRemoveAvatar();
                  }}
                  className="inline-flex items-center gap-1 text-xs text-red-300 hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove Photo
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button type="button" onClick={() => setUploadOpen(false)} className="facet-btn-secondary rounded-xl px-4 py-2 text-xs">Cancel</button>
                <button type="submit" disabled={!uploadFile || !uploadPerm || uploading} className="facet-btn-primary rounded-xl px-4 py-2 text-xs disabled:opacity-45">
                  {uploading ? 'Uploading...' : 'Upload'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Report / Removal Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs" role="dialog" aria-modal="true">
          <form onSubmit={handleSubmitReport} className="facet-glass w-full max-w-md rounded-3xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold">
              {reportTarget.type === 'profile_removal' ? 'Request Profile Removal / Report' : `Report ${reportTarget.label}`}
            </h2>
            <div className="space-y-1">
              <label className="block text-xs font-semibold">Reason</label>
              <input
                required
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="e.g. Duplicate profile, inappropriate text, person asked to be removed"
                className="h-11 w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)] px-3 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold">Additional Details (optional)</label>
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                className="w-full rounded-xl border border-[var(--facet-border)] bg-[var(--facet-bg)] p-3 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReportTarget(null)} className="facet-btn-secondary rounded-xl px-4 py-2 text-xs">Cancel</button>
              <button type="submit" className="facet-btn-primary rounded-xl px-4 py-2 text-xs">Submit Report</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
