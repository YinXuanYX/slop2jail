import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Info, Settings2 } from 'lucide-react';
import { apiFetch, ApiError } from '../../lib/api';
import { useApp } from '../../context/AppContext';
import { StatusBanner } from '../ui/StatusBanner';

export function GroupConfigPanel() {
  const { settings, refreshAuth, toast } = useApp();
  const [appTitle, setAppTitle] = useState(settings.app_title);
  const [normDesc, setNormDesc] = useState(settings.normality_description);
  const [trendDays, setTrendDays] = useState(String(settings.trend_window_days || '14'));
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; message: string } | null>(null);

  useEffect(() => {
    setAppTitle(settings.app_title);
    setNormDesc(settings.normality_description);
    setTrendDays(String(settings.trend_window_days || '14'));
  }, [settings]);

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedTitle = appTitle.trim();
    const trimmedDesc = normDesc.trim();
    const parsedDays = Math.trunc(Number(trendDays));

    if (!trimmedTitle || trimmedTitle.length > 40) {
      setFeedback({ tone: 'danger', message: 'App title must be between 1 and 40 characters.' });
      return;
    }
    if (!Number.isFinite(parsedDays) || parsedDays < 1 || parsedDays > 365) {
      setFeedback({ tone: 'danger', message: 'Trend window must be between 1 and 365 days.' });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          appTitle: trimmedTitle,
          normalityDescription: trimmedDesc,
          trendWindowDays: parsedDays,
        }),
      });
      await refreshAuth();
      setFeedback({ tone: 'success', message: 'Group configuration saved and broadcast to active sessions.' });
      toast('Group settings updated.', 'success');
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Could not save group settings.';
      setFeedback({ tone: 'danger', message });
      toast(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-5">
      <form onSubmit={handleSave} className="paper sheet space-y-6 p-5 sm:p-8">
        <div className="space-y-1">
          <h2 className="font-display flex items-center gap-2 text-xl font-extrabold tracking-[-0.03em]">
            <Settings2 aria-hidden="true" className="size-4 text-[var(--app-accent-fg)]" />
            Group Configuration
          </h2>
          <p className="text-sm text-[var(--facet-text-muted)]">
            Shared labels and windows applied across every signed-in member&apos;s workspace.
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="group-config-title" className="block text-sm font-semibold text-[var(--facet-text)]">
            App Title
          </label>
          <input
            id="group-config-title"
            type="text"
            required
            maxLength={40}
            value={appTitle}
            onChange={(event) => {
              setAppTitle(event.target.value);
              if (feedback) setFeedback(null);
            }}
            className="app-input h-11 w-full px-3.5 text-[15px]"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="group-config-normality" className="block text-sm font-semibold text-[var(--facet-text)]">
              Normality Helper Description
            </label>
            <span className="text-[15px] text-[var(--facet-text-muted)]">
              {normDesc.length} / 300
            </span>
          </div>
          <textarea
            id="group-config-normality"
            rows={3}
            maxLength={300}
            aria-describedby="group-config-normality-hint"
            value={normDesc}
            onChange={(event) => {
              setNormDesc(event.target.value);
              if (feedback) setFeedback(null);
            }}
            className="app-input w-full p-3 text-[15px]"
          />
          <p id="group-config-normality-hint" className="text-sm text-[var(--facet-text-muted)]">
            The attribute label &quot;Normality&quot; stays fixed; edit this helper text once the group agrees on how it
            is scored.
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="group-config-trend-days" className="block text-sm font-semibold text-[var(--facet-text)]">
            Trend Window (days)
          </label>
          <input
            id="group-config-trend-days"
            type="number"
            required
            min={1}
            max={365}
            aria-describedby="group-config-trend-hint"
            value={trendDays}
            onChange={(event) => {
              setTrendDays(event.target.value);
              if (feedback) setFeedback(null);
            }}
            className="app-input font-mono-score h-11 w-36 px-3.5 text-[15px]"
          />
          <p id="group-config-trend-hint" className="text-sm text-[var(--facet-text-muted)]">
            Number of recent days counted for distinct raters on the Trending roster strip (1 to 365).
          </p>
        </div>

        {feedback && (
          <StatusBanner tone={feedback.tone} compact>
            {feedback.message}
          </StatusBanner>
        )}

        <div className="flex justify-start">
          <button
            type="submit"
            disabled={saving || !appTitle.trim()}
            className="app-btn-primary min-h-11 px-5 text-[15px]"
          >
            {saving ? 'Saving...' : 'Save Group Config'}
          </button>
        </div>
      </form>

      <aside className="app-panel-subtle flex items-start gap-3 p-4 text-sm leading-relaxed text-[var(--facet-text-muted)]">
        <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--app-secondary-fg)]" />
        <p>
          Per-profile member account linking and review or comment moderation are managed directly on each profile page
          under <strong className="text-[var(--facet-text)]">Actions -&gt; Link Member</strong> and{' '}
          <strong className="text-[var(--facet-text)]">Moderate</strong>.{' '}
          <Link to="/people" className="font-medium text-[var(--app-accent-fg)] hover:underline">
            Browse People
          </Link>
        </p>
      </aside>
    </div>
  );
}
