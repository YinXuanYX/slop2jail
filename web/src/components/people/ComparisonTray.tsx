import { Swords, X } from 'lucide-react';
import { GenderIcon } from '../GenderIcon';

export interface SelectedPerson {
  id: string;
  displayName: string;
  gender?: string;
  avatarSeed: string;
  avatarUrl: string;
  hasAvatar: boolean;
}

interface ComparisonTrayProps {
  selected: readonly SelectedPerson[];
  limitNotice: boolean;
  onRemove: (id: string) => void;
  onClear: () => void;
  onCompare: () => void;
}

export function ComparisonTray({
  selected,
  limitNotice,
  onRemove,
  onClear,
  onCompare,
}: ComparisonTrayProps) {
  if (selected.length === 0) return null;

  return (
    <div
      role="region"
      aria-label="Versus comparison tray"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-30 flex justify-center px-3 sm:px-6 lg:bottom-6 lg:left-[220px]"
    >
      <div className="app-overlay pointer-events-auto w-full max-w-3xl rounded-2xl px-3.5 py-3 sm:px-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
              <span className="font-mono-score font-semibold text-[var(--app-accent-fg)]">
                {selected.length} / 4 selected
              </span>
              {selected.length === 1 && (
                <span className="text-[var(--facet-text-muted)]">Pick 1 more to compare</span>
              )}
              {limitNotice && (
                <span role="status" className="font-medium text-[var(--app-status-warning-fg)]">
                  Limit reached (4 max). Remove a person to swap.
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {selected.map((person) => (
                <span
                  key={person.id}
                  className="inline-flex max-w-[200px] min-h-9 items-center gap-1 rounded-lg border border-[var(--app-edge)] bg-[var(--facet-surface-elevated)] py-0.5 pr-0.5 pl-3 text-xs font-medium text-[var(--facet-text)]"
                >
                  <span className="truncate">{person.displayName}{' '}<GenderIcon gender={person.gender} /></span>
                  <button
                    type="button"
                    onClick={() => onRemove(person.id)}
                    aria-label={`Remove ${person.displayName} from comparison`}
                    className="app-btn-ghost grid size-9 min-h-9 min-w-9 shrink-0 place-items-center rounded-md"
                  >
                    <X aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClear}
              className="app-btn-ghost h-9 px-3 text-xs"
            >
              Clear
            </button>
            <button
              type="button"
              disabled={selected.length < 2}
              onClick={onCompare}
              className="app-btn-primary inline-flex h-9 items-center gap-1.5 px-3.5 text-xs"
            >
              <Swords aria-hidden="true" className="h-4 w-4" />
              Compare in Versus
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
