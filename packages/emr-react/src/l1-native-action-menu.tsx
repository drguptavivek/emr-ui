'use client';

import { type ComponentRef, type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import {
  I18nManager,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { getEmrMenuPlacement } from './l1-wave2.logic';

interface AnchorBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface NativeActionMenuProps {
  anchorRef: RefObject<ComponentRef<typeof View> | null>;
  label: string;
  align: 'start' | 'end';
  itemCount: number;
  panelStyle: StyleProp<ViewStyle>;
  onDismissRequested: () => void;
  /** Android Back / Escape; defaults to `onDismissRequested`. Structured menus close an open submenu first. */
  onBackRequested?: () => void;
  children: ReactNode;
}

export function useNativeActionMenuFocus(onFocused?: () => void, onBlurred?: () => void) {
  const focused = useRef(false);
  const pendingBlur = useRef<number | undefined>(undefined);
  useEffect(() => () => {
    if (pendingBlur.current !== undefined) cancelAnimationFrame(pendingBlur.current);
  }, []);

  if (Platform.OS === 'web') return undefined;
  return {
    onFocus: () => {
      if (pendingBlur.current !== undefined) {
        cancelAnimationFrame(pendingBlur.current);
        pendingBlur.current = undefined;
      }
      if (!focused.current) {
        focused.current = true;
        onFocused?.();
      }
    },
    onBlur: () => {
      if (!focused.current || pendingBlur.current !== undefined) return;
      pendingBlur.current = requestAnimationFrame(() => {
        pendingBlur.current = undefined;
        focused.current = false;
        onBlurred?.();
      });
    },
  };
}

export function ActionMenuViewport(props: NativeActionMenuProps) {
  return Platform.OS === 'web' ? props.children : <NativeActionMenu {...props} />;
}

function NativeActionMenu({
  anchorRef,
  label,
  align,
  itemCount,
  panelStyle,
  onDismissRequested,
  onBackRequested,
  children,
}: NativeActionMenuProps) {
  const window = useWindowDimensions();
  const [anchor, setAnchor] = useState<AnchorBounds>();
  const [viewport, setViewport] = useState<{ width: number; height: number }>();
  const [contentHeight, setContentHeight] = useState(0);

  useEffect(() => {
    let current = true;
    const frame = requestAnimationFrame(() => {
      anchorRef.current?.measureInWindow((x, y, width, height) => {
        if (current && width > 0 && height > 0) setAnchor({ x, y, width, height });
      });
    });
    return () => {
      current = false;
      cancelAnimationFrame(frame);
    };
  }, [anchorRef, window.width, window.height]);

  if (!anchor) return null;

  const available = viewport ?? window;
  const { top, left, width, maxHeight, above, bottom } = getEmrMenuPlacement({
    anchor: { left: anchor.x, right: anchor.x + anchor.width, top: anchor.y, bottom: anchor.y + anchor.height },
    viewportWidth: available.width,
    viewportHeight: available.height,
    panelWidth: anchor.width,
    panelHeight: contentHeight || itemCount * 44 + 10,
    align,
    rtl: I18nManager.isRTL,
  });

  return (
    <Modal visible transparent animationType="none" onRequestClose={onBackRequested ?? onDismissRequested}>
      <View style={styles.window} onLayout={({ nativeEvent: { layout } }) => {
        setViewport({ width: layout.width, height: layout.height });
      }}>
        <Pressable
          style={StyleSheet.absoluteFill}
          accessible={false}
          focusable={false}
          importantForAccessibility="no"
          onPress={onDismissRequested}
        />
        <View
          role="menu"
          aria-label={label}
          accessibilityViewIsModal
          style={[
            panelStyle,
            styles.panel,
            { width, left, maxHeight },
            above ? { bottom } : { top },
          ]}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={(_, height) => setContentHeight(height)}
          >
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  window: { flex: 1 },
  panel: { position: 'absolute', minWidth: 0 },
});
