import { useId } from 'react';

type Metal = 'titanium' | 'brass' | 'bronze';

const METALS: Record<Metal, { light: string; mid: string; dark: string; gem: string }> = {
  titanium: { light: '#eef0f5', mid: '#9398a1', dark: '#4c505a', gem: 'var(--facet-secondary)' },
  brass: { light: '#ffe9b4', mid: '#d9a254', dark: '#7a5222', gem: 'var(--facet-accent)' },
  bronze: { light: '#ffd3bd', mid: '#d5835f', dark: '#74391f', gem: '#ffbe61' },
};

const METAL_ORDER = Object.keys(METALS) as Metal[];

const pentagon = (radius: number) =>
  Array.from({ length: 5 }, (_, i) => {
    const angle = (i * 2 * Math.PI) / 5;
    return `${(50 + radius * Math.sin(angle)).toFixed(1)},${(52 - radius * Math.cos(angle)).toFixed(1)}`;
  }).join(' ');

interface MedalProps {
  earned: boolean;
  /** 0 to 1. Drawn around the empty socket while the medal is still locked. */
  progress?: number;
  index?: number;
  className?: string;
}

/** The pentagon pins from the badge case on the desk. Unearned ones are an empty socket. */
export function Medal({ earned, progress = 0, index = 0, className = '' }: MedalProps) {
  const id = useId();
  const metal = METALS[METAL_ORDER[index % METAL_ORDER.length]];

  if (!earned) {
    return (
      <svg viewBox="0 0 100 100" aria-hidden="true" className={className}>
        <polygon points={pentagon(40)} fill="rgb(0 0 0 / 0.38)" stroke="rgb(255 255 255 / 0.13)" strokeWidth="3" strokeLinejoin="round" />
        <polygon
          points={pentagon(40)}
          fill="none"
          stroke="var(--velvet-accent, var(--app-accent-fg))"
          strokeWidth="5"
          strokeLinejoin="round"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={`${Math.round(Math.min(1, progress) * 100)} 100`}
          opacity={progress > 0 ? 1 : 0}
        />
        <polygon points={pentagon(19)} fill="rgb(255 255 255 / 0.05)" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={`drop-shadow-[0_7px_6px_rgb(0_0_0/0.55)] ${className}`}>
      <defs>
        <linearGradient id={`${id}-rim`} x1="0" y1="0" x2="0.7" y2="1">
          <stop offset="0" stopColor={metal.light} />
          <stop offset="0.45" stopColor={metal.mid} />
          <stop offset="1" stopColor={metal.dark} />
        </linearGradient>
      </defs>
      <polygon points={pentagon(44)} fill={`url(#${id}-rim)`} stroke={metal.dark} strokeWidth="1.5" strokeLinejoin="round" />
      <polygon points={pentagon(31)} fill="#14141c" />
      <polygon points={pentagon(21)} fill={metal.gem} />
      <polygon points="50,31 50,52 30,45.5" fill="#fff" opacity="0.38" />
      <polygon points="50,52 70,45.5 62.3,69" fill="#000" opacity="0.2" />
    </svg>
  );
}
