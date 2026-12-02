/**
 * Framework-neutral mechanical state, ARIA wiring helpers, viewport-edge placement,
 * and native accessibility resolution for `emr-tooltip` (`EmrTooltip`).
 *
 * The host or controller owns tooltip content; renderers use these helpers to wire
 * the accessibility relationship onto the actual focused/focusable control and keep
 * hover, focus, Escape dismissal, touch long-press, and viewport edges consistent.
 */

export type EmrTooltipPlacement = 'top' | 'bottom';

export const EMR_TOOLTIP_TOUCH_LONG_PRESS_MS = 500;

export const EMR_TOOLTIP_DEFAULT_GAP_PX = 6;

export const EMR_TOOLTIP_VIEWPORT_PADDING_PX = 8;

export const EMR_TOOLTIP_FALLBACK_WIDTH_PX = 220;

export const EMR_TOOLTIP_FALLBACK_HEIGHT_PX = 40;

export const EMR_TOOLTIP_FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  '[role="button"]:not([aria-disabled="true"])',
  '[role="link"]',
  '[role="checkbox"]:not([aria-disabled="true"])',
  '[role="switch"]:not([aria-disabled="true"])',
  '[role="radio"]:not([aria-disabled="true"])',
  '[role="combobox"]:not([aria-disabled="true"])',
  '[role="tab"]:not([aria-disabled="true"])',
].join(', ');

export interface EmrTooltipState {
  readonly hovered: boolean;
  readonly focused: boolean;
  readonly touchOpen: boolean;
  readonly dismissed: boolean;
}

export type EmrTooltipEvent =
  | { readonly type: 'pointerEnter' }
  | { readonly type: 'pointerLeave' }
  | { readonly type: 'focusIn' }
  | { readonly type: 'focusOut' }
  | { readonly type: 'touchToggle' }
  | { readonly type: 'escape' }
  | { readonly type: 'outsidePress' }
  | { readonly type: 'disabled' };

export interface EmrTooltipRect {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly width: number;
  readonly height: number;
}

export interface EmrTooltipPlacementInput {
  readonly triggerRect: EmrTooltipRect;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly bubbleWidth?: number;
  readonly bubbleHeight?: number;
  readonly gap?: number;
  readonly viewportPadding?: number;
}

export interface EmrTooltipPlacementResult {
  readonly placement: EmrTooltipPlacement;
  /** Horizontal offset (px) relative to trigger's left edge so the bubble stays within viewport. */
  readonly offsetX: number;
}

export interface EmrTooltipNativeAccessibilityInput {
  readonly content: string | null | undefined;
  readonly disabled?: boolean;
  readonly existingLabel?: string | null;
  readonly existingHint?: string | null;
  /** When true and the trigger has no existing label, expose the tooltip text as `accessibilityLabel`. */
  readonly fallbackToLabel?: boolean;
}

export interface EmrTooltipNativeAccessibility {
  readonly accessibilityHint?: string;
  readonly accessibilityLabel?: string;
}

export function createInitialEmrTooltipState(): EmrTooltipState {
  return {
    hovered: false,
    focused: false,
    touchOpen: false,
    dismissed: false,
  };
}

export function normalizeEmrTooltipContent(content: string | null | undefined): string {
  return (content ?? '').trim();
}

export function resolveEmrTooltipDescriptionText(
  content: string | null | undefined,
  disabled = false,
): string | null {
  if (disabled) return null;
  const normalized = normalizeEmrTooltipContent(content);
  return normalized.length > 0 ? normalized : null;
}

export function reduceEmrTooltipState(
  state: EmrTooltipState,
  event: EmrTooltipEvent,
): EmrTooltipState {
  switch (event.type) {
    case 'pointerEnter':
      return { ...state, hovered: true, dismissed: false };
    case 'pointerLeave':
      return {
        ...state,
        hovered: false,
        dismissed: state.focused ? state.dismissed : false,
      };
    case 'focusIn':
      return { ...state, focused: true, dismissed: false };
    case 'focusOut':
      return {
        ...state,
        focused: false,
        touchOpen: false,
        dismissed: false,
      };
    case 'touchToggle':
      return {
        ...state,
        touchOpen: !state.touchOpen,
        dismissed: false,
      };
    case 'escape':
      return {
        ...state,
        touchOpen: false,
        dismissed: true,
      };
    case 'outsidePress':
      return createInitialEmrTooltipState();
    case 'disabled':
      return createInitialEmrTooltipState();
  }
}

export function isEmrTooltipOpen(
  state: EmrTooltipState,
  content: string | null | undefined,
  disabled = false,
): boolean {
  if (!resolveEmrTooltipDescriptionText(content, disabled)) return false;
  if (state.dismissed) return false;
  return state.hovered || state.focused || state.touchOpen;
}

/**
 * Merges a tooltip description id into an element's `aria-describedby` token list
 * without disturbing existing author tokens.
 */
export function mergeEmrAriaDescribedBy(
  existing: string | null | undefined,
  tooltipId: string | null | undefined,
): string | null {
  const id = (tooltipId ?? '').trim();
  const tokens = (existing ?? '')
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean);
  if (id && !tokens.includes(id)) {
    tokens.push(id);
  }
  return tokens.length > 0 ? tokens.join(' ') : null;
}

/**
 * Removes only the tooltip description id from an element's `aria-describedby` token list,
 * leaving any author-provided ids intact.
 */
export function removeEmrAriaDescribedBy(
  existing: string | null | undefined,
  tooltipId: string | null | undefined,
): string | null {
  const id = (tooltipId ?? '').trim();
  const tokens = (existing ?? '')
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => Boolean(token) && token !== id);
  return tokens.length > 0 ? tokens.join(' ') : null;
}

/**
 * Computes vertical placement (`top` vs `bottom`) and horizontal offset (`offsetX`)
 * so the tooltip bubble flips below near the top viewport edge and clamps inside
 * narrow viewports (e.g. 390px mobile) consistently across all browser renderers.
 */
export function computeEmrTooltipPlacement(
  input: EmrTooltipPlacementInput,
): EmrTooltipPlacementResult {
  const gap = input.gap ?? EMR_TOOLTIP_DEFAULT_GAP_PX;
  const padding = input.viewportPadding ?? EMR_TOOLTIP_VIEWPORT_PADDING_PX;
  const bubbleWidth =
    input.bubbleWidth && input.bubbleWidth > 0
      ? input.bubbleWidth
      : EMR_TOOLTIP_FALLBACK_WIDTH_PX;
  const bubbleHeight =
    input.bubbleHeight && input.bubbleHeight > 0
      ? input.bubbleHeight
      : EMR_TOOLTIP_FALLBACK_HEIGHT_PX;

  const spaceAbove = input.triggerRect.top - padding;
  const spaceBelow = input.viewportHeight - input.triggerRect.bottom - padding;
  const needed = bubbleHeight + gap;

  const placement: EmrTooltipPlacement =
    spaceAbove < needed && spaceBelow >= spaceAbove ? 'bottom' : 'top';

  const idealLeft = input.triggerRect.left;
  const maxLeft = Math.max(padding, input.viewportWidth - padding - bubbleWidth);
  const clampedLeft = Math.min(Math.max(idealLeft, padding), maxLeft);
  const offsetX = Math.round(clampedLeft - input.triggerRect.left);

  return { placement, offsetX };
}

/**
 * Resolves React Native / Expo accessibility props for a tooltip trigger.
 * Keeps any existing trigger label intact and exposes the tooltip text through
 * `accessibilityHint`, or `accessibilityLabel` when `fallbackToLabel` is set
 * and the trigger has no existing label.
 */
export function resolveEmrTooltipNativeAccessibility(
  input: EmrTooltipNativeAccessibilityInput,
): EmrTooltipNativeAccessibility {
  const text = resolveEmrTooltipDescriptionText(input.content, input.disabled);
  const existingLabel = input.existingLabel?.trim() || undefined;
  const existingHint = input.existingHint?.trim() || undefined;

  if (!text) {
    return {
      ...(existingLabel ? { accessibilityLabel: existingLabel } : {}),
      ...(existingHint ? { accessibilityHint: existingHint } : {}),
    };
  }

  if (!existingLabel && input.fallbackToLabel) {
    return {
      accessibilityLabel: text,
      ...(existingHint ? { accessibilityHint: existingHint } : {}),
    };
  }

  if (existingLabel && existingLabel.toLowerCase() === text.toLowerCase()) {
    return {
      accessibilityLabel: existingLabel,
      ...(existingHint ? { accessibilityHint: existingHint } : {}),
    };
  }

  if (existingHint && existingHint.includes(text)) {
    return {
      ...(existingLabel ? { accessibilityLabel: existingLabel } : {}),
      accessibilityHint: existingHint,
    };
  }

  return {
    ...(existingLabel ? { accessibilityLabel: existingLabel } : {}),
    accessibilityHint: existingHint ? `${existingHint}. ${text}` : text,
  };
}
