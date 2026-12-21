import { Link } from 'react-router-dom';
import type { MemberAchievement } from '../../types/facet';

interface AchievementSummaryProps {
  achievements: MemberAchievement[];
}

export function AchievementSummary({ achievements }: AchievementSummaryProps) {
  const unlockedCount = achievements.filter((achievement) => achievement.unlocked).length;
  const visible = achievements.slice(0, 3);

  return (
    <section aria-labelledby="dashboard-achievements-heading" className="app-panel overflow-hidden">
      <div className="flex items-baseline justify-between gap-3 border-b border-[var(--app-edge)] px-5 py-3">
        <h2
          id="dashboard-achievements-heading"
          className="font-display text-sm font-semibold text-[var(--facet-text)]"
        >
          Achievements
        </h2>
        <Link
          to="/achievements"
          className="font-mono-score rounded text-xs font-medium text-[var(--app-accent-fg)] underline-offset-4 hover:underline focus-visible:outline-[var(--app-accent-fg)]"
        >
          View all ({unlockedCount}/{achievements.length})
        </Link>
      </div>

      {visible.length === 0 ? (
        <p className="px-5 py-5 text-xs leading-relaxed text-[var(--facet-text-muted)]">
          Achievements unlock as you rate profiles.
        </p>
      ) : (
        <div className="space-y-3.5 px-5 py-4">
          {visible.map((achievement) => {
            const clamped = Math.min(achievement.progress, achievement.threshold);
            const pct =
              achievement.threshold > 0
                ? Math.min(100, Math.round((achievement.progress / achievement.threshold) * 100))
                : 0;
            return (
              <div key={achievement.key}>
                <div className="flex items-baseline justify-between gap-3 text-xs">
                  <span
                    className={
                      achievement.unlocked
                        ? 'font-semibold text-[var(--app-accent-fg)]'
                        : 'font-medium text-[var(--facet-text)]'
                    }
                  >
                    {achievement.title}
                  </span>
                  <span className="font-mono-score shrink-0 text-[11px] text-[var(--facet-text-muted)]">
                    {achievement.progress}/{achievement.threshold}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label={achievement.title}
                  aria-valuenow={clamped}
                  aria-valuemin={0}
                  aria-valuemax={achievement.threshold}
                  className="mt-1.5 h-[5px] w-full overflow-hidden rounded-full bg-[var(--facet-surface-elevated)]"
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: achievement.unlocked ? 'var(--app-accent-fg)' : 'var(--app-secondary-fg)',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
