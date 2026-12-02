/**
 * Pure L1 tooltip helper bridge for @drguptavivek/emr-react.
 * Delegates directly to the framework-neutral controller mechanics so `.tsx`
 * modules keep type-only controller imports per architecture.spec.ts.
 */
export {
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
} from '@drguptavivek/emr-controller';
