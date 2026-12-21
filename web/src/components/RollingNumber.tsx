import { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';

export interface RollingNumberProps {
  value: number | null | undefined;
  decimals?: number;
  immediate?: boolean;
  className?: string;
}

function normalizeValue(value: number | null | undefined): number | null {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return null;
  }
  return value;
}

export function RollingNumber({
  value,
  decimals = 0,
  immediate = false,
  className = '',
}: RollingNumberProps) {
  const { effectiveMotion } = useApp();
  const normalized = normalizeValue(value);
  const instant = immediate || effectiveMotion === 'reduced';
  const [display, setDisplay] = useState<number | null>(normalized);
  const displayRef = useRef<number | null>(normalized);

  useEffect(() => {
    if (normalized === null) {
      displayRef.current = null;
      setDisplay(null);
      return;
    }

    if (instant || displayRef.current === null) {
      displayRef.current = normalized;
      setDisplay(normalized);
      return;
    }

    const from = displayRef.current;
    const to = normalized;
    if (Math.abs(to - from) < 0.01) {
      displayRef.current = to;
      setDisplay(to);
      return;
    }

    let rafId = 0;
    const duration = effectiveMotion === 'balanced' ? 160 : 240;
    const start = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = from + (to - from) * eased;
      displayRef.current = next;
      setDisplay(next);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        displayRef.current = to;
        setDisplay(to);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [normalized, instant, effectiveMotion]);

  const rendered = instant ? normalized : display;

  if (rendered === null) {
    return <span className={`font-mono-score ${className}`}>—</span>;
  }

  return (
    <span className={`font-mono-score ${className}`}>
      {decimals === 0 ? Math.round(rendered) : rendered.toFixed(decimals)}
    </span>
  );
}
