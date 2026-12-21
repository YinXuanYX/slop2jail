import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  eyebrow?: string;
  description?: ReactNode;
  actions?: ReactNode;
  meta?: ReactNode;
  className?: string;
}

export function PageHeader({ title, eyebrow, description, actions, meta, className = '' }: PageHeaderProps) {
  return (
    <header className={`flex flex-col gap-3 border-b border-[var(--app-edge)] pb-4 sm:flex-row sm:items-end sm:justify-between sm:pb-5 ${className}`}>
      <div className="min-w-0">
        {eyebrow && <p className="font-mono-score mb-1.5 text-[11px] tracking-[0.1em] text-[var(--facet-text-muted)] uppercase">{eyebrow}</p>}
        <h1 className="font-display text-2xl leading-tight font-bold tracking-[-0.025em] sm:text-[28px]">{title}</h1>
        {description != null && <div className="mt-1.5 text-sm leading-relaxed text-[var(--facet-text-muted)]">{description}</div>}
        {meta != null && <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--facet-text-muted)]">{meta}</div>}
      </div>
      {actions != null && <div className="flex flex-wrap items-center justify-end gap-2 sm:shrink-0">{actions}</div>}
    </header>
  );
}
