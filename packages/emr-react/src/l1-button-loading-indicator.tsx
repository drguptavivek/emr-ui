'use client';

import { useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, StyleSheet, View } from 'react-native';

const style = {
  ...StyleSheet.absoluteFill,
  alignItems: 'center',
  justifyContent: 'center',
  pointerEvents: 'none',
} as const;

export function ButtonLoadingIndicator({ color }: { color: string }) {
  const [reduceMotion, setReduceMotion] = useState(true);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let mounted = true;
    const updatePreference = (value: boolean) => {
      if (mounted) setReduceMotion(value);
    };
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', updatePreference);
    // Keep the indicator static if the platform cannot report its motion preference.
    void AccessibilityInfo.isReduceMotionEnabled().then(updatePreference, () => updatePreference(true));
    return () => {
      mounted = false;
      subscription?.remove();
    };
  }, []);

  return (
    <View aria-hidden={true} importantForAccessibility="no-hide-descendants" style={style}>
      <ActivityIndicator
        size={Platform.OS === 'web' ? 16 : 'small'}
        color={color}
        animating={Platform.OS !== 'web' || !reduceMotion}
        hidesWhenStopped={false}
      />
    </View>
  );
}
