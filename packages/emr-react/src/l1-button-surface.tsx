'use client';

import { Pressable } from 'react-native';
import type { ButtonSurfaceProps } from './l1-button-surface.types';

export function ButtonSurface({ children, style, ...props }: ButtonSurfaceProps) {
  return (
    <Pressable
      accessibilityRole={props.pressed === undefined ? 'button' : 'togglebutton'}
      nativeID={props.controlId}
      accessibilityLabel={props.ariaLabel}
      accessibilityState={{ checked: props.pressed }}
      aria-expanded={props.expanded}
      aria-busy={props.busy}
      aria-disabled={props.disabled || undefined}
      disabled={props.disabled}
      onPress={props.onPress}
      onFocus={props.onFocus}
      onBlur={props.onBlur}
      style={style}
    >
      {children}
    </Pressable>
  );
}
