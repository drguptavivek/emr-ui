'use client';

import { useContext } from 'react';
import { Pressable } from 'react-native';
import { resolveEmrTooltipNativeAccessibility } from './l1-tooltip.logic';
import type { ButtonSurfaceProps } from './l1-button-surface.types';
import { EmrTooltipContext } from './l1-tooltip-context';

export function ButtonSurface({ children, style, ...props }: ButtonSurfaceProps) {
  const tooltip = useContext(EmrTooltipContext);
  const nativeA11y = tooltip
    ? resolveEmrTooltipNativeAccessibility({
        content: tooltip.content,
        disabled: tooltip.disabled,
        existingLabel: props.ariaLabel,
      })
    : null;

  return (
    <Pressable
      accessibilityRole={props.pressed === undefined ? 'button' : 'togglebutton'}
      nativeID={props.controlId}
      accessibilityLabel={nativeA11y?.accessibilityLabel ?? props.ariaLabel}
      accessibilityHint={nativeA11y?.accessibilityHint}
      accessibilityState={{ checked: props.pressed }}
      aria-expanded={props.expanded}
      aria-busy={props.busy}
      aria-disabled={props.disabled || undefined}
      disabled={props.disabled}
      onPress={props.onPress}
      onLongPress={tooltip && !tooltip.disabled ? tooltip.onLongPress : undefined}
      onFocus={props.onFocus}
      onBlur={props.onBlur}
      style={style}
    >
      {children}
    </Pressable>
  );
}
