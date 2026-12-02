'use client';

import { Platform, Pressable, Text, View, type PressableStateCallbackType } from 'react-native';
import { fontFamily, fontWeight, focusRing, useEmrTheme } from './theme';

export interface EmrRadioProps {
  controlId?: string;
  name?: string;
  value: string;
  label: string;
  ariaLabel?: string;
  checked: boolean;
  readOnly?: boolean;
  disabled?: boolean;
  required?: boolean;
  onCheckedChange: (checked: boolean) => void;
  onValueChange?: (value: string) => void;
}

type PressState = PressableStateCallbackType & { focused?: boolean };

/** One controlled radio option. Selection and coordination belong to the caller. */
export function EmrRadio(p: EmrRadioProps) {
  const t = useEmrTheme();
  const disabled = Boolean(p.disabled);
  const readOnly = Boolean(p.readOnly);

  const select = () => {
    if (disabled || readOnly || p.checked) return;
    p.onCheckedChange(true);
    p.onValueChange?.(p.value);
  };

  return (
    <Pressable
      testID={p.controlId}
      nativeID={p.controlId}
      accessibilityRole="radio"
      accessibilityLabel={p.ariaLabel || `${p.label}${p.required ? ', required' : ''}`}
      accessibilityState={{ checked: p.checked, disabled, selected: p.checked }}
      accessibilityHint={readOnly ? 'Read only' : undefined}
      disabled={disabled}
      onPress={(event) => {
        if (Platform.OS === 'web' && (event as unknown as { type?: string }).type === 'keyup') return;
        select();
      }}
      {...(Platform.OS === 'web'
        ? ({
            role: 'radio',
            'aria-checked': p.checked,
            'aria-readonly': readOnly || undefined,
            'aria-required': p.required || undefined,
            tabIndex: 0,
            onKeyDown: (event: { key?: string; repeat?: boolean; preventDefault?: () => void }) => {
              if (event.key === ' ' || event.key === 'Enter') {
                event.preventDefault?.();
                if (!event.repeat) select();
              }
            },
          } as Record<string, unknown>)
        : {})}
      style={({ focused }: PressState) => [
        focusRing(t, focused),
        {
          minHeight: Math.max(44, t.controlHeight),
          minWidth: 44,
          borderRadius: t.radius,
          alignSelf: 'flex-start',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingHorizontal: 2,
          opacity: disabled ? 0.55 : 1,
          cursor: disabled ? 'not-allowed' : 'pointer',
        },
      ]}
    >
      <View
        accessible={false}
        style={{
          width: 20,
          height: 20,
          borderRadius: 10,
          borderWidth: 1.5,
          borderColor: p.checked ? t.primary : t.border,
          backgroundColor: t.surface,
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {p.checked ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: t.primary }} /> : null}
      </View>
      <Text style={{ color: t.text, fontFamily: fontFamily(t), fontSize: t.textMd, fontWeight: fontWeight(t.weightRegular) }}>
        {p.label}
      </Text>
    </Pressable>
  );
}
