import { Lock } from 'lucide-react';

interface GatedNoticeProps {
  title: string;
  description?: string;
  compact?: boolean;
}

export function GatedNotice({
  title,
  description = 'Overall scores and tier thresholds need group approval. Attribute averages, rankings, and manual tiers are available.',
  compact = false,
}: GatedNoticeProps) {
  return (
    <div className={`app-panel-subtle flex items-start gap-2.5 border-l-2 border-l-[var(--app-secondary-fg)] ${compact ? 'px-3 py-2' : 'px-4 py-3'}`}>
      <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--app-secondary-fg)]" />
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h3 className="font-display text-sm font-semibold">{title}</h3>
          <span className="font-mono-score text-[11px] text-[var(--app-status-info-fg)]">Pending formula</span>
        </div>
        <p className={`leading-relaxed text-[var(--facet-text-muted)] ${compact ? 'text-xs' : 'text-sm'}`}>{description}</p>
      </div>
    </div>
  );
}
