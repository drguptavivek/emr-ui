import { describe, expect, it } from 'vitest';
import {
  EMR_TOOLTIP_TOUCH_LONG_PRESS_MS,
  computeEmrTooltipPlacement,
  createInitialEmrTooltipState,
  isEmrTooltipOpen,
  mergeEmrAriaDescribedBy,
  normalizeEmrTooltipContent,
  reduceEmrTooltipState,
  removeEmrAriaDescribedBy,
  resolveEmrTooltipDescriptionText,
  resolveEmrTooltipNativeAccessibility,
} from './l1-tooltip.js';

describe('emr-tooltip framework-neutral mechanics', () => {
  it('manages hover, focus, Escape dismissal, and touch state transitions consistently', () => {
    let state = createInitialEmrTooltipState();
    expect(isEmrTooltipOpen(state, 'Goldmann applanation tonometry')).toBe(false);

    // Focus opens immediately
    state = reduceEmrTooltipState(state, { type: 'focusIn' });
    expect(isEmrTooltipOpen(state, 'Goldmann applanation tonometry')).toBe(true);

    // Hovering while focused then leaving hover keeps tooltip open because focus remains
    state = reduceEmrTooltipState(state, { type: 'pointerEnter' });
    state = reduceEmrTooltipState(state, { type: 'pointerLeave' });
    expect(isEmrTooltipOpen(state, 'Goldmann applanation tonometry')).toBe(true);

    // Escape dismisses while focused without clearing focus state
    state = reduceEmrTooltipState(state, { type: 'escape' });
    expect(state.focused).toBe(true);
    expect(isEmrTooltipOpen(state, 'Goldmann applanation tonometry')).toBe(false);

    // Leaving focus resets dismissed so subsequent focus re-opens
    state = reduceEmrTooltipState(state, { type: 'focusOut' });
    state = reduceEmrTooltipState(state, { type: 'focusIn' });
    expect(isEmrTooltipOpen(state, 'Goldmann applanation tonometry')).toBe(true);

    // Touch toggle opens and outside press dismisses
    state = createInitialEmrTooltipState();
    state = reduceEmrTooltipState(state, { type: 'touchToggle' });
    expect(isEmrTooltipOpen(state, 'Goldmann applanation tonometry')).toBe(true);
    state = reduceEmrTooltipState(state, { type: 'outsidePress' });
    expect(isEmrTooltipOpen(state, 'Goldmann applanation tonometry')).toBe(false);

    // Disabled or empty/whitespace content never opens
    state = reduceEmrTooltipState(state, { type: 'focusIn' });
    expect(isEmrTooltipOpen(state, '   ')).toBe(false);
    expect(isEmrTooltipOpen(state, 'Goldmann applanation tonometry', true)).toBe(false);
    expect(EMR_TOOLTIP_TOUCH_LONG_PRESS_MS).toBe(500);
  });

  it('merges and removes aria-describedby tokens without clobbering author ids', () => {
    expect(mergeEmrAriaDescribedBy(null, 'tip-1')).toBe('tip-1');
    expect(mergeEmrAriaDescribedBy('hint-a  hint-b', 'tip-1')).toBe('hint-a hint-b tip-1');
    expect(mergeEmrAriaDescribedBy('hint-a tip-1', 'tip-1')).toBe('hint-a tip-1');
    expect(mergeEmrAriaDescribedBy('', '')).toBeNull();

    expect(removeEmrAriaDescribedBy('hint-a tip-1 hint-b', 'tip-1')).toBe('hint-a hint-b');
    expect(removeEmrAriaDescribedBy('tip-1', 'tip-1')).toBeNull();
    expect(removeEmrAriaDescribedBy(null, 'tip-1')).toBeNull();
  });

  it('flips vertically near the top edge and clamps horizontally inside narrow viewports', () => {
    // Plenty of room above -> stays top
    expect(
      computeEmrTooltipPlacement({
        triggerRect: { top: 200, bottom: 244, left: 40, right: 192, width: 152, height: 44 },
        viewportWidth: 1440,
        viewportHeight: 900,
        bubbleWidth: 215,
        bubbleHeight: 32,
      }),
    ).toEqual({ placement: 'top', offsetX: 0 });

    // Near top viewport edge -> flips below
    expect(
      computeEmrTooltipPlacement({
        triggerRect: { top: 20, bottom: 64, left: 40, right: 192, width: 152, height: 44 },
        viewportWidth: 1440,
        viewportHeight: 900,
        bubbleWidth: 215,
        bubbleHeight: 32,
      }),
    ).toEqual({ placement: 'bottom', offsetX: 0 });

    // Near right edge of 390px mobile viewport -> clamps left with negative offsetX
    const rightEdge = computeEmrTooltipPlacement({
      triggerRect: { top: 200, bottom: 244, left: 260, right: 374, width: 114, height: 44 },
      viewportWidth: 390,
      viewportHeight: 844,
      bubbleWidth: 220,
      bubbleHeight: 32,
    });
    expect(rightEdge.placement).toBe('top');
    expect(260 + rightEdge.offsetX + 220).toBeLessThanOrEqual(390 - 8);
    expect(rightEdge.offsetX).toBeLessThan(0);

    // Near left edge -> clamps to viewport padding
    const leftEdge = computeEmrTooltipPlacement({
      triggerRect: { top: 200, bottom: 244, left: 2, right: 80, width: 78, height: 44 },
      viewportWidth: 390,
      viewportHeight: 844,
      bubbleWidth: 220,
      bubbleHeight: 32,
    });
    expect(leftEdge.offsetX).toBe(6);
  });

  it('resolves Expo / React Native accessibilityHint and fallback accessibilityLabel', () => {
    expect(normalizeEmrTooltipContent('  Goldmann applanation tonometry  ')).toBe(
      'Goldmann applanation tonometry',
    );
    expect(resolveEmrTooltipDescriptionText('Tip', true)).toBeNull();

    // Preserves existing label and attaches hint
    expect(
      resolveEmrTooltipNativeAccessibility({
        content: 'Goldmann applanation tonometry',
        existingLabel: 'GAT abbreviation',
      }),
    ).toEqual({
      accessibilityLabel: 'GAT abbreviation',
      accessibilityHint: 'Goldmann applanation tonometry',
    });

    // Combines distinct existing hint
    expect(
      resolveEmrTooltipNativeAccessibility({
        content: 'Goldmann applanation tonometry',
        existingLabel: 'GAT abbreviation',
        existingHint: 'Double tap to activate',
      }),
    ).toEqual({
      accessibilityLabel: 'GAT abbreviation',
      accessibilityHint: 'Double tap to activate. Goldmann applanation tonometry',
    });

    // Falls back to accessibilityLabel when trigger has no label and fallbackToLabel is enabled
    expect(
      resolveEmrTooltipNativeAccessibility({
        content: 'Goldmann applanation tonometry',
        fallbackToLabel: true,
      }),
    ).toEqual({
      accessibilityLabel: 'Goldmann applanation tonometry',
    });

    // Avoids duplicating identical label
    expect(
      resolveEmrTooltipNativeAccessibility({
        content: 'Save',
        existingLabel: 'Save',
      }),
    ).toEqual({
      accessibilityLabel: 'Save',
    });

    // Omits tooltip when disabled
    expect(
      resolveEmrTooltipNativeAccessibility({
        content: 'Goldmann applanation tonometry',
        disabled: true,
        existingLabel: 'GAT abbreviation',
      }),
    ).toEqual({
      accessibilityLabel: 'GAT abbreviation',
    });
  });
});
