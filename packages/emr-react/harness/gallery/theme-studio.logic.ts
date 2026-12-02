import type { EmrColorScheme, EmrTokens } from '../../src/theme';
import { emrDarkTokens, emrLightTokens } from '../../src/tokens';

export type PalettePresetId = 'clinical-slate' | 'surgical-teal' | 'royal-blue' | 'forest-emerald' | 'ophthal-dark-room';
export type FontStackId = 'inter' | 'ibm-plex' | 'atkinson' | 'system';
export type DensityId = 'compact' | 'standard' | 'touch';
export type RadiusId = 'sharp' | 'crisp' | 'standard' | 'soft';
export type FontScaleId = '0.9' | '1' | '1.1' | '1.2';

export interface CustomThemeState {
  palette: PalettePresetId;
  fontStack: FontStackId;
  density: DensityId;
  radius: RadiusId;
  fontScale: FontScaleId;
  customBrandHex: string;
}

export interface GalleryThemeState {
  scheme: EmrColorScheme;
  customTheme: CustomThemeState;
}

export const GALLERY_THEME_STORAGE_KEY = 'emr-gallery-theme:v1';
export const DEFAULT_CUSTOM_THEME: CustomThemeState = {
  palette: 'clinical-slate', fontStack: 'inter', density: 'standard', radius: 'standard', fontScale: '1', customBrandHex: '',
};

export const PALETTE_PRESETS: Record<PalettePresetId, { label: string; swatch: string; light: Partial<EmrTokens>; dark: Partial<EmrTokens> }> = {
  'clinical-slate': {
    label: 'Clinical Slate', swatch: '#475f70',
    light: { primary: '#475f70', primaryHover: '#d4e0e6', primaryContrast: '#344b5a', primarySoft: '#e3ebef', primaryBorder: '#b2c4ce', focus: '#5f7f92' },
    dark: { primary: '#c5d5df', primaryHover: '#435966', primaryContrast: '#e8eff3', primarySoft: '#334755', primaryBorder: '#708998', focus: '#8fb0c2' },
  },
  'surgical-teal': {
    label: 'Surgical Teal', swatch: '#0f766e',
    light: { primary: '#0f766e', primaryHover: '#ccfbf1', primaryContrast: '#115e59', primarySoft: '#e6fffa', primaryBorder: '#5eead4', focus: '#0d9488' },
    dark: { primary: '#5eead4', primaryHover: '#115e59', primaryContrast: '#ccfbf1', primarySoft: '#134e4a', primaryBorder: '#2dd4bf', focus: '#2dd4bf' },
  },
  'royal-blue': {
    label: 'Hospital Blue', swatch: '#1d4ed8',
    light: { primary: '#1d4ed8', primaryHover: '#dbeafe', primaryContrast: '#1e3a8a', primarySoft: '#eff6ff', primaryBorder: '#93c5fd', focus: '#2563eb' },
    dark: { primary: '#93c5fd', primaryHover: '#1e3a8a', primaryContrast: '#dbeafe', primarySoft: '#172554', primaryBorder: '#60a5fa', focus: '#60a5fa' },
  },
  'forest-emerald': {
    label: 'Clinical Emerald', swatch: '#15803d',
    light: { primary: '#15803d', primaryHover: '#dcfce7', primaryContrast: '#14532d', primarySoft: '#f0fdf4', primaryBorder: '#86efac', focus: '#16a34a' },
    dark: { primary: '#86efac', primaryHover: '#14532d', primaryContrast: '#dcfce7', primarySoft: '#052e16', primaryBorder: '#4ade80', focus: '#4ade80' },
  },
  'ophthal-dark-room': {
    label: 'Ophthal Dark-Room', swatch: '#0b1120',
    light: { primary: '#7dd3fc', primaryHover: '#1e293b', primaryContrast: '#e0f2fe', primarySoft: '#0f172a', primaryBorder: '#38bdf8', focus: '#38bdf8', background: '#050811', surface: '#0b1120', surfaceSoft: '#111827', surfaceRaised: '#1e293b', border: '#334155', text: '#e2e8f0', textMuted: '#94a3b8' },
    dark: { primary: '#7dd3fc', primaryHover: '#1e293b', primaryContrast: '#e0f2fe', primarySoft: '#0f172a', primaryBorder: '#38bdf8', focus: '#38bdf8', background: '#050811', surface: '#0b1120', surfaceSoft: '#111827', surfaceRaised: '#1e293b', border: '#334155', text: '#e2e8f0', textMuted: '#94a3b8' },
  },
};

export const FONT_STACKS: Record<FontStackId, { label: string; sans: string; mono: string; features: string }> = {
  inter: { label: 'Inter Clinical (I/l + Tabular)', sans: "'Inter Variable', Inter, ui-sans-serif, system-ui, -apple-system, sans-serif", mono: "'JetBrains Mono', 'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", features: '"cv05" 1, "cv08" 1, "ss03" 1' },
  'ibm-plex': { label: 'IBM Plex Sans + Mono', sans: "'IBM Plex Sans', 'Inter Variable', Inter, ui-sans-serif, system-ui, sans-serif", mono: "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", features: '"ss01" 1' },
  atkinson: { label: 'Atkinson Hyperlegible', sans: "'Atkinson Hyperlegible', 'Inter Variable', Inter, ui-sans-serif, system-ui, sans-serif", mono: "'JetBrains Mono', 'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace", features: 'normal' },
  system: { label: 'System UI Native', sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif", mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', features: 'normal' },
};

export const DENSITY_OPTIONS: Record<DensityId, { label: string; controlHeight: number; compactHeight: number }> = {
  compact: { label: 'Compact (36px)', controlHeight: 36, compactHeight: 28 },
  standard: { label: 'Standard (44px)', controlHeight: 44, compactHeight: 32 },
  touch: { label: 'Touch (48px)', controlHeight: 48, compactHeight: 36 },
};

export const RADIUS_OPTIONS: Record<RadiusId, { label: string; px: number }> = {
  sharp: { label: 'Sharp (0px)', px: 0 }, crisp: { label: 'Crisp (6px)', px: 6 },
  standard: { label: 'Standard (8px)', px: 8 }, soft: { label: 'Soft (12px)', px: 12 },
};

const isOneOf = <T extends string>(value: unknown, values: readonly T[]): value is T =>
  typeof value === 'string' && values.includes(value as T);

export function sanitizeCustomTheme(value: unknown): CustomThemeState {
  const input = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  return {
    palette: isOneOf(input['palette'], Object.keys(PALETTE_PRESETS) as PalettePresetId[]) ? input['palette'] : DEFAULT_CUSTOM_THEME.palette,
    fontStack: isOneOf(input['fontStack'], Object.keys(FONT_STACKS) as FontStackId[]) ? input['fontStack'] : DEFAULT_CUSTOM_THEME.fontStack,
    density: isOneOf(input['density'], Object.keys(DENSITY_OPTIONS) as DensityId[]) ? input['density'] : DEFAULT_CUSTOM_THEME.density,
    radius: isOneOf(input['radius'], Object.keys(RADIUS_OPTIONS) as RadiusId[]) ? input['radius'] : DEFAULT_CUSTOM_THEME.radius,
    fontScale: isOneOf(input['fontScale'], ['0.9', '1', '1.1', '1.2']) ? input['fontScale'] : DEFAULT_CUSTOM_THEME.fontScale,
    customBrandHex: typeof input['customBrandHex'] === 'string' ? input['customBrandHex'].slice(0, 32) : '',
  };
}

export function parseStoredGalleryTheme(raw: string | null): GalleryThemeState {
  if (!raw) return { scheme: 'light', customTheme: DEFAULT_CUSTOM_THEME };
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    return {
      scheme: value['scheme'] === 'dark' ? 'dark' : 'light',
      customTheme: sanitizeCustomTheme(value['customTheme']),
    };
  } catch {
    return { scheme: 'light', customTheme: DEFAULT_CUSTOM_THEME };
  }
}

export function buildGalleryThemeOverrides(scheme: EmrColorScheme, customTheme: CustomThemeState): Partial<EmrTokens> {
  const safeTheme = sanitizeCustomTheme(customTheme);
  const palette = PALETTE_PRESETS[safeTheme.palette][scheme];
  const font = FONT_STACKS[safeTheme.fontStack];
  const density = DENSITY_OPTIONS[safeTheme.density];
  const scale = Number(safeTheme.fontScale);
  const hex = /^#[0-9a-fA-F]{6}$/.test(safeTheme.customBrandHex.trim()) ? safeTheme.customBrandHex.trim() : undefined;
  return {
    ...palette,
    ...(hex ? { primary: hex, primaryContrast: hex, focus: hex } : {}),
    fontFamily: font.sans, fontMono: font.mono,
    controlHeight: density.controlHeight, compactHeight: density.compactHeight,
    text2xs: Math.round(11 * scale), textXs: Math.round(12 * scale), textSm: Math.round(13 * scale),
    textMd: Math.round(14 * scale), textLg: Math.round(16 * scale), textXl: Math.round(20 * scale), text2xl: Math.round(24 * scale),
    radius: RADIUS_OPTIONS[safeTheme.radius].px,
    radiusSm: Math.max(0, Math.round(RADIUS_OPTIONS[safeTheme.radius].px * 0.65)),
    radiusLg: Math.round(RADIUS_OPTIONS[safeTheme.radius].px * 1.4),
  };
}

const CSS_NAMES: Record<keyof EmrTokens, string> = {
  primary: '--emr-primary', primaryHover: '--emr-primary-hover', primaryContrast: '--emr-primary-contrast', primarySoft: '--emr-primary-soft', primaryBorder: '--emr-primary-border',
  background: '--emr-background', surface: '--emr-surface', surfaceRaised: '--emr-surface-raised', surfaceAccent: '--emr-surface-accent', surfaceBlue: '--emr-surface-blue', surfaceSoft: '--emr-surface-soft', surfaceSlate: '--emr-surface-slate',
  border: '--emr-border', text: '--emr-text', textMuted: '--emr-text-muted', focus: '--emr-focus', info: '--emr-info', infoSoft: '--emr-info-soft', success: '--emr-success', successSoft: '--emr-success-soft', warning: '--emr-warning', warningSoft: '--emr-warning-soft', danger: '--emr-danger', dangerSoft: '--emr-danger-soft', dangerHover: '--emr-danger-hover', dangerHoverText: '--emr-danger-hover-text', neutralSoft: '--emr-neutral-soft', shadow: '--emr-shadow',
  controlHeight: '--emr-control-height', compactHeight: '--emr-compact-height', pairedControlWidth: '--emr-paired-control-width', fontFamily: '--emr-font-family', fontMono: '--emr-font-mono',
  radius: '--emr-radius', radiusSm: '--emr-radius-sm', radiusLg: '--emr-radius-lg',
  text2xs: '--emr-text-2xs', textXs: '--emr-text-xs', textSm: '--emr-text-sm', textMd: '--emr-text-md', textLg: '--emr-text-lg', textXl: '--emr-text-xl', text2xl: '--emr-text-2xl', leadingTight: '--emr-leading-tight', leadingNormal: '--emr-leading-normal', weightRegular: '--emr-weight-regular', weightMedium: '--emr-weight-medium', weightBold: '--emr-weight-bold',
};

const PIXEL_TOKENS = new Set<keyof EmrTokens>(['controlHeight', 'compactHeight', 'pairedControlWidth', 'radius', 'radiusSm', 'radiusLg', 'text2xs', 'textXs', 'textSm', 'textMd', 'textLg', 'textXl', 'text2xl']);

export function buildGalleryCssVariables(scheme: EmrColorScheme, customTheme: CustomThemeState): Readonly<Record<string, string>> {
  const base = scheme === 'dark' ? emrDarkTokens : emrLightTokens;
  const tokens = { ...base, ...buildGalleryThemeOverrides(scheme, customTheme) } as EmrTokens;
  const cssVariables: Record<string, string> = {};
  for (const key of Object.keys(CSS_NAMES) as (keyof EmrTokens)[]) {
    const value = tokens[key];
    cssVariables[CSS_NAMES[key]] = PIXEL_TOKENS.has(key) ? `${value}px` : String(value);
  }
  cssVariables['--emr-font-features'] = FONT_STACKS[sanitizeCustomTheme(customTheme).fontStack].features;
  return cssVariables;
}
