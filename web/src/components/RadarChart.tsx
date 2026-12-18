import { useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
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

interface RadarChartProps {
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
    angle,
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
      // Unset axes stay visually marked at mid-spoke as hollow missing indicators — NEVER drawn at 0!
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

const PARTICLES = Array.from({ length: 12 }, (_, i) => {
  const angle = (i * 2 * Math.PI) / 12;
  return {
    id: i,
    dx: Math.cos(angle) * (72 + (i % 3) * 18),
    dy: Math.sin(angle) * (72 + (i % 3) * 18),
    color: i % 2 === 0 ? 'var(--facet-accent)' : 'var(--facet-secondary)',
  };
});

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
  const vb = compact ? 180 : 340;
  const cx = vb / 2;
  const cy = vb / 2 + (compact ? 2 : 6);
  const radius = compact ? 64 : 108;

  const computedSeries = useMemo<RadarSeries[]>(() => {
    if (series && series.length > 0) return series;
    const list: RadarSeries[] = [];
    if (groupScores && !blindMode) {
      list.push({
        id: 'group',
        label: 'Group mean',
        scores: groupScores,
        color: '#B29AFF',
        dashed: true,
        fillOpacity: 0.14,
      });
    }
    if (draftScores) {
      list.push({
        id: 'draft',
        label: 'Your rating',
        scores: draftScores,
        color: 'var(--facet-accent)',
        dashed: false,
        fillOpacity: 0.24,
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

  const showParticles = celebrateKey > 0 && effectiveMotion !== 'reduced';

  return (
    <div
      className={`relative flex flex-col items-center justify-center ${className}`}
      style={{ maxWidth: compact ? size : '100%' }}
    >
      <svg
        viewBox={`0 0 ${vb} ${vb}`}
        width={compact ? size : undefined}
        height={compact ? size : undefined}
        className={compact ? 'block' : 'w-full max-w-[360px] h-auto overflow-visible'}
        role="img"
        aria-label={accessibleSummary}
      >
        {/* Concentric pentagon rings */}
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
              strokeOpacity={ring === 100 ? 0.18 : 0.08}
              strokeWidth={ring === 100 ? 1.2 : 0.9}
              strokeDasharray={ring === 60 ? '2 3' : undefined}
            />
          );
        })}

        {/* Axis spokes */}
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
              strokeOpacity="0.11"
              strokeWidth="1"
            />
          );
        })}

        {/* Ring numeric scale (non-compact) */}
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
                opacity="0.65"
              >
                {ring}
              </text>
            );
          })}

        {/* Save confirmation pulse ring */}
        <AnimatePresence>
          {showParticles && (
            <motion.circle
              key={`pulse-${celebrateKey}`}
              cx={cx}
              cy={cy}
              r={radius * 0.25}
              fill="none"
              stroke="var(--facet-accent)"
              strokeWidth="2.5"
              initial={{ r: radius * 0.2, opacity: 0.9 }}
              animate={{ r: radius * 1.15, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.65, ease: 'easeOut' }}
            />
          )}
        </AnimatePresence>

        {/* Data series polygons */}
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
                  fillOpacity={s.fillOpacity ?? 0.2}
                  stroke={s.color}
                  strokeWidth={compact ? 1.8 : 2.3}
                  strokeLinejoin="round"
                  strokeDasharray={s.dashed ? '6 4' : undefined}
                  animate={{ points }}
                  transition={
                    effectiveMotion === 'reduced'
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 260, damping: 24 }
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
                    r={compact ? 2.6 : 4.2}
                    fill={s.dashed ? 'var(--facet-bg)' : s.color}
                    stroke={s.color}
                    strokeWidth={s.dashed ? 2 : 1.5}
                    animate={{ cx: v.x, cy: v.y }}
                    transition={
                      effectiveMotion === 'reduced'
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 280, damping: 24 }
                    }
                  />
                ) : !s.dashed && !compact ? (
                  // Distinct hollow dashed marker indicating an unset score (never 0!)
                  <g key={`${s.id}-${v.key}-unset`}>
                    <circle
                      cx={v.x}
                      cy={v.y}
                      r={4.5}
                      fill="var(--facet-bg)"
                      stroke="var(--facet-text-muted)"
                      strokeWidth="1.4"
                      strokeDasharray="2 2"
                    />
                  </g>
                ) : null,
              )}
            </g>
          );
        })}

        {/* Celebration particle burst (only after server confirms save) */}
        <AnimatePresence>
          {showParticles &&
            PARTICLES.map((p) => (
              <motion.rect
                key={`p-${celebrateKey}-${p.id}`}
                x={cx - 2.5}
                y={cy - 2.5}
                width="5"
                height="5"
                rx="1"
                fill={p.color}
                initial={{ x: 0, y: 0, opacity: 1, scale: 1, rotate: 0 }}
                animate={{ x: p.dx, y: p.dy, opacity: 0, scale: 0.25, rotate: 140 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.6, ease: 'easeOut' }}
              />
            ))}
        </AnimatePresence>

        {/* Axis labels & numeric readouts */}
        {!compact &&
          ATTRIBUTES.map((attr, idx) => {
            const labelPt = polarPoint(cx, cy, radius + 30, idx, 100);
            const primaryVal = draftScores ? draftScores[attr.key] : groupScores?.[attr.key];
            const anchor =
              Math.abs(labelPt.x - cx) < 10 ? 'middle' : labelPt.x > cx ? 'start' : 'end';
            const dyOffset = idx === 0 ? -4 : idx === 2 || idx === 3 ? 8 : 2;
            const isMissing = primaryVal === null || primaryVal === undefined;

            return (
              <g key={attr.key}>
                <text
                  x={labelPt.x}
                  y={labelPt.y + dyOffset}
                  textAnchor={anchor}
                  fill="var(--facet-text)"
                  fontFamily="Space Grotesk, sans-serif"
                  fontSize="11.5"
                  fontWeight="600"
                >
                  {attr.label}
                </text>
                {!series && (
                  <text
                    x={labelPt.x}
                    y={labelPt.y + dyOffset + 13}
                    textAnchor={anchor}
                    fill={isMissing ? 'var(--facet-text-muted)' : draftScores ? 'var(--facet-accent)' : '#B29AFF'}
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

      {/* Screen-reader accessible exact values summary */}
      <span className="sr-only">{accessibleSummary}</span>
    </div>
  );
}
