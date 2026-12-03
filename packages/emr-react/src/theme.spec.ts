import { describe, expect, it, vi } from 'vitest';
import { isDarkTheme } from './theme';

vi.mock('react-native', () => import('react-native-web'));
import { emrDarkTokens, emrLightTokens } from './tokens';

describe('isDarkTheme', () => {
  it('reads darkness from the background, not one exact hex', () => {
    expect(isDarkTheme(emrDarkTokens)).toBe(true);
    expect(isDarkTheme(emrLightTokens)).toBe(false);
    expect(isDarkTheme({ ...emrDarkTokens, background: '#050811' })).toBe(true); // custom dark palette
    expect(isDarkTheme({ ...emrLightTokens, background: '#fdfcf8' })).toBe(false);
  });
});
