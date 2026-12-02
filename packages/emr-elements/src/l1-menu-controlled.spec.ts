// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { EmrMenu, registerAllEmrElements } from './index.js';

registerAllEmrElements();

describe('EmrMenu controlled close behavior', () => {
  let host: HTMLElement | undefined;

  afterEach(() => {
    host?.remove();
    host = undefined;
  });

  it('retains focus while close is refused, restores it after acceptance, and requests outside close once', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const menu = document.createElement('emr-menu') as EmrMenu;
    menu.label = 'Encounter actions';
    menu.open = true;
    menu.items = [{ id: 'save', label: 'Save encounter' }];
    host.appendChild(menu);
    await menu.updateComplete;

    const trigger = menu.shadowRoot!.querySelector<HTMLButtonElement>('[data-menu-trigger="true"]')!;
    let item = menu.shadowRoot!.querySelector<HTMLButtonElement>('[role="menuitem"]')!;
    const requests: boolean[] = [];
    menu.addEventListener('openChange', event => requests.push((event as CustomEvent<boolean>).detail));

    item.focus();
    item.click();
    await menu.updateComplete;
    expect(requests).toEqual([false]);
    expect(menu.open).toBe(true);
    expect(menu.shadowRoot!.activeElement).toBe(item);

    menu.open = false;
    await menu.updateComplete;
    expect(menu.shadowRoot!.activeElement).toBe(trigger);

    menu.open = true;
    await menu.updateComplete;
    item = menu.shadowRoot!.querySelector<HTMLButtonElement>('[role="menuitem"]')!;
    item.focus();
    item.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await menu.updateComplete;
    expect(requests).toEqual([false, false]);
    expect(menu.open).toBe(true);
    expect(menu.shadowRoot!.activeElement).toBe(item);

    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.dispatchEvent(new Event('pointerdown', { bubbles: true, composed: true }));
    outside.focus();
    await menu.updateComplete;
    expect(requests).toEqual([false, false, false]);
    expect(menu.open).toBe(true);
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it('defers keyboard focus until host accepts open and does not steal focus after the trigger blurs', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const menu = document.createElement('emr-menu') as EmrMenuElement;
    menu.label = 'Encounter actions';
    menu.open = false;
    menu.items = [{ id: 'save', label: 'Save encounter' }];
    host.appendChild(menu);
    await menu.updateComplete;

    const trigger = menu.shadowRoot!.querySelector<HTMLButtonElement>('[data-menu-trigger="true"]')!;
    const requests: boolean[] = [];
    menu.addEventListener('openChange', event => requests.push((event as CustomEvent<boolean>).detail));
    trigger.focus();
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await menu.updateComplete;
    expect(requests).toEqual([true]);
    expect(menu.shadowRoot!.querySelector('[role="menu"]')).toBeNull();
    expect(menu.shadowRoot!.activeElement).toBe(trigger);

    menu.open = true;
    await menu.updateComplete;
    let item = menu.shadowRoot!.querySelector<HTMLButtonElement>('[role="menuitem"]')!;
    expect(menu.shadowRoot!.activeElement).toBe(item);

    menu.open = false;
    await menu.updateComplete;
    trigger.focus();
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await menu.updateComplete;
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();
    menu.open = true;
    await menu.updateComplete;
    item = menu.shadowRoot!.querySelector<HTMLButtonElement>('[role="menuitem"]')!;
    expect(menu.shadowRoot!.activeElement).not.toBe(item);
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });
});
