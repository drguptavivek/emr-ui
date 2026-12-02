'use client';

import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactElement,
  type ReactNode,
} from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type PressableStateCallbackType,
  type ViewStyle,
} from 'react-native';
import {
  EMR_TOOLTIP_FOCUSABLE_SELECTOR,
  EMR_TOOLTIP_TOUCH_LONG_PRESS_MS,
  computeEmrTooltipPlacement,
  createInitialEmrTooltipState,
  isEmrTooltipOpen,
  mergeEmrAriaDescribedBy,
  normalizeEmrTooltipContent,
  reduceEmrTooltipState,
  removeEmrAriaDescribedBy,
  resolveEmrTooltipNativeAccessibility,
  type EmrTooltipEvent,
  type EmrTooltipPlacement,
} from './l1-tooltip.logic';
import { SvgIcon } from './icons';
import { webProps } from './l1-interactive-shared';
import { EmrTooltipContext } from './l1-tooltip-context';
import { useEmrLabels } from './labels';
import { focusRing, fontFamily, fontWeight, useEmrTheme } from './theme';

type PressState = PressableStateCallbackType & { focused?: boolean };

// ---------------------------------------------------------------------------
// 10. EmrDialog
// ---------------------------------------------------------------------------

export function EmrDialog({
  open,
  title,
  description,
  size = 'md',
  role = 'dialog',
  dismissible = true,
  headingId,
  footer,
  children,
  onCloseRequested,
}: {
  open: boolean;
  title: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg' | 'fullscreen';
  role?: 'dialog' | 'alertdialog';
  dismissible?: boolean;
  headingId?: string;
  footer?: ReactNode;
  children?: ReactNode;
  onCloseRequested: () => void;
}) {
  const t = useEmrTheme();
  const labels = useEmrLabels();
  const generatedId = useId();
  const resolvedHeadingId = headingId ?? `${generatedId}-title`;
  const descId = `${generatedId}-desc`;
  const closeRef = useRef(onCloseRequested);
  closeRef.current = onCloseRequested;

  useEffect(() => {
    if (!open || !dismissible || Platform.OS !== 'web') return;
    const g = globalThis as {
      addEventListener?: (type: string, fn: (e: { key?: string }) => void) => void;
      removeEventListener?: (type: string, fn: (e: { key?: string }) => void) => void;
    };
    const onKey = (e: { key?: string }) => {
      if (e.key === 'Escape') closeRef.current();
    };
    g.addEventListener?.('keydown', onKey);
    return () => g.removeEventListener?.('keydown', onKey);
  }, [open, dismissible]);

  const isFullscreen = size === 'fullscreen';
  const maxWidth = size === 'sm' ? 400 : size === 'lg' ? 760 : 560;

  return (
    // Keep the React Web portal mounted between openings so focus restoration stays attached.
    <Modal
      visible={open}
      transparent={!isFullscreen}
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        if (dismissible) onCloseRequested();
      }}
    >
      <Pressable
        aria-label={dismissible ? labels.close : undefined}
        disabled={!dismissible}
        onPress={() => {
          if (dismissible) onCloseRequested();
        }}
        style={[
          styles.dialogBackdrop,
          isFullscreen && { padding: 0, backgroundColor: t.surface },
        ]}
      >
        <Pressable
          {...(webProps({
            role,
            'aria-modal': true,
            'aria-labelledby': resolvedHeadingId,
            'aria-describedby': description ? descId : undefined,
          }) as object)}
          accessible
          accessibilityLabel={title}
          onPress={() => undefined}
          style={[
            isFullscreen ? styles.dialogFullscreen : [styles.dialogCard, { maxWidth }],
            {
              backgroundColor: t.surface,
              borderColor: t.border,
            },
          ]}
        >
          <View style={[styles.dialogHeader, { borderBottomColor: t.border }]}>
            <View style={styles.dialogTitleCol}>
              <Text
                role="heading"
                nativeID={resolvedHeadingId}
                style={{
                  color: t.text,
                  fontSize: t.textLg,
                  fontWeight: fontWeight(t.weightBold),
                  fontFamily: fontFamily(t),
                }}
              >
                {title}
              </Text>
              {description ? (
                <Text
                  nativeID={descId}
                  style={{
                    color: t.textMuted,
                    fontSize: t.textSm,
                    fontFamily: fontFamily(t),
                  }}
                >
                  {description}
                </Text>
              ) : null}
            </View>
            {dismissible ? (
              <Pressable
                role="button"
                aria-label={labels.close}
                onPress={onCloseRequested}
                style={({ pressed, focused }: PressState) => [
                  styles.closeBtn,
                  focusRing(t, focused),
                  {
                    minWidth: 44,
                    minHeight: 44,
                    backgroundColor: pressed ? t.surfaceRaised : 'transparent',
                  },
                ]}
              >
                <SvgIcon name="close" size={18} color={t.textMuted} />
              </Pressable>
            ) : null}
          </View>
          <ScrollView style={styles.dialogBodyScroll} contentContainerStyle={styles.dialogBody}>
            {children}
          </ScrollView>
          {footer ? (
            <View style={[styles.dialogFooter, { borderTopColor: t.border, backgroundColor: t.surfaceSoft }]}>
              {footer}
            </View>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// 11. EmrPopover
// ---------------------------------------------------------------------------

export function EmrPopover({
  open,
  label = 'Popover',
  align = 'start',
  inline = false,
  trigger,
  children,
  onOpenChange,
}: {
  open: boolean;
  label?: string;
  align?: 'start' | 'end';
  /** Render the panel in the layout below its trigger. */
  inline?: boolean;
  trigger: ReactNode;
  children?: ReactNode;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useEmrTheme();
  const labels = useEmrLabels();
  const { width: winW, height: winH } = useWindowDimensions();
  const anchorRef = useRef<ComponentRef<typeof View>>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const onOpenRef = useRef(onOpenChange);
  onOpenRef.current = onOpenChange;

  useEffect(() => {
    if (!open) return;
    if (!inline && anchorRef.current && typeof anchorRef.current.measureInWindow === 'function') {
      anchorRef.current.measureInWindow((x, y, width, height) => {
        if (width > 0 && height > 0) setAnchor({ x, y, width, height });
        else setAnchor(null);
      });
    }
    if (Platform.OS !== 'web') return;
    const g = globalThis as {
      addEventListener?: (type: string, fn: (e: { key?: string }) => void) => void;
      removeEventListener?: (type: string, fn: (e: { key?: string }) => void) => void;
    };
    const onKey = (e: { key?: string }) => {
      if (e.key === 'Escape') onOpenRef.current(false);
    };
    g.addEventListener?.('keydown', onKey);
    return () => g.removeEventListener?.('keydown', onKey);
  }, [open, inline]);

  useEffect(() => {
    if (!open || !inline || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onOutsidePointerDown = (event: PointerEvent) => {
      const root = anchorRef.current as unknown as HTMLElement | null;
      if (root && !event.composedPath().includes(root)) onOpenRef.current(false);
    };
    document.addEventListener('pointerdown', onOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', onOutsidePointerDown);
  }, [open, inline]);

  const popoverW = Math.min(340, Math.max(220, winW - 24));
  const anchored = Boolean(anchor && winW >= 440);
  const rawLeft = anchor ? (align === 'end' ? anchor.x + anchor.width - popoverW : anchor.x) : 12;
  const left = Math.max(12, Math.min(rawLeft, winW - popoverW - 12));
  const flipUp = Boolean(anchor && anchor.y + anchor.height + 240 > winH && anchor.y > 240);
  const top = anchor ? (flipUp ? Math.max(12, anchor.y - 220) : anchor.y + anchor.height + 6) : 64;

  return (
    <View ref={anchorRef} collapsable={false} style={[styles.popoverTriggerWrap, inline && { maxWidth: '100%' }]}>
      {inline ? <View style={{ alignSelf: align === 'end' ? 'flex-end' : 'flex-start' }}>{trigger}</View> : trigger}
      {open && inline ? (
        <View
          {...webProps({ role: 'dialog', 'aria-label': label })}
          accessibilityLabel={label}
          style={[styles.popoverCardSheet, { marginTop: 6, backgroundColor: t.surface, borderColor: t.border }]}
        >
          {children}
        </View>
      ) : open ? (
        <Modal
          visible={open}
          transparent
          animationType="fade"
          statusBarTranslucent
          navigationBarTranslucent
          onRequestClose={() => onOpenChange(false)}
        >
          <Pressable
            aria-label={labels.close}
            onPress={() => onOpenChange(false)}
            style={anchored ? styles.popoverAnchoredBackdrop : styles.dialogBackdrop}
          >
            <Pressable
              {...(webProps({ role: 'dialog', 'aria-label': label }) as object)}
              accessible
              accessibilityLabel={label}
              onPress={() => undefined}
              style={[
                anchored
                  ? [
                      styles.popoverCardAnchored,
                      {
                        left,
                        top,
                        width: popoverW,
                      },
                    ]
                  : styles.popoverCardSheet,
                { backgroundColor: t.surface, borderColor: t.border },
              ]}
            >
              {children}
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// 12. EmrTooltip
// ---------------------------------------------------------------------------

function hasReadableNativeTextDescendant(node: unknown): boolean {
  if (typeof node === 'string') return node.trim().length > 0;
  if (typeof node === 'number') return true;
  if (Array.isArray(node)) return node.some(hasReadableNativeTextDescendant);
  if (isValidElement(node)) {
    const props = node.props as { accessibilityLabel?: unknown; children?: unknown };
    if (typeof props.accessibilityLabel === 'string' && props.accessibilityLabel.trim().length > 0) {
      return true;
    }
    return hasReadableNativeTextDescendant(props.children);
  }
  return false;
}

function findFocusableDomTarget(
  wrapEl: HTMLElement,
  bubbleEl: HTMLElement | null,
  preferred?: HTMLElement | null,
): HTMLElement | null {
  if (
    preferred &&
    preferred !== wrapEl &&
    wrapEl.contains(preferred) &&
    (!bubbleEl || !bubbleEl.contains(preferred))
  ) {
    return preferred;
  }
  if (typeof wrapEl.querySelectorAll !== 'function') return null;
  const candidates = Array.from(
    wrapEl.querySelectorAll<HTMLElement>(EMR_TOOLTIP_FOCUSABLE_SELECTOR),
  );
  for (const candidate of candidates) {
    if (!bubbleEl || !bubbleEl.contains(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function EmrTooltip({
  content,
  controlId,
  disabled = false,
  children,
}: {
  content: string;
  controlId?: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  const t = useEmrTheme();
  const generatedId = useId();
  const tipId = controlId ?? `${generatedId}-tooltip`;
  const normalizedContent = normalizeEmrTooltipContent(content);
  const hasContent = !disabled && normalizedContent.length > 0;

  const [tooltipState, setTooltipState] = useState(createInitialEmrTooltipState);
  const [placement, setPlacement] = useState<EmrTooltipPlacement>('top');
  const [offsetX, setOffsetX] = useState(0);

  const wrapRef = useRef<ComponentRef<typeof View>>(null);
  const bubbleRef = useRef<ComponentRef<typeof View>>(null);
  const wiredRef = useRef<{ target: HTMLElement; id: string } | null>(null);
  const touchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const placementRafRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const visible = isEmrTooltipOpen(tooltipState, content, disabled);
  const visibleRef = useRef(visible);
  visibleRef.current = visible;

  const dispatch = useCallback((event: EmrTooltipEvent) => {
    setTooltipState((current) => reduceEmrTooltipState(current, event));
  }, []);

  const cancelTouchTimer = useCallback(() => {
    if (touchTimerRef.current !== null) {
      clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
  }, []);

  const cancelPlacementRaf = useCallback(() => {
    if (placementRafRef.current !== null) {
      const wrapEl = wrapRef.current as unknown as HTMLElement | null;
      wrapEl?.ownerDocument?.defaultView?.cancelAnimationFrame?.(placementRafRef.current);
      placementRafRef.current = null;
    }
  }, []);

  const clearWiredTrigger = useCallback(() => {
    const prev = wiredRef.current;
    if (prev) {
      const next = removeEmrAriaDescribedBy(
        prev.target.getAttribute('aria-describedby'),
        prev.id,
      );
      if (next) prev.target.setAttribute('aria-describedby', next);
      else prev.target.removeAttribute('aria-describedby');
      wiredRef.current = null;
    }
  }, []);

  const syncTriggerAccessibility = useCallback(
    (preferred?: HTMLElement | null) => {
      if (Platform.OS !== 'web') return;
      const wrapEl = wrapRef.current as unknown as HTMLElement | null;
      const bubbleEl = bubbleRef.current as unknown as HTMLElement | null;
      if (!wrapEl || !hasContent) {
        clearWiredTrigger();
        return;
      }

      const nextTarget = findFocusableDomTarget(
        wrapEl,
        bubbleEl,
        preferred ?? wiredRef.current?.target ?? null,
      );
      if (!nextTarget) {
        clearWiredTrigger();
        return;
      }

      const prev = wiredRef.current;
      if (prev && (prev.target !== nextTarget || prev.id !== tipId)) {
        clearWiredTrigger();
      }

      const merged = mergeEmrAriaDescribedBy(
        nextTarget.getAttribute('aria-describedby'),
        tipId,
      );
      if (merged && nextTarget.getAttribute('aria-describedby') !== merged) {
        nextTarget.setAttribute('aria-describedby', merged);
      }
      wiredRef.current = { target: nextTarget, id: tipId };
    },
    [clearWiredTrigger, hasContent, tipId],
  );

  const updatePlacement = useCallback(() => {
    if (Platform.OS !== 'web') return;
    const wrapEl = wrapRef.current as unknown as HTMLElement | null;
    if (!wrapEl || typeof wrapEl.getBoundingClientRect !== 'function') return;

    const measure = () => {
      if (!mountedRef.current) return;
      const target = wiredRef.current?.target ?? wrapEl;
      const triggerRect = target.getBoundingClientRect();
      const bubbleEl = bubbleRef.current as unknown as HTMLElement | null;
      const bubbleRect =
        bubbleEl && typeof bubbleEl.getBoundingClientRect === 'function'
          ? bubbleEl.getBoundingClientRect()
          : null;
      const view = wrapEl.ownerDocument?.defaultView;
      const result = computeEmrTooltipPlacement({
        triggerRect,
        viewportWidth: view?.innerWidth ?? 1280,
        viewportHeight: view?.innerHeight ?? 800,
        bubbleWidth: bubbleRect && bubbleRect.width > 0 ? bubbleRect.width : undefined,
        bubbleHeight: bubbleRect && bubbleRect.height > 0 ? bubbleRect.height : undefined,
      });
      setPlacement(result.placement);
      setOffsetX(result.offsetX);
    };

    measure();
    cancelPlacementRaf();
    const view = wrapEl.ownerDocument?.defaultView;
    if (view?.requestAnimationFrame) {
      placementRafRef.current = view.requestAnimationFrame(() => {
        placementRafRef.current = null;
        if (mountedRef.current && visibleRef.current) measure();
      });
    }
  }, [cancelPlacementRaf]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelTouchTimer();
      cancelPlacementRaf();
      clearWiredTrigger();
    };
  }, [cancelPlacementRaf, cancelTouchTimer, clearWiredTrigger]);

  useEffect(() => {
    if (disabled) {
      dispatch({ type: 'disabled' });
    }
  }, [disabled, dispatch]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    syncTriggerAccessibility();
  }, [hasContent, syncTriggerAccessibility, tipId, children]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const bubbleEl = bubbleRef.current as unknown as HTMLElement | null;
    if (bubbleEl) {
      bubbleEl.hidden = !visible;
    }
    if (visible) {
      updatePlacement();
    }
  }, [hasContent, updatePlacement, visible]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'web') return;
    const g = globalThis as {
      addEventListener?: (
        type: string,
        fn: (e: { key?: string; target?: unknown; stopPropagation?: () => void }) => void,
        options?: boolean | AddEventListenerOptions,
      ) => void;
      removeEventListener?: (
        type: string,
        fn: (e: { key?: string; target?: unknown; stopPropagation?: () => void }) => void,
        options?: boolean | EventListenerOptions,
      ) => void;
    };
    const onKey = (e: { key?: string; stopPropagation?: () => void }) => {
      if (e.key === 'Escape') {
        e.stopPropagation?.();
        dispatch({ type: 'escape' });
      }
    };
    const onPointerDown = (e: { target?: unknown }) => {
      if (!tooltipState.touchOpen) return;
      const wrapEl = wrapRef.current as unknown as HTMLElement | null;
      if (wrapEl && typeof Node !== 'undefined' && e.target instanceof Node && wrapEl.contains(e.target)) {
        return;
      }
      dispatch({ type: 'outsidePress' });
    };
    g.addEventListener?.('keydown', onKey, true);
    g.addEventListener?.('pointerdown', onPointerDown);
    return () => {
      g.removeEventListener?.('keydown', onKey, true);
      g.removeEventListener?.('pointerdown', onPointerDown);
    };
  }, [dispatch, tooltipState.touchOpen, visible]);

  const handleNativeLongPress = useCallback(() => {
    if (!hasContent) return;
    dispatch({ type: 'touchToggle' });
  }, [dispatch, hasContent]);

  const tooltipContextValue = useMemo(
    () => ({
      content: normalizedContent,
      disabled: !hasContent,
      onLongPress: handleNativeLongPress,
    }),
    [handleNativeLongPress, hasContent, normalizedContent],
  );

  if (Platform.OS !== 'web') {
    let nativeChild: ReactNode = children;
    if (hasContent && isValidElement(children)) {
      interface TooltipNativeChildProps {
        accessibilityLabel?: unknown;
        accessibilityHint?: unknown;
        ariaLabel?: unknown;
        label?: unknown;
        children?: unknown;
        onLongPress?: unknown;
      }
      const childEl = children as ReactElement<TooltipNativeChildProps>;
      const childProps = childEl.props;
      const existingLabel =
        typeof childProps.accessibilityLabel === 'string'
          ? childProps.accessibilityLabel
          : typeof childProps.ariaLabel === 'string'
            ? childProps.ariaLabel
            : typeof childProps.label === 'string'
              ? childProps.label
              : undefined;
      const existingHint =
        typeof childProps.accessibilityHint === 'string'
          ? childProps.accessibilityHint
          : undefined;
      const hasReadableText = hasReadableNativeTextDescendant(childProps.children);
      const nativeA11y = resolveEmrTooltipNativeAccessibility({
        content: normalizedContent,
        disabled: false,
        existingLabel,
        existingHint,
        fallbackToLabel: !existingLabel && !hasReadableText,
      });
      const existingOnLongPress =
        typeof childProps.onLongPress === 'function'
          ? (childProps.onLongPress as (...args: unknown[]) => void)
          : undefined;

      // Apply native accessibilityHint / fallback label directly when wrapping RN primitives
      // (while EmrButton/EmrIconButton also consume EmrTooltipContext inside ButtonSurface).
      if (childEl.type === Pressable || childEl.type === View) {
        nativeChild = cloneElement(childEl, {
          ...(nativeA11y.accessibilityLabel !== undefined
            ? { accessibilityLabel: nativeA11y.accessibilityLabel }
            : {}),
          ...(nativeA11y.accessibilityHint !== undefined
            ? { accessibilityHint: nativeA11y.accessibilityHint }
            : {}),
          ...(childEl.type === Pressable
            ? {
                onLongPress: (...args: unknown[]) => {
                  existingOnLongPress?.(...args);
                  handleNativeLongPress();
                },
              }
            : {}),
        });
      }
    }

    return (
      <EmrTooltipContext.Provider value={tooltipContextValue}>
        <View style={[styles.tooltipWrap, visible ? styles.tooltipWrapOpen : undefined]}>
          {nativeChild}
          {hasContent && visible ? (
            <Pressable
              onPress={() => dispatch({ type: 'outsidePress' })}
              style={[
                styles.tooltipBridge,
                styles.tooltipBridgeTop,
              ]}
            >
              <View
                style={[
                  styles.tooltipBubble,
                  {
                    backgroundColor: t.text,
                    borderColor: t.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: t.surface,
                    fontSize: t.textXs,
                    fontFamily: fontFamily(t),
                    fontWeight: fontWeight(t.weightMedium),
                    lineHeight: Math.round(t.textXs * 1.4),
                  }}
                >
                  {normalizedContent}
                </Text>
              </View>
            </Pressable>
          ) : null}
        </View>
      </EmrTooltipContext.Provider>
    );
  }

  const webWrapperHandlers = {
    onMouseEnter: () => {
      if (!hasContent) return;
      dispatch({ type: 'pointerEnter' });
      updatePlacement();
    },
    onMouseLeave: () => {
      dispatch({ type: 'pointerLeave' });
    },
    onFocus: (e: { target?: unknown }) => {
      if (!hasContent) return;
      const targetEl =
        typeof HTMLElement !== 'undefined' && e.target instanceof HTMLElement
          ? e.target
          : null;
      syncTriggerAccessibility(targetEl);
      dispatch({ type: 'focusIn' });
      updatePlacement();
    },
    onBlur: (e: { relatedTarget?: unknown }) => {
      const wrapEl = wrapRef.current as unknown as HTMLElement | null;
      if (
        wrapEl &&
        typeof Node !== 'undefined' &&
        e.relatedTarget instanceof Node &&
        wrapEl.contains(e.relatedTarget)
      ) {
        return;
      }
      dispatch({ type: 'focusOut' });
    },
    onKeyDown: (e: { key?: string; stopPropagation?: () => void }) => {
      if (e.key === 'Escape' && visible) {
        e.stopPropagation?.();
        dispatch({ type: 'escape' });
      }
    },
    onTouchStart: () => {
      if (!hasContent) return;
      cancelTouchTimer();
      touchTimerRef.current = setTimeout(() => {
        touchTimerRef.current = null;
        dispatch({ type: 'touchToggle' });
        updatePlacement();
      }, EMR_TOOLTIP_TOUCH_LONG_PRESS_MS);
    },
    onTouchEnd: cancelTouchTimer,
    onTouchCancel: cancelTouchTimer,
    onTouchMove: cancelTouchTimer,
  };

  const webBubbleSizing = {
    width: 'max-content',
    maxWidth: 'min(260px, calc(100vw - 16px))',
  } as unknown as ViewStyle;

  return (
    <View
      ref={wrapRef}
      {...(webWrapperHandlers as object)}
      style={[styles.tooltipWrap, visible ? styles.tooltipWrapOpen : undefined]}
    >
      {children}
      {hasContent ? (
        <View
          pointerEvents={visible ? 'auto' : 'none'}
          style={[
            styles.tooltipBridge,
            placement === 'bottom' ? styles.tooltipBridgeBottom : styles.tooltipBridgeTop,
            { left: offsetX },
            !visible && styles.tooltipHidden,
          ]}
        >
          <View
            ref={bubbleRef}
            nativeID={tipId}
            {...(webProps({
              role: 'tooltip',
              dataSet: { placement },
            }) as object)}
            style={[
              styles.tooltipBubble,
              webBubbleSizing,
              {
                backgroundColor: t.text,
                borderColor: t.border,
              },
              !visible && styles.tooltipHidden,
            ]}
          >
            <Text
              style={{
                color: t.surface,
                fontSize: t.textXs,
                fontFamily: fontFamily(t),
                fontWeight: fontWeight(t.weightMedium),
                lineHeight: Math.round(t.textXs * 1.4),
              }}
            >
              {normalizedContent}
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  dialogBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  dialogCard: {
    width: '100%',
    maxHeight: '88%',
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
    shadowColor: '#0f172a',
    shadowOpacity: 0.22,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
  dialogFullscreen: {
    flex: 1,
    width: '100%',
    height: '100%',
    overflow: 'hidden',
  },
  dialogHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  dialogTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  closeBtn: {
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialogBodyScroll: {
    flexShrink: 1,
  },
  dialogBody: {
    padding: 18,
    gap: 12,
  },
  dialogFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  popoverTriggerWrap: {
    alignSelf: 'flex-start',
  },
  popoverAnchoredBackdrop: {
    flex: 1,
  },
  popoverCardAnchored: {
    position: 'absolute',
    maxHeight: 320,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    shadowColor: '#0f172a',
    shadowOpacity: 0.16,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  popoverCardSheet: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '80%',
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
  },
  tooltipWrap: {
    position: 'relative',
    alignSelf: 'flex-start',
  },
  tooltipWrapOpen: {
    zIndex: 50,
  },
  tooltipBridge: {
    position: 'absolute',
    left: 0,
    zIndex: 50,
  },
  tooltipBridgeTop: {
    bottom: '100%',
    paddingBottom: 6,
  },
  tooltipBridgeBottom: {
    top: '100%',
    paddingTop: 6,
  },
  tooltipHidden: {
    display: 'none',
  },
  tooltipBubble: {
    maxWidth: 260,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    zIndex: 50,
  },
});
