import { html, css, svg, nothing, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { resolveEmrIconButtonActionPreset, type EmrIconButtonAction } from '@drguptavivek/emr-controller';
import {
  EMR_TOOLTIP_FOCUSABLE_SELECTOR,
  EMR_TOOLTIP_TOUCH_LONG_PRESS_MS,
  canClearEmrSegmentedControl,
  clearCheckboxGroupValue,
  computeEmrTooltipPlacement,
  computeSelectAllState,
  createInitialEmrTooltipState,
  formatCheckboxSelectionCount,
  formatEmrSegmentedBadge,
  groupOptions,
  isCheckboxOptionBlockedByMax,
  isCheckboxOptionLocked,
  isEmrSegmentedOptionDisabled,
  isEmrTooltipOpen,
  mergeEmrAriaDescribedBy,
  moveEmrSegmentedFocusIndex,
  normalizeCheckboxGroupVariant,
  normalizeEmrSegmentedOrientation,
  normalizeEmrSegmentedShape,
  normalizeEmrSegmentedSize,
  normalizeEmrSegmentedVariant,
  normalizeEmrTooltipContent,
  reduceEmrTooltipState,
  removeEmrAriaDescribedBy,
  resolveEmrSegmentedSelectAction,
  resolveEmrSegmentedTabStopValue,
  resolveEmrSegmentedValidationState,
  toggleCheckboxGroupValue,
  toggleSelectAllValues,
  type EmrBadge,
  type EmrCheckboxGroupLabelPlacement,
  type EmrCheckboxGroupOrientation,
  type EmrCheckboxGroupSize,
  type EmrCheckboxGroupVariant,
  type EmrFileSelectionItem,
  type EmrOption,
  type EmrSegmentedOption,
  type EmrSegmentedOrientation,
  type EmrSegmentedShape,
  type EmrSegmentedSize,
  type EmrSegmentedVariant,
  type EmrTone,
  type EmrTooltipEvent,
  type EmrTooltipPlacement,
} from '@drguptavivek/emr-controller';
import { EmrLitElement, defineEmrElement, emrShadowStyles } from './foundations.js';
import { renderEmrSvgIcon, type EmrLitIconName } from './icons.js';
import { resolveIconButtonGlyph } from './l1-icon-glyphs.generated.js';
import { EmrButtonFormAction } from './l1-button-form-action.js';

let l1ExtraIdSeq = 0;
const nextL1ExtraId = (prefix: string): string => `${prefix}-${++l1ExtraIdSeq}`;

const l1ExtraStyles = css`
  .icon-btn {
    position: relative;
    width: var(--emr-control-height);
    min-width: 44px;
    min-height: 44px;
    padding: 0;
  }
  .icon-btn .emr-btn__label {
    min-width: 0;
    max-width: 100%;
  }
  .icon-btn__fallback {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: var(--emr-text-md);
  }
  .icon-btn.emr-btn--sm {
    width: 44px;
    height: 44px;
  }
  .icon-btn.emr-btn--lg {
    width: 48px;
    height: 48px;
  }
  .icon-btn.icon-btn--primitive:not(.emr-btn--lg) {
    width: max(44px, var(--emr-control-height, 44px));
    height: max(44px, var(--emr-control-height, 44px));
  }
  .icon-btn:focus {
    outline: 2px solid var(--emr-focus);
    outline-offset: -2px;
  }
  .icon-btn.emr-btn--danger {
    border-color: var(--emr-danger);
  }
  .icon-btn.emr-btn--danger:hover:not(:disabled):not([aria-pressed="true"]),
  .icon-btn.emr-btn--danger:active:not(:disabled):not([aria-pressed="true"]) {
    border-color: var(--emr-danger-hover, var(--emr-danger));
  }
  .emr-btn.icon-btn[aria-pressed="true"] {
    border-color: var(--emr-primary);
  }
  .icon-btn.emr-btn--ghost[aria-pressed="true"] {
    background: var(--emr-primary-soft);
    color: var(--emr-primary);
  }

  .segmented-track {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 3px;
    padding: 3px;
    border: 1px solid var(--emr-border);
    border-radius: 10px;
    background: var(--emr-surface-raised, var(--emr-surface-soft));
    max-width: 100%;
    transition: border-color 150ms ease, background-color 150ms ease;
  }
  .segmented-track--full-width {
    display: flex;
    width: 100%;
  }
  .segmented-track--full-width .segmented-item {
    flex: 1 1 0;
  }
  .segmented-track--vertical {
    flex-direction: column;
    align-items: stretch;
  }
  .segmented-track--vertical .segmented-item {
    width: 100%;
    justify-content: flex-start;
  }
  .segmented-track--outline {
    background: transparent;
  }
  .segmented-track--soft {
    background: color-mix(in srgb, var(--emr-surface-soft) 82%, var(--emr-primary) 8%);
    border-color: transparent;
  }
  .segmented-track--pill,
  .segmented-track--pill .segmented-item {
    border-radius: 9999px;
  }
  .segmented-track--invalid {
    border-color: var(--emr-danger);
  }
  .segmented-track--warning {
    border-color: var(--emr-warning);
  }
  .segmented-track--readonly {
    border-style: dashed;
  }
  .segmented-track--disabled {
    opacity: 0.56;
  }
  .segmented-item {
    min-height: 44px;
    min-width: 44px;
    max-width: 100%;
    padding: 6px 12px;
    border: 1px solid transparent;
    border-radius: var(--emr-radius-sm);
    background: transparent;
    color: var(--emr-text-muted, var(--emr-text));
    font: inherit;
    font-size: var(--emr-text-md);
    font-weight: var(--emr-weight-medium);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    cursor: pointer;
    transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease;
  }
  .segmented-track--sm .segmented-item {
    padding: 4px 10px;
    font-size: var(--emr-text-sm);
    gap: 4px;
  }
  .segmented-track--lg .segmented-item {
    min-height: 48px;
    min-width: 48px;
    padding: 8px 14px;
    font-size: var(--emr-text-md);
  }
  .segmented-item--has-desc {
    padding-top: 8px;
    padding-bottom: 8px;
  }
  .segmented-item:hover:not(:disabled):not([data-readonly="true"]):not([aria-checked="true"]) {
    background: var(--emr-surface);
    color: var(--emr-text);
  }
  .segmented-item:active:not(:disabled):not([data-readonly="true"]) {
    transform: scale(0.99);
  }
  .segmented-item[aria-checked="true"] {
    background: var(--emr-surface);
    border-color: var(--emr-primary-border);
    color: var(--emr-primary-contrast);
    font-weight: var(--emr-weight-bold);
  }
  .segmented-item[data-readonly="true"],
  .segmented-track--readonly .segmented-item {
    border-style: dashed;
    cursor: default;
  }
  .segmented-item[data-tone="info"][aria-checked="true"] {
    border-color: var(--emr-info);
    color: var(--emr-info);
  }
  .segmented-item[data-tone="success"][aria-checked="true"] {
    border-color: var(--emr-success);
    color: var(--emr-success);
  }
  .segmented-item[data-tone="warning"][aria-checked="true"] {
    border-color: var(--emr-warning);
    color: var(--emr-warning);
  }
  .segmented-item[data-tone="danger"][aria-checked="true"] {
    border-color: var(--emr-danger);
    color: var(--emr-danger);
  }
  .segmented-item:disabled {
    opacity: 0.52;
    cursor: not-allowed;
  }
  .segmented-content {
    display: inline-flex;
    flex-direction: column;
    align-items: flex-start;
    text-align: left;
    gap: 1px;
  }
  .segmented-desc {
    font-size: var(--emr-text-xs);
    font-weight: 400;
    color: var(--emr-text-muted);
    line-height: 1.25;
  }
  @media (prefers-reduced-motion: reduce) {
    .segmented-track,
    .segmented-item {
      transition: none;
    }
    .segmented-item:active:not(:disabled):not([data-readonly="true"]) {
      transform: none;
    }
  }
  .segmented-item:focus-visible,
  .input-affix-btn:focus-visible,
  .stepper-action-btn:focus-visible,
  .checkbox-row-btn:focus-visible,
  .page-btn:focus-visible,
  .drop-zone:focus-visible {
    outline: 2px solid var(--emr-focus);
    outline-offset: -2px;
  }

  .input-shell {
    display: flex;
    align-items: stretch;
    min-height: var(--emr-control-height);
    border: 1px solid var(--emr-border);
    border-radius: var(--emr-radius);
    background: var(--emr-surface);
    overflow: hidden;
  }
  .input-shell--invalid {
    border-color: var(--emr-danger);
  }
  .input-shell--readonly {
    background: var(--emr-surface-soft);
  }
  .input-shell:focus-within {
    outline: 2px solid var(--emr-focus);
    outline-offset: -2px;
  }
  .input-leading {
    width: 40px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--emr-text-muted);
    flex-shrink: 0;
  }
  .input-bare {
    flex: 1;
    min-width: 0;
    min-height: 42px;
    padding: 0 10px;
    border: 0;
    background: transparent;
    color: var(--emr-text);
    font: inherit;
    font-size: var(--emr-text-md);
    text-align: left;
    outline: none;
    -webkit-appearance: none;
    appearance: none;
  }
  .input-bare[type="search"] {
    padding-inline-start: 0;
    font-variant-numeric: normal;
    font-feature-settings: var(--emr-font-features, normal);
  }
  .input-bare::-webkit-search-cancel-button,
  .input-bare::-webkit-search-decoration {
    -webkit-appearance: none;
    appearance: none;
  }
  .input-affix-btn {
    min-width: 44px;
    min-height: 44px;
    padding: 0 10px;
    border: 0;
    border-left: 1px solid var(--emr-border);
    background: var(--emr-surface-soft);
    color: var(--emr-text);
    font: inherit;
    font-size: var(--emr-text-xs);
    font-weight: var(--emr-weight-semibold);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    cursor: pointer;
    flex-shrink: 0;
  }
  .input-affix-btn:hover:not(:disabled) {
    background: var(--emr-primary-hover);
  }
  .input-affix-btn--clear {
    border-left: 0;
    background: transparent;
    color: var(--emr-text-muted);
  }
  .input-affix-btn--clear:hover:not(:disabled) {
    background: transparent;
    color: var(--emr-text);
  }
  .password-reveal {
    min-width: 56px;
    color: var(--emr-text-muted);
    font-weight: var(--emr-weight-bold);
  }
  .textarea-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  textarea.emr-control {
    width: 100%;
    max-width: 100%;
    min-height: 88px;
    resize: both;
  }
  .textarea-counter {
    color: var(--emr-text-muted);
    font-size: var(--emr-text-xs);
    font-variant-numeric: tabular-nums;
    margin-left: auto;
  }
  .input-affix-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .stepper-box {
    display: inline-flex;
    align-items: stretch;
    min-height: var(--emr-control-height);
    border: 1px solid var(--emr-border);
    border-radius: var(--emr-radius);
    background: var(--emr-surface);
    overflow: hidden;
    max-width: 100%;
  }
  .stepper-box--invalid {
    border-color: var(--emr-danger);
  }
  .stepper-action-btn {
    width: 44px;
    min-width: 44px;
    min-height: 44px;
    border: 0;
    background: var(--emr-surface-soft);
    color: var(--emr-text);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    padding: 0;
  }
  .stepper-action-btn:hover:not(:disabled) {
    background: var(--emr-primary-hover);
  }
  .stepper-action-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .stepper-field {
    width: 96px;
    min-width: 64px;
    border: 0;
    background: transparent;
    color: var(--emr-text);
    text-align: center;
    font: inherit;
    font-size: var(--emr-text-md);
    font-variant-numeric: tabular-nums;
    outline: none;
  }
  .stepper-row {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .checkbox-group-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .checkbox-group-list--horizontal {
    flex-direction: row;
    flex-wrap: wrap;
  }
  .checkbox-group-list--grid {
    display: grid;
    grid-template-columns: repeat(var(--cols, 2), minmax(0, 1fr));
    gap: 8px;
  }
  @media (max-width: 480px) {
    .checkbox-group-list--grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .checkbox-group-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .checkbox-group-actions {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .checkbox-group-actions .clear-inline-btn {
    gap: 6px;
    font-weight: var(--emr-weight-medium);
  }
  .checkbox-group-actions .clear-inline-btn:disabled {
    opacity: 0.52;
    cursor: not-allowed;
  }
  .checkbox-group-count {
    font-size: var(--emr-text-xs);
    font-weight: var(--emr-weight-medium);
    color: var(--emr-text-muted);
    font-variant-numeric: tabular-nums;
  }
  .checkbox-group-section-label {
    font-size: var(--emr-text-xs);
    font-weight: var(--emr-weight-bold);
    color: var(--emr-text-muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    margin-top: 4px;
    grid-column: 1 / -1;
  }
  .checkbox-row-btn {
    min-height: 44px;
    min-width: 44px;
    padding: 8px 12px;
    border: 1px solid var(--emr-border);
    border-radius: var(--emr-radius);
    background: var(--emr-surface);
    color: var(--emr-text);
    font: inherit;
    font-size: var(--emr-text-sm);
    font-weight: var(--emr-weight-medium);
    display: inline-flex;
    align-items: center;
    gap: 10px;
    cursor: pointer;
    text-align: left;
  }
  .checkbox-row-btn--inline {
    width: fit-content;
    max-width: 100%;
    padding: 8px 2px;
    border-color: transparent;
    background: transparent;
  }
  .checkbox-row-btn--card {
    padding: 10px 14px;
    align-items: flex-start;
  }
  .checkbox-row-btn--chip {
    border-radius: 999px;
  }
  .checkbox-row-btn--sm {
    font-size: var(--emr-text-sm);
    gap: 8px;
    padding: 6px 10px;
  }
  .checkbox-row-btn--sm .checkbox-box {
    width: 16px;
    height: 16px;
  }
  .checkbox-row-btn--label-start {
    flex-direction: row-reverse;
    justify-content: flex-end;
  }
  .checkbox-row-btn--space-between {
    flex-direction: row-reverse;
    justify-content: space-between;
    width: 100%;
  }
  .checkbox-row-copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .checkbox-row-title {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .checkbox-row-desc {
    color: var(--emr-text-muted);
    font-size: var(--emr-text-xs);
    font-weight: var(--emr-weight-medium);
  }
  .emr-badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 20px;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: var(--emr-text-2xs);
    font-weight: var(--emr-weight-bold);
    line-height: 1;
    white-space: nowrap;
  }
  .emr-badge--neutral {
    background: var(--emr-surface-soft);
    color: var(--emr-text-muted);
  }
  .emr-badge--info {
    background: color-mix(in srgb, var(--emr-info) 14%, transparent);
    color: var(--emr-info);
  }
  .emr-badge--success {
    background: color-mix(in srgb, var(--emr-success) 14%, transparent);
    color: var(--emr-success);
  }
  .emr-badge--warning {
    background: color-mix(in srgb, var(--emr-warning) 14%, transparent);
    color: var(--emr-warning);
  }
  .emr-badge--danger {
    background: color-mix(in srgb, var(--emr-danger) 14%, transparent);
    color: var(--emr-danger);
  }
  .checkbox-row-btn[aria-checked="true"]:not(.checkbox-row-btn--inline),
  .checkbox-row-btn[aria-checked="mixed"]:not(.checkbox-row-btn--inline) {
    border-color: var(--emr-primary);
    background: var(--emr-primary-soft);
    color: var(--emr-primary-contrast);
  }
  .checkbox-row-btn--invalid:not(.checkbox-row-btn--inline) {
    border-color: var(--emr-danger);
  }
  .checkbox-row-btn--warning:not(.checkbox-row-btn--inline):not(.checkbox-row-btn--invalid) {
    border-color: var(--emr-warning);
  }
  .checkbox-row-btn--readonly:not(.checkbox-row-btn--inline):not([aria-checked="true"]) {
    background: var(--emr-surface-soft);
    border-style: dashed;
    cursor: default;
  }
  .checkbox-row-btn--readonly {
    cursor: default;
  }
  .checkbox-row-btn--tone-info[aria-checked="true"]:not(.checkbox-row-btn--inline) {
    border-color: var(--emr-info);
    background: color-mix(in srgb, var(--emr-info) 10%, var(--emr-surface));
  }
  .checkbox-row-btn--tone-success[aria-checked="true"]:not(.checkbox-row-btn--inline) {
    border-color: var(--emr-success);
    background: color-mix(in srgb, var(--emr-success) 10%, var(--emr-surface));
  }
  .checkbox-row-btn--tone-warning[aria-checked="true"]:not(.checkbox-row-btn--inline) {
    border-color: var(--emr-warning);
    background: color-mix(in srgb, var(--emr-warning) 10%, var(--emr-surface));
  }
  .checkbox-row-btn--tone-danger[aria-checked="true"]:not(.checkbox-row-btn--inline) {
    border-color: var(--emr-danger);
    background: color-mix(in srgb, var(--emr-danger) 10%, var(--emr-surface));
  }
  .checkbox-row-btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
  .checkbox-box {
    width: 18px;
    height: 18px;
    border: 1.5px solid var(--emr-border);
    border-radius: 4px;
    background: var(--emr-surface);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .checkbox-row-btn[aria-checked="true"] .checkbox-box,
  .checkbox-row-btn[aria-checked="mixed"] .checkbox-box {
    border-color: var(--emr-primary);
    background: var(--emr-primary);
    color: var(--emr-on-primary);
  }
  .clear-inline-btn {
    min-width: 44px;
    min-height: 44px;
    padding: 0 10px;
    border: 1px solid var(--emr-border);
    border-radius: var(--emr-radius);
    background: var(--emr-surface-soft);
    color: var(--emr-text-muted);
    font: inherit;
    font-size: var(--emr-text-xs);
    font-weight: var(--emr-weight-semibold);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    cursor: pointer;
    flex-shrink: 0;
  }
  .clear-inline-btn:hover:not(:disabled) {
    background: var(--emr-primary-soft);
    color: var(--emr-primary);
  }

  .pagination-nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
  }
  .pagination-controls {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }
  .page-btn {
    min-width: 44px;
    min-height: 44px;
    padding: 0 12px;
    border: 1px solid var(--emr-border);
    border-radius: var(--emr-radius);
    background: var(--emr-surface);
    color: var(--emr-text);
    font: inherit;
    font-size: var(--emr-text-sm);
    font-weight: var(--emr-weight-medium);
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .page-btn[aria-current="page"] {
    border-color: var(--emr-primary);
    background: var(--emr-primary-soft);
    color: var(--emr-primary-contrast);
    font-weight: var(--emr-weight-bold);
  }
  .page-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .page-size-select {
    width: auto;
    min-width: 112px;
    min-height: 44px;
    height: 44px;
    padding: 0 10px;
    border: 1px solid var(--emr-border);
    border-radius: var(--emr-radius);
    background: var(--emr-surface);
    color: var(--emr-text);
    font: inherit;
    font-size: var(--emr-text-sm);
    box-sizing: border-box;
  }

  .dialog-backdrop {
    position: fixed;
    inset: 0;
    z-index: 10000;
    background: var(--emr-backdrop);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }
  .dialog-surface {
    width: 100%;
    max-height: calc(100vh - 32px);
    overflow: auto;
    border: 1px solid var(--emr-border);
    border-radius: var(--emr-radius-lg);
    background: var(--emr-surface);
    color: var(--emr-text);
    box-shadow: var(--emr-shadow);
    padding: 20px;
    display: grid;
    gap: 14px;
  }
  .dialog-surface--sm { max-width: 400px; }
  .dialog-surface--md { max-width: 560px; }
  .dialog-surface--lg { max-width: 780px; }
  .dialog-surface--fullscreen {
    max-width: 100%;
    height: calc(100vh - 32px);
  }
  .dialog-footer {
    display: flex;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: 8px;
  }

  .popover-root {
    position: relative;
    display: inline-block;
  }
  .popover-trigger {
    display: inline-flex;
  }
  .popover-panel {
    position: absolute;
    top: calc(100% + 6px);
    z-index: 9999;
    min-width: 200px;
    padding: 12px;
    border: 1px solid var(--emr-border);
    border-radius: var(--emr-radius);
    background: var(--emr-surface);
    color: var(--emr-text);
    box-shadow: var(--emr-shadow);
  }
  .popover-panel--start { left: 0; }
  .popover-panel--end { right: 0; }

  .tooltip-root {
    position: relative;
    display: inline-flex;
    align-items: center;
  }
  .tooltip-bubble {
    position: absolute;
    bottom: calc(100% + 6px);
    left: 0;
    transform: translateX(var(--emr-tooltip-offset-x, 0px));
    z-index: 10000;
    width: max-content;
    max-width: min(260px, calc(100vw - 16px));
    box-sizing: border-box;
    padding: 6px 10px;
    border-radius: 6px;
    border: 1px solid var(--emr-border);
    background: var(--emr-text);
    color: var(--emr-surface);
    font-size: var(--emr-text-xs);
    font-weight: var(--emr-weight-medium);
    line-height: 1.4;
    white-space: normal;
    pointer-events: auto;
    box-shadow: var(--emr-shadow);
  }
  .tooltip-bubble[hidden] {
    display: none;
  }
  .tooltip-bubble::before {
    content: '';
    position: absolute;
    inset-inline: 0;
    top: 100%;
    height: 8px;
  }
  .tooltip-bubble--below {
    bottom: auto;
    top: calc(100% + 6px);
  }
  .tooltip-bubble--below::before {
    top: auto;
    bottom: 100%;
  }

  .progress-track {
    width: 100%;
    height: 10px;
    border-radius: 999px;
    background: var(--emr-surface-soft);
    border: 1px solid var(--emr-border);
    overflow: hidden;
  }
  .progress-fill {
    height: 100%;
    border-radius: 999px;
    background: var(--emr-primary);
    transition: width 160ms ease;
  }
  .progress-fill--neutral { background: var(--emr-primary); }
  .progress-fill--info { background: var(--emr-info); }
  .progress-fill--success { background: var(--emr-success); }
  .progress-fill--warning { background: var(--emr-warning); }
  .progress-fill--danger { background: var(--emr-danger); }
  .progress-fill--indeterminate {
    width: 40% !important;
    animation: emr-progress-slide 1.2s ease-in-out infinite;
  }
  @keyframes emr-progress-slide {
    0% { transform: translateX(-100%); }
    100% { transform: translateX(260%); }
  }

  .spinner-wrap {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }
  .spinner-ring {
    display: inline-block;
    border-radius: 999px;
    border: 2.5px solid var(--emr-border);
    border-top-color: var(--emr-primary);
    animation: emr-spin 0.8s linear infinite;
  }
  .spinner-ring--sm { width: 16px; height: 16px; border-width: 2px; }
  .spinner-ring--md { width: 24px; height: 24px; }
  .spinner-ring--lg { width: 36px; height: 36px; border-width: 3px; }
  .spinner-ring--neutral { border-top-color: var(--emr-primary); }
  .spinner-ring--info { border-top-color: var(--emr-info); }
  .spinner-ring--success { border-top-color: var(--emr-success); }
  .spinner-ring--warning { border-top-color: var(--emr-warning); }
  .spinner-ring--danger { border-top-color: var(--emr-danger); }
  @keyframes emr-spin {
    to { transform: rotate(360deg); }
  }

  .skeleton-stack {
    display: grid;
    gap: 8px;
  }
  .skeleton-block {
    display: block;
    background: var(--emr-surface-soft);
    border: 1px solid var(--emr-border);
    border-radius: var(--emr-radius-sm);
    animation: emr-pulse 1.4s ease-in-out infinite;
  }
  .skeleton-block--line {
    width: 100%;
    height: 14px;
  }
  .skeleton-block--rect {
    width: 100%;
    height: 64px;
    border-radius: var(--emr-radius);
  }
  .skeleton-block--circle {
    width: 40px;
    height: 40px;
    border-radius: 999px;
  }
  @keyframes emr-pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.5; }
  }

  .avatar {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 999px;
    overflow: hidden;
    font-weight: var(--emr-weight-bold);
    flex-shrink: 0;
    padding: 0;
  }
  .avatar--sm { width: 32px; height: 32px; font-size: var(--emr-text-xs); }
  .avatar--md { width: 40px; height: 40px; font-size: var(--emr-text-sm); }
  .avatar--lg { width: 52px; height: 52px; font-size: var(--emr-text-md); }
  .avatar img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .drop-zone {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
    padding: 10px 12px;
    border: 1.5px dashed var(--emr-border);
    border-radius: var(--emr-radius);
    background: var(--emr-surface);
  }
  .drop-zone--over {
    border-color: var(--emr-primary);
    background: var(--emr-primary-soft);
  }
  .drop-zone--disabled {
    opacity: 0.55;
  }
`;

/** 1. EmrTextareaElement (`emr-textarea`) */
export class EmrTextareaElement extends EmrLitElement {
  static override styles = [emrShadowStyles, l1ExtraStyles];

  private readonly fallbackId = nextL1ExtraId('emr-textarea');

  @property({ type: String }) controlId = '';
  @property({ type: String }) label = '';
  @property({ type: Boolean }) labelHidden = false;
  @property({ type: String }) value: string | null = null;
  @property({ type: Number }) rows = 4;
  @property({ type: Number }) maxLength?: number;
  @property({ type: Boolean }) autoResize = false;
  @property({ type: String }) placeholder = '';
  @property({ type: String }) hint = '';
  @property({ type: String }) error = '';
  @property({ type: Boolean }) required = false;
  @property({ type: Boolean }) readOnly = false;
  @property({ type: Boolean }) disabled = false;

  private get locked(): boolean {
    return this.readOnly || this.disabled;
  }

  protected override updated(changed: PropertyValues<this>): void {
    if (this.autoResize && (changed.has('value') || changed.has('autoResize'))) {
      this.syncAutoHeight();
    }
  }

  private syncAutoHeight(): void {
    const area = this.shadowRoot?.querySelector<HTMLTextAreaElement>('textarea');
    if (!area || !this.autoResize) return;
    area.style.height = 'auto';
    if (area.scrollHeight > 0) {
      area.style.height = `${area.scrollHeight}px`;
    }
  }

  override render() {
    const id = this.controlId || this.fallbackId;
    const msgId = `${id}-message`;
    const currentText = this.value ?? '';
    const textarea = html`<textarea
      id=${id}
      part="control"
      class="emr-control"
      rows=${this.rows}
      maxlength=${this.maxLength ?? nothing}
      placeholder=${this.placeholder}
      .value=${this.locked ? live(currentText) : currentText}
      ?readonly=${this.readOnly}
      ?disabled=${this.disabled}
      ?required=${this.required}
      aria-label=${this.labelHidden && this.label ? this.label : nothing}
      aria-invalid=${this.error ? 'true' : nothing}
      aria-describedby=${!this.labelHidden && (this.error || this.hint) ? msgId : nothing}
      @blur=${(e: Event) => {
        (e.target as HTMLTextAreaElement).value = this.value ?? '';
        this.dispatchEvent(new CustomEvent('blurred', { bubbles: true, composed: true }));
      }}
      @input=${(e: Event) => {
        if (this.locked) {
          (e.target as HTMLTextAreaElement).value = this.value ?? '';
          return;
        }
        if (this.autoResize) this.syncAutoHeight();
        const raw = (e.target as HTMLTextAreaElement).value;
        this.emitValueChange(raw === '' ? null : raw);
      }}
    ></textarea>`;

    if (this.labelHidden) return textarea;

    return html`<div class="emr-field" part="field">
      ${this.label
        ? html`<label class="emr-label" for=${id}>${this.label}${this.required ? html`<span class="emr-error" aria-hidden="true"> *</span>` : nothing}</label>`
        : nothing}
      ${textarea}
      <div class="textarea-footer">
        ${this.error
          ? html`<span id=${msgId} class="emr-error" role="alert">${this.error}</span>`
          : this.hint
            ? html`<span id=${msgId} class="emr-hint">${this.hint}</span>`
            : html`<span></span>`}
        ${this.maxLength !== undefined
          ? html`<span class="textarea-counter">${currentText.length} / ${this.maxLength}</span>`
          : nothing}
      </div>
    </div>`;
  }
}

/** 2. EmrIconButton (`emr-icon-button`) */
export class EmrIconButton extends EmrLitElement {
  static override styles = [emrShadowStyles, l1ExtraStyles];

  static formAssociated = true;
  private readonly formInternals = this.attachInternals?.();
  @state() private formDisabled = false;

  @property({ type: String }) controlId = '';
  @property({ attribute: 'aria-label', reflect: true }) override ariaLabel: string | null = null;
  @property({ type: String }) action?: EmrIconButtonAction;
  @property({ type: String }) icon?: string;
  @property({ type: String }) variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  @property({ type: String }) size: 'sm' | 'md' | 'lg' = 'md';
  @property({ type: Boolean }) pressed?: boolean;
  @property({ type: Boolean }) loading = false;
  @property({ type: Boolean }) disabled = false;
  @property({ type: String }) type: 'button' | 'submit' | 'reset' = 'button';

  private readonly formAction = new EmrButtonFormAction(
    this,
    () => ({ type: this.type, disabled: this.buttonInert }),
    () => this.emitActivation(),
  );

  formDisabledCallback(disabled: boolean): void {
    this.formDisabled = disabled;
  }

  get form(): HTMLFormElement | null {
    return this.formInternals?.form ?? null;
  }

  private get buttonInert(): boolean {
    return this.disabled || this.loading || this.formDisabled;
  }

  private emitActivation(): void {
    const action = this.action;
    this.dispatchEvent(new CustomEvent('clicked', { bubbles: true, composed: true }));
    if (action && resolveEmrIconButtonActionPreset(action)) {
      this.dispatchEvent(new CustomEvent<EmrIconButtonAction>('actionRequested', {
        detail: action,
        bubbles: true,
        composed: true,
      }));
    }
  }

  override render() {
    const preset = resolveEmrIconButtonActionPreset(this.action);
    const icon = this.icon ?? preset?.icon;
    const glyph = resolveIconButtonGlyph(icon);
    const ariaLabel = this.ariaLabel?.trim() || preset?.label;
    const variant = this.variant ?? preset?.variant ?? 'ghost';
    const inert = this.buttonInert;
    const classes = [
      'emr-btn',
      'icon-btn',
      'icon-btn--primitive',
      this.pressed && !inert ? 'emr-btn--pressed' : '',
      variant !== 'primary' ? `emr-btn--${variant}` : '',
      this.size !== 'md' ? `emr-btn--${this.size}` : '',
    ].filter(Boolean).join(' ');
    const iconSize = this.size === 'sm' ? 16 : this.size === 'lg' ? 22 : 18;

    return html`<button
      id=${this.controlId || nothing}
      part="button"
      type=${this.type}
      class=${classes}
      aria-label=${ariaLabel || nothing}
      aria-pressed=${this.pressed === undefined ? nothing : String(this.pressed)}
      aria-busy=${this.loading ? 'true' : nothing}
      ?disabled=${inert}
      @click=${(event: MouseEvent) => this.formAction.activate(event)}
    >
      <span class="emr-btn__label">
        <slot>
          ${glyph ? svg`
            <svg width=${iconSize} height=${iconSize} viewBox="0 0 24 24"
              fill=${glyph.filled ? 'currentColor' : 'none'} stroke="currentColor"
              stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"
              aria-hidden="true" focusable="false">
              ${glyph.paths.map(d => svg`<path d=${d}></path>`)}
            </svg>` : icon ? html`<span class="icon-btn__fallback" aria-hidden="true">${icon}</span>` : nothing}
        </slot>
      </span>
      ${this.loading ? html`
        <svg aria-hidden="true" class="emr-btn__spinner" part="spinner" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="4">
          <circle cx="16" cy="16" r="14" opacity="0.2"></circle>
          <circle cx="16" cy="16" r="14" stroke-dasharray="80" stroke-dashoffset="60"></circle>
        </svg>
      ` : nothing}
    </button>`;
  }
}

/** 3. EmrSegmentedControlElement (`emr-segmented-control`) */
export class EmrSegmentedControlElement extends EmrLitElement {
  static override styles = [emrShadowStyles, l1ExtraStyles];

  private readonly fallbackId = nextL1ExtraId('emr-segmented');
  private isFocusedInside = false;

  @property({ type: String }) controlId = '';
  @property({ type: String }) label = '';
  @property({ type: Boolean }) labelHidden = false;
  @property({ type: String }) override ariaLabel: string | null = '';
  @property({ type: String }) ariaLabelledBy = '';
  @property({ type: String }) ariaDescribedBy = '';
  @property({ attribute: false }) options: readonly EmrSegmentedOption[] = [];
  @property({ type: String }) value: string | null = null;
  @property({ type: String }) size: EmrSegmentedSize = 'md';
  @property({ type: String }) variant: EmrSegmentedVariant = 'default';
  @property({ type: String }) shape: EmrSegmentedShape = 'default';
  @property({ type: String }) orientation: EmrSegmentedOrientation = 'horizontal';
  @property({ type: Boolean }) fullWidth = false;
  @property({ type: String }) name = '';
  @property({ type: Boolean }) clearable = false;
  @property({ type: String }) clearLabel = 'Clear';
  @property({ type: Boolean }) allowDeselect = false;
  @property({ type: Boolean }) required = false;
  @property({ type: Boolean }) invalid = false;
  @property({ type: Boolean }) hasWarning = false;
  @property({ type: Boolean }) readOnly = false;
  @property({ type: Boolean }) disabled = false;
  @property({ type: String }) hint = '';
  @property({ type: String }) warning = '';
  @property({ type: String }) error = '';

  private clearSelection(): void {
    if (this.readOnly || this.disabled) return;
    this.dispatchEvent(new CustomEvent('cleared', { bubbles: true, composed: true }));
    this.emitValueChange(null);
  }

  private selectOption(opt: EmrSegmentedOption): void {
    const action = resolveEmrSegmentedSelectAction({
      option: opt,
      currentValue: this.value,
      allowDeselect: this.allowDeselect,
      groupDisabled: this.disabled,
      groupReadOnly: this.readOnly,
    });
    if (action.kind === 'select') {
      this.emitValueChange(action.value);
    } else if (action.kind === 'clear') {
      this.clearSelection();
    }
  }

  private onFocusIn = (): void => {
    if (!this.isFocusedInside) {
      this.isFocusedInside = true;
      this.dispatchEvent(new CustomEvent('focused', { bubbles: true, composed: true }));
    }
  };

  private onFocusOut = (event: FocusEvent): void => {
    const currentTarget = event.currentTarget as HTMLElement | null;
    const relatedTarget = event.relatedTarget as Node | null;
    if (currentTarget && relatedTarget && currentTarget.contains(relatedTarget)) {
      return;
    }
    if (this.isFocusedInside) {
      this.isFocusedInside = false;
      this.dispatchEvent(new CustomEvent('blurred', { bubbles: true, composed: true }));
    }
  };

  private onKeyDown = (event: KeyboardEvent, currentIndex: number, opt: EmrSegmentedOption): void => {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      this.selectOption(opt);
      return;
    }
    if (
      event.key !== 'ArrowLeft' &&
      event.key !== 'ArrowRight' &&
      event.key !== 'ArrowUp' &&
      event.key !== 'ArrowDown' &&
      event.key !== 'Home' &&
      event.key !== 'End'
    ) {
      return;
    }
    const nextIdx = moveEmrSegmentedFocusIndex(this.options, currentIndex, event.key, this.disabled);
    if (nextIdx < 0) return;
    const targetOpt = this.options[nextIdx];
    if (!targetOpt) return;
    event.preventDefault();
    const buttons = this.shadowRoot?.querySelectorAll<HTMLButtonElement>('button[role="radio"]');
    buttons?.[nextIdx]?.focus();
    if (!this.readOnly && !this.disabled && !targetOpt.readOnly) {
      this.emitValueChange(targetOpt.value);
    }
  };

  override render() {
    const id = this.controlId || this.fallbackId;
    const labelId = `${id}-label`;
    const hintId = `${id}-hint`;
    const warningId = `${id}-warning`;
    const errorId = `${id}-error`;

    const resolvedSize = normalizeEmrSegmentedSize(this.size);
    const resolvedVariant = normalizeEmrSegmentedVariant(this.variant);
    const resolvedShape = normalizeEmrSegmentedShape(this.shape);
    const resolvedOrientation = normalizeEmrSegmentedOrientation(this.orientation);
    const validation = resolveEmrSegmentedValidationState({
      error: this.error,
      warning: this.warning,
      invalid: this.invalid,
      hasWarning: this.hasWarning,
    });
    const showClear = canClearEmrSegmentedControl({
      clearable: this.clearable,
      value: this.value,
      disabled: this.disabled,
      readOnly: this.readOnly,
    });
    const tabStopValue = resolveEmrSegmentedTabStopValue(this.options, this.value, this.disabled);
    const describedByIds: string[] = [];
    if (this.ariaDescribedBy) describedByIds.push(this.ariaDescribedBy);
    if (this.hint) describedByIds.push(hintId);
    if (validation.hasWarning && this.warning) describedByIds.push(warningId);
    if (this.error) describedByIds.push(errorId);
    const describedBy = describedByIds.length ? describedByIds.join(' ') : nothing;

    const groupLabel = this.ariaLabel || this.label || 'Options';
    const trackClasses = [
      'segmented-track',
      resolvedSize === 'sm' ? 'segmented-track--sm' : '',
      resolvedSize === 'lg' ? 'segmented-track--lg' : '',
      resolvedVariant === 'outline' ? 'segmented-track--outline' : '',
      resolvedVariant === 'soft' ? 'segmented-track--soft' : '',
      resolvedShape === 'pill' ? 'segmented-track--pill' : '',
      resolvedOrientation === 'vertical' ? 'segmented-track--vertical' : '',
      this.fullWidth ? 'segmented-track--full-width' : '',
      validation.isInvalid ? 'segmented-track--invalid' : '',
      validation.hasWarning ? 'segmented-track--warning' : '',
      this.readOnly ? 'segmented-track--readonly' : '',
      this.disabled ? 'segmented-track--disabled' : '',
    ].filter(Boolean).join(' ');

    const clearBtn = showClear
      ? html`<button
          type="button"
          class="clear-inline-btn"
          data-clear-btn="true"
          data-emr-print="hide"
          aria-label=${`${this.clearLabel} ${groupLabel}`}
          @click=${() => this.clearSelection()}
        >${renderEmrSvgIcon('close', 14)}<span>${this.clearLabel}</span></button>`
      : nothing;

    const track = html`<div
      id=${id}
      role="radiogroup"
      part="track"
      class=${trackClasses}
      data-name=${this.name || nothing}
      data-invalid=${validation.isInvalid ? 'true' : nothing}
      data-warning=${validation.hasWarning ? 'true' : nothing}
      data-readonly=${this.readOnly ? 'true' : nothing}
      data-disabled=${this.disabled ? 'true' : nothing}
      aria-labelledby=${this.ariaLabelledBy || (!this.ariaLabel && !this.labelHidden && this.label ? labelId : nothing)}
      aria-label=${this.ariaLabel || (!this.ariaLabelledBy && (this.labelHidden || !this.label) ? (this.labelHidden ? groupLabel : 'Options') : nothing)}
      aria-required=${this.required ? 'true' : nothing}
      aria-disabled=${this.disabled ? 'true' : nothing}
      aria-orientation=${resolvedOrientation}
      aria-readonly=${this.readOnly ? 'true' : nothing}
      aria-invalid=${validation.isInvalid ? 'true' : nothing}
      aria-describedby=${describedBy}
    >
      ${this.options.map((opt, idx) => {
        const selected = this.value === opt.value;
        const optDisabled = isEmrSegmentedOptionDisabled(opt, this.disabled);
        const badge = formatEmrSegmentedBadge(opt.badge, opt.tone);
        return html`<button
          type="button"
          role="radio"
          class=${`segmented-item${opt.description ? ' segmented-item--has-desc' : ''}`}
          data-tone=${opt.tone || nothing}
          data-readonly=${opt.readOnly ? 'true' : nothing}
          aria-label=${opt.ariaLabel || nothing}
          aria-checked=${String(selected)}
          aria-readonly=${this.readOnly || opt.readOnly ? 'true' : nothing}
          tabindex=${tabStopValue === opt.value ? '0' : '-1'}
          ?disabled=${optDisabled}
          @click=${() => this.selectOption(opt)}
          @keydown=${(e: KeyboardEvent) => this.onKeyDown(e, idx, opt)}
        >
          ${opt.icon ? renderEmrSvgIcon(opt.icon as EmrLitIconName, resolvedSize === 'sm' ? 13 : 15) : nothing}
          <span class="segmented-content">
            <span>${opt.label}</span>
            ${opt.description ? html`<span class="segmented-desc">${opt.description}</span>` : nothing}
          </span>
          ${badge
            ? html`<span class=${`emr-badge emr-badge--sm emr-badge--${badge.tone} emr-badge--${badge.variant}`}>${badge.text}</span>`
            : nothing}
        </button>`;
      })}
    </div>`;

    return html`<div class="emr-field" part="field" @focusin=${this.onFocusIn} @focusout=${this.onFocusOut}>
      ${this.label || showClear
        ? html`<div class="emr-header">
            ${this.label
              ? html`<span id=${labelId} class=${`emr-label${this.labelHidden ? ' emr-sr-only' : ''}`}>
                  ${this.label}${this.required ? html`<span class="emr-error" aria-hidden="true"> *</span>` : nothing}
                </span>`
              : html`<span></span>`}
            ${clearBtn}
          </div>`
        : nothing}
      ${track}
      ${this.hint
        ? html`<span id=${hintId} class=${`emr-hint${this.labelHidden ? ' emr-sr-only' : ''}`}>${this.hint}</span>`
        : nothing}
      ${validation.hasWarning && this.warning
        ? html`<span id=${warningId} class=${`emr-warning${this.labelHidden ? ' emr-sr-only' : ''}`} role="status">${this.warning}</span>`
        : nothing}
      ${this.error
        ? html`<span id=${errorId} class=${`emr-error${this.labelHidden ? ' emr-sr-only' : ''}`} role="alert">${this.error}</span>`
        : nothing}
    </div>`;
  }
}

/** 4. EmrSearchInputElement (`emr-search-input`) */
export class EmrSearchInputElement extends EmrLitElement {
  static override styles = [emrShadowStyles, l1ExtraStyles];

  private readonly fallbackId = nextL1ExtraId('emr-search-input');

  @property({ type: String }) controlId = '';
  @property({ type: String }) label = '';
  @property({ type: Boolean }) labelHidden = false;
  @property({ type: String }) value: string | null = null;
  @property({ type: String }) placeholder = 'Search…';
  @property({ type: Boolean }) loading = false;
  @property({ type: Boolean }) readOnly = false;
  @property({ type: Boolean }) disabled = false;
  @property({ type: String }) hint = '';
  @property({ type: String }) error = '';

  private get locked(): boolean {
    return this.readOnly || this.disabled;
  }

  override render() {
    const id = this.controlId || this.fallbackId;
    const msgId = `${id}-message`;
    const current = this.value ?? '';
    const shellCls = [
      'input-shell',
      this.error ? 'input-shell--invalid' : '',
      this.readOnly ? 'input-shell--readonly' : '',
    ].filter(Boolean).join(' ');

    const shell = html`<div class=${shellCls} part="control">
      <span class="input-leading" aria-hidden="true">${renderEmrSvgIcon('search', 16)}</span>
      <input
        id=${id}
        class="input-bare"
        type="search"
        placeholder=${this.placeholder}
        .value=${this.locked ? live(current) : current}
        ?readonly=${this.readOnly}
        ?disabled=${this.disabled}
        aria-label=${this.labelHidden ? this.label || 'Search' : nothing}
        aria-invalid=${this.error ? 'true' : nothing}
        aria-describedby=${!this.labelHidden && (this.error || this.hint) ? msgId : nothing}
        @blur=${(e: Event) => {
          (e.target as HTMLInputElement).value = this.value ?? '';
        }}
        @keydown=${(e: KeyboardEvent) => {
          if (e.key === 'Enter' && !this.locked) {
            e.preventDefault();
            this.dispatchEvent(
              new CustomEvent<string>('submitted', {
                detail: (e.target as HTMLInputElement).value,
                bubbles: true,
                composed: true,
              }),
            );
          }
        }}
        @input=${(e: Event) => {
          if (this.locked) {
            (e.target as HTMLInputElement).value = this.value ?? '';
            return;
          }
          const raw = (e.target as HTMLInputElement).value;
          this.emitValueChange(raw === '' ? null : raw);
        }}
      />
      ${this.loading ? html`<span class="input-leading" role="status" aria-label="Searching">…</span>` : nothing}
      ${current.length > 0 && !this.locked
        ? html`<button
            type="button"
            class="input-affix-btn input-affix-btn--clear"
            aria-label="Clear search"
            @click=${() => {
              if (this.locked) return;
              this.emitValueChange(null);
              this.dispatchEvent(new CustomEvent('cleared', { bubbles: true, composed: true }));
            }}
          >${renderEmrSvgIcon('close', 14)}</button>`
        : nothing}
    </div>`;

    if (this.labelHidden) return shell;

    return html`<div class="emr-field" part="field">
      ${this.label ? html`<label class="emr-label" for=${id}>${this.label}</label>` : nothing}
      ${shell}
      ${this.error
        ? html`<span id=${msgId} class="emr-error" role="alert">${this.error}</span>`
        : this.hint
          ? html`<span id=${msgId} class="emr-hint">${this.hint}</span>`
          : nothing}
    </div>`;
  }
}

/** 5. EmrPasswordInputElement (`emr-password-input`) */
export class EmrPasswordInputElement extends EmrLitElement {
  static override styles = [emrShadowStyles, l1ExtraStyles];

  private readonly fallbackId = nextL1ExtraId('emr-password-input');

  @property({ type: String }) controlId = '';
  @property({ type: String }) label = '';
  @property({ type: Boolean }) labelHidden = false;
  @property({ type: String }) value: string | null = null;
  @property({ type: String }) placeholder = '';
  @property({ type: String }) autocomplete = 'current-password';
  @property({ type: Boolean }) required = false;
  @property({ type: Boolean }) readOnly = false;
  @property({ type: Boolean }) disabled = false;
  @property({ type: String }) hint = '';
  @property({ type: String }) error = '';

  @state() private revealed = false;

  private get locked(): boolean {
    return this.readOnly || this.disabled;
  }

  override render() {
    const id = this.controlId || this.fallbackId;
    const msgId = `${id}-message`;
    const current = this.value ?? '';
    const shellCls = [
      'input-shell',
      this.error ? 'input-shell--invalid' : '',
      this.readOnly ? 'input-shell--readonly' : '',
    ].filter(Boolean).join(' ');

    const shell = html`<div class=${shellCls} part="control">
      <input
        id=${id}
        class="input-bare"
        type=${this.revealed ? 'text' : 'password'}
        autocomplete=${this.autocomplete}
        placeholder=${this.placeholder}
        .value=${this.locked ? live(current) : current}
        ?readonly=${this.readOnly}
        ?disabled=${this.disabled}
        ?required=${this.required}
        aria-label=${this.labelHidden && this.label ? this.label : nothing}
        aria-invalid=${this.error ? 'true' : nothing}
        aria-describedby=${!this.labelHidden && (this.error || this.hint) ? msgId : nothing}
        @blur=${(e: Event) => {
          (e.target as HTMLInputElement).value = this.value ?? '';
          this.dispatchEvent(new CustomEvent('blurred', { bubbles: true, composed: true }));
        }}
        @input=${(e: Event) => {
          if (this.locked) {
            (e.target as HTMLInputElement).value = this.value ?? '';
            return;
          }
          const raw = (e.target as HTMLInputElement).value;
          this.emitValueChange(raw === '' ? null : raw);
        }}
      />
      <button
        type="button"
        class="input-affix-btn password-reveal"
        aria-label=${this.revealed ? 'Hide password' : 'Show password'}
        aria-pressed=${String(this.revealed)}
        ?disabled=${this.disabled}
        @click=${() => {
          if (!this.disabled) this.revealed = !this.revealed;
        }}
      >
        <span>${this.revealed ? 'Hide' : 'Show'}</span>
      </button>
    </div>`;

    if (this.labelHidden) return shell;

    return html`<div class="emr-field" part="field">
      ${this.label
        ? html`<label class="emr-label" for=${id}>${this.label}${this.required ? html`<span class="emr-error" aria-hidden="true"> *</span>` : nothing}</label>`
        : nothing}
      ${shell}
      ${this.error
        ? html`<span id=${msgId} class="emr-error" role="alert">${this.error}</span>`
        : this.hint
          ? html`<span id=${msgId} class="emr-hint">${this.hint}</span>`
          : nothing}
    </div>`;
  }
}

/** 6. EmrNumericStepperElement (`emr-numeric-stepper`) */
export class EmrNumericStepperElement extends EmrLitElement {
  static override styles = [emrShadowStyles, l1ExtraStyles];

  private readonly fallbackId = nextL1ExtraId('emr-numeric-stepper');

  @property({ type: String }) controlId = '';
  @property({ type: String }) label = '';
  @property({ type: Boolean }) labelHidden = false;
  @property({ type: Number }) value: number | null = null;
  @property({ type: Number }) min?: number;
  @property({ type: Number }) max?: number;
  @property({ type: Number }) step = 1;
  @property({ type: Number }) precision?: number;
  @property({ type: String }) unit = '';
  @property({ type: Boolean }) required = false;
  @property({ type: Boolean }) readOnly = false;
  @property({ type: Boolean }) disabled = false;
  @property({ type: String }) hint = '';
  @property({ type: String }) error = '';

  private draft?: { text: string; base: number | null; parsed: number | null | undefined };

  private get locked(): boolean {
    return this.readOnly || this.disabled;
  }

  private roundValue(raw: number): number {
    if (this.precision !== undefined && this.precision >= 0) {
      return Number(raw.toFixed(this.precision));
    }
    return Math.round(raw * 10000) / 10000;
  }

  private stepBy(dir: -1 | 1): void {
    if (this.locked) return;
    this.draft = undefined;
    const base = this.value ?? (this.min !== undefined && this.min > 0 ? this.min : 0);
    let next = this.roundValue(base + dir * (this.step || 1));
    if (this.min !== undefined && next < this.min) next = this.min;
    if (this.max !== undefined && next > this.max) next = this.max;
    this.emitValueChange(next);
  }

  override render() {
    if (this.locked) this.draft = undefined;
    if (this.draft && this.value !== this.draft.base && this.value !== this.draft.parsed) {
      this.draft = undefined;
    }
    const id = this.controlId || this.fallbackId;
    const msgId = `${id}-message`;
    const formatted =
      this.value == null
        ? ''
        : this.precision !== undefined && this.precision >= 0
          ? this.value.toFixed(this.precision)
          : String(this.value);
    const shown = this.locked
      ? formatted
      : this.draft && (this.value === this.draft.base || this.value === this.draft.parsed)
        ? this.draft.text
        : formatted;

    const atMin = this.min !== undefined && this.value !== null && this.value <= this.min;
    const atMax = this.max !== undefined && this.value !== null && this.value >= this.max;

    const row = html`<div class="stepper-row">
      <div class=${`stepper-box${this.error ? ' stepper-box--invalid' : ''}`} part="stepper">
        ${!this.readOnly
          ? html`<button
              type="button"
              class="stepper-action-btn"
              aria-label="Decrease value"
              ?disabled=${this.disabled || atMin}
              @click=${() => this.stepBy(-1)}
            >${renderEmrSvgIcon('minus', 16)}</button>`
          : nothing}
        <input
          id=${id}
          part="control"
          class="stepper-field"
          type="text"
          inputmode=${this.precision === 0 ? 'numeric' : 'decimal'}
          .value=${this.locked ? live(formatted) : shown}
          ?readonly=${this.readOnly}
          ?disabled=${this.disabled}
          ?required=${this.required}
          aria-label=${this.labelHidden && this.label ? this.label : nothing}
          aria-invalid=${this.error ? 'true' : nothing}
          aria-describedby=${!this.labelHidden && (this.error || this.hint) ? msgId : nothing}
          @blur=${(e: Event) => {
            this.draft = undefined;
            (e.target as HTMLInputElement).value = formatted;
          }}
          @input=${(e: Event) => {
            if (this.locked) {
              (e.target as HTMLInputElement).value = formatted;
              return;
            }
            const raw = (e.target as HTMLInputElement).value.trim();
            const parsed = raw === '' ? null : Number(raw);
            const valid = parsed === null || Number.isFinite(parsed);
            const clamped =
              parsed !== null && Number.isFinite(parsed)
                ? this.roundValue(
                    Math.min(
                      this.max ?? Number.POSITIVE_INFINITY,
                      Math.max(this.min ?? Number.NEGATIVE_INFINITY, parsed),
                    ),
                  )
                : parsed;
            this.draft = {
              text: (e.target as HTMLInputElement).value,
              base: this.value,
              parsed: valid ? clamped : undefined,
            };
            if (valid) {
              this.emitValueChange(clamped);
            }
          }}
        />
        ${!this.readOnly
          ? html`<button
              type="button"
              class="stepper-action-btn"
              aria-label="Increase value"
              ?disabled=${this.disabled || atMax}
              @click=${() => this.stepBy(1)}
            >${renderEmrSvgIcon('plus', 16)}</button>`
          : nothing}
      </div>
      ${this.unit ? html`<span class="emr-muted" aria-hidden="true">${this.unit}</span>` : nothing}
    </div>`;

    if (this.labelHidden) return row;

    return html`<div class="emr-field" part="field">
      ${this.label
        ? html`<label class="emr-label" for=${id}>${this.label}${this.required ? html`<span class="emr-error" aria-hidden="true"> *</span>` : nothing}</label>`
        : nothing}
      ${row}
      ${this.error
        ? html`<span id=${msgId} class="emr-error" role="alert">${this.error}</span>`
        : this.hint
          ? html`<span id=${msgId} class="emr-hint">${this.hint}</span>`
          : nothing}
    </div>`;
  }
}

/** 7. EmrCheckboxGroupElement (`emr-checkbox-group`) */
export class EmrCheckboxGroupElement extends EmrLitElement {
  static override styles = [emrShadowStyles, l1ExtraStyles];

  private readonly fallbackId = nextL1ExtraId('emr-checkbox-group');
  private isFocusedInside = false;

  @property({ type: String }) controlId = '';
  @property({ type: String }) label = '';
  @property({ type: String }) override ariaLabel: string | null = null;
  @property({ type: Boolean }) labelHidden = false;
  @property({ attribute: false }) options: readonly EmrOption[] = [];
  @property({ attribute: false }) value: readonly string[] = [];
  @property({ type: String }) orientation: EmrCheckboxGroupOrientation = 'vertical';
  @property({ type: Number }) columns = 2;
  @property({ type: String }) variant: EmrCheckboxGroupVariant | 'standard' = 'tile';
  @property({ type: String }) size: EmrCheckboxGroupSize = 'md';
  @property({ type: String }) labelPlacement: EmrCheckboxGroupLabelPlacement = 'end';
  @property({ type: Boolean }) showSelectAll = false;
  @property({ type: String }) selectAllLabel = 'Select all';
  @property({ attribute: false }) exclusiveValues: readonly string[] = [];
  @property({ type: Number }) minSelections?: number;
  @property({ type: Number }) maxSelections?: number;
  @property({ type: Boolean }) showSelectionCount = false;
  @property({ type: Boolean }) clearable = false;
  @property({ type: String }) clearLabel = 'Clear';
  @property({ type: Boolean }) required = false;
  @property({ type: Boolean }) readOnly = false;
  @property({ type: Boolean }) disabled = false;
  @property({ type: Boolean }) invalid = false;
  @property({ type: String }) hint = '';
  @property({ type: String }) warning = '';
  @property({ type: String }) error = '';

  private toggleOption(opt: EmrOption): void {
    if (this.readOnly || this.disabled || isCheckboxOptionLocked(opt)) return;
    const current = Array.isArray(this.value) ? this.value : [];
    const next = toggleCheckboxGroupValue(current, opt.value, this.options, {
      exclusiveValues: this.exclusiveValues,
      maxSelections: this.maxSelections,
    });
    this.emitValueChange(next);
  }

  private toggleSelectAll(): void {
    if (this.readOnly || this.disabled) return;
    const current = Array.isArray(this.value) ? this.value : [];
    const next = toggleSelectAllValues(current, this.options, {
      exclusiveValues: this.exclusiveValues,
      maxSelections: this.maxSelections,
    });
    this.emitValueChange(next);
  }

  private handleClear(): void {
    if (this.readOnly || this.disabled) return;
    const current = Array.isArray(this.value) ? this.value : [];
    const next = clearCheckboxGroupValue(current, this.options);
    this.emitValueChange(next);
    this.dispatchEvent(new CustomEvent('cleared', { bubbles: true, composed: true }));
  }

  private handleFocusIn(): void {
    if (!this.isFocusedInside) {
      this.isFocusedInside = true;
      this.dispatchEvent(new CustomEvent('focused', { bubbles: true, composed: true }));
    }
  }

  private handleFocusOut(event: FocusEvent): void {
    const currentTarget = event.currentTarget as HTMLElement | null;
    const relatedTarget = event.relatedTarget as Node | null;
    if (currentTarget && relatedTarget && currentTarget.contains(relatedTarget)) {
      return;
    }
    if (this.isFocusedInside) {
      this.isFocusedInside = false;
      this.dispatchEvent(new CustomEvent('blurred', { bubbles: true, composed: true }));
    }
  }

  private renderOptionBadge(opt: EmrOption) {
    const b: EmrBadge | string | undefined = opt.badge;
    if (!b) return nothing;
    const text = typeof b === 'string' ? b : b.label ?? (b.count !== undefined ? String(b.count) : '');
    if (!text) return nothing;
    const tone: EmrTone = (typeof b === 'object' && b?.tone) || opt.tone || 'neutral';
    return html`<span class=${`emr-badge emr-badge--${tone}`}>${text}</span>`;
  }

  override render() {
    const id = this.controlId || this.fallbackId;
    const msgId = `${id}-message`;
    const current = Array.isArray(this.value) ? this.value : [];
    const normalizedVariant = normalizeCheckboxGroupVariant(this.variant);
    const isInvalid = this.invalid || Boolean(this.error);
    const isWarning = !isInvalid && Boolean(this.warning);
    const listCls = [
      'checkbox-group-list',
      this.orientation === 'horizontal' ? 'checkbox-group-list--horizontal' : '',
      this.orientation === 'grid' ? 'checkbox-group-list--grid' : '',
    ].filter(Boolean).join(' ');
    const listStyle = this.orientation === 'grid' ? `--cols: ${Math.max(1, this.columns)};` : '';
    const selectedSet = new Set(current);
    const selectAllState = this.showSelectAll
      ? computeSelectAllState(current, this.options, this.exclusiveValues)
      : 'none';
    const hasClearable = this.options.some(
      (o) => selectedSet.has(o.value) && !isCheckboxOptionLocked(o)
    );
    const canClear = !this.readOnly && !this.disabled && hasClearable;
    const iconSize = this.size === 'sm' ? 11 : 12;
    const optionGroups = groupOptions(this.options);
    const variantCls =
      normalizedVariant === 'card'
        ? ' checkbox-row-btn--card'
        : normalizedVariant === 'chip'
          ? ' checkbox-row-btn--chip'
          : normalizedVariant === 'inline'
            ? ' checkbox-row-btn--inline'
            : '';
    const sizeCls = this.size === 'sm' ? ' checkbox-row-btn--sm' : '';
    const placementCls =
      this.labelPlacement === 'start'
        ? ' checkbox-row-btn--label-start'
        : this.labelPlacement === 'space-between'
          ? ' checkbox-row-btn--space-between'
          : '';
    const stateCls = `${isInvalid ? ' checkbox-row-btn--invalid' : ''}${isWarning ? ' checkbox-row-btn--warning' : ''}`;

    const group = html`<div
      id=${id}
      role="group"
      class="checkbox-group-list"
      data-orientation=${this.orientation}
      data-variant=${normalizedVariant}
      aria-label=${this.ariaLabel || this.label || 'Options'}
      aria-required=${this.required ? 'true' : nothing}
      aria-readonly=${this.readOnly ? 'true' : nothing}
      aria-invalid=${isInvalid ? 'true' : nothing}
      aria-describedby=${!this.labelHidden && (this.error || this.warning || this.hint) ? msgId : nothing}
      @focusin=${() => this.handleFocusIn()}
      @focusout=${(e: FocusEvent) => this.handleFocusOut(e)}
    >
      ${this.showSelectAll
        ? html`<button
            type="button"
            role="checkbox"
            data-select-all="true"
            class=${`checkbox-row-btn checkbox-row-btn--inline${this.readOnly ? ' checkbox-row-btn--readonly' : ''}${sizeCls}${placementCls}`}
            aria-checked=${selectAllState === 'mixed' ? 'mixed' : String(selectAllState === 'all')}
            aria-readonly=${this.readOnly ? 'true' : nothing}
            ?disabled=${this.disabled}
            @click=${() => this.toggleSelectAll()}
          >
            <span class="checkbox-box" aria-hidden="true">
              ${selectAllState === 'mixed'
                ? renderEmrSvgIcon('minus', iconSize)
                : selectAllState === 'all'
                  ? renderEmrSvgIcon('check', iconSize)
                  : nothing}
            </span>
            <span>${this.selectAllLabel}</span>
          </button>`
        : nothing}
      <div class=${listCls} style=${listStyle}>
        ${optionGroups.map((grp) => html`
          ${grp.label ? html`<div class="checkbox-group-section-label">${grp.label}</div>` : nothing}
          ${grp.options.map((opt) => {
            const checked = selectedSet.has(opt.value);
            const optReadOnly = this.readOnly || Boolean(opt.readOnly);
            const optDisabled =
              this.disabled ||
              Boolean(opt.disabled) ||
              isCheckboxOptionBlockedByMax(opt.value, current, this.maxSelections);
            const toneCls = opt.tone ? ` checkbox-row-btn--tone-${opt.tone}` : '';
            const btnCls = `checkbox-row-btn${optReadOnly ? ' checkbox-row-btn--readonly' : ''}${variantCls}${sizeCls}${placementCls}${stateCls}${toneCls}`;
            return html`<button
              type="button"
              role="checkbox"
              class=${btnCls}
              aria-checked=${String(checked)}
              aria-readonly=${optReadOnly ? 'true' : nothing}
              ?disabled=${optDisabled}
              @click=${() => this.toggleOption(opt)}
            >
              <span class="checkbox-box" aria-hidden="true">${checked ? renderEmrSvgIcon('check', iconSize) : nothing}</span>
              <span class="checkbox-row-copy">
                <span class="checkbox-row-title">
                  <span>${opt.label}</span>
                  ${this.renderOptionBadge(opt)}
                </span>
                ${opt.description ? html`<span class="checkbox-row-desc">${opt.description}</span>` : nothing}
              </span>
            </button>`;
          })}
        `)}
      </div>
    </div>`;

    if (this.labelHidden) return group;

    return html`<div class="emr-field" part="field">
      ${this.label || this.showSelectionCount || this.clearable
        ? html`<div class="checkbox-group-top">
            ${this.label
              ? html`<span class="emr-label">${this.label}${this.required ? html`<span class="emr-error" aria-hidden="true"> *</span>` : nothing}</span>`
              : html`<span></span>`}
            ${this.showSelectionCount || this.clearable
              ? html`<div class="checkbox-group-actions">
                  ${this.showSelectionCount
                    ? html`<span class="checkbox-group-count">${formatCheckboxSelectionCount(current, this.maxSelections)}</span>`
                    : nothing}
                  ${this.clearable
                    ? html`<button
                        type="button"
                        class="clear-inline-btn"
                        ?disabled=${!canClear}
                        aria-label=${`${this.clearLabel} ${this.label || 'selection'}`}
                        @click=${() => this.handleClear()}
                      >
                        ${renderEmrSvgIcon('close', 14)}
                        <span>${this.clearLabel}</span>
                      </button>`
                    : nothing}
                </div>`
              : nothing}
          </div>`
        : nothing}
      ${group}
      ${this.error
        ? html`<span id=${msgId} class="emr-error" role="alert">${this.error}</span>`
        : this.warning
          ? html`<span id=${msgId} class="emr-hint" role="status">${this.warning}</span>`
          : this.hint
            ? html`<span id=${msgId} class="emr-hint">${this.hint}</span>`
            : nothing}
    </div>`;
  }
}

/** 8. EmrPaginationElement (`emr-pagination`) */
export class EmrPaginationElement extends EmrLitElement {
  static override styles = [emrShadowStyles, l1ExtraStyles];

  @property({ type: Number }) page = 1;
  @property({ type: Number }) pageSize = 20;
  @property({ type: Number }) totalItems = 0;
  @property({ attribute: false }) pageSizeOptions: readonly number[] = [];
  @property({ type: String }) override ariaLabel: string | null = 'Pagination';
  @property({ type: Boolean }) disabled = false;

  private get totalPages(): number {
    const size = Math.max(1, this.pageSize || 20);
    return Math.max(1, Math.ceil(Math.max(0, this.totalItems) / size));
  }

  private emitPage(nextPage: number): void {
    if (this.disabled) return;
    const bounded = Math.min(this.totalPages, Math.max(1, nextPage));
    if (bounded === this.page) return;
    this.dispatchEvent(new CustomEvent<number>('pageChange', { detail: bounded, bubbles: true, composed: true }));
  }

  override render() {
    const totalPages = this.totalPages;
    const currentPage = Math.min(totalPages, Math.max(1, this.page || 1));
    const size = Math.max(1, this.pageSize || 20);
    const start = this.totalItems === 0 ? 0 : (currentPage - 1) * size + 1;
    const end = Math.min(this.totalItems, currentPage * size);

    const pages: number[] = [];
    const windowStart = Math.max(1, currentPage - 2);
    const windowEnd = Math.min(totalPages, windowStart + 4);
    for (let p = Math.max(1, windowEnd - 4); p <= windowEnd; p++) {
      pages.push(p);
    }

    return html`<nav class="pagination-nav" aria-label=${this.ariaLabel || 'Pagination'}>
      <span class="emr-muted">
        ${this.totalItems === 0 ? '0 items' : `${start}–${end} of ${this.totalItems}`}
      </span>
      <div class="pagination-controls">
        ${this.pageSizeOptions.length > 0
          ? html`<select
              class="emr-control page-size-select"
              aria-label="Items per page"
              .value=${live(String(this.pageSize))}
              ?disabled=${this.disabled}
              @change=${(e: Event) => {
                const select = e.target as HTMLSelectElement;
                const chosen = Number(select.value);
                select.value = String(this.pageSize);
                if (!this.disabled && Number.isFinite(chosen) && chosen > 0) {
                  this.dispatchEvent(
                    new CustomEvent<number>('pageSizeChange', { detail: chosen, bubbles: true, composed: true }),
                  );
                }
              }}
            >
              ${this.pageSizeOptions.map(
                opt => html`<option value=${String(opt)} ?selected=${opt === this.pageSize}>${opt} / page</option>`,
              )}
            </select>`
          : nothing}
        <button
          type="button"
          class="page-btn"
          aria-label="Previous page"
          ?disabled=${this.disabled || currentPage <= 1}
          @click=${() => this.emitPage(currentPage - 1)}
        >${renderEmrSvgIcon('chevron-left', 16)}</button>
        ${pages.map(
          p => html`<button
            type="button"
            class="page-btn"
            aria-label=${`Page ${p}`}
            aria-current=${p === currentPage ? 'page' : nothing}
            ?disabled=${this.disabled}
            @click=${() => this.emitPage(p)}
          >${p}</button>`,
        )}
        <button
          type="button"
          class="page-btn"
          aria-label="Next page"
          ?disabled=${this.disabled || currentPage >= totalPages}
          @click=${() => this.emitPage(currentPage + 1)}
        >${renderEmrSvgIcon('chevron-right', 16)}</button>
      </div>
    </nav>`;
  }
}

/** 9. EmrDialogElement (`emr-dialog`) */
export class EmrDialogElement extends EmrLitElement {
  static override styles = [emrShadowStyles, l1ExtraStyles];

  private readonly fallbackHeadingId = nextL1ExtraId('emr-dialog-title');

  @property({ type: Boolean }) open = false;
  @property({ type: String }) override title = '';
  @property({ type: String }) description = '';
  @property({ type: String }) size: 'sm' | 'md' | 'lg' | 'fullscreen' = 'md';
  @property({ type: String }) override role: string | null = 'dialog';
  @property({ type: Boolean }) dismissible = true;
  @property({ type: String }) headingId = '';

  private onDocumentKeyDown = (event: KeyboardEvent): void => {
    if (!this.open) return;
    if (event.key === 'Escape' && this.dismissible) {
      event.preventDefault();
      this.requestClose();
    }
  };

  override connectedCallback(): void {
    super.connectedCallback();
    if (typeof document !== 'undefined') {
      document.addEventListener('keydown', this.onDocumentKeyDown);
    }
  }

  override disconnectedCallback(): void {
    if (typeof document !== 'undefined') {
      document.removeEventListener('keydown', this.onDocumentKeyDown);
    }
    super.disconnectedCallback();
  }

  private requestClose(): void {
    if (!this.open || !this.dismissible) return;
    this.dispatchEvent(new CustomEvent('closeRequested', { bubbles: true, composed: true }));
  }

  private getFocusableElements(): HTMLElement[] {
    const selector =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const shadowFocusable = Array.from(this.shadowRoot?.querySelectorAll<HTMLElement>(selector) ?? []);
    const lightFocusable = Array.from(this.querySelectorAll<HTMLElement>(selector));
    return [...shadowFocusable, ...lightFocusable];
  }

  protected override updated(changed: PropertyValues<this>): void {
    if (changed.has('open') && this.open) {
      const focusable = this.getFocusableElements();
      const surface = this.shadowRoot?.querySelector<HTMLElement>('.dialog-surface');
      (focusable[0] ?? surface)?.focus();
    }
  }

  private onDialogKeyDown = (event: KeyboardEvent): void => {
    if (!this.open) return;
    if (event.key === 'Escape' && this.dismissible) {
      event.preventDefault();
      event.stopPropagation();
      this.requestClose();
      return;
    }
    if (event.key === 'Tab') {
      const focusable = this.getFocusableElements();
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const active = (this.shadowRoot?.activeElement ?? document.activeElement) as HTMLElement | null;
      if (event.shiftKey) {
        if (!active || active === first || !focusable.includes(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  override render() {
    if (!this.open) return nothing;
    const titleId = this.headingId || this.fallbackHeadingId;
    const descId = `${titleId}-desc`;
    const dialogRole = this.role === 'alertdialog' ? 'alertdialog' : 'dialog';

    return html`<div
      class="dialog-backdrop"
      part="backdrop"
      @click=${(e: MouseEvent) => {
        if (e.target === e.currentTarget && this.dismissible) {
          this.requestClose();
        }
      }}
      @keydown=${this.onDialogKeyDown}
    >
      <div
        class=${`dialog-surface dialog-surface--${this.size}`}
        part="dialog"
        role=${dialogRole}
        tabindex="-1"
        aria-modal="true"
        aria-labelledby=${this.title ? titleId : nothing}
        aria-label=${!this.title ? 'Dialog' : nothing}
        aria-describedby=${this.description ? descId : nothing}
      >
        <header class="emr-header">
          ${this.title ? html`<h3 id=${titleId} class="emr-title">${this.title}</h3>` : html`<span></span>`}
          ${this.dismissible
            ? html`<button
                type="button"
                class="emr-btn emr-btn--ghost icon-btn"
                aria-label="Close dialog"
                @click=${() => this.requestClose()}
              >${renderEmrSvgIcon('close', 18)}</button>`
            : nothing}
        </header>
        ${this.description ? html`<p id=${descId} class="emr-muted">${this.description}</p>` : nothing}
        <div class="dialog-body"><slot></slot></div>
        <footer class="dialog-footer"><slot name="footer"></slot></footer>
      </div>
    </div>`;
  }
}

/** 10. EmrPopoverElement (`emr-popover`) */
export class EmrPopoverElement extends EmrLitElement {
  static override styles = [emrShadowStyles, l1ExtraStyles];

  @property({ type: Boolean }) open = false;
  @property({ type: String }) label = 'Options';
  @property({ type: String }) align: 'start' | 'end' = 'start';

  private onOutsidePointerDown = (event: Event): void => {
    if (!this.open) return;
    if (!event.composedPath().includes(this)) {
      this.emitOpenChange(false);
    }
  };

  private onGlobalKeyDown = (event: KeyboardEvent): void => {
    if (this.open && event.key === 'Escape') {
      event.stopPropagation();
      this.emitOpenChange(false);
    }
  };

  override connectedCallback(): void {
    super.connectedCallback();
    if (typeof document !== 'undefined') {
      document.addEventListener('pointerdown', this.onOutsidePointerDown, true);
      document.addEventListener('keydown', this.onGlobalKeyDown, true);
    }
  }

  override disconnectedCallback(): void {
    if (typeof document !== 'undefined') {
      document.removeEventListener('pointerdown', this.onOutsidePointerDown, true);
      document.removeEventListener('keydown', this.onGlobalKeyDown, true);
    }
    super.disconnectedCallback();
  }

  private emitOpenChange(next: boolean): void {
    this.dispatchEvent(new CustomEvent<boolean>('openChange', { detail: next, bubbles: true, composed: true }));
  }

  override render() {
    return html`<div class="popover-root">
      <div
        class="popover-trigger"
        @click=${() => {
          this.emitOpenChange(!this.open);
        }}
      >
        <slot name="trigger"></slot>
      </div>
      ${this.open
        ? html`<div
            class=${`popover-panel popover-panel--${this.align === 'end' ? 'end' : 'start'}`}
            part="panel"
            role="dialog"
            aria-label=${this.label}
          >
            <slot></slot>
          </div>`
        : nothing}
    </div>`;
  }
}

const TOOLTIP_INTERNAL_DESC_SLOT = 'emr-internal-tooltip-description';

function findDeepFocusableElement(root: Element): HTMLElement | null {
  if (root instanceof HTMLElement && root.matches(EMR_TOOLTIP_FOCUSABLE_SELECTOR)) {
    return root;
  }
  if (root.shadowRoot) {
    const inner = root.shadowRoot.querySelector<HTMLElement>(EMR_TOOLTIP_FOCUSABLE_SELECTOR);
    if (inner) return inner;
    for (const child of Array.from(root.shadowRoot.children)) {
      const nested = findDeepFocusableElement(child);
      if (nested) return nested;
    }
  }
  if (typeof root.querySelector === 'function') {
    const direct = root.querySelector<HTMLElement>(EMR_TOOLTIP_FOCUSABLE_SELECTOR);
    if (direct) return direct;
  }
  for (const child of Array.from(root.children)) {
    const nested = findDeepFocusableElement(child);
    if (nested) return nested;
  }
  return null;
}

/** 11. EmrTooltipElement (`emr-tooltip`) */
export class EmrTooltipElement extends EmrLitElement {
  static override styles = [emrShadowStyles, l1ExtraStyles];

  private readonly fallbackId = nextL1ExtraId('emr-tooltip');

  @property({ type: String }) content = '';
  @property({ type: String }) controlId = '';
  @property({ type: Boolean }) disabled = false;

  @state() private tooltipState = createInitialEmrTooltipState();
  @state() private placement: EmrTooltipPlacement = 'top';
  @state() private offsetX = 0;

  private wiredTarget: HTMLElement | null = null;
  private wiredDescId: string | null = null;
  private wiredDescNode: HTMLSpanElement | null = null;
  private touchTimer: ReturnType<typeof setTimeout> | null = null;
  private placementRafId: number | null = null;
  private documentListenersAttached = false;
  private keydownListenerTarget: EventTarget | null = null;

  private get resolvedId(): string {
    return this.controlId || this.fallbackId;
  }

  private get normalizedContent(): string {
    return normalizeEmrTooltipContent(this.content);
  }

  private get hasContent(): boolean {
    return !this.disabled && this.normalizedContent.length > 0;
  }

  private get visible(): boolean {
    return isEmrTooltipOpen(this.tooltipState, this.content, this.disabled);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) {
      this.syncTriggerAccessibility();
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.cancelTouchTimer();
    this.cancelPlacementRaf();
    this.detachDocumentListeners();
    this.clearWiredTrigger();
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (changed.has('disabled') && this.disabled) {
      this.tooltipState = reduceEmrTooltipState(this.tooltipState, { type: 'disabled' });
    }
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.syncTriggerAccessibility();
    if (this.visible) {
      this.attachDocumentListeners();
    } else {
      this.detachDocumentListeners();
    }
  }

  private dispatchState(event: EmrTooltipEvent): void {
    this.tooltipState = reduceEmrTooltipState(this.tooltipState, event);
  }

  private readonly onDocumentKeyDown = (event: Event): void => {
    const keyEvent = event as KeyboardEvent;
    if (keyEvent.key === 'Escape' && this.visible) {
      keyEvent.stopPropagation();
      this.dispatchState({ type: 'escape' });
    }
  };

  private readonly onDocumentPointerDown = (event: PointerEvent): void => {
    if (!this.tooltipState.touchOpen) return;
    if (event.composedPath().includes(this)) return;
    this.dispatchState({ type: 'outsidePress' });
  };

  private attachDocumentListeners(): void {
    if (this.documentListenersAttached || typeof document === 'undefined') return;
    const keyTarget: EventTarget = this.ownerDocument?.defaultView ?? document;
    keyTarget.addEventListener('keydown', this.onDocumentKeyDown, true);
    document.addEventListener('pointerdown', this.onDocumentPointerDown);
    this.keydownListenerTarget = keyTarget;
    this.documentListenersAttached = true;
  }

  private detachDocumentListeners(): void {
    if (!this.documentListenersAttached || typeof document === 'undefined') return;
    (this.keydownListenerTarget ?? this.ownerDocument?.defaultView ?? document).removeEventListener(
      'keydown',
      this.onDocumentKeyDown,
      true,
    );
    document.removeEventListener('pointerdown', this.onDocumentPointerDown);
    this.keydownListenerTarget = null;
    this.documentListenersAttached = false;
  }

  private cancelTouchTimer(): void {
    if (this.touchTimer !== null) {
      clearTimeout(this.touchTimer);
      this.touchTimer = null;
    }
  }

  private cancelPlacementRaf(): void {
    if (this.placementRafId !== null) {
      this.ownerDocument?.defaultView?.cancelAnimationFrame?.(this.placementRafId);
      this.placementRafId = null;
    }
  }

  private onPointerEnter(): void {
    if (this.disabled) return;
    this.dispatchState({ type: 'pointerEnter' });
    this.updatePlacement();
  }

  private onPointerLeave(): void {
    this.dispatchState({ type: 'pointerLeave' });
  }

  private onFocusIn(event: FocusEvent): void {
    if (this.disabled) return;
    const focused = this.resolveFocusedTarget(event);
    this.syncTriggerAccessibility(focused);
    this.dispatchState({ type: 'focusIn' });
    this.updatePlacement();
  }

  private onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget;
    if (next instanceof Node && (this.contains(next) || this.shadowRoot?.contains(next))) {
      return;
    }
    this.dispatchState({ type: 'focusOut' });
  }

  private onTouchStart(): void {
    if (this.disabled) return;
    this.cancelTouchTimer();
    this.touchTimer = setTimeout(() => {
      this.touchTimer = null;
      this.dispatchState({ type: 'touchToggle' });
      this.updatePlacement();
    }, EMR_TOOLTIP_TOUCH_LONG_PRESS_MS);
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.visible) {
      event.stopPropagation();
      this.dispatchState({ type: 'escape' });
    }
  }

  private onSlotChange(): void {
    this.syncTriggerAccessibility();
  }

  private resolveFocusedTarget(event: FocusEvent): HTMLElement | null {
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [event.target];
    for (const node of path) {
      if (node === this || node === this.shadowRoot) break;
      if (node instanceof HTMLElement && !this.shadowRoot?.contains(node)) {
        return node;
      }
    }
    return null;
  }

  private findSlottedFocusableTarget(): HTMLElement | null {
    const slot = this.shadowRoot?.querySelector<HTMLSlotElement>('slot:not([name])');
    const assigned = slot ? slot.assignedElements({ flatten: true }) : Array.from(this.children);
    let pendingShadowHost: { updateComplete?: Promise<unknown> } | null = null;

    for (const el of assigned) {
      if (el.getAttribute('slot') === TOOLTIP_INTERNAL_DESC_SLOT) continue;
      const found = findDeepFocusableElement(el);
      if (found) return found;
      if (el.shadowRoot && 'updateComplete' in el) {
        pendingShadowHost = el as unknown as { updateComplete?: Promise<unknown> };
      }
    }

    if (pendingShadowHost?.updateComplete) {
      void Promise.resolve(pendingShadowHost.updateComplete).then(() => {
        if (this.isConnected) this.syncTriggerAccessibility();
      });
    }
    return null;
  }

  private syncTriggerAccessibility(preferred?: HTMLElement | null): void {
    if (!this.hasContent) {
      this.clearWiredTrigger();
      return;
    }

    const nextTarget =
      preferred && !this.shadowRoot?.contains(preferred)
        ? preferred
        : this.wiredTarget && this.wiredTarget.isConnected
          ? this.wiredTarget
          : this.findSlottedFocusableTarget();

    if (!nextTarget) {
      this.clearWiredTrigger();
      return;
    }

    const descId = `${this.resolvedId}-desc`;
    const targetRoot = nextTarget.getRootNode();
    const isShadowTarget = typeof ShadowRoot !== 'undefined' && targetRoot instanceof ShadowRoot;

    if (
      this.wiredTarget &&
      (this.wiredTarget !== nextTarget || this.wiredDescId !== descId)
    ) {
      this.clearWiredTrigger();
    }

    let descNode = this.wiredDescNode;
    const expectedParent: Node = isShadowTarget ? targetRoot : this;
    if (!descNode || descNode.parentNode !== expectedParent || descNode.id !== descId) {
      descNode?.remove();
      descNode = this.ownerDocument.createElement('span');
      descNode.id = descId;
      descNode.hidden = true;
      descNode.setAttribute('data-emr-tooltip-desc', this.resolvedId);
      if (!isShadowTarget) {
        descNode.setAttribute('slot', TOOLTIP_INTERNAL_DESC_SLOT);
      }
      expectedParent.appendChild(descNode);
    }

    if (descNode.textContent !== this.normalizedContent) {
      descNode.textContent = this.normalizedContent;
    }

    const merged = mergeEmrAriaDescribedBy(nextTarget.getAttribute('aria-describedby'), descId);
    if (merged && nextTarget.getAttribute('aria-describedby') !== merged) {
      nextTarget.setAttribute('aria-describedby', merged);
    }

    this.wiredTarget = nextTarget;
    this.wiredDescId = descId;
    this.wiredDescNode = descNode;
  }

  private clearWiredTrigger(): void {
    if (this.wiredTarget && this.wiredDescId) {
      const next = removeEmrAriaDescribedBy(
        this.wiredTarget.getAttribute('aria-describedby'),
        this.wiredDescId,
      );
      if (next) this.wiredTarget.setAttribute('aria-describedby', next);
      else this.wiredTarget.removeAttribute('aria-describedby');
    }
    this.wiredDescNode?.remove();
    this.wiredTarget = null;
    this.wiredDescId = null;
    this.wiredDescNode = null;
  }

  private updatePlacement(): void {
    const measure = () => {
      const target = this.wiredTarget ?? this.shadowRoot?.querySelector<HTMLElement>('.tooltip-root') ?? this;
      if (typeof target.getBoundingClientRect !== 'function') return;
      const triggerRect = target.getBoundingClientRect();
      const bubble = this.shadowRoot?.querySelector<HTMLElement>('.tooltip-bubble');
      const bubbleRect = bubble && !bubble.hidden ? bubble.getBoundingClientRect() : null;
      const view = this.ownerDocument?.defaultView;
      const result = computeEmrTooltipPlacement({
        triggerRect,
        viewportWidth: view?.innerWidth ?? 1280,
        viewportHeight: view?.innerHeight ?? 800,
        bubbleWidth: bubbleRect && bubbleRect.width > 0 ? bubbleRect.width : undefined,
        bubbleHeight: bubbleRect && bubbleRect.height > 0 ? bubbleRect.height : undefined,
      });
      if (this.placement !== result.placement) this.placement = result.placement;
      if (this.offsetX !== result.offsetX) this.offsetX = result.offsetX;
    };
    measure();
    this.cancelPlacementRaf();
    const view = this.ownerDocument?.defaultView;
    if (view?.requestAnimationFrame) {
      this.placementRafId = view.requestAnimationFrame(() => {
        this.placementRafId = null;
        if (this.isConnected && this.visible) measure();
      });
    }
  }

  override render() {
    const id = this.resolvedId;
    const text = this.normalizedContent;
    const visible = this.visible;

    return html`<span
      class="tooltip-root"
      @mouseenter=${this.onPointerEnter}
      @mouseleave=${this.onPointerLeave}
      @focusin=${this.onFocusIn}
      @focusout=${this.onFocusOut}
      @touchstart=${this.onTouchStart}
      @touchend=${this.cancelTouchTimer}
      @touchcancel=${this.cancelTouchTimer}
      @touchmove=${this.cancelTouchTimer}
      @keydown=${this.onKeyDown}
    >
      <slot @slotchange=${this.onSlotChange}></slot>
      <slot name=${TOOLTIP_INTERNAL_DESC_SLOT} hidden></slot>
      ${this.hasContent
        ? html`<span
            id=${id}
            role="tooltip"
            part="tooltip"
            data-placement=${this.placement}
            class=${`tooltip-bubble${this.placement === 'bottom' ? ' tooltip-bubble--below' : ''}`}
            style=${`--emr-tooltip-offset-x:${this.offsetX}px`}
            ?hidden=${!visible}
          >${text}</span>`
        : nothing}
    </span>`;
  }
}

/** 12. EmrProgressBarElement (`emr-progress-bar`) */
export class EmrProgressBarElement extends EmrLitElement {
  static override styles = [emrShadowStyles, l1ExtraStyles];

  @property({ type: String }) label = '';
  @property({ type: Number }) value: number | null = null;
  @property({ type: Number }) max = 100;
  @property({ type: Boolean }) indeterminate = false;
  @property({ type: String }) tone: EmrTone = 'info';
  @property({ type: String }) valueLabel = '';

  override render() {
    const safeMax = this.max > 0 ? this.max : 100;
    const pct =
      this.value == null
        ? 0
        : Math.min(100, Math.max(0, (this.value / safeMax) * 100));
    const displayValue =
      this.valueLabel ||
      (!this.indeterminate && this.value != null ? `${Math.round(pct)}%` : '');

    return html`<div class="emr-field" part="progress">
      ${this.label || displayValue
        ? html`<div class="emr-header">
            ${this.label ? html`<span class="emr-label">${this.label}</span>` : html`<span></span>`}
            ${displayValue ? html`<span class="emr-muted">${displayValue}</span>` : nothing}
          </div>`
        : nothing}
      <div
        class="progress-track"
        role="progressbar"
        aria-label=${this.label || 'Progress'}
        aria-valuemin="0"
        aria-valuemax=${String(safeMax)}
        aria-valuenow=${this.indeterminate || this.value == null ? nothing : String(this.value)}
        aria-valuetext=${this.valueLabel || nothing}
      >
        <div
          class=${`progress-fill progress-fill--${this.tone}${this.indeterminate ? ' progress-fill--indeterminate' : ''}`}
          style=${`width: ${pct}%;`}
        ></div>
      </div>
    </div>`;
  }
}

/** 13. EmrSpinnerElement (`emr-spinner`) */
export class EmrSpinnerElement extends EmrLitElement {
  static override styles = [emrShadowStyles, l1ExtraStyles];

  @property({ type: String }) label = 'Loading';
  @property({ type: String }) size: 'sm' | 'md' | 'lg' = 'md';
  @property({ type: String }) tone: EmrTone = 'info';

  override render() {
    return html`<span class="spinner-wrap" role="status" aria-label=${this.label}>
      <span class=${`spinner-ring spinner-ring--${this.size} spinner-ring--${this.tone}`} aria-hidden="true"></span>
      <span>${this.label}</span>
    </span>`;
  }
}

/** 14. EmrSkeletonElement (`emr-skeleton`) */
export class EmrSkeletonElement extends EmrLitElement {
  static override styles = [emrShadowStyles, l1ExtraStyles];

  @property({ type: String }) variant: 'line' | 'rect' | 'circle' = 'line';
  @property({ type: Number }) lines = 1;
  @property({ type: String }) width = '';
  @property({ type: String }) height = '';
  @property({ type: String }) override ariaLabel: string | null = 'Loading content';

  override render() {
    const customStyle = [
      this.width ? `width: ${this.width};` : '',
      this.height ? `height: ${this.height};` : '',
    ].filter(Boolean).join(' ');

    if (this.variant !== 'line') {
      return html`<div role="status" aria-busy="true" aria-label=${this.ariaLabel || 'Loading content'}>
        <span class=${`skeleton-block skeleton-block--${this.variant}`} style=${customStyle} aria-hidden="true"></span>
      </div>`;
    }

    const lineCount = Math.max(1, Math.floor(this.lines || 1));
    return html`<div class="skeleton-stack" role="status" aria-busy="true" aria-label=${this.ariaLabel || 'Loading content'}>
      ${Array.from({ length: lineCount }, (_, idx) => {
        const lineStyle = customStyle || (lineCount > 1 && idx === lineCount - 1 ? 'width: 72%;' : '');
        return html`<span class="skeleton-block skeleton-block--line" style=${lineStyle} aria-hidden="true"></span>`;
      })}
    </div>`;
  }
}

function deriveAvatarInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

/** 15. EmrAvatarElement (`emr-avatar`) */
export class EmrAvatarElement extends EmrLitElement {
  static override styles = [emrShadowStyles, l1ExtraStyles];

  @property({ type: String }) name = '';
  @property({ type: String }) initials = '';
  @property({ type: String }) imageUrl: string | null = null;
  @property({ type: String }) size: 'sm' | 'md' | 'lg' = 'md';
  @property({ type: String }) tone: EmrTone = 'neutral';

  @state() private imageFailed = false;

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('imageUrl')) {
      this.imageFailed = false;
    }
  }

  override render() {
    const resolvedInitials = (this.initials || deriveAvatarInitials(this.name)).slice(0, 3);
    const accessibleName = this.name || resolvedInitials || 'Avatar';
    const showImage = !!this.imageUrl && !this.imageFailed;

    return html`<span
      part="avatar"
      role="img"
      aria-label=${accessibleName}
      class=${`avatar avatar--${this.size} emr-badge--${this.tone}`}
    >
      ${showImage
        ? html`<img
            src=${this.imageUrl!}
            alt=${this.name}
            @error=${() => {
              this.imageFailed = true;
            }}
          />`
        : resolvedInitials
          ? html`<span aria-hidden="true">${resolvedInitials}</span>`
          : renderEmrSvgIcon('user', this.size === 'lg' ? 22 : 16)}
    </span>`;
  }
}

/** 16. EmrFileTriggerElement (`emr-file-trigger`) */
export class EmrFileTriggerElement extends EmrLitElement {
  static override styles = [emrShadowStyles, l1ExtraStyles];

  private readonly fallbackId = nextL1ExtraId('emr-file-trigger');

  @property({ type: String }) controlId = '';
  @property({ type: String }) label = '';
  @property({ type: Boolean }) labelHidden = false;
  @property({ type: String }) buttonLabel = 'Choose files';
  @property({ type: String }) dropHint = 'or drag and drop files here';
  @property({ type: String }) accept = '';
  @property({ type: Boolean }) multiple = false;
  @property({ type: Boolean }) readOnly = false;
  @property({ type: Boolean }) disabled = false;
  @property({ type: String }) hint = '';
  @property({ type: String }) error = '';

  @state() private dragOver = false;

  private get locked(): boolean {
    return this.readOnly || this.disabled;
  }

  private emitFiles(fileList: FileList | readonly File[] | null | undefined): void {
    if (this.locked || !fileList) return;
    const files = Array.from(fileList);
    if (files.length === 0) return;
    const selected = this.multiple ? files : [files[0]!];
    const items: EmrFileSelectionItem[] = selected.map(f => ({
      name: f.name,
      sizeBytes: f.size,
      mimeType: f.type || 'application/octet-stream',
      lastModified: f.lastModified,
    }));
    this.dispatchEvent(
      new CustomEvent<readonly EmrFileSelectionItem[]>('filesSelected', {
        detail: items,
        bubbles: true,
        composed: true,
      }),
    );
    this.dispatchEvent(
      new CustomEvent<readonly File[]>('nativeFilesSelected', {
        detail: selected,
        bubbles: true,
        composed: true,
      }),
    );
  }

  override render() {
    const id = this.controlId || this.fallbackId;
    const msgId = `${id}-message`;
    const zoneCls = [
      'drop-zone',
      this.dragOver ? 'drop-zone--over' : '',
      this.locked ? 'drop-zone--disabled' : '',
    ].filter(Boolean).join(' ');

    const triggerZone = html`<div
      class=${zoneCls}
      part="dropzone"
      @dragover=${(e: DragEvent) => {
        if (this.locked) return;
        e.preventDefault();
        this.dragOver = true;
      }}
      @dragleave=${() => {
        this.dragOver = false;
      }}
      @drop=${(e: DragEvent) => {
        e.preventDefault();
        this.dragOver = false;
        if (this.locked) return;
        this.emitFiles(e.dataTransfer?.files);
      }}
    >
      <input
        id=${id}
        class="sr-only"
        type="file"
        tabindex="-1"
        accept=${this.accept || nothing}
        ?multiple=${this.multiple}
        ?disabled=${this.locked}
        @change=${(e: Event) => {
          const input = e.target as HTMLInputElement;
          this.emitFiles(input.files);
          input.value = '';
        }}
      />
      <button
        type="button"
        class="emr-btn emr-btn--outline"
        aria-label=${this.label ? `${this.buttonLabel}, ${this.label}` : this.buttonLabel}
        ?disabled=${this.locked}
        @click=${() => {
          if (this.locked) return;
          this.shadowRoot?.querySelector<HTMLInputElement>('input[type="file"]')?.click();
        }}
      >
        ${renderEmrSvgIcon('upload', 16)}
        <span>${this.buttonLabel}</span>
      </button>
      ${this.dropHint ? html`<span class="emr-muted">${this.dropHint}</span>` : nothing}
    </div>`;

    if (this.labelHidden) return triggerZone;

    return html`<div class="emr-field" part="field">
      ${this.label ? html`<span class="emr-label">${this.label}</span>` : nothing}
      ${triggerZone}
      ${this.error
        ? html`<span id=${msgId} class="emr-error" role="alert">${this.error}</span>`
        : this.hint
          ? html`<span id=${msgId} class="emr-hint">${this.hint}</span>`
          : nothing}
    </div>`;
  }
}

export function registerL1ExtraElements(): void {
  defineEmrElement('emr-textarea', EmrTextareaElement);
  defineEmrElement('emr-icon-button', EmrIconButton);
  defineEmrElement('emr-segmented-control', EmrSegmentedControlElement);
  defineEmrElement('emr-search-input', EmrSearchInputElement);
  defineEmrElement('emr-password-input', EmrPasswordInputElement);
  defineEmrElement('emr-numeric-stepper', EmrNumericStepperElement);
  defineEmrElement('emr-checkbox-group', EmrCheckboxGroupElement);
  defineEmrElement('emr-pagination', EmrPaginationElement);
  defineEmrElement('emr-dialog', EmrDialogElement);
  defineEmrElement('emr-popover', EmrPopoverElement);
  defineEmrElement('emr-tooltip', EmrTooltipElement);
  defineEmrElement('emr-progress-bar', EmrProgressBarElement);
  defineEmrElement('emr-spinner', EmrSpinnerElement);
  defineEmrElement('emr-skeleton', EmrSkeletonElement);
  defineEmrElement('emr-avatar', EmrAvatarElement);
  defineEmrElement('emr-file-trigger', EmrFileTriggerElement);
}
