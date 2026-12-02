import { describe, expect, it } from 'vitest';
import {
  EMR_ICON_BUTTON_ACTION_PRESETS,
  resolveEmrIconButtonActionPreset,
  type EmrIconButtonAction,
} from './l1-action-presets.js';

describe('L1 icon button action presets', () => {
  it('provides accessible labels and canonical icons for every action', () => {
    for (const [action, preset] of Object.entries(EMR_ICON_BUTTON_ACTION_PRESETS)) {
      expect(preset.label).toBeTruthy();
      expect(preset.icon).toBeTruthy();
      expect(resolveEmrIconButtonActionPreset(action as keyof typeof EMR_ICON_BUTTON_ACTION_PRESETS)).toBe(preset);
    }
  });

  it('uses the danger variant only for delete', () => {
    for (const [action, preset] of Object.entries(EMR_ICON_BUTTON_ACTION_PRESETS)) {
      expect(preset.variant).toBe(action === 'delete' ? 'danger' : 'ghost');
    }
    expect(resolveEmrIconButtonActionPreset()).toBeUndefined();
    expect(resolveEmrIconButtonActionPreset('unsupported' as EmrIconButtonAction)).toBeUndefined();
  });
});
