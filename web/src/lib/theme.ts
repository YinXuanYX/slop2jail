import type { ThemeName } from '../types/facet';

export interface ThemePalette {
  id: ThemeName;
  name: string;
  description: string;
  isLight: boolean;
  bg: string;
  surface: string;
  surfaceElevated: string;
  border: string;
  text: string;
  textMuted: string;
  defaultAccent: string;
  secondary: string;
}

export const THEMES: Record<ThemeName, ThemePalette> = {
  charcoal: {
    id: 'charcoal',
    name: 'Obsidian Charcoal',
    description: 'Deep charcoal with electric lime & lavender (FACET signature)',
    isLight: false,
    bg: '#101015',
    surface: '#16161F',
    surfaceElevated: '#1E1E2A',
    border: 'rgba(255, 255, 255, 0.09)',
    text: '#F4F4F8',
    textMuted: '#9899AD',
    defaultAccent: '#D1FF65',
    secondary: '#B29AFF',
  },
  slate: {
    id: 'slate',
    name: 'Midnight Slate',
    description: 'Cool cobalt-tinted slate with crisp arctic highlights',
    isLight: false,
    bg: '#0C121D',
    surface: '#131C2C',
    surfaceElevated: '#1A253A',
    border: 'rgba(191, 219, 254, 0.11)',
    text: '#F1F5F9',
    textMuted: '#94A3B8',
    defaultAccent: '#7CFFCB',
    secondary: '#93C5FD',
  },
  graphite: {
    id: 'graphite',
    name: 'Carbon Graphite',
    description: 'Neutral matte graphite with amber precision accents',
    isLight: false,
    bg: '#141414',
    surface: '#1D1D1F',
    surfaceElevated: '#262629',
    border: 'rgba(255, 255, 255, 0.1)',
    text: '#F5F5F4',
    textMuted: '#A1A1AA',
    defaultAccent: '#FACC15',
    secondary: '#C4B5FD',
  },
  daylight: {
    id: 'daylight',
    name: 'Crisp Daylight',
    description: 'High-legibility studio light theme for bright screens',
    isLight: true,
    bg: '#F4F5F8',
    surface: '#FFFFFF',
    surfaceElevated: '#ECEEF4',
    border: 'rgba(16, 16, 21, 0.11)',
    text: '#101015',
    textMuted: '#525466',
    defaultAccent: '#2A7B00',
    secondary: '#6D4AFF',
  },
};

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [209, 255, 101];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function pickReadableInk(bgHex: string): string {
  const darkRatio = contrastRatio(bgHex, '#101015');
  const lightRatio = contrastRatio(bgHex, '#FAFAFC');
  return darkRatio >= lightRatio ? '#101015' : '#FAFAFC';
}

export function applyTheme(theme: ThemeName, customAccent?: string) {
  const palette = THEMES[theme] || THEMES.charcoal;
  const accent =
    customAccent && /^#[0-9a-fA-F]{6}$/.test(customAccent)
      ? customAccent
      : palette.defaultAccent;
  const accentInk = pickReadableInk(accent);
  const root = document.documentElement;

  root.dataset.theme = palette.id;
  root.classList.toggle('dark', !palette.isLight);
  root.style.setProperty('--facet-bg', palette.bg);
  root.style.setProperty('--facet-surface', palette.surface);
  root.style.setProperty('--facet-surface-elevated', palette.surfaceElevated);
  root.style.setProperty('--facet-border', palette.border);
  root.style.setProperty('--facet-text', palette.text);
  root.style.setProperty('--facet-text-muted', palette.textMuted);
  root.style.setProperty('--facet-accent', accent);
  root.style.setProperty('--facet-accent-ink', accentInk);
  root.style.setProperty('--facet-secondary', palette.secondary);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', palette.bg);
  }
}
