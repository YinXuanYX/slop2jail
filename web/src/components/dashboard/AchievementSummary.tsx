import { Link } from 'react-router-dom';
import type { MemberAchievement } from '../../types/facet';

interface AchievementSummaryProps {
  achievements: MemberAchievement[];
}

export function AchievementSummary({ achievements }: AchievementSummaryProps) {
  const unlockedCount = achievements.filter((achievement) => achievement.unlocked).length;

  return (
    <section aria-labelledby="dashboard-achievements-heading" className="space-y-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="dashboard-achievements-heading" className="flex items-baseline gap-2">
          <span className="font-mono-score text-xs font-semibold text-[var(--app-accent-fg)]">05</span>
          <span aria-hidden="true" className="font-mono-score text-xs text-[var(--facet-text-muted)]">/</span>
          <span className="font-display text-sm font-bold tracking-[0.06em] uppercase">
            Achievements
          </span>
        </h2>
        <Link
          to="/achievements"
          className="font-mono-score rounded text-xs font-semibold text-[var(--app-accent-fg)] underline-offset-4 hover:underline focus-visible:outline-[var(--app-accent-fg)]"
        >
          {unlockedCount} / {achievements.length}
        </Link>
      </div>

      {achievements.length === 0 ? (
        <p className="text-xs leading-relaxed text-[var(--facet-text-muted)]">
          Achievements unlock as you rate profiles.
        </p>
      ) : (
        <div className="space-y-3.5">
          {achievements.slice(0, 5).map((achievement) => {
            const clamped = Math.min(achievement.progress, achievement.threshold);
            const pct =
              achievement.threshold > 0
                ? Math.min(100, Math.round((achievement.progress / achievement.threshold) * 100))
                : 0;
            return (
              <div key={achievement.key}>
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span
                    className={`truncate ${
                      achievement.unlocked
                        ? 'font-semibold text-[var(--app-accent-fg)]'
                        : 'font-medium text-[var(--facet-text)]'
                    }`}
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
