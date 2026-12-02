'use client';

import { useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { SvgIcon, useEmrTheme, type EmrColorScheme, type EmrTokens } from '../../src';
import {
  DEFAULT_CUSTOM_THEME,
  DENSITY_OPTIONS,
  FONT_STACKS,
  GALLERY_THEME_STORAGE_KEY,
  PALETTE_PRESETS,
  RADIUS_OPTIONS,
  buildGalleryCssVariables,
  buildGalleryThemeOverrides,
  parseStoredGalleryTheme,
  sanitizeCustomTheme,
  type CustomThemeState,
  type DensityId,
  type FontScaleId,
  type FontStackId,
  type GalleryThemeState,
  type PalettePresetId,
  type RadiusId,
} from './theme-studio.logic';

export type { CustomThemeState, FontScaleId, FontStackId, PalettePresetId, RadiusId, DensityId } from './theme-studio.logic';
export { RADIUS_OPTIONS } from './theme-studio.logic';


export interface GalleryThemeResult extends GalleryThemeState {
  setScheme: Dispatch<SetStateAction<EmrColorScheme>>;
  setCustomTheme: Dispatch<SetStateAction<CustomThemeState>>;
  overrides: Partial<EmrTokens>;
  cssVariables: Readonly<Record<string, string>>;
}

export function useGalleryTheme(): GalleryThemeResult {
  const [scheme, setScheme] = useState<EmrColorScheme>('light');
  const [customTheme, setCustomThemeState] = useState<CustomThemeState>(DEFAULT_CUSTOM_THEME);
  const [hydrated, setHydrated] = useState(false);
  const setCustomTheme = useCallback<Dispatch<SetStateAction<CustomThemeState>>>((next) => {
    setCustomThemeState((current) => sanitizeCustomTheme(typeof next === 'function' ? next(current) : next));
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let stored: GalleryThemeState;
    try { stored = parseStoredGalleryTheme(window.localStorage.getItem(GALLERY_THEME_STORAGE_KEY)); }
    catch { stored = { scheme: 'light', customTheme: DEFAULT_CUSTOM_THEME }; }
    setScheme(stored.scheme);
    setCustomThemeState(stored.customTheme);
    setHydrated(true);
    const onStorage = (event: StorageEvent) => {
      if (event.key !== GALLERY_THEME_STORAGE_KEY) return;
      const next = parseStoredGalleryTheme(event.newValue);
      setScheme(next.scheme);
      setCustomThemeState(next.customTheme);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    if (!hydrated || typeof window === 'undefined') return;
    try { window.localStorage.setItem(GALLERY_THEME_STORAGE_KEY, JSON.stringify({ scheme, customTheme })); } catch { /* storage may be unavailable */ }
  }, [scheme, customTheme, hydrated]);

  const overrides = useMemo(() => buildGalleryThemeOverrides(scheme, customTheme), [scheme, customTheme]);
  const cssVariables = useMemo(() => buildGalleryCssVariables(scheme, customTheme), [scheme, customTheme]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const previous = new Map<string, string>();
    const previousClass = root.classList.contains('emr-theme-dark') ? 'emr-theme-dark' : root.classList.contains('emr-theme-light') ? 'emr-theme-light' : '';
    root.classList.remove('emr-theme-dark', 'emr-theme-light');
    root.classList.add(scheme === 'dark' ? 'emr-theme-dark' : 'emr-theme-light');
    for (const [key, value] of Object.entries(cssVariables)) {
      previous.set(key, root.style.getPropertyValue(key));
      root.style.setProperty(key, value);
    }
    return () => {
      for (const [key, value] of previous) value ? root.style.setProperty(key, value) : root.style.removeProperty(key);
      root.classList.remove('emr-theme-dark', 'emr-theme-light');
      if (previousClass) root.classList.add(previousClass);
    };
  }, [scheme, cssVariables]);

  return { scheme, setScheme, customTheme, setCustomTheme, overrides, cssVariables };
}

export function GalleryThemeStudio({ customTheme, onCustomTheme }: { customTheme: CustomThemeState; onCustomTheme: Dispatch<SetStateAction<CustomThemeState>> }) {
  const t = useEmrTheme();
  const radiusPx = RADIUS_OPTIONS[sanitizeCustomTheme(customTheme).radius].px;
  const update = (patch: Partial<CustomThemeState>) => onCustomTheme((current) => sanitizeCustomTheme({ ...current, ...patch }));
  const pill = (key: string, label: string, active: boolean, onPress: () => void, mono = false) => (
    <Pressable key={key} role="button" aria-pressed={active} onPress={onPress} style={{ minHeight: 36, paddingHorizontal: 10, justifyContent: 'center', borderRadius: radiusPx, borderWidth: 1, borderColor: active ? t.primary : t.border, backgroundColor: active ? t.primarySoft : t.surface }}>
      <Text style={{ color: active ? t.primaryContrast : t.text, fontSize: t.textXs, fontWeight: '600', fontFamily: mono ? t.fontMono : t.fontFamily }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ width: '100%', padding: 14, borderRadius: Math.max(0, radiusPx + 2), borderWidth: 1, borderColor: t.primaryBorder, backgroundColor: t.surfaceSoft, gap: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><SvgIcon name="sliders" size={16} color={t.primaryContrast} /><Text style={{ color: t.text, fontSize: t.textMd, fontWeight: '700', fontFamily: t.fontFamily }}>Theme & Typography Studio · Developer Workbench</Text></View>
        <Pressable role="button" onPress={() => onCustomTheme(DEFAULT_CUSTOM_THEME)} style={{ minHeight: 32, paddingHorizontal: 10, justifyContent: 'center', borderRadius: radiusPx, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface }}><Text style={{ color: t.textMuted, fontSize: t.textXs, fontWeight: '600', fontFamily: t.fontFamily }}>Reset Defaults</Text></Pressable>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
        <View style={{ gap: 6, flexGrow: 1, flexBasis: 280, minWidth: 0 }}>
          <Text style={{ color: t.textMuted, fontSize: t.textXs, fontWeight: '700', fontFamily: t.fontFamily }}>BRAND PALETTE & DARK-ROOM PRESET</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {(Object.keys(PALETTE_PRESETS) as PalettePresetId[]).map((id) => {
              const preset = PALETTE_PRESETS[id]; const active = customTheme.palette === id && !customTheme.customBrandHex;
              return <Pressable key={id} role="button" aria-pressed={active} onPress={() => update({ palette: id, customBrandHex: '' })} style={{ minHeight: 34, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radiusPx, borderWidth: 1, borderColor: active ? t.primary : t.border, backgroundColor: active ? t.primarySoft : t.surface }}><View style={{ width: 10, height: 10, borderRadius: 999, backgroundColor: preset.swatch, borderWidth: 1, borderColor: t.border }} /><Text style={{ color: active ? t.primaryContrast : t.text, fontSize: t.textXs, fontWeight: '600', fontFamily: t.fontFamily }}>{preset.label}</Text></Pressable>;
            })}
            <TextInput value={customTheme.customBrandHex} onChangeText={(customBrandHex) => update({ customBrandHex })} placeholder="#Hex Brand" placeholderTextColor={t.textMuted} aria-label="Custom Brand Hex Color" style={{ width: 112, minHeight: 36, paddingHorizontal: 8, borderRadius: radiusPx, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface, color: t.text, fontSize: t.textXs, fontFamily: t.fontMono }} />
          </View>
        </View>
        <View style={{ gap: 6, flexGrow: 1, flexBasis: 280, minWidth: 0 }}>
          <Text style={{ color: t.textMuted, fontSize: t.textXs, fontWeight: '700', fontFamily: t.fontFamily }}>CLINICAL FONT FAMILY</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{(Object.keys(FONT_STACKS) as FontStackId[]).map((id) => pill(id, FONT_STACKS[id].label, customTheme.fontStack === id, () => update({ fontStack: id })))}</View>
        </View>
        <View style={{ gap: 6, flexGrow: 1, flexBasis: 280, minWidth: 0 }}>
          <Text style={{ color: t.textMuted, fontSize: t.textXs, fontWeight: '700', fontFamily: t.fontFamily }}>CORNER SHAPE · CONTROL DENSITY · FONT SCALE</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{(Object.keys(RADIUS_OPTIONS) as RadiusId[]).map((id) => pill(id, RADIUS_OPTIONS[id].label, customTheme.radius === id, () => update({ radius: id })))}</View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{(Object.keys(DENSITY_OPTIONS) as DensityId[]).map((id) => pill(id, DENSITY_OPTIONS[id].label, customTheme.density === id, () => update({ density: id })))}{(['0.9', '1', '1.1', '1.2'] as FontScaleId[]).map((id) => pill(id, `${Math.round(Number(id) * 100)}%`, customTheme.fontScale === id, () => update({ fontScale: id }), true))}</View>
        </View>
      </View>
    </View>
  );
}
