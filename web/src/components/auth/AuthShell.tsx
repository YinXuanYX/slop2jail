import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { useApp } from '../../context/AppContext';
import { FacetLogo } from '../FacetLogo';

interface AuthShellProps {
  title: string;
  subtitle?: ReactNode;
  stamp?: string;
  footer?: ReactNode;
  children: ReactNode;
}

export function AuthShell({
  title,
  subtitle,
  stamp = 'FACET // PRIVATE STUDIO',
  footer,
  children,
}: AuthShellProps) {
  const { effectiveMotion } = useApp();
  const reducedMotion = effectiveMotion === 'reduced';

  return (
    <main className="flex min-h-[100dvh] flex-col justify-center bg-[var(--facet-bg)] px-4 py-10 text-[var(--facet-text)] sm:px-6">
      <motion.section
        aria-labelledby="auth-shell-title"
        initial={reducedMotion ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16, ease: 'easeOut' }}
        className="app-panel mx-auto w-full max-w-[440px] p-6 text-left sm:p-8"
      >
        <header className="border-b border-[var(--app-edge)] pb-5">
          <p className="font-mono-score text-[11px] tracking-[0.12em] text-[var(--facet-text-muted)] uppercase">
            {stamp}
          </p>
          <div className="mt-3">
            <FacetLogo size="sm" animate={false} />
          </div>
          <h1
            id="auth-shell-title"
            className="font-display mt-5 text-2xl leading-tight font-bold tracking-[-0.025em]"
          >
            {title}
          </h1>
          {subtitle != null && (
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--facet-text-muted)]">
              {subtitle}
            </p>
          )}
        </header>

        <div className="mt-6">{children}</div>

        {footer != null && (
          <footer className="mt-6 border-t border-[var(--app-edge)] pt-4 text-xs leading-relaxed text-[var(--facet-text-muted)]">
            {footer}
          </footer>
        )}
      </motion.section>
    </main>
  );
}
