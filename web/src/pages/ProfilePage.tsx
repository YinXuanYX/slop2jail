import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { RatingEditor } from '../components/RatingEditor';
import { StatusBanner } from '../components/ui/StatusBanner';
import { useProfileDetail } from '../components/profile/useProfileDetail';
import { ProfileHeader } from '../components/profile/ProfileHeader';
import { ProfileAnalytics } from '../components/profile/ProfileAnalytics';
import { ScoreHistoryChart } from '../components/profile/ScoreHistoryChart';
import { ReviewsSection } from '../components/profile/ReviewsSection';
import { DiscussionSection } from '../components/profile/DiscussionSection';
import { ProfileDialogs, type ProfileDialogState } from '../components/profile/ProfileDialogs';

export function ProfilePage() {
  const { id = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { member, preferences, settings, categories, subscribeLive, toast, effectiveMotion } = useApp();

  const isAdmin = member?.role === 'admin';
  const rateParam = searchParams.get('rate') === '1';
  const reducedMotion = effectiveMotion === 'reduced';

  const [trackedId, setTrackedId] = useState(id);
  const [showEditor, setShowEditor] = useState(rateParam);
  const [editorDirty, setEditorDirty] = useState(false);
  const [dialog, setDialog] = useState<ProfileDialogState>(null);
  // The Actions menu unmounts when a dialog opens, so dialogs restore focus here.
  const actionsTriggerRef = useRef<HTMLElement | null>(null);

  if (trackedId !== id) {
    setTrackedId(id);
    setShowEditor(rateParam);
    setEditorDirty(false);
    setDialog(null);
  }

  useEffect(() => {
    if (rateParam) {
      setShowEditor(true);
    }
  }, [rateParam]);

  const editorRef = useRef<HTMLDivElement>(null);

  const {
    data,
    loading,
    refreshing,
    fatalError,
    refreshError,
    blindMode,
    setBlindModeAndLoad,
    refreshProfile,
    adminMembers,
  } = useProfileDetail(id, preferences.defaultBlindMode, subscribeLive, isAdmin);

  // The sheet above is taller than a phone screen, so bring the faders to the reader.
  const editorVisible = showEditor && data !== null;
  useEffect(() => {
    if (!editorVisible) return;
    editorRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  }, [editorVisible, id, reducedMotion]);

  if (loading && !data) {
    return (
      <div
        className="space-y-10"
        aria-busy="true"
        aria-label="Loading profile"
      >
        <div className={`app-panel h-44 ${reducedMotion ? '' : 'animate-pulse'}`} />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className={`app-panel h-80 lg:col-span-5 ${reducedMotion ? '' : 'animate-pulse'}`} />
          <div className={`app-panel h-80 lg:col-span-7 ${reducedMotion ? '' : 'animate-pulse'}`} />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-4">
        <StatusBanner
          tone="danger"
          title="Could not load profile"
          action={
            <button
              type="button"
              onClick={() => void refreshProfile()}
              className="app-btn-secondary inline-flex min-h-9 items-center gap-1.5 px-3 text-xs"
            >
              <RefreshCw aria-hidden="true" className="size-3.5" />
              Retry
            </button>
          }
        >
          {fatalError || 'Profile not found.'}
        </StatusBanner>
        <div>
          <Link to="/people" className="app-btn-secondary inline-flex min-h-10 items-center px-4 text-sm">
            Back to People
          </Link>
        </div>
      </div>
    );
  }

  const { profile, stats, myRating, distributions, extremes, history, reviews, comments, badges } = data;
  const keepEditorMounted = showEditor || editorDirty;

  return (
    <div className="space-y-10">
      {refreshError && (
        <StatusBanner
          tone="warning"
          compact
          action={
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void refreshProfile()}
              className="app-btn-secondary inline-flex min-h-8 shrink-0 items-center gap-1.5 px-2.5 text-xs"
            >
              <RefreshCw aria-hidden="true" className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Retry
            </button>
          }
        >
          Live refresh failed ({refreshError}). Showing last loaded profile so your draft stays intact.
        </StatusBanner>
      )}

      <ProfileHeader
        profile={profile}
        stats={stats}
        myRating={myRating}
        badges={badges}
        blindMode={blindMode}
        showEditor={showEditor}
        isAdmin={isAdmin}
        onToggleEditor={() => {
          setShowEditor((open) => !open);
          if (searchParams.get('rate')) {
            setSearchParams({}, { replace: true });
          }
        }}
        onOpenEdit={() => setDialog({ kind: 'edit' })}
        onOpenPhoto={() => setDialog({ kind: 'photo' })}
        onOpenAvatar={() => navigate(`/profiles/${encodeURIComponent(profile.id)}/avatar`)}
        onOpenLinkMember={() => setDialog({ kind: 'link' })}
        actionsTriggerRef={actionsTriggerRef}
        onOpenReport={() =>
          setDialog({
            kind: 'report',
            targetType: 'profile_removal',
            targetId: profile.id,
            label: profile.displayName,
          })
        }
      />

      {keepEditorMounted && (
        <div ref={editorRef} className={`scroll-mt-20 lg:scroll-mt-6 ${showEditor ? '' : 'hidden'}`}>
          <RatingEditor
            profileId={profile.id}
            profileName={profile.displayName}
            initialRating={myRating}
            groupStats={stats}
            blindMode={blindMode}
            onToggleBlindMode={setBlindModeAndLoad}
            isSelfLinked={profile.isSelfLinked}
            onDirtyChange={setEditorDirty}
            onSaved={() => setBlindModeAndLoad(false)}
            onDeleted={() => void refreshProfile()}
            onSaveAndDrawNext={() => navigate('/random?autostart=1')}
          />
        </div>
      )}

      <ProfileAnalytics
        blindMode={blindMode}
        stats={stats}
        myRating={myRating}
        distributions={distributions}
        extremes={extremes}
        normalityDescription={settings.normality_description}
        onExitBlindMode={() => setBlindModeAndLoad(false)}
      />

      {!blindMode && (
        <>
          <ScoreHistoryChart history={history} />

          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
            <ReviewsSection
              className="lg:col-span-6"
              reviews={reviews}
              isAdmin={isAdmin}
              onReportReview={(reviewId) =>
                setDialog({
                  kind: 'report',
                  targetType: 'review',
                  targetId: reviewId,
                  label: 'review',
                })
              }
              onModerateReview={(reviewId) =>
                setDialog({
                  kind: 'moderate',
                  targetKind: 'reviews',
                  targetId: reviewId,
                })
              }
            />

            <DiscussionSection
              className="lg:col-span-6"
              profileId={profile.id}
              profileName={profile.displayName}
              comments={comments}
              isAdmin={isAdmin}
              onChanged={() => refreshProfile()}
              onToast={toast}
              onRequestDelete={(comment) => setDialog({ kind: 'deleteComment', comment })}
              onReportComment={(commentId) =>
                setDialog({
                  kind: 'report',
                  targetType: 'comment',
                  targetId: commentId,
                  label: 'comment',
                })
              }
              onModerateComment={(commentId) =>
                setDialog({
                  kind: 'moderate',
                  targetKind: 'comments',
                  targetId: commentId,
                })
              }
            />
          </div>
        </>
      )}

      <ProfileDialogs
        dialog={dialog}
        profile={profile}
        categories={categories}
        adminMembers={adminMembers}
        onClose={() => setDialog(null)}
        onRefresh={() => refreshProfile()}
        onToast={toast}
        returnFocusRef={actionsTriggerRef}
      />
    </div>
  );
}
