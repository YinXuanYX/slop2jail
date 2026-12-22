import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { apiFetch, ApiError } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import type { StatusTone } from '../../lib/theme';
import { Dialog } from '../ui/Dialog';
import { SegmentedControl } from '../ui/SegmentedControl';
import { StatusBanner } from '../ui/StatusBanner';

interface AdminReport {
  id: string;
  reporterName: string;
  targetType: string;
  targetId: string;
  profileId: string;
  profileName: string;
  reason: string;
  details: string;
  status: string;
  resolutionNote: string;
  resolvedAt: string;
  createdAt: string;
}

interface ReportsPanelProps {
  onOpenCountChange?: (count: number) => void;
}

type ReportFilter = 'open' | 'all';

const TARGET_LABELS: Record<string, string> = {
  profile: 'Profile',
  review: 'Review',
  comment: 'Comment',
  profile_removal: 'Removal Request',
};

const REPORT_STATUS_META: Record<string, { label: string; tone: StatusTone }> = {
  open: { label: 'Open', tone: 'warning' },
  resolved: { label: 'Resolved', tone: 'success' },
  dismissed: { label: 'Dismissed', tone: 'info' },
};

function formatTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function ReportsPanel({ onOpenCountChange }: ReportsPanelProps) {
  const { effectiveMotion, toast } = useApp();
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<ReportFilter>('open');

  const [pendingAction, setPendingAction] = useState<{
    report: AdminReport;
    status: 'resolved' | 'dismissed';
  } | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const controllerRef = useRef<AbortController | null>(null);
  const noteInputRef = useRef<HTMLTextAreaElement>(null);

  const loadReports = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    setLoadError(null);
    try {
      const res = await apiFetch<{ reports: AdminReport[] }>('/api/admin/reports', {
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      const list = res.reports || [];
      setReports(list);
      onOpenCountChange?.(list.filter((rp) => rp.status === 'open').length);
    } catch (err) {
      if (controller.signal.aborted) return;
      setLoadError(err instanceof ApiError ? err.message : 'Could not load moderation reports.');
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [onOpenCountChange]);

  useEffect(() => {
    void loadReports();
    return () => {
      controllerRef.current?.abort();
    };
  }, [loadReports]);

  const openDecisionDialog = (report: AdminReport, status: 'resolved' | 'dismissed') => {
    setPendingAction({ report, status });
    setResolutionNote('');
    setDialogError(null);
  };

  const handleCloseDialog = () => {
    if (submitting) return;
    setPendingAction(null);
    setResolutionNote('');
    setDialogError(null);
  };

  const handleConfirmDecision = async () => {
    if (!pendingAction) return;
    setSubmitting(true);
    setDialogError(null);
    try {
      await apiFetch(`/api/admin/reports/${pendingAction.report.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: pendingAction.status,
          resolutionNote: resolutionNote.trim(),
        }),
      });
      const label = pendingAction.status === 'resolved' ? 'resolved' : 'dismissed';
      setPendingAction(null);
      setResolutionNote('');
      toast(`Report marked ${label}.`, 'success');
      void loadReports();
    } catch (err) {
      setDialogError(err instanceof ApiError ? err.message : 'Could not update report.');
    } finally {
      setSubmitting(false);
    }
  };

  const openReports = reports.filter((rp) => rp.status === 'open');
  const visibleReports = filter === 'open' ? openReports : reports;
  const reducedMotion = effectiveMotion === 'reduced';

  return (
    <div className="space-y-4">
      {loadError && (
        <StatusBanner
          tone="danger"
          title="Could not load moderation queue"
          action={(
            <button
              type="button"
              onClick={() => {
                if (reports.length === 0) setLoading(true);
                void loadReports();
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

      <section aria-label="Moderation reports" className="paper sheet overflow-hidden px-2 pt-1 pb-3 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mx-3 border-b-[3px] border-[var(--facet-text)] py-3 sm:mx-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-xl font-extrabold tracking-[-0.03em]">Moderation Reports</h2>
            <SegmentedControl
              mode="radio"
              size="sm"
              ariaLabel="Filter reports by status"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'open', label: 'Open', count: loading ? undefined : openReports.length },
                { value: 'all', label: 'All', count: loading ? undefined : reports.length },
              ]}
            />
          </div>

          <button
            type="button"
            onClick={() => void loadReports()}
            className="app-btn-ghost inline-flex min-h-9 items-center gap-1.5 px-3 text-sm"
          >
            <RefreshCw aria-hidden="true" className="size-3.5" />
            Refresh
          </button>
        </div>

        {loading ? (
          <div aria-busy="true" aria-label="Loading reports" className={`divide-y divide-[var(--app-edge)] ${reducedMotion ? '' : 'animate-pulse'}`}>
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="space-y-2.5 px-5 py-4">
                <div className="h-4 w-56 rounded bg-[var(--facet-surface-elevated)]" />
                <div className="h-3 w-80 rounded bg-[var(--facet-surface-elevated)]/60" />
              </div>
            ))}
          </div>
        ) : visibleReports.length === 0 ? (
          <div className="px-5 py-8 text-[15px] text-[var(--facet-text-muted)]">
            {filter === 'open'
              ? 'No open moderation reports or removal requests.'
              : 'No moderation reports have been submitted.'}
          </div>
        ) : (
          <div className="divide-y divide-[var(--app-edge)]">
            {visibleReports.map((rp) => {
              const statusMeta = REPORT_STATUS_META[rp.status] ?? {
                label: rp.status,
                tone: 'info' as StatusTone,
              };
              const targetLabel = TARGET_LABELS[rp.targetType] ?? rp.targetType;
              return (
                <div key={rp.id} className="flex flex-wrap items-start justify-between gap-4 px-5 py-4">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md border border-[var(--app-edge)] bg-[var(--facet-surface-elevated)] px-2 py-0.5 text-sm font-semibold uppercase text-[var(--app-secondary-fg)]">
                        {targetLabel}
                      </span>
                      <span
                        data-tone={statusMeta.tone}
                        className="app-status-colors rounded-md border px-2 py-0.5 text-sm font-semibold"
                      >
                        {statusMeta.label}
                      </span>
                      <span className="text-[15px] font-semibold text-[var(--facet-text)]">
                        {rp.reason}
                      </span>
                    </div>

                    {rp.details && (
                      <p className="text-sm leading-relaxed text-[var(--facet-text-muted)]">
                        {rp.details}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[var(--facet-text-muted)]">
                      <span>Reported by {rp.reporterName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatTimestamp(rp.createdAt)}</span>
                      {rp.profileId && (
                        <>
                          <span aria-hidden="true">·</span>
                          <Link
                            to={`/profiles/${rp.profileId}`}
                            className="inline-flex items-center gap-1 font-medium text-[var(--app-accent-fg)] hover:underline"
                          >
                            <span>{rp.profileName || 'Open profile'}</span>
                            <ExternalLink aria-hidden="true" className="size-3" />
                          </Link>
                        </>
                      )}
                    </div>

                    {rp.status !== 'open' && (rp.resolutionNote || rp.resolvedAt) && (
                      <div className="app-panel-subtle mt-2 px-3 py-2 text-sm text-[var(--facet-text-muted)]">
                        <span className="font-semibold text-[var(--facet-text)]">
                          {rp.status === 'resolved' ? 'Resolution' : 'Dismissal'} note:
                        </span>{' '}
                        {rp.resolutionNote || 'No note recorded.'}
                        {rp.resolvedAt ? ` · ${formatTimestamp(rp.resolvedAt)}` : ''}
                      </div>
                    )}
                  </div>

                  {rp.status === 'open' && (
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openDecisionDialog(rp, 'resolved')}
                        className="app-btn-primary min-h-9 px-3.5 text-sm"
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        onClick={() => openDecisionDialog(rp, 'dismissed')}
                        className="app-btn-secondary min-h-9 px-3.5 text-sm"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <Dialog
        open={pendingAction !== null}
        onClose={handleCloseDialog}
        dismissible={!submitting}
        size="sm"
        initialFocusRef={noteInputRef}
        title={pendingAction?.status === 'resolved' ? 'Resolve Report' : 'Dismiss Report'}
        description={
          pendingAction?.status === 'resolved'
            ? 'Record an optional note describing the action taken before closing this report.'
            : 'Record an optional note explaining why this report is being dismissed.'
        }
        footer={(
          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={handleCloseDialog}
              className="app-btn-secondary min-h-10 px-4 text-[15px]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleConfirmDecision()}
              className="app-btn-primary min-h-10 px-4 text-[15px]"
            >
              {submitting
                ? 'Saving...'
                : pendingAction?.status === 'resolved'
                  ? 'Mark Resolved'
                  : 'Dismiss Report'}
            </button>
          </div>
        )}
      >
        {pendingAction && (
          <div className="space-y-4">
            <div className="app-panel-subtle space-y-1 p-3.5 text-sm">
              <div className="font-semibold text-[var(--facet-text)]">
                {TARGET_LABELS[pendingAction.report.targetType] ?? pendingAction.report.targetType}
                {pendingAction.report.profileName ? ` · ${pendingAction.report.profileName}` : ''}
              </div>
              <div className="text-[var(--facet-text-muted)]">{pendingAction.report.reason}</div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="report-resolution-note"
                className="block text-sm font-semibold text-[var(--facet-text)]"
              >
                Resolution Note (optional)
              </label>
              <textarea
                ref={noteInputRef}
                id="report-resolution-note"
                rows={3}
                maxLength={500}
                value={resolutionNote}
                onChange={(event) => setResolutionNote(event.target.value)}
                placeholder="Context for other admins..."
                className="app-input w-full p-3 text-[15px]"
              />
            </div>

            {dialogError && (
              <StatusBanner tone="danger" compact>
                {dialogError}
              </StatusBanner>
            )}
          </div>
        )}
      </Dialog>
    </div>
  );
}
