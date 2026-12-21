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

export const AVATAR_OPTIONS = {
  hair: [
    { value: 'short', label: 'Short' },
    { value: 'parted', label: 'Side part' },
    { value: 'curly', label: 'Curly' },
    { value: 'long', label: 'Long' },
    { value: 'bun', label: 'Bun' },
    { value: 'buzz', label: 'Buzz cut' },
    { value: 'bald', label: 'Bald' },
    { value: 'bob', label: 'Bob' },
    { value: 'bangs', label: 'Long with bangs' },
    { value: 'waves', label: 'Long waves' },
    { value: 'ponytail', label: 'High ponytail' },
    { value: 'pigtails', label: 'Pigtails' },
    { value: 'braids', label: 'Twin braids' },
    { value: 'sidebraid', label: 'Side braid' },
    { value: 'spacebuns', label: 'Space buns' },
    { value: 'curtains', label: 'Curtain fringe' },
    { value: 'fade', label: 'Low fade' },
    { value: 'tudung', label: 'Tudung bawal' },
    { value: 'shawl', label: 'Draped shawl' },
    { value: 'songkok', label: 'Songkok' },
    { value: 'pixie', label: 'Pixie cut' },
  ],
  hairColor: [
    { value: 'black', label: 'Black', color: '#25232B' },
    { value: 'brown', label: 'Brown', color: '#5A392F' },
    { value: 'espresso', label: 'Espresso', color: '#39282A' },
    { value: 'chestnut', label: 'Chestnut', color: '#795040' },
    { value: 'ash', label: 'Ash brown', color: '#685B54' },
    { value: 'salt', label: 'Charcoal', color: '#45444D' },
  ],
  accessory: [
    { value: 'none', label: 'None' },
    { value: 'rose', label: 'Rose headphones' },
    { value: 'blue', label: 'Blue headphones' },
    { value: 'clip', label: 'Star clips' },
    { value: 'flower', label: 'Hibiscus' },
  ],
  skin: [
    { value: 'fair', label: 'Fair', color: '#F9D8C2' },
    { value: 'light', label: 'Light', color: '#EDB992' },
    { value: 'warm', label: 'Warm', color: '#DFA575' },
    { value: 'tan', label: 'Tan', color: '#BB8055' },
    { value: 'brown', label: 'Brown', color: '#925D40' },
    { value: 'deep', label: 'Deep', color: '#603B37' },
  ],
  face: [
    { value: 'round', label: 'Round' },
    { value: 'oval', label: 'Oval' },
    { value: 'square', label: 'Square' },
    { value: 'heart', label: 'Heart' },
  ],
  eyes: [
    { value: 'sparkle', label: 'Bright' },
    { value: 'lash', label: 'Lashes' },
    { value: 'dot', label: 'Dot' },
    { value: 'round', label: 'Round' },
    { value: 'almond', label: 'Almond' },
    { value: 'happy', label: 'Happy' },
    { value: 'sleepy', label: 'Sleepy' },
  ],
  nose: [
    { value: 'button', label: 'Button' },
    { value: 'straight', label: 'Straight' },
    { value: 'wide', label: 'Wide' },
    { value: 'pointed', label: 'Pointed' },
  ],
  mouth: [
    { value: 'smile', label: 'Smile' },
    { value: 'neutral', label: 'Neutral' },
    { value: 'grin', label: 'Grin' },
    { value: 'pout', label: 'Pout' },
    { value: 'open', label: 'Open' },
    { value: 'smirk', label: 'Smirk' },
    { value: 'frown', label: 'Frown' },
    { value: 'laugh', label: 'Laugh' },
    { value: 'kiss', label: 'Kiss' },
    { value: 'lipstick', label: 'Lipstick' },
    { value: 'tongue', label: 'Tongue out' },
  ],
  glasses: [
    { value: 'none', label: 'None' },
    { value: 'round', label: 'Round' },
    { value: 'square', label: 'Square' },
    { value: 'cat-eye', label: 'Cat-eye' },
    { value: 'aviator', label: 'Aviator' },
    { value: 'sunglasses', label: 'Sunglasses' },
  ],
  background: [
    { value: 'auto', label: 'Automatic', color: '' },
    { value: 'rose', label: 'Rose', color: '#EBA5BA' },
    { value: 'lavender', label: 'Lavender', color: '#B5A5E5' },
    { value: 'sky', label: 'Sky blue', color: '#87C7ED' },
    { value: 'mint', label: 'Mint', color: '#9BD8BF' },
    { value: 'peach', label: 'Peach', color: '#F2B291' },
    { value: 'cream', label: 'Cream', color: '#F0DBA5' },
    { value: 'slate', label: 'Slate', color: '#61768C' },
    { value: 'midnight', label: 'Midnight', color: '#252C46' },
  ],
} as const;

export type AvatarFeature = keyof typeof AVATAR_OPTIONS;
export type AvatarStyle = { [K in AvatarFeature]: string };

// Version 1 stored the original seven features. Version 2 adds glasses and background, version 3 adds accessories.
const STYLE_SEPARATOR = /\|player-v([123])\|/;
const ORIGINAL_FEATURES: AvatarFeature[] = ['hair', 'hairColor', 'skin', 'face', 'eyes', 'nose', 'mouth'];
const V2_FEATURES: AvatarFeature[] = [...ORIGINAL_FEATURES, 'glasses', 'background'];

const FEATURES: AvatarFeature[] = [...V2_FEATURES, 'accessory'];
const legacyColors = new Map([['blond', '#D9B365'], ['auburn', '#A44935'], ['silver', '#BCC5D1'], ['pink', '#DE78A3']]);

export function baseAvatarSeed(seed: string) {
  return seed.split(STYLE_SEPARATOR)[0];
}

export function readAvatarStyle(seed: string): AvatarStyle | null {
  const [, version, suffix] = seed.split(STYLE_SEPARATOR);
  if (!suffix) return null;
  const values = suffix.split(',');
  const features = version === '1' ? ORIGINAL_FEATURES : version === '2' ? V2_FEATURES : FEATURES;
  if (values.length !== features.length || !features.every((feature, index) =>
    (feature === 'hairColor' && legacyColors.has(values[index])) || AVATAR_OPTIONS[feature].some((option) => option.value === values[index]),
  )) return null;
  return {
    accessory: 'none',
    glasses: 'none',
    background: 'auto',
    ...Object.fromEntries(features.map((feature, index) => [feature, values[index]])),
  } as AvatarStyle;
}

export function defaultAvatarStyle(seed: string): AvatarStyle {
  const values = Object.fromEntries(ORIGINAL_FEATURES.map((feature) => {
    const options = AVATAR_OPTIONS[feature];
    const count = options.length;
    return [feature, options[hashString(baseAvatarSeed(seed) + ':' + feature) % count].value];
  }));
  return { ...values, accessory: 'none', glasses: 'none', background: 'auto' } as AvatarStyle;
}

export function avatarStyleColor(feature: 'skin' | 'hairColor' | 'background', value: string): string {
  if (feature === 'hairColor' && legacyColors.has(value)) return legacyColors.get(value)!;
  return AVATAR_OPTIONS[feature].find((option) => option.value === value)?.color ?? AVATAR_OPTIONS[feature][0].color;
}
