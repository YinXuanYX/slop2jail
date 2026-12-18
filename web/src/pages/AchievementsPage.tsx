import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Award, CheckCircle2, Lock, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useApp } from '../context/AppContext';
import type { MemberAchievement } from '../types/facet';

interface ProfileBadgeDef {
  key: string;
  title: string;
  description: string;
  ruleType: string;
  threshold: number;
  minSampleSize: number;
  gatedByFormula: boolean;
  enabled: boolean;
}

export function AchievementsPage() {
  const { effectiveMotion } = useApp();
  const [memberAch, setMemberAch] = useState<MemberAchievement[]>([]);
  const [profileBadges, setProfileBadges] = useState<ProfileBadgeDef[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ memberAchievements: MemberAchievement[]; profileBadges: ProfileBadgeDef[] }>('/api/achievements')
      .then((res) => {
        setMemberAch(res.memberAchievements || []);
        setProfileBadges(res.profileBadges || []);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="h-80 rounded-3xl bg-[var(--facet-surface)] animate-pulse" />;
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
          <Award className="h-7 w-7 text-[var(--facet-accent)]" />
          Achievements &amp; Profile Badges
        </h1>
        <p className="text-xs sm:text-sm text-[var(--facet-text-muted)]">
          Positive milestones with transparent rules and sample-size minimums. Editing a rating never double-counts distinct profiles.
        </p>
      </div>

      {/* Member Milestones */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold">Your Milestones</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {memberAch.map((a, idx) => {
            const pct = a.threshold > 0 ? Math.min(100, Math.round((a.progress / a.threshold) * 100)) : 0;
            return (
              <motion.div
                key={a.key}
                initial={effectiveMotion === 'reduced' ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.04 }}
                className={`facet-glass rounded-2xl p-4 space-y-3 ${
                  a.unlocked ? 'border-[var(--facet-accent)]/45' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold flex items-center gap-2">
                      {a.title}
                      {a.unlocked && <CheckCircle2 className="h-4 w-4 text-[var(--facet-accent)]" />}
                    </h3>
                    <p className="text-xs text-[var(--facet-text-muted)] mt-0.5">{a.description}</p>
                  </div>
                  <span className="font-mono-score text-xs font-bold text-[var(--facet-accent)] shrink-0">
                    {a.progress}/{a.threshold}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--facet-surface-elevated)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: a.unlocked ? 'var(--facet-accent)' : 'var(--facet-secondary)',
                    }}
                  />
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Positive Profile Badges (Active + Formula-Gated) */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold">Positive Profile Badges</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {profileBadges.map((b) => (
            <div
              key={b.key}
              className={`facet-glass rounded-2xl p-4 space-y-2 ${
                b.gatedByFormula ? 'border-dashed border-[var(--facet-secondary)]/35 opacity-80' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold flex items-center gap-2">
                  {b.gatedByFormula ? (
                    <Lock className="h-4 w-4 text-[var(--facet-secondary)]" />
                  ) : (
                    <Sparkles className="h-4 w-4 text-[var(--facet-accent)]" />
                  )}
                  {b.title}
                </h3>
                {b.gatedByFormula ? (
                  <span className="rounded-full bg-[var(--facet-secondary)]/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--facet-secondary)]">
                    Gated
                  </span>
                ) : (
                  <span className="font-mono-score text-[11px] text-[var(--facet-text-muted)]">
                    min n={b.minSampleSize}
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--facet-text-muted)] leading-relaxed">{b.description}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
