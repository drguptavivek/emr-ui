// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('react-native-web'));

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
