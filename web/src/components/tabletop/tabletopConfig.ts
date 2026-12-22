import { Award, Home, Layers, Settings, ShieldCheck, Shuffle, Swords, Trophy, Users } from 'lucide-react';
import type { HomeData } from '../../pages/HomePage';
import type { ProfileSummary } from '../../types/facet';

export const destinations = [
  { to: '/dashboard', label: 'Dashboard', icon: Home, detail: 'Your ratings and recent activity' },
  { to: '/people', label: 'People', icon: Users, detail: 'Browse and rate profiles' },
  { to: '/random', label: 'Random', icon: Shuffle, detail: 'Draw a profile at random' },
  { to: '/leaderboard', label: 'Rankings', icon: Trophy, detail: 'Explore the group leaderboard' },
  { to: '/versus', label: 'Versus', icon: Swords, detail: 'Compare two profiles side by side' },
  { to: '/tiers', label: 'Tier List', icon: Layers, detail: 'One shared list, ranked by everyone' },
  { to: '/achievements', label: 'Badges', icon: Award, detail: 'Your achievement collection' },
  { to: '/settings', label: 'Settings', icon: Settings, detail: 'Theme, motion and preferences' },
  { to: '/admin', label: 'Admin', icon: ShieldCheck, detail: 'Manage members and invites' },
] as const;

export type Route = typeof destinations[number]['to'];
export type Target = Route | 'lamp';
/** Someone printed on the roster and versus cards. */
export type DeskPerson = Pick<ProfileSummary, 'displayName' | 'avatarSeed' | 'hasAvatar' | 'avatarUrl' | 'stats'>;
export type StudioStats = Pick<HomeData, 'summary' | 'achievements'> & { people: DeskPerson[] };

/** The two people rated most recently, topped up with the newest rated profiles. */
export function deskStats(home: HomeData): StudioStats {
  const rated = [...home.trendingProfiles, ...home.newProfiles].filter((p) => p.stats.ratingCount > 0);
  const people = [...new Map(rated.map((p) => [p.id, p])).values()].slice(0, 2);
  return { summary: home.summary, achievements: home.achievements, people };
}

export function statFor(route: Route, data: StudioStats | null, theme: string) {
  if (route === '/settings') return theme[0].toUpperCase() + theme.slice(1) + ' theme';
  if (!data) return '—';
  const { myRatedCount, eligibleCount, totalProfiles, trendWindowDays } = data.summary;
  switch (route) {
    case '/dashboard': return `${myRatedCount} / ${eligibleCount} rated`;
    case '/random': return `${Math.max(0, eligibleCount - myRatedCount)} unrated`;
    case '/achievements': return `${data.achievements.filter(a => a.unlocked).length} / ${data.achievements.length} unlocked`;
    case '/leaderboard': return `${trendWindowDays}-day trends`;
    default: return `${totalProfiles} profile${totalProfiles === 1 ? '' : 's'}`;
  }
}

export function studioColors() {
  const style = getComputedStyle(document.documentElement);
  const color = (name: string) => style.getPropertyValue('--facet-' + name).trim();
  return {
    light: document.documentElement.dataset.theme === 'daylight',
    bg: color('bg'), surface: color('surface'), text: color('text'),
    accent: color('accent'), secondary: color('secondary'),
  };
}

export type Palette = ReturnType<typeof studioColors>;
