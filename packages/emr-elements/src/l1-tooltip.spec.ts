// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EmrButton, EmrDialogElement, EmrPopoverElement, EmrTooltipElement, registerAllEmrElements } from './index.js';

registerAllEmrElements();

describe('EmrTooltipElement accessibility and interactions (Lit)', () => {
  let host: HTMLElement | undefined;

  afterEach(() => {
    host?.remove();
    host = undefined;
    vi.restoreAllMocks();
  });

  it('wires aria-describedby onto the inner focused button of a slotted <emr-button> in the same shadow tree', async () => {
    host = document.createElement('div');
    document.body.append(host);

    const tooltip = document.createElement('emr-tooltip') as EmrTooltipElement;
    tooltip.controlId = 'lit-tip-1';
    tooltip.content = 'Goldmann applanation tonometry';

    const emrButton = document.createElement('emr-button') as EmrButton;
    emrButton.variant = 'outline';
    emrButton.label = 'GAT abbreviation';
    tooltip.appendChild(emrButton);
    host.appendChild(tooltip);

    await emrButton.updateComplete;
    await tooltip.updateComplete;

    const shadowWrap = tooltip.shadowRoot!.querySelector<HTMLElement>('.tooltip-root')!;
    const bubble = tooltip.shadowRoot!.querySelector<HTMLElement>('[role="tooltip"]')!;
    const innerButton = emrButton.shadowRoot!.querySelector<HTMLButtonElement>('button')!;

    // Wrapper must NOT hold aria-describedby; the actual focusable <button> MUST hold it
    expect(shadowWrap.getAttribute('aria-describedby')).toBeNull();
    expect(innerButton.getAttribute('aria-describedby')).toBe('lit-tip-1-desc');

    // Referenced description element exists in the SAME shadow root as the inner button
    const sameTreeDesc = emrButton.shadowRoot!.getElementById('lit-tip-1-desc');
    expect(sameTreeDesc).not.toBeNull();
    expect(sameTreeDesc!.hidden).toBe(true);
    expect(sameTreeDesc!.textContent).toBe('Goldmann applanation tonometry');

    // Closed by default
    expect(bubble.hidden).toBe(true);

    // Focus opens the visible tooltip
    innerButton.focus();
    innerButton.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
    await tooltip.updateComplete;
    expect(bubble.hidden).toBe(false);
    expect(bubble.textContent?.trim()).toBe('Goldmann applanation tonometry');

    // Escape dismisses while keeping focus on the inner button
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await tooltip.updateComplete;
    expect(bubble.hidden).toBe(true);
    expect(emrButton.shadowRoot!.activeElement).toBe(innerButton);

    // Disabling removes aria-describedby and cleans up the hidden description node
    tooltip.disabled = true;
    await tooltip.updateComplete;
    expect(innerButton.getAttribute('aria-describedby')).toBeNull();
    expect(emrButton.shadowRoot!.getElementById('lit-tip-1-desc')).toBeNull();
  });

  it('wires aria-describedby onto a slotted Light DOM button, preserves author tokens, and flips near top edge', async () => {
    host = document.createElement('div');
    document.body.append(host);

    const tooltip = document.createElement('emr-tooltip') as EmrTooltipElement;
    tooltip.controlId = 'lit-tip-2';
    tooltip.content = 'Goldmann applanation tonometry';

    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'GAT abbreviation';
    button.setAttribute('aria-describedby', 'author-hint');
    tooltip.appendChild(button);
    host.appendChild(tooltip);
    await tooltip.updateComplete;

    expect(button.getAttribute('aria-describedby')).toBe('author-hint lit-tip-2-desc');
    const lightDesc = document.getElementById('lit-tip-2-desc');
    expect(lightDesc).not.toBeNull();
    expect(lightDesc!.hidden).toBe(true);
    expect(lightDesc!.textContent).toBe('Goldmann applanation tonometry');

    // Near top viewport edge -> flips below
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue({
      top: 10,
      bottom: 54,
      left: 16,
      right: 168,
      width: 152,
      height: 44,
      x: 16,
      y: 10,
      toJSON: () => ({}),
    });
    button.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
    await tooltip.updateComplete;
    const bubble = tooltip.shadowRoot!.querySelector<HTMLElement>('[role="tooltip"]')!;
    expect(bubble.hidden).toBe(false);
    expect(bubble.getAttribute('data-placement')).toBe('bottom');

    // Removing the tooltip cleans up the description node and restores author aria-describedby
    tooltip.remove();
    expect(button.getAttribute('aria-describedby')).toBe('author-hint');
    expect(document.getElementById('lit-tip-2-desc')).toBeNull();

    // Reconnecting the tooltip in the DOM restores aria-describedby and the description node
    host.appendChild(tooltip);
    expect(button.getAttribute('aria-describedby')).toBe('author-hint lit-tip-2-desc');
    expect(document.getElementById('lit-tip-2-desc')?.textContent).toBe('Goldmann applanation tonometry');
  });

  it('dismisses only the tooltip on Escape inside an open <emr-popover> or <emr-dialog>', async () => {
    host = document.createElement('div');
    document.body.append(host);

    // 1. Focused tooltip inside <emr-popover> (which uses document capture keydown)
    const popover = document.createElement('emr-popover') as EmrPopoverElement;
    popover.open = true;
    const popChanges: boolean[] = [];
    popover.addEventListener('openChange', (e) => popChanges.push((e as CustomEvent<boolean>).detail));

    const popTip = document.createElement('emr-tooltip') as EmrTooltipElement;
    popTip.content = 'Goldmann applanation tonometry';
    const popBtn = document.createElement('button');
    popBtn.type = 'button';
    popBtn.textContent = 'GAT abbreviation';
    popTip.appendChild(popBtn);
    popover.appendChild(popTip);
    host.appendChild(popover);
    await popover.updateComplete;
    await popTip.updateComplete;

    popBtn.focus();
    popBtn.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
    await popTip.updateComplete;
    const popBubble = popTip.shadowRoot!.querySelector<HTMLElement>('[role="tooltip"]')!;
    expect(popBubble.hidden).toBe(false);

    popBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
    await popTip.updateComplete;
    expect(popBubble.hidden).toBe(true);
    expect(popChanges).toEqual([]);

    // 2. Hovered tooltip inside <emr-dialog> while focus is on a sibling control
    const dialog = document.createElement('emr-dialog') as EmrDialogElement;
    dialog.open = true;
    dialog.title = 'IOP reference';
    let dialogClosed = false;
    dialog.addEventListener('closeRequested', () => {
      dialogClosed = true;
    });

    const sibling = document.createElement('button');
    sibling.type = 'button';
    sibling.textContent = 'Keep open';
    const dlgTip = document.createElement('emr-tooltip') as EmrTooltipElement;
    dlgTip.content = 'Goldmann applanation tonometry';
    const dlgBtn = document.createElement('button');
    dlgBtn.type = 'button';
    dlgBtn.textContent = 'GAT abbreviation';
    dlgTip.appendChild(dlgBtn);
    dialog.append(sibling, dlgTip);
    host.appendChild(dialog);
    await dialog.updateComplete;
    await dlgTip.updateComplete;

    sibling.focus();
    dlgTip.shadowRoot!.querySelector('.tooltip-root')!.dispatchEvent(new MouseEvent('mouseenter'));
    await dlgTip.updateComplete;
    const dlgBubble = dlgTip.shadowRoot!.querySelector<HTMLElement>('[role="tooltip"]')!;
    expect(dlgBubble.hidden).toBe(false);

    sibling.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
    await dlgTip.updateComplete;
    expect(dlgBubble.hidden).toBe(true);
    expect(dialogClosed).toBe(false);
  });
});
