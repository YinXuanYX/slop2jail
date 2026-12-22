import type { CSSProperties, ReactNode } from 'react';
import { motion } from 'motion/react';
import { useApp } from '../../context/AppContext';
import { FacetLogo } from '../FacetLogo';
import { DeskObject } from '../studio/DeskObject';

interface AuthShellProps {
  title: string;
  subtitle?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}

/** The logo is drawn in the raw accents, which are too pale to print on card. */
const PAPER_LOGO = {
  '--facet-accent': 'var(--paper-accent-fg)',
  '--facet-secondary': 'var(--paper-secondary-fg)',
} as CSSProperties;

/** The desk before you sit down: lamp on, one card waiting under it. */
export function AuthShell({ title, subtitle, footer, children }: AuthShellProps) {
  const { effectiveMotion } = useApp();
  const reducedMotion = effectiveMotion === 'reduced';

  return (
    <main
      data-motion={effectiveMotion}
      className="studio timber relative isolate flex min-h-[100dvh] items-center justify-center overflow-hidden px-4 py-10 sm:px-6"
    >
      <div aria-hidden="true" className="lamplight absolute inset-0 -z-10" />
      <div className="relative w-full max-w-[460px] lg:translate-x-24">
        <DeskObject
          id="lamp"
          className="pointer-events-none absolute top-1/2 right-[calc(100%-46px)] z-10 hidden size-[740px] -translate-y-[56%] lg:block"
        />
        <motion.section
          aria-labelledby="auth-shell-title"
          data-still
          initial={reducedMotion ? false : { opacity: 0, y: -60, rotate: -4 }}
          animate={{ opacity: 1, y: 0, rotate: 0.8 }}
          transition={{ type: 'spring', stiffness: 190, damping: 22 }}
          className="roster-card paper"
        >
          <div className="sheet p-6 sm:p-9">
            <div className="rule pb-4" style={PAPER_LOGO}>
              <FacetLogo size="sm" animate={false} />
            </div>
            <h1
              id="auth-shell-title"
              className="font-display mt-7 text-4xl leading-none font-extrabold tracking-[-0.04em] sm:text-5xl"
            >
              {title}
            </h1>
            {subtitle != null && (
              <p className="mt-3 text-[17px] leading-relaxed text-[var(--facet-text-muted)]">{subtitle}</p>
            )}

            <div className="mt-7">{children}</div>

            {footer != null && (
              <footer className="mt-7 border-t border-[var(--app-edge-strong)] pt-4 text-[15px] leading-relaxed text-[var(--facet-text-muted)]">
                {footer}
              </footer>
            )}
          </div>
        </motion.section>
      </div>
    </main>
  );
}
