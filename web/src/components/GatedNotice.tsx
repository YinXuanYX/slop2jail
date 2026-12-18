import { Lock } from 'lucide-react';

interface GatedNoticeProps {
  title: string;
  description?: string;
}

export function GatedNotice({
  title,
  description = 'The group has not approved an overall scoring formula or tier thresholds yet. Individual attribute means, attribute rankings, and personal manual tiers are active now.',
}: GatedNoticeProps) {
  return (
    <div className="facet-glass rounded-2xl p-4 sm:p-5 border-dashed border-[var(--facet-secondary)]/35">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--facet-secondary)]/15 text-[var(--facet-secondary)]">
          <Lock className="h-4 w-4" />
        </div>
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-sm font-semibold">{title}</h3>
            <span className="rounded-full bg-[var(--facet-secondary)]/15 px-2.5 py-0.5 text-[11px] font-medium text-[var(--facet-secondary)]">
              Pending group formula
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--facet-text-muted)] leading-relaxed">{description}</p>
        </div>
      </div>
    </div>
  );
}
