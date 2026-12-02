'use client';

import { createElement } from 'react';
import { Platform, Text, View } from 'react-native';
import { EMR_ICON_PATHS } from './l1-icon-glyphs';

export type EmrIconName =
  | 'calendar'
  | 'clock'
  | 'play'
  | 'pause'
  | 'eye'
  | 'eye-off'
  | 'lock'
  | 'unlock'
  | 'hand'
  | 'cursor'
  | 'message'
  | 'plus'
  | 'minus'
  | 'check'
  | 'close'
  | 'chevron-up'
  | 'chevron-down'
  | 'chevrons-up-down'
  | 'chevron-left'
  | 'chevron-right'
  | 'arrow-left'
  | 'search'
  | 'warning'
  | 'info'
  | 'danger'
  | 'star'
  | 'star-filled'
  | 'trash'
  | 'undo'
  | 'redo'
  | 'zoom-in'
  | 'zoom-out'
  | 'maximize'
  | 'minimize'
  | 'download'
  | 'upload'
  | 'camera'
  | 'scanner'
  | 'paperclip'
  | 'phone'
  | 'mic'
  | 'pen'
  | 'sliders'
  | 'crop'
  | 'rotate-ccw'
  | 'rotate-cw'
  | 'flip-h'
  | 'flip-v'
  | 'copy'
  | 'list'
  | 'refresh'
  | 'more-vertical'
  | 'more-horizontal'
  | 'arrows-out'
  | 'backspace'
  | 'shape-line'
  | 'shape-arrow'
  | 'shape-curve'
  | 'shape-rect'
  | 'shape-ellipse'
  | 'shape-polygon'
  | 'shape-freehand'
  | 'shape-text'
  | 'shape-eraser'
  | 'shape-callout'
  | 'shape-suture'
  | 'shape-hatch'
  | 'shape-lattice';

export type IconName = EmrIconName;

const NATIVE_FALLBACK: Record<EmrIconName, string> = {
  calendar: '⊞',
  clock: '◷',
  play: '▶',
  pause: 'Ⅱ',
  eye: '◉',
  'eye-off': '⊘',
  lock: '▣',
  unlock: '▢',
  hand: '✥',
  cursor: '↖',
  message: '□',
  plus: '+',
  minus: '−',
  check: '✓',
  close: '×',
  'chevron-up': '▴',
  'chevron-down': '▾',
  'chevrons-up-down': '↕',
  'chevron-left': '‹',
  'chevron-right': '›',
  'arrow-left': '←',
  search: '⌕',
  warning: '!',
  info: 'i',
  danger: '×',
  star: '☆',
  'star-filled': '★',
  trash: '×',
  undo: '↶',
  redo: '↷',
  'zoom-in': '+',
  'zoom-out': '−',
  maximize: '⤢',
  minimize: '⤡',
  download: '↓',
  upload: '↑',
  camera: '◎',
  scanner: '⌖',
  paperclip: '◈',
  phone: '☏',
  mic: '●',
  pen: '✎',
  sliders: '≡',
  crop: '◰',
  'rotate-ccw': '↺',
  'rotate-cw': '↻',
  'flip-h': '⇄',
  'flip-v': '⇅',
  copy: '❐',
  list: '≡',
  refresh: '↻',
  'more-vertical': '⋮',
  'more-horizontal': '⋯',
  'arrows-out': '✥',
  backspace: '⌫',
  'shape-line': '╱',
  'shape-arrow': '↗',
  'shape-curve': '∿',
  'shape-rect': '▭',
  'shape-ellipse': '◯',
  'shape-polygon': '⬠',
  'shape-freehand': '✎',
  'shape-text': 'T',
  'shape-eraser': '⌫',
  'shape-callout': '◩',
  'shape-suture': '╪',
  'shape-hatch': '▤',
  'shape-lattice': '⌗',
};

export function isEmrIconName(value: string): value is EmrIconName {
  return Object.prototype.hasOwnProperty.call(EMR_ICON_PATHS, value);
}

/**
 * Lightweight monochrome SVG icon primitive (Lucide 24x24 geometry, 1.75px stroke).
 * Never uses multi-colour OS emojis.
 */
export function SvgIcon({
  name,
  size = 16,
  color = 'currentColor',
  strokeWidth = 1.75,
  filled = false,
}: {
  name: EmrIconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  filled?: boolean;
}) {
  const paths = EMR_ICON_PATHS[name];
  const isFilled = filled || name === 'star-filled';
  if (Platform.OS === 'web') {
    return createElement(
      'svg' as unknown as React.ComponentType<Record<string, unknown>>,
      {
        xmlns: 'http://www.w3.org/2000/svg',
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: isFilled ? color : 'none',
        stroke: color,
        strokeWidth,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
        style: { display: 'block', flexShrink: 0 },
      },
      ...paths.map((d, i) =>
        createElement('path' as unknown as React.ComponentType<Record<string, unknown>>, { key: i, d }),
      ),
    );
  }
  const fallback = isFilled && name === 'star' ? NATIVE_FALLBACK['star-filled'] : NATIVE_FALLBACK[name];
  return (
    <View aria-hidden style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Text allowFontScaling={false} style={{ color, fontSize: size * 0.85, lineHeight: size }}>{fallback}</Text>
    </View>
  );
}
