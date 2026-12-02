// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('react-native-web'));

import type { EmrMenuEntry } from '@drguptavivek/emr-controller';
import { EmrMenu, EmrSplitButton } from './l1-wave2-navigation';

describe('EmrMenu controlled state and accessibility', () => {
  it('requests close while preserving host-controlled open state and coherent trigger focus', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    const onOpenChange = vi.fn();
    const onItemSelected = vi.fn();
    const onLegacySelect = vi.fn();

    await act(async () => {
      root.render(createElement(EmrMenu, {
        label: 'Encounter actions',
        items: [{ id: 'save', label: 'Save encounter' }],
        open: true,
        onOpenChange,
        onItemSelected,
        onSelect: onLegacySelect,
      }));
    });

    const trigger = host.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')!;
    const item = host.querySelector<HTMLElement>('[role="menuitem"]')!;
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    await act(async () => {
      item.focus();
      item.click();
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    expect(onItemSelected).toHaveBeenCalledWith({ id: 'save', label: 'Save encounter' });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(host.querySelector('[role="menu"]')).toBeTruthy();
    expect(onLegacySelect).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(item);

    await act(async () => {
      root.render(createElement(EmrMenu, {
        label: 'Encounter actions',
        items: [{ id: 'save', label: 'Save encounter' }],
        open: false,
        onOpenChange,
        onItemSelected,
        onSelect: onLegacySelect,
      }));
    });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);

    await act(async () => root.unmount());
    host.remove();
  });

  it('keeps a read-only trigger focusable, announces aria-disabled, and blocks opening', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);

    await act(async () => {
      root.render(createElement(EmrMenu, {
        label: 'Encounter actions',
        items: [{ id: 'save', label: 'Save encounter' }],
        readOnly: true,
      }));
    });

    const trigger = host.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')!;
    expect(trigger.disabled).toBe(false);
    expect(trigger.getAttribute('aria-disabled')).toBe('true');
    expect(trigger.getAttribute('aria-readonly')).toBeNull();

    await act(async () => {
      trigger.focus();
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(document.activeElement).toBe(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelector('[role="menu"]')).toBeNull();

    await act(async () => root.unmount());
    host.remove();
  });

  it('moves keyboard focus only after a controlled open is accepted while the trigger remains focused', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    const onOpenChange = vi.fn();
    const renderMenu = (open: boolean) => createElement(EmrMenu, {
      label: 'Encounter actions',
      items: [{ id: 'save', label: 'Save encounter' }],
      open,
      onOpenChange,
    });

    await act(async () => root.render(renderMenu(false)));
    const trigger = host.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')!;
    trigger.focus();
    await act(async () => {
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(host.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    await act(async () => root.render(renderMenu(true)));
    const item = host.querySelector<HTMLElement>('[role="menuitem"]')!;
    expect(document.activeElement).toBe(item);

    await act(async () => root.render(renderMenu(false)));
    trigger.focus();
    await act(async () => {
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });
    const outside = document.createElement('button');
    document.body.append(outside);
    outside.focus();
    await act(async () => root.render(renderMenu(true)));
    expect(document.activeElement).toBe(outside);

    await act(async () => root.unmount());
    outside.remove();
    host.remove();
  });
});

describe('EmrSplitButton controlled actions and focus', () => {
  it('keeps requests host-owned and emits one canonical action with the original item', async () => {
    const host = document.createElement('div');
    const outside = document.createElement('button');
    document.body.append(host, outside);
    const root = createRoot(host);
    const events: unknown[] = [];
    const onOpenChange = vi.fn((open: boolean) => events.push(['openChange', open]));
    const onClicked = vi.fn(() => events.push(['clicked']));
    const onFocused = vi.fn();
    const onBlurred = vi.fn();
    const action = { id: 'draft', label: 'Save draft', description: 'Keep editing' };
    const onItemSelected = vi.fn(item => events.push(['itemSelected', item]));
    const onLegacyPress = vi.fn();
    const onLegacySelect = vi.fn();
    const render = async (open: boolean, readOnly = false) => act(async () => root.render(createElement(EmrSplitButton, {
      controlId: 'split-audit',
      label: 'Sign encounter',
      menuLabel: 'Signing options',
      items: [{ id: 'locked', label: 'Unavailable action', disabled: true }, action],
      open,
      defaultOpen: true,
      readOnly,
      onOpenChange,
      onClicked,
      onFocused,
      onBlurred,
      onItemSelected,
      onPress: onLegacyPress,
      onSelect: onLegacySelect,
    })));

    try {
      await render(false);
      const toggle = host.querySelector<HTMLButtonElement>('#split-audit-toggle')!;
      const primary = host.querySelector<HTMLButtonElement>('#split-audit-primary')!;
      expect(toggle.getAttribute('aria-label')).toBe('Signing options');
      expect(toggle.getAttribute('aria-controls')).toBe('split-audit-menu');
      await act(async () => {
        toggle.focus();
        toggle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      });
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
      expect(document.activeElement).toBe(toggle);
      expect(events).toEqual([['openChange', true]]);
      await render(true);
      const row = host.querySelectorAll<HTMLElement>('[role="menuitem"]');
      expect(document.activeElement).toBe(row[1]);
      expect(onFocused).toHaveBeenCalledTimes(1);
      await act(async () => row[1]!.click());
      expect(events).toEqual([['openChange', true], ['openChange', false], ['itemSelected', action]]);
      expect(onItemSelected.mock.calls[0]?.[0]).toBe(action);
      expect(document.activeElement).toBe(row[1]);
      await render(false);
      expect(document.activeElement).toBe(toggle);
      await act(async () => primary.click());
      expect(events.at(-1)).toEqual(['clicked']);
      expect(onLegacySelect).not.toHaveBeenCalled();
      expect(onLegacyPress).not.toHaveBeenCalled();

      await render(false, true);
      expect(primary.getAttribute('aria-disabled')).toBe('true');
      expect(toggle.getAttribute('aria-disabled')).toBe('true');
      await act(async () => {
        primary.click();
        toggle.click();
        outside.focus();
      });
      expect(onClicked).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledTimes(2);
      expect(onBlurred).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => root.unmount());
      host.remove();
      outside.remove();
    }
  });
});

describe('structured EmrMenu and EmrSplitButton', () => {
  const structuredItems = (showInactive = false, sortBy = 'sort-date'): readonly EmrMenuEntry[] => [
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

  async function mount(Component: typeof EmrMenu | typeof EmrSplitButton, initial: Record<string, unknown>) {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    const log: string[] = [];
    let props: Record<string, unknown> = {
      controlId: 'sm',
      label: 'Encounter actions',
      items: structuredItems(),
      onOpenChange: (open: boolean) => log.push(`openChange:${open}`),
      onItemSelected: (item: { id: string }) => log.push(`itemSelected:${item.id}`),
      onCheckedChange: (change: unknown) => log.push(`checkedChange:${JSON.stringify(change)}`),
      onOpenSubmenuIdChange: (id: string | null) => log.push(`openSubmenuIdChange:${JSON.stringify(id)}`),
      ...initial,
    };
    const render = async (next: Record<string, unknown> = {}) => {
      props = { ...props, ...next };
      await act(async () => root.render(createElement(Component as typeof EmrMenu, props as never)));
    };
    await render();
    const rows = () => Array.from(host.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]'));
    const row = (label: string) => rows().find(el => el.textContent?.includes(label) && !el.getAttribute('aria-label')?.startsWith('Back'))!;
    const key = async (target: Element, k: string) => {
      await act(async () => {
        target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
      });
    };
    const click = async (target: HTMLElement) => {
      await act(async () => {
        target.focus();
        target.click();
      });
    };
    const cleanup = async () => {
      await act(async () => root.unmount());
      host.remove();
    };
    return { host, render, row, key, click, log, cleanup };
  }

  it('renders groups, labels, separators, checkable state and the submenu trigger; flat items gain none of it', async () => {
    const { host, render, row, cleanup } = await mount(EmrMenu, { open: true });
    const panel = host.querySelector('[role="menu"]')!;
    const groups = Array.from(panel.querySelectorAll('[role="group"]'));
    expect(groups.map(g => document.getElementById(g.getAttribute('aria-labelledby')!)?.textContent)).toEqual(['Document', 'View', 'Sort by']);
    expect(panel.querySelectorAll('[role="separator"]')).toHaveLength(2);
    expect(row('Show inactive').getAttribute('role')).toBe('menuitemcheckbox');
    expect(row('Show inactive').getAttribute('aria-checked')).toBe('false');
    expect(Array.from(panel.querySelectorAll('[role="menuitemradio"]')).map(r => r.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false']);
    expect(row('Export').id).toBe('sm-menu-item-export');
    expect(row('Export').getAttribute('aria-haspopup')).toBe('menu');
    expect(row('Export').getAttribute('aria-expanded')).toBe('false');

    await render({ items: [{ id: 'save', label: 'Save' }, { id: 'void', label: 'Void', dividerBefore: true }] });
    expect(host.querySelector('[role="group"], [aria-checked], [role="menu"] [aria-haspopup]')).toBeNull();
    expect(host.querySelectorAll('[role="separator"]')).toHaveLength(1);
    await cleanup();
  });

  it('requests checkbox and radio changes without flipping state or closing; a refused toggle keeps focus', async () => {
    const { render, row, click, log, cleanup } = await mount(EmrMenu, { open: true });
    const checkbox = row('Show inactive');
    await click(checkbox);
    expect(log).toEqual(['checkedChange:{"kind":"checkbox","id":"show-inactive","checked":true}']);
    expect(checkbox.getAttribute('aria-checked')).toBe('false');
    expect(document.activeElement).toBe(checkbox);

    await render({ items: structuredItems(true) });
    expect(row('Show inactive')).toBe(checkbox);
    expect(checkbox.getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(checkbox);

    await click(row('Name'));
    await click(row('Date recorded'));
    expect(log.slice(1)).toEqual(['checkedChange:{"kind":"radio","groupId":"sort","value":"sort-name"}']);
    await cleanup();
  });

  it('opens and closes the submenu by keyboard with one request per gesture and moves focus after acceptance', async () => {
    const { host, row, key, log, cleanup } = await mount(EmrMenu, { open: true });
    row('Export').focus();
    await key(row('Export'), 'ArrowRight');
    expect(log).toEqual(['openSubmenuIdChange:"export"']);
    const sub = host.querySelector('#sm-sub-export')!;
    expect(sub.getAttribute('role')).toBe('menu');
    expect(sub.getAttribute('aria-labelledby')).toBe('sm-menu-item-export');
    expect(row('Export').getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(row('FHIR Bundle'));
    await key(row('FHIR Bundle'), 'ArrowDown');
    expect(document.activeElement).toBe(row('PDF summary'));
    await key(row('PDF summary'), 'ArrowDown');
    expect(document.activeElement).toBe(row('FHIR Bundle'));
    await key(row('FHIR Bundle'), 'm');
    expect(document.activeElement).toBe(row('FHIR Bundle'));
    await key(row('FHIR Bundle'), 'ArrowLeft');
    expect(log).toEqual(['openSubmenuIdChange:"export"', 'openSubmenuIdChange:null']);
    expect(host.querySelector('#sm-sub-export')).toBeNull();
    expect(document.activeElement).toBe(row('Export'));

    await key(row('Export'), 'ArrowRight');
    await key(row('FHIR Bundle'), 'Escape');
    expect(log.slice(2)).toEqual(['openSubmenuIdChange:"export"', 'openSubmenuIdChange:null']);
    expect(host.querySelector('[role="menu"]')).not.toBeNull();
    expect(document.activeElement).toBe(row('Export'));
    await cleanup();
  });

  it('honours a controlled openSubmenuId: refusal, delayed acceptance, no focus theft, unresolved ids', async () => {
    const { host, render, row, key, log, cleanup } = await mount(EmrMenu, { open: true, openSubmenuId: null });
    row('Export').focus();
    await key(row('Export'), 'ArrowRight');
    expect(log).toEqual(['openSubmenuIdChange:"export"']);
    expect(host.querySelector('#sm-sub-export')).toBeNull();
    expect(document.activeElement).toBe(row('Export'));

    await render({ openSubmenuId: 'export' });
    expect(document.activeElement).toBe(row('FHIR Bundle'));

    await render({ openSubmenuId: null });
    row('Export').focus();
    await key(row('Export'), 'ArrowRight');
    row('Print prescription').focus();
    await render({ openSubmenuId: 'export' });
    expect(host.querySelector('#sm-sub-export')).not.toBeNull();
    expect(document.activeElement).toBe(row('Print prescription'));

    const before = log.length;
    await render({ openSubmenuId: 'nope' });
    expect(host.querySelector('[id^="sm-sub-"]')).toBeNull();
    expect(log.length).toBe(before);
    await cleanup();
  });

  it('keeps both panels on a refused root close from a submenu row and drops the submenu after the host accepts', async () => {
    const { host, render, row, key, click, log, cleanup } = await mount(EmrMenu, { open: true });
    const trigger = host.querySelector<HTMLElement>('#sm-trigger')!;
    row('Export').focus();
    await key(row('Export'), 'ArrowRight');
    log.length = 0;
    const pdf = row('PDF summary');
    await click(pdf);
    expect(log).toEqual(['openChange:false', 'itemSelected:export-pdf']);
    expect(host.querySelector('#sm-sub-export')).not.toBeNull();
    expect(document.activeElement).toBe(pdf);

    await render({ open: false });
    expect(log).toEqual(['openChange:false', 'itemSelected:export-pdf', 'openSubmenuIdChange:null']);
    expect(document.activeElement).toBe(trigger);

    await render({ open: true });
    expect(host.querySelector('[id^="sm-sub-"]')).toBeNull();
    await cleanup();
  });

  it('orders uncontrolled action events as openChange, itemSelected, openSubmenuIdChange(null)', async () => {
    const { host, row, key, click, log, cleanup } = await mount(EmrMenu, {});
    const trigger = host.querySelector<HTMLElement>('#sm-trigger')!;
    trigger.focus();
    await key(trigger, 'ArrowDown');
    expect(document.activeElement).toBe(row('Print prescription'));
    await key(row('Print prescription'), 'ArrowDown');
    await key(row('Export'), ' ');
    expect(document.activeElement).toBe(row('FHIR Bundle'));
    await click(row('PDF summary'));
    expect(log).toEqual(['openChange:true', 'openSubmenuIdChange:"export"', 'openChange:false', 'itemSelected:export-pdf', 'openSubmenuIdChange:null']);
    expect(document.activeElement).toBe(trigger);
    await cleanup();
  });

  it('drills in when no flyout fits and returns focus to the submenu trigger from the back row', async () => {
    const innerWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 200 });
    const { host, row, key, log, cleanup } = await mount(EmrMenu, { open: true });
    try {
      row('Export').focus();
      await key(row('Export'), 'ArrowRight');
      const panel = host.querySelector('[role="menu"]')!;
      expect(host.querySelector('[id^="sm-sub-"]')).toBeNull();
      expect(panel.getAttribute('aria-label')).toBe('Export');
      expect(panel.getAttribute('aria-labelledby')).toBeNull();
      const back = host.querySelector<HTMLElement>('[aria-label="Back, Export"]')!;
      expect(back.getAttribute('role')).toBe('menuitem');
      expect(document.activeElement).toBe(back);
      expect(row('FHIR Bundle')).toBeTruthy();
      await key(back, ' ');
      expect(log).toEqual(['openSubmenuIdChange:"export"', 'openSubmenuIdChange:null']);
      expect(host.querySelector('[aria-label="Back, Export"]')).toBeNull();
      expect(document.activeElement).toBe(row('Export'));
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: innerWidth });
      await cleanup();
    }
  });

  it('gives the Split Button the same structured contract and blocks requests while loading', async () => {
    const { host, render, row, key, click, log, cleanup } = await mount(EmrSplitButton, { open: true, label: 'Sign encounter' });
    expect(host.querySelectorAll('[role="menu"] [role="group"]')).toHaveLength(3);
    await click(row('Show inactive'));
    row('Export').focus();
    await key(row('Export'), 'ArrowRight');
    expect(document.activeElement).toBe(row('FHIR Bundle'));
    await click(row('FHIR Bundle'));
    await render({ open: false });
    expect(log).toEqual([
      'checkedChange:{"kind":"checkbox","id":"show-inactive","checked":true}',
      'openSubmenuIdChange:"export"',
      'openChange:false',
      'itemSelected:export-fhir',
      'openSubmenuIdChange:null',
    ]);
    log.length = 0;
    await render({ loading: true, open: true });
    expect(host.querySelector('[role="menu"]')).toBeNull();
    expect(log).toEqual([]);
    await cleanup();
  });
});
