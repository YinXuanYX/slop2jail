import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { StudioStats, Target } from '../tabletop/tabletopConfig';
import type { DeskObjectScene } from './deskObjectScene';

interface DeskObjectProps {
  id: Target;
  /** Live numbers for props with a printed display (tablet, roster card, versus cards). */
  stats?: Partial<StudioStats> | null;
  rolling?: boolean;
  className?: string;
}

const BUILD_DELAY_MS = 350;

const FEATHER =
  '[mask-composite:intersect] [mask-image:linear-gradient(to_right,transparent,#000_12%,#000_88%,transparent),linear-gradient(to_bottom,transparent,#000_8%,#000_88%,transparent)]';

/** Decorative: without WebGL the page simply has no object, and nothing else changes. */
export function DeskObject({ id, stats, rolling = false, className = '' }: DeskObjectProps) {
  const { preferences, effectiveMotion } = useApp();
  const host = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<DeskObjectScene | null>(null);
  const reduced = effectiveMotion === 'reduced';

  useEffect(() => {
    let cancelled = false;
    let created: DeskObjectScene | null = null;
    // Building the prop blocks for a few frames, so the page paints and deals its cards first.
    const timer = window.setTimeout(() => {
      void import('./deskObjectScene')
        .then(({ createDeskObject }) => {
          if (cancelled || !host.current) return;
          created = createDeskObject(host.current, id, reduced);
          setScene(created);
        })
        .catch(() => undefined);
    }, BUILD_DELAY_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      created?.dispose();
      setScene(null);
    };
  }, [id, reduced, preferences.theme, preferences.customAccent]);

  useEffect(() => {
    if (stats) scene?.update(stats);
  }, [scene, stats]);

  useEffect(() => {
    scene?.setRolling(rolling);
  }, [scene, rolling]);

  return (
    <div
      ref={host}
      aria-hidden="true"
      className={`${
        // Feathers the contact shadow where the canvas ends. The lamp reaches the edge on purpose.
        id === 'lamp' ? '' : FEATHER
      } transition-opacity duration-300 [&>canvas]:block [&>canvas]:size-full ${
        scene ? 'opacity-100' : 'opacity-0'
      } ${className}`}
    />
  );
}
