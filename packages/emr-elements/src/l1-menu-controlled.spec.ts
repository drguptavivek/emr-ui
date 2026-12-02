// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import type { EmrMenuEntry } from '@drguptavivek/emr-controller';
import { EmrMenu, EmrSplitButton, registerAllEmrElements } from './index.js';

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

function structuredItems(showInactive = false, sortBy = 'sort-date'): readonly EmrMenuEntry[] {
  return [
    { kind: 'group', id: 'grp-document', label: 'Document', items: [
      { id: 'print-rx', label: 'Print prescription', shortcut: '⌘P', icon: 'copy' },
      { kind: 'submenu', id: 'export', label: 'Export', icon: 'download', items: [
        { id: 'export-fhir', label: 'FHIR Bundle' },
        { id: 'export-pdf', label: 'PDF summary' },
        { id: 'export-ccda', label: 'C-CDA document', disabled: true },
      ] },
    ] },
    { kind: 'group', id: 'grp-view', label: 'View', dividerBefore: true, items: [
      { kind: 'checkbox', id: 'show-inactive', label: 'Show inactive medications', checked: showInactive },
    ] },
    { kind: 'radio-group', id: 'sort', label: 'Sort by', value: sortBy, options: [
      { id: 'sort-date', label: 'Date recorded' },
      { id: 'sort-name', label: 'Name' },
      { id: 'sort-status', label: 'Status' },
    ] },
    { id: 'strike-out', label: 'Mark entered-in-error', dividerBefore: true, tone: 'danger', icon: 'warning' },
    { id: 'share', label: 'Send to patient portal', disabled: true },
  ];
}

describe('structured EmrMenu and EmrSplitButton', () => {
  let host: HTMLElement | undefined;
  const innerWidth = window.innerWidth;

  afterEach(() => {
    host?.remove();
    host = undefined;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: innerWidth });
  });

  async function mount(tag: 'emr-menu' | 'emr-split-button', setup: (el: EmrMenu & EmrSplitButton) => void) {
    host = document.createElement('div');
    document.body.appendChild(host);
    const el = document.createElement(tag) as EmrMenu & EmrSplitButton;
    el.label = 'Encounter actions';
    el.items = structuredItems();
    setup(el);
    host.appendChild(el);
    await el.updateComplete;
    const log: string[] = [];
    for (const name of ['openChange', 'itemSelected', 'checkedChange', 'openSubmenuIdChange', 'blurred']) {
      el.addEventListener(name, event => {
        const detail = (event as CustomEvent).detail;
        log.push(`${name}:${detail && typeof detail === 'object' && 'id' in detail && !('kind' in detail) ? detail.id : JSON.stringify(detail)}`);
      });
    }
    const root = el.shadowRoot!;
    const row = (id: string) => Array.from(root.querySelectorAll<HTMLButtonElement>('[data-item-id]')).find(b => b.dataset['itemId'] === id)!;
    const key = async (target: Element, k: string) => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, composed: true }));
      await el.updateComplete;
      await el.updateComplete;
    };
    const settle = async () => {
      await el.updateComplete;
      await el.updateComplete;
    };
    return { el, root, row, key, settle, log };
  }

  it('renders groups, labels, separators, checkbox/radio state and the submenu trigger; flat items gain none of it', async () => {
    const { el, root, row } = await mount('emr-menu', el => { el.open = true; });
    const panel = root.querySelector('[role="menu"]')!;
    const groups = Array.from(panel.querySelectorAll('[role="group"]'));
    expect(groups.map(g => root.getElementById(g.getAttribute('aria-labelledby')!)?.textContent?.trim())).toEqual(['Document', 'View', 'Sort by']);
    expect(panel.querySelectorAll('[role="separator"]')).toHaveLength(2);
    expect(row('show-inactive').getAttribute('role')).toBe('menuitemcheckbox');
    expect(row('show-inactive').getAttribute('aria-checked')).toBe('false');
    expect(Array.from(panel.querySelectorAll('[role="menuitemradio"]')).map(r => r.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false']);
    expect(row('export').getAttribute('aria-haspopup')).toBe('menu');
    expect(row('export').getAttribute('aria-expanded')).toBe('false');
    expect(panel.querySelectorAll('.menu-indicator')).toHaveLength(8);

    el.items = [{ id: 'save', label: 'Save' }, { id: 'void', label: 'Void', dividerBefore: true }];
    await el.updateComplete;
    expect(panel.querySelector('[role="group"], .menu-indicator, [aria-checked], [aria-haspopup]')).toBeNull();
    expect(panel.querySelectorAll('[role="separator"]')).toHaveLength(1);
  });

  it('requests checkbox and radio changes without flipping state or closing; a refused toggle keeps focus', async () => {
    const { el, row, settle, log } = await mount('emr-menu', el => { el.open = true; });
    const checkbox = row('show-inactive');
    checkbox.focus();
    checkbox.click();
    await settle();
    expect(log).toEqual(['checkedChange:{"kind":"checkbox","id":"show-inactive","checked":true}']);
    expect(checkbox.getAttribute('aria-checked')).toBe('false');
    expect(el.shadowRoot!.activeElement).toBe(checkbox);

    el.items = structuredItems(true);
    await settle();
    expect(row('show-inactive')).toBe(checkbox);
    expect(checkbox.getAttribute('aria-checked')).toBe('true');
    expect(el.shadowRoot!.activeElement).toBe(checkbox);

    row('sort-name').click();
    row('sort-date').click();
    await settle();
    expect(log.slice(1)).toEqual(['checkedChange:{"kind":"radio","groupId":"sort","value":"sort-name"}']);
  });

  it('opens and closes the submenu by keyboard with one request per gesture and moves focus after acceptance', async () => {
    const { el, root, row, key, log } = await mount('emr-menu', el => { el.open = true; });
    row('export').focus();
    await key(row('export'), 'ArrowRight');
    expect(log).toEqual(['openSubmenuIdChange:"export"']);
    const sub = root.getElementById('emr-menu-sub-export') ?? root.querySelector('.menu-list--submenu')!;
    expect(sub.getAttribute('role')).toBe('menu');
    expect(row('export').getAttribute('aria-expanded')).toBe('true');
    expect(root.activeElement).toBe(row('export-fhir'));
    await key(row('export-fhir'), 'ArrowDown');
    expect(root.activeElement).toBe(row('export-pdf'));
    await key(row('export-pdf'), 'ArrowDown');
    expect(root.activeElement).toBe(row('export-fhir'));
    await key(row('export-fhir'), 'm');
    expect(root.activeElement).toBe(row('export-fhir'));
    await key(row('export-fhir'), 'ArrowLeft');
    expect(log).toEqual(['openSubmenuIdChange:"export"', 'openSubmenuIdChange:null']);
    expect(root.querySelector('.menu-list--submenu')).toBeNull();
    expect(root.activeElement).toBe(row('export'));

    await key(row('export'), 'ArrowRight');
    await key(row('export-fhir'), 'Escape');
    expect(log.slice(2)).toEqual(['openSubmenuIdChange:"export"', 'openSubmenuIdChange:null']);
    expect(el.open).toBe(true);
    expect(root.querySelector('[role="menu"]')).not.toBeNull();
    expect(root.activeElement).toBe(row('export'));
  });

  it('honours a controlled openSubmenuId: refusal, delayed acceptance, no focus theft, unresolved ids', async () => {
    const { el, root, row, key, settle, log } = await mount('emr-menu', el => { el.open = true; el.openSubmenuId = null; });
    row('export').focus();
    await key(row('export'), 'ArrowRight');
    expect(log).toEqual(['openSubmenuIdChange:"export"']);
    expect(root.querySelector('.menu-list--submenu')).toBeNull();
    expect(root.activeElement).toBe(row('export'));

    el.openSubmenuId = 'export';
    await settle();
    await settle();
    expect(root.activeElement).toBe(row('export-fhir'));

    el.openSubmenuId = null;
    await settle();
    row('print-rx').focus();
    await key(row('export'), 'ArrowRight');
    row('print-rx').focus();
    el.openSubmenuId = 'export';
    await settle();
    await settle();
    expect(root.querySelector('.menu-list--submenu')).not.toBeNull();
    expect(root.activeElement).toBe(row('print-rx'));

    const before = log.length;
    el.openSubmenuId = 'nope';
    await settle();
    expect(root.querySelector('.menu-list--submenu')).toBeNull();
    expect(log.length).toBe(before);
  });

  it('keeps both panels on a refused root close from a submenu row and drops the submenu after the host accepts', async () => {
    const { el, root, row, key, settle, log } = await mount('emr-menu', el => { el.open = true; });
    const trigger = root.querySelector<HTMLButtonElement>('[data-menu-trigger="true"]')!;
    row('export').focus();
    await key(row('export'), 'ArrowRight');
    log.length = 0;
    const pdf = row('export-pdf');
    pdf.focus();
    pdf.click();
    await settle();
    expect(log).toEqual(['openChange:false', 'itemSelected:export-pdf']);
    expect(root.querySelector('.menu-list--submenu')).not.toBeNull();
    expect(root.activeElement).toBe(pdf);

    el.open = false;
    await settle();
    expect(log).toEqual(['openChange:false', 'itemSelected:export-pdf', 'openSubmenuIdChange:null']);
    expect(root.activeElement).toBe(trigger);

    el.open = true;
    await settle();
    expect(root.querySelector('.menu-list--submenu')).toBeNull();
  });

  it('orders uncontrolled action events as openChange, itemSelected, openSubmenuIdChange(null)', async () => {
    const { root, row, key, settle, log } = await mount('emr-menu', () => undefined);
    const trigger = root.querySelector<HTMLButtonElement>('[data-menu-trigger="true"]')!;
    trigger.focus();
    await key(trigger, 'ArrowDown');
    await key(row('print-rx'), 'ArrowDown');
    await key(row('export'), 'Enter');
    expect(root.activeElement).toBe(row('export'));
    row('export').click();
    await settle();
    await settle();
    expect(root.activeElement).toBe(row('export-fhir'));
    row('export-pdf').click();
    await settle();
    expect(log).toEqual(['openChange:true', 'openSubmenuIdChange:"export"', 'openChange:false', 'itemSelected:export-pdf', 'openSubmenuIdChange:null']);
    expect(root.activeElement).toBe(trigger);
  });

  it('drills in when no flyout fits and returns focus to the submenu trigger from the back row', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 200 });
    const { root, row, key, settle, log } = await mount('emr-menu', el => { el.open = true; });
    row('export').focus();
    await key(row('export'), 'ArrowRight');
    await settle();
    const panel = root.querySelector('[role="menu"]')!;
    expect(root.querySelector('.menu-list--submenu')).toBeNull();
    expect(panel.getAttribute('aria-label')).toBe('Export');
    const back = root.querySelector<HTMLButtonElement>('[data-menu-back="true"]')!;
    expect(back.getAttribute('aria-label')).toBe('Back, Export');
    expect(root.activeElement).toBe(back);
    expect(row('export-fhir')).toBeTruthy();
    await key(back, 'Enter');
    await settle();
    expect(log).toEqual(['openSubmenuIdChange:"export"', 'openSubmenuIdChange:null']);
    expect(root.querySelector('[data-menu-back="true"]')).toBeNull();
    expect(root.activeElement).toBe(row('export'));
  });

  it('gives the Split Button the same structured contract and blocks requests while loading', async () => {
    const { el, root, row, key, settle, log } = await mount('emr-split-button', el => { el.open = true; });
    expect(root.querySelectorAll('[role="menu"] [role="group"]')).toHaveLength(3);
    row('show-inactive').click();
    row('export').focus();
    await key(row('export'), 'ArrowRight');
    expect(root.activeElement).toBe(row('export-fhir'));
    row('export-fhir').click();
    await settle();
    el.open = false;
    await settle();
    expect(log).toEqual([
      'checkedChange:{"kind":"checkbox","id":"show-inactive","checked":true}',
      'openSubmenuIdChange:"export"',
      'openChange:false',
      'itemSelected:export-fhir',
      'openSubmenuIdChange:null',
    ]);
    log.length = 0;
    el.loading = true;
    el.open = true;
    await settle();
    expect(root.querySelector('[role="menu"]')).toBeNull();
    expect(log).toEqual([]);
  });
});
