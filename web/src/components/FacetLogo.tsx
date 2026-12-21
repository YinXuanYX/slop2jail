import { motion } from 'motion/react';
import { useApp } from '../context/AppContext';

interface FacetLogoProps {
  size?: 'sm' | 'md' | 'lg';
  animate?: boolean;
  variant?: 'default' | 'rail';
}

export function FacetLogo({ size = 'md', animate = true, variant = 'default' }: FacetLogoProps) {
  const { settings, effectiveMotion } = useApp();
  const title = settings.app_title || 'FACET';
  const rail = variant === 'rail';
  const shouldAnimate = !rail && animate && effectiveMotion !== 'reduced';

  const iconDim = rail ? 24 : size === 'sm' ? 26 : size === 'lg' ? 44 : 32;
  const textClass = rail ? 'min-w-0 truncate text-[15px] tracking-[0.11em]' : {
    sm: 'text-lg tracking-[0.14em]',
    md: 'text-xl tracking-[0.16em]',
    lg: 'text-3xl tracking-[0.18em]',
  }[size];

  return (
    <div className={`inline-flex items-center gap-2.5 select-none${rail ? ' min-w-0 max-w-full' : ''}`}>
      <motion.svg
        className={rail ? 'shrink-0' : undefined}
        width={iconDim}
        height={iconDim}
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
        initial={shouldAnimate ? { rotate: -18, scale: 0.82, opacity: 0 } : false}
        animate={rail ? undefined : { rotate: 0, scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 20 }}
      >
        <polygon
          points="20,2 37,14 31,35 9,35 3,14"
          fill="var(--facet-surface-elevated)"
          stroke="var(--facet-accent)"
          strokeWidth="2"
        />
        <motion.polygon
          points="20,2 37,14 20,21"
          fill="var(--facet-accent)"
          fillOpacity="0.28"
          initial={shouldAnimate ? { opacity: 0 } : false}
          animate={rail ? undefined : { opacity: 1 }}
          transition={{ delay: 0.12, duration: 0.35 }}
        />
        <motion.polygon
          points="20,2 3,14 20,21"
          fill="var(--facet-secondary)"
          fillOpacity="0.32"
          initial={shouldAnimate ? { opacity: 0 } : false}
          animate={rail ? undefined : { opacity: 1 }}
          transition={{ delay: 0.2, duration: 0.35 }}
        />
        <polygon points="20,21 31,35 9,35" fill="var(--facet-accent)" fillOpacity="0.14" />
        <circle cx="20" cy="21" r="2.6" fill="var(--facet-accent)" />
      </motion.svg>
      <motion.span
        className={`font-display font-bold uppercase ${textClass}`}
        initial={shouldAnimate ? { opacity: 0, x: -6 } : false}
        animate={rail ? undefined : { opacity: 1, x: 0 }}
        transition={{ duration: 0.3, delay: 0.08 }}
      >
        {title}
      </motion.span>
    </div>
  );
}
