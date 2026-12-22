import type { ThemeName, TierLetter } from '../types/facet';

export type StatusTone = 'info' | 'success' | 'warning' | 'danger';

export interface SemanticColorPair {
  bg: string;
  border: string;
  fg: string;
}

export interface ThemeSemantics {
  edge: string;
  edgeStrong: string;
  overlayBg: string;
  shadowFloating: string;
  status: Record<StatusTone, SemanticColorPair>;
  tiers: Record<TierLetter, SemanticColorPair>;
  chartSeries: readonly [string, string, string, string];
}

export interface ThemePalette {
  id: ThemeName;
  name: string;
  description: string;
  isLight: boolean;
  bg: string;
  surface: string;
  surfaceElevated: string;
  /** Cutting-mat ground the studio pages sit on. The desk paints its own mat in WebGL. */
  mat: string;
  border: string;
  text: string;
  textMuted: string;
  defaultAccent: string;
  secondary: string;
  semantics: ThemeSemantics;
}

const darkStatus: ThemeSemantics['status'] = {
  info: { bg: '#202437', border: '#434E71', fg: '#C5D2FF' },
  success: { bg: '#1D2B24', border: '#3A614A', fg: '#ADE6BF' },
  warning: { bg: '#30271B', border: '#6F5831', fg: '#F4D18D' },
  danger: { bg: '#322127', border: '#75424E', fg: '#F5BAC4' },
};

const darkTiers: ThemeSemantics['tiers'] = {
  S: { bg: '#262D1D', border: '#4F6535', fg: '#D0E8A0' },
  A: { bg: '#2D2638', border: '#58476E', fg: '#DDC8FF' },
  B: { bg: '#202A38', border: '#415670', fg: '#BAD8FF' },
  C: { bg: '#1E2C2B', border: '#3F615E', fg: '#B0DFD8' },
  D: { bg: '#31291F', border: '#6A5536', fg: '#EDD0A2' },
  F: { bg: '#30232A', border: '#684551', fg: '#EFBDC7' },
};

/** Card stock from the roster cards on the desk. The same sheet in every theme. */
const PAPER = ['#EEEADD', '#E2DDCC'] as const;

const darkShadow = '0 16px 48px rgba(0, 0, 0, 0.38)';

export const THEMES: Record<ThemeName, ThemePalette> = {
  charcoal: {
    id: 'charcoal',
    name: 'Obsidian Charcoal',
    description: 'Lime and lavender on charcoal',
    isLight: false,
    bg: '#101015',
    surface: '#16161F',
    surfaceElevated: '#1E1E2A',
    mat: '#211F29',
    border: 'rgba(255, 255, 255, 0.09)',
    text: '#F4F4F8',
    textMuted: '#9899AD',
    defaultAccent: '#D1FF65',
    secondary: '#B29AFF',
    semantics: {
      edge: 'rgba(244, 244, 248, 0.14)',
      edgeStrong: 'rgba(244, 244, 248, 0.24)',
      overlayBg: 'rgba(22, 22, 31, 0.96)',
      shadowFloating: darkShadow,
      status: darkStatus,
      tiers: darkTiers,
      chartSeries: ['#D1FF65', '#B29AFF', '#78CBE7', '#F4BD76'],
    },
  },
  slate: {
    id: 'slate',
    name: 'Midnight Slate',
    description: 'Mint and sky on deep blue',
    isLight: false,
    bg: '#0C121D',
    surface: '#131C2C',
    surfaceElevated: '#1A253A',
    mat: '#1B2638',
    border: 'rgba(191, 219, 254, 0.11)',
    text: '#F1F5F9',
    textMuted: '#94A3B8',
    defaultAccent: '#7CFFCB',
    secondary: '#93C5FD',
    semantics: {
      edge: 'rgba(191, 219, 254, 0.16)',
      edgeStrong: 'rgba(191, 219, 254, 0.25)',
      overlayBg: 'rgba(19, 28, 44, 0.96)',
      shadowFloating: darkShadow,
      status: darkStatus,
      tiers: darkTiers,
      chartSeries: ['#7CFFCB', '#93C5FD', '#D6B5FA', '#FFBE84'],
    },
  },
  graphite: {
    id: 'graphite',
    name: 'Carbon Graphite',
    description: 'Amber on neutral grey',
    isLight: false,
    bg: '#141414',
    surface: '#1D1D1F',
    surfaceElevated: '#262629',
    mat: '#262729',
    border: 'rgba(255, 255, 255, 0.1)',
    text: '#F5F5F4',
    textMuted: '#A1A1AA',
    defaultAccent: '#FACC15',
    secondary: '#C4B5FD',
    semantics: {
      edge: 'rgba(245, 245, 244, 0.14)',
      edgeStrong: 'rgba(245, 245, 244, 0.24)',
      overlayBg: 'rgba(29, 29, 31, 0.96)',
      shadowFloating: darkShadow,
      status: darkStatus,
      tiers: darkTiers,
      chartSeries: ['#FACC15', '#C4B5FD', '#7DD3FC', '#F3A6AD'],
    },
  },
  daylight: {
    id: 'daylight',
    name: 'Crisp Daylight',
    description: 'Maple desk, morning light',
    isLight: true,
    bg: '#F4F5F8',
    surface: '#FFFFFF',
    surfaceElevated: '#ECEEF4',
    mat: '#DADEE1',
    border: 'rgba(16, 16, 21, 0.11)',
    text: '#101015',
    textMuted: '#525466',
    defaultAccent: '#2A7B00',
    secondary: '#6D4AFF',
    semantics: {
      edge: 'rgba(16, 16, 21, 0.14)',
      edgeStrong: 'rgba(16, 16, 21, 0.23)',
      overlayBg: 'rgba(255, 255, 255, 0.97)',
      shadowFloating: '0 16px 48px rgba(16, 16, 21, 0.18)',
      status: {
        info: { bg: '#EEF2FC', border: '#B6C3E5', fg: '#33477D' },
        success: { bg: '#EDF6EF', border: '#AED0B7', fg: '#245838' },
        warning: { bg: '#FCF4E5', border: '#DBBF89', fg: '#694412' },
        danger: { bg: '#FCEFF1', border: '#E5B2BC', fg: '#802D41' },
      },
      tiers: {
        S: { bg: '#F0F6E4', border: '#BCCB9B', fg: '#40551C' },
        A: { bg: '#F3EEFB', border: '#C8B8E1', fg: '#58367C' },
        B: { bg: '#EEF4FC', border: '#B1C6E2', fg: '#31547D' },
        C: { bg: '#EAF6F4', border: '#A7CCC7', fg: '#285952' },
        D: { bg: '#FAF2E6', border: '#DCC1A1', fg: '#6D4926' },
        F: { bg: '#FBEFF3', border: '#DFB8C5', fg: '#77394F' },
      },
      chartSeries: ['#2A7B00', '#6741C2', '#006B84', '#A4401D'],
    },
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

function mixHex(fromHex: string, toHex: string, amount: number): string {
  const from = hexToRgb(fromHex);
  const to = hexToRgb(toHex);
  return '#' + from.map((channel, index) =>
    Math.round(channel + (to[index] - channel) * amount).toString(16).padStart(2, '0'),
  ).join('').toUpperCase();
}

export type ContrastSurface = string | readonly string[];

function toSurfaces(surface: ContrastSurface): readonly string[] {
  return typeof surface === 'string' ? [surface] : surface;
}

/** Lowest contrast the candidate achieves against every surface it can land on. */
export function worstContrast(fgHex: string, surface: ContrastSurface): number {
  return toSurfaces(surface).reduce(
    (worst, bgHex) => Math.min(worst, contrastRatio(fgHex, bgHex)),
    Number.POSITIVE_INFINITY,
  );
}

function pickContrastTarget(surface: readonly string[], minRatio: number): string {
  const paletteInk =
    worstContrast('#101015', surface) >= worstContrast('#FAFAFC', surface) ? '#101015' : '#FAFAFC';
  if (worstContrast(paletteInk, surface) >= minRatio) return paletteInk;
  return worstContrast('#000000', surface) >= worstContrast('#FFFFFF', surface) ? '#000000' : '#FFFFFF';
}

/**
 * Calibrates a foreground so it clears `minRatio` against every surface it may be
 * painted on. Studio foreground tokens (accent/secondary text, focus rings) sit on
 * the page canvas *and* on cards, so a single-surface calibration is not enough.
 */
export function ensureReadableForeground(
  fgHex: string,
  surface: ContrastSurface,
  minRatio = 4.5,
): string {
  const surfaces = toSurfaces(surface);
  if (worstContrast(fgHex, surfaces) >= minRatio) return fgHex;

  const target = pickContrastTarget(surfaces, minRatio);
  if (worstContrast(target, surfaces) < minRatio) return target;

  let low = 0;
  let high = 1;
  for (let step = 0; step < 16; step++) {
    const amount = (low + high) / 2;
    if (worstContrast(mixHex(fgHex, target, amount), surfaces) >= minRatio) high = amount;
    else low = amount;
  }
  const calibrated = mixHex(fgHex, target, high);
  return worstContrast(calibrated, surfaces) >= minRatio ? calibrated : target;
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

  const { semantics } = palette;
  const appSurfaces = [palette.bg, palette.surface, palette.surfaceElevated, palette.mat] as const;
  const accentFg = ensureReadableForeground(accent, appSurfaces);
  const tintPercent = palette.isLight ? 12 : 14;
  const tintedSurface = mixHex(palette.surface, accent, tintPercent / 100);
  root.style.setProperty('--mat', palette.mat);
  root.style.setProperty('--paper-accent-fg', ensureReadableForeground(accent, PAPER));
  root.style.setProperty('--paper-secondary-fg', ensureReadableForeground(palette.secondary, PAPER));
  root.style.setProperty('--app-edge', semantics.edge);
  root.style.setProperty('--app-edge-strong', semantics.edgeStrong);
  root.style.setProperty('--app-overlay-bg', semantics.overlayBg);
  root.style.setProperty('--app-shadow-floating', semantics.shadowFloating);
  root.style.setProperty('--app-accent-fg', accentFg);
  root.style.setProperty('--app-secondary-fg', ensureReadableForeground(palette.secondary, appSurfaces));
  root.style.setProperty('--app-accent-tint', `color-mix(in srgb, ${accent} ${tintPercent}%, transparent)`);
  root.style.setProperty('--app-accent-tint-fg', ensureReadableForeground(accentFg, tintedSurface, 4.55));
  root.style.setProperty('--app-accent-ink', ensureReadableForeground(accentInk, accent));

  for (const [group, colors] of [['status', semantics.status], ['tier', semantics.tiers]] as const) {
    for (const [name, pair] of Object.entries(colors)) {
      const prefix = `--app-${group}-${name.toLowerCase()}`;
      root.style.setProperty(`${prefix}-bg`, pair.bg);
      root.style.setProperty(`${prefix}-border`, pair.border);
      root.style.setProperty(`${prefix}-fg`, pair.fg);
    }
  }
  semantics.chartSeries.forEach((color, index) => root.style.setProperty(`--app-chart-${index + 1}`, color));

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', palette.bg);
  }
}
