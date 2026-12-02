import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

interface ButtonInteraction {
  pressed: boolean;
  hovered?: boolean;
  focused?: boolean;
}

export interface ButtonSurfaceProps {
  controlId?: string;
  ariaLabel?: string;
  expanded?: boolean;
  pressed?: boolean;
  busy?: boolean;
  disabled: boolean;
  type: 'button' | 'submit' | 'reset';
  onPress?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  style: (interaction: ButtonInteraction) => StyleProp<ViewStyle>;
  children: (interaction: ButtonInteraction) => ReactNode;
}
