'use client';

import { useState, type CSSProperties } from 'react';
import { StyleSheet } from 'react-native';
import type { ButtonSurfaceProps } from './l1-button-surface.types';

export function ButtonSurface({
  controlId,
  ariaLabel,
  expanded,
  pressed,
  busy,
  disabled,
  type,
  onPress,
  onFocus,
  onBlur,
  style,
  children,
}: ButtonSurfaceProps) {
  const [active, setActive] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const interaction = { pressed: active, hovered, focused };
  const { paddingHorizontal, paddingVertical, ...viewStyle } = StyleSheet.flatten(style(interaction)) ?? {};
  const buttonStyle: CSSProperties = {
    position: 'relative',
    display: 'flex',
    boxSizing: 'border-box',
    appearance: 'none',
    margin: 0,
    padding: 0,
    paddingInline: paddingHorizontal as CSSProperties['paddingInline'],
    paddingBlock: paddingVertical as CSSProperties['paddingBlock'],
    borderStyle: 'solid',
    cursor: disabled ? 'not-allowed' : 'pointer',
    touchAction: 'manipulation',
    ...viewStyle as CSSProperties,
  };
  return (
    <button
      id={controlId}
      type={type}
      aria-label={ariaLabel}
      aria-pressed={pressed}
      aria-expanded={expanded}
      aria-busy={busy}
      disabled={disabled}
      onClick={onPress}
      onFocus={() => {
        setFocused(true);
        onFocus?.();
      }}
      onBlur={() => {
        setFocused(false);
        setActive(false);
        onBlur?.();
      }}
      onPointerEnter={event => setHovered(event.pointerType !== 'touch')}
      onPointerLeave={() => {
        setHovered(false);
        setActive(false);
      }}
      onPointerDown={event => setActive(event.button === 0)}
      onPointerUp={() => setActive(false)}
      onPointerCancel={() => setActive(false)}
      onKeyDown={event => {
        if (event.key === ' ' || event.key === 'Enter') setActive(true);
      }}
      onKeyUp={() => setActive(false)}
      style={buttonStyle}
    >
      {children(interaction)}
    </button>
  );
}
