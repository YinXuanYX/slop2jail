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

const baseOptions = {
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
    { value: 'hime', label: 'Hime cut' },
    { value: 'butterfly', label: 'Butterfly layers' },
    { value: 'lob', label: 'Wavy lob' },
    { value: 'ringlets', label: 'Long ringlets' },
    { value: 'halfup', label: 'Half-up bun' },
    { value: 'sidepony', label: 'Side ponytail' },
    { value: 'lowtwins', label: 'Low twin tails' },
    { value: 'ribbon', label: 'Ribbon pony' },
    { value: 'messybun', label: 'Messy bun' },
    { value: 'bubble', label: 'Bubble braids' },
    { value: 'jellyfish', label: 'Jellyfish cut' },
    { value: 'crown', label: 'Crown braid' },
    { value: 'waterfall', label: 'Waterfall braid' },
    { value: 'ballet', label: 'Ballet bun' },
    { value: 'twist', label: 'Twisted pigtails' },
    { value: 'curlybob', label: 'Curly bob' },
    { value: 'ribbonbraid', label: 'Ribbon braid' },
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
    { value: 'graphite', label: 'Graphite headphones' },
    { value: 'oat', label: 'Oat headphones' },
    { value: 'buds', label: 'Earbuds' },
    { value: 'wired', label: 'Wired earphones' },
    { value: 'cap', label: 'Varsity cap' },
    { value: 'beanie', label: 'Ribbed beanie' },
    { value: 'lanyard', label: 'Campus ID' },
    { value: 'pack', label: 'Backpack' },
    { value: 'bow', label: 'Velvet bow' },
    { value: 'pins', label: 'Pastel pins' },
    { value: 'mask', label: 'Face mask' },
    { value: 'pencil', label: 'Pencil' },
  ],
  skin: [
    { value: 'fair', label: 'Fair', color: '#F9D8C2' },
    { value: 'light', label: 'Light', color: '#EDB992' },
    { value: 'warm', label: 'Warm', color: '#DFA575' },
    { value: 'tan', label: 'Tan', color: '#BB8055' },
    { value: 'brown', label: 'Brown', color: '#925D40' },
    { value: 'deep', label: 'Deep', color: '#603B37' },
    { value: 'porcelain', label: 'Porcelain', color: '#FFF0E3' },
    { value: 'ivory', label: 'Ivory', color: '#FFE7CD' },
    { value: 'petal', label: 'Petal', color: '#FFDFD6' },
    { value: 'linen', label: 'Linen', color: '#F6CEAA' },
    { value: 'peach', label: 'Peach', color: '#F8C3AC' },
  ],
  face: [
    { value: 'round', label: 'Round' },
    { value: 'oval', label: 'Oval' },
    { value: 'square', label: 'Square' },
    { value: 'heart', label: 'Heart' },
    { value: 'petite', label: 'Petite oval' },
    { value: 'doll', label: 'Doll cheeks' },
    { value: 'vline', label: 'V-line' },
    { value: 'diamond', label: 'Soft diamond' },
    { value: 'sweetheart', label: 'Sweetheart' },
  ],
  eyes: [
    { value: 'almond', label: 'Almond' },
    { value: 'round', label: 'Round' },
    { value: 'hooded', label: 'Monolid' },
    { value: 'winged', label: 'Winged' },
    { value: 'sleepy', label: 'Sleepy' },
    { value: 'gentle', label: 'Downturned' },
    { value: 'focused', label: 'Focused' },
    { value: 'lash', label: 'Full lashes' },
    { value: 'happy', label: 'Happy' },
    { value: 'closed', label: 'Resting' },
    { value: 'wink', label: 'Wink' },
    { value: 'squint', label: 'Cheerful' },
    { value: 'dot', label: 'Dot' },
    { value: 'sparkle', label: 'Sparkle' },
    { value: 'doe', label: 'Doe eyes' },
    { value: 'siren', label: 'Siren' },
    { value: 'dewy', label: 'Dewy' },
    { value: 'kitten', label: 'Kitten' },
    { value: 'dreamy', label: 'Dreamy' },
    { value: 'peach', label: 'Peach blossom' },
    { value: 'puppy', label: 'Puppy' },
    { value: 'crescent', label: 'Crescent' },
  ],
  lashes: [
    { value: 'none', label: 'None' },
    { value: 'natural', label: 'Natural' },
    { value: 'flick', label: 'Flick' },
    { value: 'wispy', label: 'Wispy' },
    { value: 'fan', label: 'Fan' },
    { value: 'doll', label: 'Doll' },
    { value: 'glam', label: 'Glam' },
  ],
  brows: [
    { value: 'soft', label: 'Soft' },
    { value: 'straight', label: 'Straight' },
    { value: 'thick', label: 'Thick' },
    { value: 'arched', label: 'Arched' },
    { value: 'angled', label: 'Angled' },
    { value: 'worried', label: 'Worried' },
    { value: 'none', label: 'None' },
    { value: 'fine', label: 'Fine arch' },
    { value: 'willow', label: 'Willow' },
    { value: 'silk', label: 'Silk' },
    { value: 'taper', label: 'Soft taper' },
    { value: 'lift', label: 'Lifted' },
    { value: 'curve', label: 'Rounded' },
  ],
  iris: [
    { value: 'coffee', label: 'Coffee', color: '#472126' },
    { value: 'amber', label: 'Amber', color: '#A45E27' },
    { value: 'hazel', label: 'Hazel', color: '#857032' },
    { value: 'moss', label: 'Moss', color: '#4A704E' },
    { value: 'slate', label: 'Slate', color: '#4B6480' },
    { value: 'onyx', label: 'Onyx', color: '#29202D' },
  ],
  cheeks: [
    { value: 'none', label: 'None' },
    { value: 'peach', label: 'Peach' },
    { value: 'rose', label: 'Rose' },
    { value: 'freckles', label: 'Freckles' },
    { value: 'moles', label: 'Moles' },
    { value: 'bandage', label: 'Bandage' },
    { value: 'flush', label: 'Soft flush' },
    { value: 'sun', label: 'Sun-kissed' },
    { value: 'hearts', label: 'Hearts' },
    { value: 'dimple', label: 'Dimples' },
    { value: 'glow', label: 'Highlight' },
    { value: 'lines', label: 'Shy' },
    { value: 'dust', label: 'Blushed freckles' },
  ],
  beard: [
    { value: 'none', label: 'None' },
    { value: 'stubble', label: 'Stubble' },
    { value: 'moustache', label: 'Moustache' },
    { value: 'goatee', label: 'Goatee' },
    { value: 'full', label: 'Full' },
  ],
  outfit: [
    { value: 'hoodie', label: 'Hoodie' },
    { value: 'tee', label: 'Tee' },
    { value: 'jersey', label: 'Jersey' },
    { value: 'collar', label: 'Collar' },
    { value: 'denim', label: 'Denim' },
    { value: 'kurung', label: 'Kurung' },
    { value: 'batik', label: 'Batik' },
    { value: 'peterpan', label: 'Petal collar' },
    { value: 'cardigan', label: 'Cardigan' },
    { value: 'blouse', label: 'Bow blouse' },
    { value: 'lace', label: 'Lace neckline' },
  ],
  fabric: [
    { value: 'sage', label: 'Sage', color: '#82AA88' },
    { value: 'ocean', label: 'Ocean', color: '#4882AB' },
    { value: 'ink', label: 'Ink', color: '#45415D' },
    { value: 'honey', label: 'Honey', color: '#E9AD4E' },
    { value: 'clay', label: 'Clay', color: '#C96451' },
    { value: 'orchid', label: 'Orchid', color: '#A887BD' },
    { value: 'blush', label: 'Blush', color: '#E38D9C' },
    { value: 'ivory', label: 'Ivory', color: '#FFE4C2' },
  ],
  earrings: [
    { value: 'none', label: 'None' },
    { value: 'gold', label: 'Gold' },
    { value: 'pearl', label: 'Pearl' },
    { value: 'hoops', label: 'Hoops' },
    { value: 'drops', label: 'Drops' },
    { value: 'cherry', label: 'Cherries' },
    { value: 'star', label: 'Star drops' },
    { value: 'daisy', label: 'Daisies' },
  ],
  nose: [
    { value: 'button', label: 'Button' },
    { value: 'straight', label: 'Straight' },
    { value: 'wide', label: 'Wide' },
    { value: 'pointed', label: 'Pointed' },
    { value: 'tiny', label: 'Petite' },
    { value: 'upturn', label: 'Upturned' },
    { value: 'slope', label: 'Soft slope' },
    { value: 'heart', label: 'Heart tip' },
    { value: 'bridge', label: 'High bridge' },
    { value: 'round', label: 'Rounded' },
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
    { value: 'gloss', label: 'Rose gloss' },
    { value: 'berry', label: 'Berry tint' },
    { value: 'cupid', label: 'Cupid’s bow' },
    { value: 'sweet', label: 'Soft smile' },
  ],
  glasses: [
    { value: 'none', label: 'None' },
    { value: 'round', label: 'Round' },
    { value: 'square', label: 'Square' },
    { value: 'cat-eye', label: 'Cat-eye' },
    { value: 'aviator', label: 'Aviator' },
    { value: 'sunglasses', label: 'Sunglasses' },
  ],
  effect: [
    { value: 'none', label: 'None' },
    { value: 'sparkles', label: 'Sparkles' },
    { value: 'hearts', label: 'Hearts' },
    { value: 'bubbles', label: 'Bubbles' },
    { value: 'confetti', label: 'Confetti' },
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

export type AvatarFeature = keyof typeof baseOptions;
type Choice = { value: string; label: string; color?: string };

// Keep the original ordering for seeded defaults. Bald is the stored no-hair value.
export const AVATAR_OPTIONS = Object.fromEntries(Object.entries(baseOptions).map(([key, options]) => {
  const empty = key === 'hair' ? 'bald' : 'none';
  const choices: Choice[] = options.filter(option => option.value !== empty);
  if (key === 'skin') {
    const tones = ['porcelain', 'ivory', 'petal', 'fair', 'linen', 'peach', 'light', 'warm', 'tan', 'brown', 'deep'];
    choices.sort((a, b) => tones.indexOf(a.value) - tones.indexOf(b.value));
  }
  return [key, [{ value: empty, label: 'None' }, ...choices]];
})) as Record<AvatarFeature, Choice[]>;
export const movableFeatures: AvatarFeature[] = ['hair', 'face', 'eyes', 'nose', 'mouth', 'glasses', 'accessory', 'effect', 'brows', 'cheeks', 'beard', 'outfit', 'earrings', 'lashes'];
export type AvatarStyle = Record<AvatarFeature, string> & {
  positions: Partial<Record<AvatarFeature, { x: number; y: number; size?: number }>>;
};

// Version 1 stored the original seven features. Version 2 adds glasses and background, version 3 adds accessories.
const STYLE_SEPARATOR = /\|player-v([1234567])\|/;
const ORIGINAL_FEATURES: AvatarFeature[] = ['hair', 'hairColor', 'skin', 'face', 'eyes', 'nose', 'mouth'];
const V2_FEATURES: AvatarFeature[] = [...ORIGINAL_FEATURES, 'glasses', 'background'];

const V3_FEATURES: AvatarFeature[] = [...V2_FEATURES, 'accessory'];
const V6_FEATURES: AvatarFeature[] = [...V3_FEATURES, 'effect', 'brows', 'iris', 'cheeks', 'beard', 'outfit', 'fabric', 'earrings'];
const versions: Record<string, AvatarFeature[]> = {
  '7': [...V6_FEATURES, 'lashes'], '6': V6_FEATURES,
  '1': ORIGINAL_FEATURES, '2': V2_FEATURES, '3': V3_FEATURES, '4': [...V3_FEATURES, 'effect'],
};
const legacyColors = new Map([['blond', '#D9B365'], ['auburn', '#A44935'], ['silver', '#BCC5D1'], ['pink', '#DE78A3']]);

export function baseAvatarSeed(seed: string) {
  return seed.split(STYLE_SEPARATOR)[0];
}

const pixelDefaults = {
  lashes: 'none', brows: 'soft', iris: 'coffee', cheeks: 'peach', beard: 'none', outfit: 'hoodie', fabric: 'sage', earrings: 'none',
};

export function readAvatarStyle(seed: string): AvatarStyle | null {
  const [, version, suffix] = seed.split(STYLE_SEPARATOR);
  if (!suffix || version === '5') return null;
  const [choices, ...offsets] = suffix.split(';');
  const values = choices.split(',');
  const features = versions[version];
  const positions: AvatarStyle['positions'] = {};
  for (const entry of offsets) {
    const [key, x, y, size = '100'] = entry.split(':');
    if (!Number.isInteger(Number(size)) || Number(size) < 50 || Number(size) > 150) return null;
    const feature = movableFeatures.find(item => item === key);
    if (!feature || ![Number(x), Number(y)].every(n => Number.isInteger(n) && Math.abs(n) <= 20)) return null;
    positions[feature] = { x: Number(x), y: Number(y), size: Number(size) };
  }
  if (values.length !== features.length || !features.every((feature, index) =>
    (feature === 'hairColor' && legacyColors.has(values[index])) || AVATAR_OPTIONS[feature].some((option) => option.value === values[index]),
  )) return null;
  return {
    ...pixelDefaults,
    positions,
    effect: 'none',
    accessory: 'none',
    glasses: 'none',
    background: 'auto',
    ...Object.fromEntries(features.map((feature, index) => [feature, values[index]])),
  } as AvatarStyle;
}

export function defaultAvatarStyle(seed: string): AvatarStyle {
  const values = Object.fromEntries(ORIGINAL_FEATURES.map((feature) => {
    const options = baseOptions[feature];
    // Preserve the original pool so adding options doesn't change existing portraits.
    const seededCounts: Partial<Record<AvatarFeature, number>> = { hair: 21, eyes: 8, mouth: 6, face: 4, nose: 4, skin: 6 };
    const count = seededCounts[feature] ?? options.length;
    return [feature, options[hashString(baseAvatarSeed(seed) + ':' + feature) % count].value];
  }));
  return { ...pixelDefaults, ...values, positions: {}, effect: 'none', accessory: 'none', glasses: 'none', background: 'auto' } as AvatarStyle;
}

export function avatarStyleColor(feature: 'skin' | 'hairColor' | 'background' | 'iris' | 'fabric', value: string): string {
  if (feature === 'hairColor' && legacyColors.has(value)) return legacyColors.get(value)!;
  return baseOptions[feature].find((option) => option.value === value)?.color ?? baseOptions[feature][0].color;
}
