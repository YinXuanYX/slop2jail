import { useState, type PointerEvent } from 'react';
import { ATTRIBUTES } from '../../lib/attributes';
import type { AttributeKey, HistoryPoint } from '../../types/facet';

const W = 200;
const H = 84;
const PAD = 6;

const shortDate = (at: string) =>
  new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function ScoreHistoryChart({ history }: { history: HistoryPoint[] }) {
  // Shared across the five panels, so pointing at one reads the same moment in all.
  const [active, setActive] = useState<number | null>(null);

  if (history.length < 2) {
    return (
      <p className="text-[15px] text-[var(--facet-text-muted)]">
        Score history starts once a second rating is recorded.
      </p>
    );
  }

  const last = history.length - 1;
  const index = active ?? last;

  return (
    <section aria-labelledby="score-history-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="score-history-heading" className="font-display text-2xl font-extrabold tracking-[-0.03em]">
          Over time
        </h2>
        <span className="text-[15px] text-[var(--facet-text-muted)]">
          {active === null
            ? `${shortDate(history[0].at)} to ${shortDate(history[last].at)}`
            : `${shortDate(history[index].at)}, ${history[index].ratingCount} ${history[index].ratingCount === 1 ? 'rating' : 'ratings'}`}
        </span>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3 lg:grid-cols-5" onPointerLeave={() => setActive(null)}>
        {ATTRIBUTES.map((attr) => (
          <Trend key={attr.key} label={attr.label} attribute={attr.key} history={history} index={index} onPick={setActive} />
        ))}
      </div>
    </section>
  );
}

function Trend({
  label,
  attribute,
  history,
  index,
  onPick,
}: {
  label: string;
  attribute: AttributeKey;
  history: HistoryPoint[];
  index: number;
  onPick: (index: number) => void;
}) {
  const x = (i: number) => PAD + (i / (history.length - 1)) * (W - PAD * 2);
  const y = (value: number) => PAD + (1 - value / 100) * (H - PAD * 2);
  const points = history.flatMap((point, i) => {
    const value = point[attribute];
    return value === null ? [] : [{ i, value }];
  });
  const value = history[index][attribute];

  const pick = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - rect.left) / rect.width;
    onPick(Math.max(0, Math.min(history.length - 1, Math.round(ratio * (history.length - 1)))));
  };

  return (
    <figure className="border-t-2 border-[var(--app-edge-strong)] pt-3">
      <figcaption className="flex items-baseline justify-between">
        <span className="text-[15px] font-semibold">{label}</span>
        <span className="font-mono-score text-[28px] leading-none font-bold">{value === null ? '—' : value.toFixed(1)}</span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${label} mean from ${points[0]?.value.toFixed(1) ?? 'unset'} to ${points.at(-1)?.value.toFixed(1) ?? 'unset'} on a 0 to 100 scale`}
        className="mt-2 block w-full touch-pan-y"
        onPointerMove={pick}
        onPointerDown={pick}
      >
        {[0, 50, 100].map((tick) => (
          <line key={tick} x1={0} x2={W} y1={y(tick)} y2={y(tick)} stroke="var(--app-edge)" />
        ))}
        <polyline
          points={points.map((point) => `${x(point.i)},${y(point.value)}`).join(' ')}
          fill="none"
          stroke="var(--app-secondary-fg)"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <line x1={x(index)} x2={x(index)} y1={PAD} y2={H - PAD} stroke="var(--app-edge-strong)" />
        {value !== null && (
          <circle cx={x(index)} cy={y(value)} r="4.5" fill="var(--app-accent-fg)" stroke="var(--mat)" strokeWidth="2" />
        )}
      </svg>
    </figure>
  );
}
