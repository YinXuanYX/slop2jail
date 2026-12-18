// Deterministic crystalline geometric avatar generator so every profile
// is instantly recognizable as a collectible emblem even from name alone.

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const PALETTES: [string, string, string][] = [
  ['#D1FF65', '#273419', '#8AB82D'],
  ['#B29AFF', '#261E3F', '#7C5CFF'],
  ['#60A5FA', '#162842', '#2563EB'],
  ['#34D399', '#123328', '#059669'],
  ['#FBBF24', '#3B2B10', '#D97706'],
  ['#F472B6', '#3B182C', '#DB2777'],
  ['#38BDF8', '#122E3D', '#0284C7'],
  ['#FB923C', '#3B2012', '#EA580C'],
];

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export interface FacetAvatarSpec {
  primary: string;
  deep: string;
  mid: string;
  initials: string;
  polygons: { points: string; opacity: number; fill: string }[];
  rotation: number;
}

export function buildAvatarSpec(seed: string, displayName: string): FacetAvatarSpec {
  const h1 = hashString(seed || displayName || 'facet');
  const h2 = hashString((seed || '') + ':geom:' + displayName);
  const [primary, deep, mid] = PALETTES[h1 % PALETTES.length];
  const initials = getInitials(displayName);
  const rotation = (h2 % 6) * 15 - 30;

  // Build deterministic crystalline facets inside a 100x100 viewBox
  const cx = 42 + (h1 % 16);
  const cy = 42 + ((h1 >>> 4) % 16);
  const p1x = 12 + (h2 % 22);
  const p2y = 10 + ((h2 >>> 5) % 22);
  const p3x = 76 + ((h2 >>> 10) % 18);
  const p4y = 74 + ((h2 >>> 14) % 20);

  const polygons = [
    { points: `0,0 ${p1x + 40},0 ${cx},${cy} 0,${p2y + 30}`, opacity: 0.42, fill: mid },
    { points: `${p1x + 40},0 100,0 100,${p4y} ${cx},${cy}`, opacity: 0.25, fill: primary },
    { points: `0,${p2y + 30} ${cx},${cy} ${p3x},100 0,100`, opacity: 0.55, fill: deep },
    { points: `${cx},${cy} 100,${p4y} 100,100 ${p3x},100`, opacity: 0.3, fill: mid },
    { points: `${cx},${cy - 24} ${cx + 22},${cy} ${cx},${cy + 24} ${cx - 22},${cy}`, opacity: 0.22, fill: primary },
  ];

  return { primary, deep, mid, initials, polygons, rotation };
}
