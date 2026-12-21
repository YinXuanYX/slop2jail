import type { ReactNode } from 'react';
import type { StatusTone } from '../../lib/theme';

interface StatusBannerProps {
  tone: StatusTone;
  title?: string;
  children: ReactNode;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}

export function StatusBanner({ tone, title, children, action, compact = false, className = '' }: StatusBannerProps) {
  return (
    <div
      role={tone === 'danger' || tone === 'warning' ? 'alert' : 'status'}
      data-tone={tone}
      className={`app-status-colors flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border ${compact ? 'px-3 py-2 text-xs' : 'px-4 py-3 text-sm'} ${className}`}
    >
      <div className="min-w-0 flex-1">
        {title && <div className="mb-0.5 font-semibold">{title}</div>}
        <div>{children}</div>
      </div>
      {action}
    </div>
  );
}
