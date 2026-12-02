// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  EMR_TOOLTIP_FOCUSABLE_SELECTOR as CONTROLLER_SELECTOR,
  EMR_TOOLTIP_TOUCH_LONG_PRESS_MS as CONTROLLER_TOUCH_MS,
  computeEmrTooltipPlacement as controllerComputePlacement,
  createInitialEmrTooltipState as controllerCreateState,
  isEmrTooltipOpen as controllerIsOpen,
  mergeEmrAriaDescribedBy as controllerMergeAria,
  reduceEmrTooltipState as controllerReduceState,
  removeEmrAriaDescribedBy as controllerRemoveAria,
} from '@drguptavivek/emr-controller';
import {
  EMR_TOOLTIP_FOCUSABLE_SELECTOR,
  EMR_TOOLTIP_TOUCH_LONG_PRESS_MS,
  computeEmrTooltipPlacement,
  createInitialEmrTooltipState,
  isEmrTooltipOpen,
  mergeEmrAriaDescribedBy,
  reduceEmrTooltipState,
  removeEmrAriaDescribedBy,
} from './emr-overlays.logic';

const componentSource = readFileSync(
  join(process.cwd(), 'packages/emr-ui/src/lib/primitives/emr-overlays.component.ts'),
  'utf8',
);
const cssSource = readFileSync(
  join(process.cwd(), 'packages/emr-ui/src/lib/foundations/emr.css'),
  'utf8',
);

describe('Angular EmrTooltipComponent contract and shared logic parity', () => {
  it('keeps emr-overlays.logic.ts in exact parity with @drguptavivek/emr-controller', () => {
    expect(EMR_TOOLTIP_FOCUSABLE_SELECTOR).toBe(CONTROLLER_SELECTOR);
    expect(EMR_TOOLTIP_TOUCH_LONG_PRESS_MS).toBe(CONTROLLER_TOUCH_MS);

    let uiState = createInitialEmrTooltipState();
    let ctrlState = controllerCreateState();
    const events = [
      { type: 'focusIn' as const },
      { type: 'pointerEnter' as const },
      { type: 'pointerLeave' as const },
      { type: 'escape' as const },
      { type: 'focusOut' as const },
      { type: 'touchToggle' as const },
      { type: 'outsidePress' as const },
    ];
    for (const event of events) {
      uiState = reduceEmrTooltipState(uiState, event);
      ctrlState = controllerReduceState(ctrlState, event);
      expect(uiState).toEqual(ctrlState);
      expect(isEmrTooltipOpen(uiState, 'Goldmann applanation tonometry')).toBe(
        controllerIsOpen(ctrlState, 'Goldmann applanation tonometry'),
      );
    }

    expect(mergeEmrAriaDescribedBy('author-hint', 'parity-tooltip-ng')).toBe(
      controllerMergeAria('author-hint', 'parity-tooltip-ng'),
    );
    expect(removeEmrAriaDescribedBy('author-hint parity-tooltip-ng', 'parity-tooltip-ng')).toBe(
      controllerRemoveAria('author-hint parity-tooltip-ng', 'parity-tooltip-ng'),
    );

    const placementInput = {
      triggerRect: { top: 18, bottom: 62, left: 280, right: 376, width: 96, height: 44 },
      viewportWidth: 390,
      viewportHeight: 844,
      bubbleWidth: 215,
      bubbleHeight: 32,
    };
    expect(computeEmrTooltipPlacement(placementInput)).toEqual(
      controllerComputePlacement(placementInput),
    );
  });

  it('wires aria-describedby onto the focused child control instead of .emr-tooltip-wrap', () => {
    const tooltipSection = componentSource.slice(componentSource.indexOf("selector: 'emr-tooltip'"));
    expect(tooltipSection).not.toContain('[attr.aria-describedby]');
    expect(tooltipSection).toContain('syncTriggerAccessibility');
    expect(tooltipSection).toContain("nextTarget.setAttribute('aria-describedby', merged)");
    expect(tooltipSection).toContain("'(document:keydown.escape)': 'onEscape($event)'");
    expect(tooltipSection).toContain("'(document:pointerdown)': 'onDocumentPointerDown($event)'");
    expect(tooltipSection).toContain('[hidden]="!isOpen()"');
    expect(tooltipSection).toContain('role="tooltip"');
    expect(tooltipSection).toContain('computeEmrTooltipPlacement');
    expect(tooltipSection).toContain('this.clearWiredTrigger()');
    expect(tooltipSection).toContain('untracked(() => this.tooltipState())');
    expect(tooltipSection).toContain('cancelPlacementRaf()');
  });

  it('keeps the tooltip bubble hoverable with a hover bridge and hidden when closed in emr.css', () => {
    const cssSection = cssSource.slice(
      cssSource.indexOf('.emr-tooltip-wrap'),
      cssSource.indexOf('/* Progress bar'),
    );
    expect(cssSection).toContain('pointer-events: auto;');
    expect(cssSection).not.toContain('pointer-events: none;');
    expect(cssSection).toContain('.emr-tooltip__bubble[hidden]');
    expect(cssSection).toContain('.emr-tooltip__bubble::before');
    expect(cssSection).toContain('.emr-tooltip__bubble--below');
    expect(cssSection).toContain('var(--emr-tooltip-offset-x, 0px)');
  });

  it('selects the actual focusable button inside projected markup and preserves author aria-describedby', () => {
    const wrap = document.createElement('span');
    wrap.className = 'emr-tooltip-wrap';
    wrap.innerHTML =
      '<emr-button><button type="button" aria-describedby="author-desc">GAT abbreviation</button></emr-button>' +
      '<span id="parity-tooltip-ng" role="tooltip" hidden>Goldmann applanation tonometry</span>';
    document.body.append(wrap);

    const button = wrap.querySelector<HTMLButtonElement>(EMR_TOOLTIP_FOCUSABLE_SELECTOR)!;
    expect(button.tagName).toBe('BUTTON');
    const merged = mergeEmrAriaDescribedBy(button.getAttribute('aria-describedby'), 'parity-tooltip-ng')!;
    button.setAttribute('aria-describedby', merged);
    expect(button.getAttribute('aria-describedby')).toBe('author-desc parity-tooltip-ng');
    expect(document.getElementById('parity-tooltip-ng')?.textContent).toBe('Goldmann applanation tonometry');

    const restored = removeEmrAriaDescribedBy(button.getAttribute('aria-describedby'), 'parity-tooltip-ng')!;
    button.setAttribute('aria-describedby', restored);
    expect(button.getAttribute('aria-describedby')).toBe('author-desc');
    wrap.remove();
  });
});
