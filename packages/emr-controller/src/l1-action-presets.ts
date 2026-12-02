export type EmrIconButtonAction =
  | 'edit'
  | 'add'
  | 'view'
  | 'delete'
  | 'copy'
  | 'move-up'
  | 'move-down'
  | 'hide'
  | 'unhide'
  | 'play'
  | 'pause';

export interface EmrIconButtonActionPreset {
  readonly icon: string;
  readonly label: string;
  readonly variant: 'ghost' | 'danger';
}

export const EMR_ICON_BUTTON_ACTION_PRESETS: Readonly<Record<EmrIconButtonAction, EmrIconButtonActionPreset>> = {
  edit: { icon: 'pen', label: 'Edit', variant: 'ghost' },
  add: { icon: 'plus', label: 'Add', variant: 'ghost' },
  view: { icon: 'eye', label: 'View', variant: 'ghost' },
  delete: { icon: 'trash', label: 'Delete', variant: 'danger' },
  copy: { icon: 'copy', label: 'Copy', variant: 'ghost' },
  'move-up': { icon: 'chevron-up', label: 'Move up', variant: 'ghost' },
  'move-down': { icon: 'chevron-down', label: 'Move down', variant: 'ghost' },
  hide: { icon: 'eye-off', label: 'Hide', variant: 'ghost' },
  unhide: { icon: 'eye', label: 'Unhide', variant: 'ghost' },
  play: { icon: 'play', label: 'Play', variant: 'ghost' },
  pause: { icon: 'pause', label: 'Pause', variant: 'ghost' },
};

export function resolveEmrIconButtonActionPreset(
  action?: EmrIconButtonAction,
): EmrIconButtonActionPreset | undefined {
  return action && Object.hasOwn(EMR_ICON_BUTTON_ACTION_PRESETS, action)
    ? EMR_ICON_BUTTON_ACTION_PRESETS[action]
    : undefined;
}
