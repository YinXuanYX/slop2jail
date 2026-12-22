import { Link } from 'react-router-dom';
import { Medal } from '../studio/Medal';
import type { MemberAchievement } from '../../types/facet';

export function AchievementSummary({ achievements }: { achievements: MemberAchievement[] }) {
  if (achievements.length === 0) return null;
  const unlockedCount = achievements.filter((achievement) => achievement.unlocked).length;

  return (
    <section aria-labelledby="dashboard-achievements-heading">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="dashboard-achievements-heading" className="font-display text-2xl font-extrabold tracking-[-0.03em]">
          Badge case
        </h2>
        <Link to="/achievements" className="text-sm font-semibold underline-offset-4 hover:underline">
          {unlockedCount} of {achievements.length} earned
        </Link>
      </div>
      <Link
        to="/achievements"
        aria-label="Open the badge case"
        className="velvet brass-edge mt-4 flex justify-between gap-3 overflow-x-auto rounded-xl px-5 py-6 text-[#f4eefb] sm:px-8"
      >
        {achievements.map((achievement, index) => (
          <span key={achievement.key} className="flex w-[104px] shrink-0 flex-col items-center gap-2.5 text-center">
            <Medal
              earned={achievement.unlocked}
              progress={achievement.threshold > 0 ? achievement.progress / achievement.threshold : 0}
              index={index}
              className="size-[72px]"
            />
            <span className={`text-sm leading-tight font-semibold ${achievement.unlocked ? '' : 'opacity-75'}`}>
              {achievement.title}
            </span>
          </span>
        ))}
      </Link>
    </section>
  );
}
