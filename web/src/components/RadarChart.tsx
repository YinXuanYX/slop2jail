import { useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ATTRIBUTES, formatScore } from '../lib/attributes';
import { useApp } from '../context/AppContext';
import type { AttributeKey } from '../types/facet';

export type ScoreMap = Partial<Record<AttributeKey, number | null>>;

export interface RadarSeries {
  id: string;
  label: string;
  scores: ScoreMap;
  color: string;
  dashed?: boolean;
  fillOpacity?: number;
}

export interface RadarChartProps {
  draftScores?: ScoreMap | null;
  groupScores?: ScoreMap | null;
  series?: RadarSeries[];
  size?: number;
  compact?: boolean;
  celebrateKey?: number;
  blindMode?: boolean;
  className?: string;
}

const AXES = ATTRIBUTES.map((a) => a.key);
const RINGS = [20, 40, 60, 80, 100];

function polarPoint(cx: number, cy: number, radius: number, index: number, value: number) {
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / 5;
  const r = (Math.max(0, Math.min(100, value)) / 100) * radius;
  return {
    x: cx + r * Math.cos(angle),
    y: cy + r * Math.sin(angle),
  };
}

function buildPolygonPoints(cx: number, cy: number, radius: number, scores: ScoreMap): {
  points: string;
  vertices: { key: AttributeKey; x: number; y: number; value: number | null; idx: number }[];
  completeCount: number;
} {
  const vertices: { key: AttributeKey; x: number; y: number; value: number | null; idx: number }[] = [];
  const validCoords: string[] = [];

  AXES.forEach((key, idx) => {
    const raw = scores[key];
    const isSet = raw !== null && raw !== undefined && !Number.isNaN(raw);
    if (isSet) {
      const pt = polarPoint(cx, cy, radius, idx, raw as number);
      vertices.push({ key, x: pt.x, y: pt.y, value: raw as number, idx });
      validCoords.push(`${pt.x.toFixed(1)},${pt.y.toFixed(1)}`);
    } else {
      const marker = polarPoint(cx, cy, radius, idx, 18);
      vertices.push({ key, x: marker.x, y: marker.y, value: null, idx });
    }
  });

  return {
    points: validCoords.length >= 3 ? validCoords.join(' ') : '',
    vertices,
    completeCount: validCoords.length,
  };
}

function axisLabelPlacement(
  cx: number,
  cy: number,
  radius: number,
  idx: number,
  hasSubvalue: boolean,
): { x: number; y: number; anchor: 'start' | 'middle' | 'end' } {
  const outer = polarPoint(cx, cy, radius, idx, 100);
  switch (idx) {
    case 0:
      return { x: cx, y: hasSubvalue ? 26 : 42, anchor: 'middle' };
    case 1:
      return { x: outer.x + 12, y: outer.y + (hasSubvalue ? -3 : 4), anchor: 'start' };
    case 2:
      return { x: outer.x + 10, y: outer.y + 20, anchor: 'start' };
    case 3:
      return { x: outer.x - 10, y: outer.y + 20, anchor: 'end' };
    default:
      return { x: outer.x - 12, y: outer.y + (hasSubvalue ? -3 : 4), anchor: 'end' };
  }
}

export function RadarChart({
  draftScores,
  groupScores,
  series,
  size = 320,
  compact = false,
  celebrateKey = 0,
  blindMode = false,
  className = '',
}: RadarChartProps) {
  const { effectiveMotion } = useApp();
  const vbW = compact ? 180 : 392;
  const vbH = compact ? 180 : 308;
  const cx = vbW / 2;
  const cy = compact ? 92 : 162;
  const radius = compact ? 64 : 96;

  const computedSeries = useMemo<RadarSeries[]>(() => {
    if (series && series.length > 0) return series;
    const list: RadarSeries[] = [];
    if (groupScores && !blindMode) {
      list.push({
        id: 'group',
        label: 'Group mean',
        scores: groupScores,
        color: 'var(--app-chart-2)',
        dashed: true,
        fillOpacity: 0.14,
      });
    }
    if (draftScores) {
      list.push({
        id: 'draft',
        label: 'Your rating',
        scores: draftScores,
        color: 'var(--app-accent-fg)',
        dashed: false,
        fillOpacity: 0.2,
      });
    }
    return list;
  }, [series, groupScores, draftScores, blindMode]);

  const accessibleSummary = useMemo(() => {
    if (computedSeries.length === 0) return 'Five-axis radar chart with no scores yet.';
    return computedSeries
      .map((s) => {
        const parts = ATTRIBUTES.map((a) => {
          const v = s.scores[a.key];
          return `${a.label}: ${v === null || v === undefined ? 'unset' : formatScore(v, Number.isInteger(v) ? 0 : 1)}`;
        });
        return `${s.label} — ${parts.join(', ')}`;
      })
      .join('. ');
  }, [computedSeries]);

  const showPulse = celebrateKey > 0 && effectiveMotion !== 'reduced';
  const showReadouts = !series;

  return (
    <div
      className={`relative flex w-full flex-col items-center justify-center ${className}`}
      style={{ maxWidth: compact ? size : '100%' }}
    >
      <svg
        viewBox={`0 0 ${vbW} ${vbH}`}
        width={compact ? size : undefined}
        height={compact ? size : undefined}
        className={compact ? 'block' : 'block h-auto w-full max-w-[392px]'}
        role="img"
        aria-label={accessibleSummary}
      >
        {RINGS.map((ring) => {
          const pts = AXES.map((_, i) => {
            const p = polarPoint(cx, cy, radius, i, ring);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          }).join(' ');
          return (
            <polygon
              key={ring}
              points={pts}
              fill="none"
              stroke="currentColor"
              strokeOpacity={ring === 100 ? 0.24 : 0.11}
              strokeWidth={ring === 100 ? 1.2 : 0.9}
              strokeDasharray={ring === 60 ? '2 3' : undefined}
            />
          );
        })}

        {AXES.map((key, idx) => {
          const outer = polarPoint(cx, cy, radius, idx, 100);
          return (
            <line
              key={key}
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke="currentColor"
              strokeOpacity="0.14"
              strokeWidth="1"
            />
          );
        })}

        {!compact &&
          [40, 80, 100].map((ring) => {
            const pt = polarPoint(cx, cy, radius, 0, ring);
            return (
              <text
                key={ring}
                x={pt.x + 5}
                y={pt.y + 3}
                fill="var(--facet-text-muted)"
                fontSize="8.5"
                fontFamily="JetBrains Mono, monospace"
                opacity="0.72"
              >
                {ring}
              </text>
            );
          })}

        <AnimatePresence>
          {showPulse && (
            <motion.circle
              key={`pulse-${celebrateKey}`}
              cx={cx}
              cy={cy}
              r={radius * 0.24}
              fill="none"
              stroke="var(--app-accent-fg)"
              strokeWidth="2"
              initial={{ r: radius * 0.24, opacity: 0.75 }}
              animate={{ r: radius * 1.12, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.55, ease: 'easeOut' }}
            />
          )}
        </AnimatePresence>

        {computedSeries.map((s) => {
          const { points, vertices, completeCount } = buildPolygonPoints(cx, cy, radius, s.scores);
          const isLine = completeCount === 2;
          const setVerts = vertices.filter((v) => v.value !== null);

          return (
            <g key={s.id}>
              {points && (
                <motion.polygon
                  points={points}
                  fill={s.color}
                  fillOpacity={s.fillOpacity ?? 0.18}
                  stroke={s.color}
                  strokeWidth={compact ? 1.8 : 2.2}
                  strokeLinejoin="round"
                  strokeDasharray={s.dashed ? '6 4' : undefined}
                  initial={false}
                  animate={{ points }}
                  transition={
                    effectiveMotion === 'reduced'
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 260, damping: 26 }
                  }
                />
              )}
              {isLine && (
                <line
                  x1={setVerts[0].x}
                  y1={setVerts[0].y}
                  x2={setVerts[1].x}
                  y2={setVerts[1].y}
                  stroke={s.color}
                  strokeWidth={2}
                  strokeDasharray={s.dashed ? '6 4' : undefined}
                />
              )}
              {vertices.map((v) =>
                v.value !== null ? (
                  <motion.circle
                    key={`${s.id}-${v.key}`}
                    cx={v.x}
                    cy={v.y}
                    r={compact ? 2.6 : 4}
                    fill={s.dashed ? 'var(--facet-surface)' : s.color}
                    stroke={s.color}
                    strokeWidth={s.dashed ? 2 : 1.5}
                    initial={false}
                    animate={{ cx: v.x, cy: v.y }}
                    transition={
                      effectiveMotion === 'reduced'
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 280, damping: 26 }
                    }
                  />
                ) : !s.dashed && !compact ? (
                  <circle
                    key={`${s.id}-${v.key}-unset`}
                    cx={v.x}
                    cy={v.y}
                    r={4.2}
                    fill="var(--facet-surface)"
                    stroke="var(--facet-text-muted)"
                    strokeWidth="1.4"
                    strokeDasharray="2 2"
                  />
                ) : null,
              )}
            </g>
          );
        })}

        {!compact &&
          ATTRIBUTES.map((attr, idx) => {
            const place = axisLabelPlacement(cx, cy, radius, idx, showReadouts);
            const primaryVal = draftScores ? draftScores[attr.key] : groupScores?.[attr.key];
            const isMissing = primaryVal === null || primaryVal === undefined;

            return (
              <g key={attr.key}>
                <text
                  x={place.x}
                  y={place.y}
                  textAnchor={place.anchor}
                  fill="var(--facet-text)"
                  fontFamily="Space Grotesk, sans-serif"
                  fontSize="11"
                  fontWeight="600"
                >
                  {attr.label}
                </text>
                {showReadouts && (
                  <text
                    x={place.x}
                    y={place.y + 14}
                    textAnchor={place.anchor}
                    fill={
                      isMissing
                        ? 'var(--facet-text-muted)'
                        : draftScores
                          ? 'var(--app-accent-fg)'
                          : 'var(--app-chart-2)'
                    }
                    fontFamily="JetBrains Mono, monospace"
                    fontSize="10.5"
                    fontWeight="600"
                  >
                    {isMissing
                      ? draftScores
                        ? 'unset'
                        : '—'
                      : formatScore(primaryVal, draftScores ? 0 : 1)}
                  </text>
                )}
              </g>
            );
          })}
      </svg>
    </div>
  );
}
