import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CUSTOM_THEME,
  buildGalleryCssVariables,
  buildGalleryThemeOverrides,
  parseStoredGalleryTheme,
  sanitizeCustomTheme,
} from './theme-studio.logic';

describe('gallery theme studio settings', () => {
  it('validates persisted settings and falls back field by field', () => {
    const parsed = parseStoredGalleryTheme(JSON.stringify({
      scheme: 'dark',
      customTheme: { palette: 'made-up', fontStack: 'system', density: 'touch', radius: 'soft', fontScale: '9', customBrandHex: 'javascript:alert(1)' },
    }));
    expect(parsed.scheme).toBe('dark');
    expect(parsed.customTheme).toEqual({ ...DEFAULT_CUSTOM_THEME, fontStack: 'system', density: 'touch', radius: 'soft', customBrandHex: 'javascript:alert(1)' });
    expect(parseStoredGalleryTheme('{')).toEqual({ scheme: 'light', customTheme: DEFAULT_CUSTOM_THEME });
  });

  it('returns complete serialized token variables with validated values and dimensional units', () => {
    const customTheme = sanitizeCustomTheme({ ...DEFAULT_CUSTOM_THEME, radius: 'sharp', density: 'touch', fontScale: '1.2', customBrandHex: 'url(https://bad.test)' });
    const variables = buildGalleryCssVariables('dark', customTheme);
    expect(variables['--emr-background']).toBe('#020617');
    expect(variables['--emr-primary']).toBe('#c5d5df');
    expect(variables['--emr-control-height']).toBe('48px');
    expect(variables['--emr-text-md']).toBe('17px');
    expect(variables['--emr-radius']).toBe('0px');
    expect(variables['--emr-radius-sm']).toBe('0px');
    expect(variables['--emr-radius-lg']).toBe('0px');
    expect(variables['--emr-font-features']).toBe('"cv05" 1, "cv08" 1, "ss03" 1');
    expect(Object.keys(variables)).toHaveLength(49);
    expect(buildGalleryThemeOverrides('light', customTheme).primary).toBe('#475f70');
  });
});
