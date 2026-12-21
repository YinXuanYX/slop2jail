import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ATTRIBUTES } from '../../lib/attributes';
import { useApp } from '../../context/AppContext';
import type { AttributeKey, HistoryPoint } from '../../types/facet';

interface ScoreHistoryChartProps {
  history: HistoryPoint[];
}

const SERIES_COLORS: Record<AttributeKey, string> = {
  looks: 'var(--app-chart-1)',
  competence: 'var(--app-chart-3)',
  real: 'var(--app-chart-2)',
  humble: 'var(--app-chart-4)',
  normality: 'var(--app-secondary-fg)',
};

export function ScoreHistoryChart({ history }: ScoreHistoryChartProps) {
  const { effectiveMotion } = useApp();
  const animate = effectiveMotion !== 'reduced';

  if (history.length < 2) {
    return (
      <section className="app-panel p-5">
        <h2 className="font-display text-base font-bold">Score History</h2>
        <p className="mt-1.5 text-sm text-[var(--facet-text-muted)]">
          Score trends appear once at least two rating snapshots are recorded.
        </p>
      </section>
    );
  }

  const chartData = history.map((point) => ({
    ...point,
    label: new Date(point.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
  }));

  return (
    <section className="app-panel p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-base font-bold">Score History</h2>
        <span className="font-mono-score text-xs text-[var(--facet-text-muted)]">
          {history.length} snapshots
        </span>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 6, right: 10, left: -14, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--app-edge)" />
            <XAxis
              dataKey="label"
              stroke="var(--facet-text-muted)"
              tick={{ fill: 'var(--facet-text-muted)', fontSize: 11 }}
              axisLine={{ stroke: 'var(--app-edge)' }}
              tickLine={{ stroke: 'var(--app-edge)' }}
            />
            <YAxis
              domain={[0, 100]}
              stroke="var(--facet-text-muted)"
              tick={{ fill: 'var(--facet-text-muted)', fontSize: 11 }}
              axisLine={{ stroke: 'var(--app-edge)' }}
              tickLine={{ stroke: 'var(--app-edge)' }}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: 'var(--facet-surface)',
                border: '1px solid var(--app-edge-strong)',
                borderRadius: '12px',
                fontSize: '12px',
                color: 'var(--facet-text)',
                boxShadow: 'var(--app-shadow-floating)',
              }}
              labelStyle={{
                color: 'var(--facet-text)',
                fontWeight: 600,
                marginBottom: '4px',
              }}
              itemStyle={{ padding: '1px 0' }}
            />
            <Legend wrapperStyle={{ fontSize: '12px', color: 'var(--facet-text-muted)' }} />
            {ATTRIBUTES.map((attr) => (
              <Line
                key={attr.key}
                type="monotone"
                dataKey={attr.key}
                name={attr.label}
                stroke={SERIES_COLORS[attr.key]}
                strokeWidth={2}
                strokeDasharray={attr.key === 'normality' ? '4 3' : undefined}
                dot={{ r: 3 }}
                activeDot={{ r: 5 }}
                connectNulls
                isAnimationActive={animate}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
