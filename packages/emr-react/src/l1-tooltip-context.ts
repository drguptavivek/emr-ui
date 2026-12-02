'use client';

import { createContext } from 'react';

export interface EmrTooltipContextValue {
  readonly content: string;
  readonly disabled: boolean;
  readonly onLongPress: () => void;
}

export const EmrTooltipContext = createContext<EmrTooltipContextValue | null>(null);
