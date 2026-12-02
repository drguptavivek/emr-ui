// @vitest-environment jsdom
import { act, createElement, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const capturedPressableProps = vi.hoisted(() => [] as Array<Record<string, unknown>>);

vi.mock('react-native', async () => {
  const rnw = await import('react-native-web');
  const RealPressable = rnw.Pressable as unknown as ComponentType<Record<string, unknown>>;
  function TrackedPressable(props: Record<string, unknown>) {
    capturedPressableProps.push(props);
    return createElement(RealPressable, props);
  }
  return { ...rnw, Pressable: TrackedPressable };
});

import { Platform, Pressable, Text, View } from 'react-native';
import { EmrTooltip } from './l1-overlays';
import { EmrButton } from './primitives';

describe('EmrTooltip accessibility and interactions (React Web + Expo)', () => {
  let host: HTMLDivElement | undefined;
  let root: ReturnType<typeof createRoot> | undefined;

  afterEach(async () => {
    if (root) {
      await act(async () => root!.unmount());
      root = undefined;
    }
    host?.remove();
    host = undefined;
    vi.restoreAllMocks();
  });

  it('attaches aria-describedby to the focused control instead of the wrapper and preserves author ids', async () => {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);

    await act(async () => {
      root!.render(
        createElement(
          EmrTooltip,
          { content: 'Goldmann applanation tonometry', controlId: 'react-tip-1' },
          createElement(EmrButton, { variant: 'outline', label: 'GAT abbreviation', onPress: () => {} }),
        ),
      );
    });

    const button = host.querySelector<HTMLButtonElement>('button')!;
    const tooltip = host.querySelector<HTMLElement>('[role="tooltip"]')!;
    const wrapper = button.parentElement!;

    expect(wrapper.getAttribute('aria-describedby')).toBeNull();
    expect(button.getAttribute('aria-describedby')).toBe('react-tip-1');
    expect(tooltip.id).toBe('react-tip-1');
    expect(tooltip.textContent).toBe('Goldmann applanation tonometry');
    expect(tooltip.hidden).toBe(true);

    // Focusing opens the tooltip visibly while keeping aria-describedby on the focused button
    await act(async () => {
      button.focus();
      button.dispatchEvent(new FocusEvent('focus', { bubbles: true }));
    });
    expect(document.activeElement).toBe(button);
    expect(tooltip.hidden).toBe(false);

    // Escape stops propagation so enclosing dialogs/popovers are not closed simultaneously
    const parentEscape = vi.fn();
    host.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') parentEscape();
    });
    await act(async () => {
      button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(tooltip.hidden).toBe(true);
    expect(document.activeElement).toBe(button);
    expect(parentEscape).not.toHaveBeenCalled();

    // Blur resets dismissed state so focusing again re-opens
    await act(async () => {
      button.blur();
      button.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
    });
    await act(async () => {
      button.focus();
      button.dispatchEvent(new FocusEvent('focus', { bubbles: true }));
    });
    expect(tooltip.hidden).toBe(false);

    // Disabling keeps the SAME button mounted (preserving focus) and removes aria-describedby cleanly
    await act(async () => {
      root!.render(
        createElement(
          EmrTooltip,
          { content: 'Goldmann applanation tonometry', controlId: 'react-tip-1', disabled: true },
          createElement(EmrButton, { variant: 'outline', label: 'GAT abbreviation', onPress: () => {} }),
        ),
      );
    });
    expect(host.querySelector('button')).toBe(button);
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-describedby')).toBeNull();
    expect(host.querySelector('[role="tooltip"]')).toBeNull();
  });

  it('preserves existing author aria-describedby tokens and auto-flips below near the top viewport edge', async () => {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);

    await act(async () => {
      root!.render(
        createElement(
          EmrTooltip,
          { content: 'Goldmann applanation tonometry', controlId: 'react-tip-2' },
          createElement('button', { type: 'button', 'aria-describedby': 'author-note' }, 'GAT abbreviation'),
        ),
      );
    });

    const button = host.querySelector<HTMLButtonElement>('button')!;
    expect(button.getAttribute('aria-describedby')).toBe('author-note react-tip-2');

    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue({
      top: 12,
      bottom: 56,
      left: 20,
      right: 172,
      width: 152,
      height: 44,
      x: 20,
      y: 12,
      toJSON: () => ({}),
    });

    await act(async () => {
      button.focus();
      button.dispatchEvent(new FocusEvent('focus', { bubbles: true }));
    });

    const tooltip = host.querySelector<HTMLElement>('[role="tooltip"]')!;
    expect(tooltip.getAttribute('data-placement')).toBe('bottom');

    // Disabling keeps the SAME button mounted and restores the author's original aria-describedby token
    await act(async () => {
      root!.render(
        createElement(
          EmrTooltip,
          { content: 'Goldmann applanation tonometry', controlId: 'react-tip-2', disabled: true },
          createElement('button', { type: 'button', 'aria-describedby': 'author-note' }, 'GAT abbreviation'),
        ),
      );
    });
    expect(host.querySelector('button')).toBe(button);
    expect(button.getAttribute('aria-describedby')).toBe('author-note');
  });

  it('exposes tooltip text via EmrTooltipContext and cloned native Pressable props on Expo platforms', async () => {
    const originalOs = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    try {
      const React = await import('react');
      const { EmrTooltipContext } = await import('./l1-tooltip-context');
      host = document.createElement('div');
      document.body.append(host);
      root = createRoot(host);

      let receivedContext: { content: string; disabled: boolean; onLongPress: () => void } | null = null;
      function NativeConsumer() {
        receivedContext = React.useContext(EmrTooltipContext);
        return createElement(Text, null, 'GAT abbreviation');
      }

      await act(async () => {
        root!.render(
          createElement(
            EmrTooltip,
            { content: 'Goldmann applanation tonometry' },
            createElement(NativeConsumer),
          ),
        );
      });

      expect(receivedContext).not.toBeNull();
      expect(receivedContext!.content).toBe('Goldmann applanation tonometry');
      expect(receivedContext!.disabled).toBe(false);

      // Long-press toggles the native tooltip bubble open and closed
      expect(host.textContent).not.toContain('Goldmann applanation tonometry');
      await act(async () => {
        receivedContext!.onLongPress();
      });
      expect(host.textContent).toContain('Goldmann applanation tonometry');
      await act(async () => {
        receivedContext!.onLongPress();
      });
      expect(host.textContent).not.toContain('Goldmann applanation tonometry');

      // Exercise the real cloneElement branch for a native Pressable child
      capturedPressableProps.length = 0;
      const existingLongPress = vi.fn();
      await act(async () => {
        root!.render(
          createElement(
            EmrTooltip,
            { content: 'Goldmann applanation tonometry' },
            createElement(
              Pressable,
              { accessibilityLabel: 'GAT abbreviation', onLongPress: existingLongPress },
              createElement(Text, null, 'GAT abbreviation'),
            ),
          ),
        );
      });

      const injectedProps = capturedPressableProps.at(-1) as {
        accessibilityLabel?: string;
        accessibilityHint?: string;
        onLongPress?: () => void;
      };
      expect(injectedProps).toBeDefined();
      expect(injectedProps.accessibilityLabel).toBe('GAT abbreviation');
      expect(injectedProps.accessibilityHint).toBe('Goldmann applanation tonometry');
      expect(typeof injectedProps.onLongPress).toBe('function');

      await act(async () => {
        injectedProps.onLongPress!();
      });
      expect(existingLongPress).toHaveBeenCalledTimes(1);
      expect(host.textContent).toContain('Goldmann applanation tonometry');

      // Pressable wrapping <Text> without an explicit accessibilityLabel must NOT overwrite the visible text label
      capturedPressableProps.length = 0;
      await act(async () => {
        root!.render(
          createElement(
            EmrTooltip,
            { content: 'Goldmann applanation tonometry' },
            createElement(
              Pressable,
              null,
              createElement(Text, null, 'GAT abbreviation'),
            ),
          ),
        );
      });
      const textChildProps = capturedPressableProps[0] as {
        accessibilityLabel?: string;
        accessibilityHint?: string;
      };
      expect(textChildProps.accessibilityLabel).toBeUndefined();
      expect(textChildProps.accessibilityHint).toBe('Goldmann applanation tonometry');

      // Icon-only Pressable with no label and no text child falls back to accessibilityLabel
      capturedPressableProps.length = 0;
      await act(async () => {
        root!.render(
          createElement(
            EmrTooltip,
            { content: 'Goldmann applanation tonometry' },
            createElement(Pressable, null, createElement(View)),
          ),
        );
      });
      const iconOnlyProps = capturedPressableProps[0] as {
        accessibilityLabel?: string;
        accessibilityHint?: string;
      };
      expect(iconOnlyProps.accessibilityLabel).toBe('Goldmann applanation tonometry');
      expect(iconOnlyProps.accessibilityHint).toBeUndefined();
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalOs, configurable: true });
    }
  });
});
