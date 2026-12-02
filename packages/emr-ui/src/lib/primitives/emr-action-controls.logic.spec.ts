import { describe, expect, it } from 'vitest';
import { EMR_ICON_BUTTON_ACTION_PRESETS, type EmrIconButtonAction } from '@drguptavivek/emr-controller';
import {
  ANGULAR_ICON_BUTTON_ACTION_PRESETS,
  resolveAngularIconButtonActionPreset,
} from './emr-action-controls.logic';

describe('Angular icon button action presets', () => {
  it('stays aligned with the framework-neutral preset contract', () => {
    expect(ANGULAR_ICON_BUTTON_ACTION_PRESETS).toEqual(EMR_ICON_BUTTON_ACTION_PRESETS);
    expect(resolveAngularIconButtonActionPreset('unsupported' as EmrIconButtonAction)).toBeUndefined();
  });
});
