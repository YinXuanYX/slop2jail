import { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';

interface RollingNumberProps {
  value: number | null | undefined;
  decimals?: number;
  className?: string;
}

export function RollingNumber({ value, decimals = 0, className = '' }: RollingNumberProps) {
  const { effectiveMotion } = useApp();
  const [display, setDisplay] = useState<number | null>(value ?? null);
  const prevRef = useRef<number | null>(value ?? null);

  useEffect(() => {
    if (value === null || value === undefined || Number.isNaN(value)) {
      prevRef.current = null;
      setDisplay(null);
      return;
    }
    if (effectiveMotion === 'reduced' || prevRef.current === null) {
      prevRef.current = value;
      setDisplay(value);
      return;
    }

    const from = prevRef.current;
    const to = value;
    if (Math.abs(to - from) < 0.01) {
      setDisplay(to);
      return;
    }

    let rafId = 0;
    const duration = effectiveMotion === 'balanced' ? 160 : 260;
    const start = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (to - from) * eased);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        prevRef.current = to;
        setDisplay(to);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value, effectiveMotion]);

  if (display === null) {
    return <span className={`font-mono-score ${className}`}>—</span>;
  }

  return (
    <span className={`font-mono-score ${className}`}>
      {decimals === 0 ? Math.round(display) : display.toFixed(decimals)}
    </span>
  );
}
