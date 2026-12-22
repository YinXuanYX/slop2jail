import type { ReactNode } from 'react';
import { DeskObject } from '../studio/DeskObject';
import type { StudioStats, Target } from '../tabletop/tabletopConfig';

interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  /** The prop on the desk this page was opened from. */
  object?: Target;
  objectStats?: Partial<StudioStats> | null;
  children?: ReactNode;
}

export function PageHeader({ title, description, actions, object, objectStats, children }: PageHeaderProps) {
  // Below lg the object floats top right, so only the copy beside it gives way.
  const clearance = object ? 'pr-28 sm:pr-52 lg:pr-0' : '';
  return (
    <header className={`relative flex flex-col gap-6 lg:flex-row lg:items-end ${object ? 'sm:min-h-[168px] lg:min-h-[196px]' : ''}`}>
      <div className="relative z-10 min-w-0 flex-1">
        <h1 className={`${clearance} font-display text-[clamp(2.1rem,5.2vw,4rem)] leading-[0.98] font-extrabold tracking-[-0.035em] text-balance [overflow-wrap:anywhere]`}>
          {title}
        </h1>
        {description != null && (
          <div className={`${clearance} mt-4 max-w-[58ch] text-base leading-relaxed text-[var(--facet-text-muted)] lg:max-w-[52ch]`}>
            {description}
          </div>
        )}
        {children}
      </div>
      {actions != null && <div className="relative z-10 flex flex-wrap items-center gap-2 lg:shrink-0 lg:justify-end">{actions}</div>}
      {object && (
        <DeskObject
          id={object}
          stats={objectStats}
          className="pointer-events-none absolute -top-5 -right-3 size-32 sm:-top-8 sm:size-[200px] lg:pointer-events-auto lg:relative lg:top-auto lg:right-auto lg:-mt-12 lg:-mb-10 lg:-mr-6 lg:h-[290px] lg:w-[400px] lg:shrink-0"
        />
      )}
    </header>
  );
}
