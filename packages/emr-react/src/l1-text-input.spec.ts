// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('react-native-web'));

import { EmrTextInput } from './l1-inputs';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Props = Parameters<typeof EmrTextInput>[0];

describe('EmrTextInput (React Web)', () => {
  let host: HTMLElement;
  let root: Root;
  const changes: Array<string | null> = [];
  const events: string[] = [];
  const input = () => host.querySelector('input')!;
  const render = async (props: Partial<Props> = {}) => act(async () => root.render(createElement(EmrTextInput, {
    label: 'Chief complaint', value: 'Blurred vision', onValueChange: v => changes.push(v),
    onCleared: () => events.push('cleared'), onSubmit: () => events.push('submitted'), onBlur: () => events.push('blurred'), ...props,
  })));
  // React tracks the last value it set, so assign through the native setter like a real keystroke.
  const type = async (text: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input(), text);
    input().dispatchEvent(new Event('input', { bubbles: true }));
  });

  beforeEach(() => {
    changes.length = 0;
    events.length = 0;
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
  });

  it('asks the host to change the value and emits null for an empty draft', async () => {
    await render();
    await type('Blurred vision OD');
    await type('');
    expect(changes).toEqual(['Blurred vision OD', null]);
  });

  it('restores the accepted value when the host refuses the change (controlled)', async () => {
    await render();
    await type('Something else');
    expect(input().value).toBe('Blurred vision');
  });

  it('never emits and keeps the accepted value when readOnly, and stays focusable (not disabled)', async () => {
    await render({ readOnly: true, clearable: true });
    expect(input().readOnly).toBe(true);
    expect(input().disabled).toBe(false);
    await type('hostile');
    expect(changes).toEqual([]);
    expect(input().value).toBe('Blurred vision');
    expect(host.querySelector('[aria-label="Clear"]')).toBeNull();
  });

  it('renders disabled as a real disabled control (react-native-web otherwise yields readonly)', async () => {
    await render({ disabled: true, clearable: true });
    expect(input().disabled).toBe(true);
    await type('hostile');
    expect(changes).toEqual([]);
    expect(host.querySelector('[aria-label="Clear"]')).toBeNull();
  });

  it('describes the textbox by the hint, warning and error and flags aria-invalid only with an error', async () => {
    await render({ hint: 'Free text', warning: 'Check laterality' });
    const described = () => document.getElementById(input().getAttribute('aria-describedby')!)!.textContent;
    expect(described()).toContain('Free text');
    expect(described()).toContain('Check laterality');
    expect(input().getAttribute('aria-invalid')).toBeNull();
    await render({ hint: 'Free text', error: 'Required' });
    expect(input().getAttribute('aria-invalid')).toBe('true');
    expect(described()).toContain('Required');
  });

  it('is chromeless with a hidden label: keeps the name, aria-invalid and the counter, not the label or message text', async () => {
    await render({ labelHidden: true, showCount: true, maxLength: 20, hint: 'Free text', error: 'Required' });
    expect(host.textContent).toContain('14 / 20');
    expect(host.textContent).not.toContain('Free text');
    expect(host.textContent).not.toContain('Required');
    expect(input().getAttribute('aria-label')).toContain('Chief complaint');
    expect(input().getAttribute('aria-invalid')).toBe('true');
    expect(input().hasAttribute('aria-describedby')).toBe(false);
    expect(host.querySelector('[id$="-label"]')).toBeNull();
    await render({ showCount: true });
    expect(host.textContent).not.toContain(' / ');
  });

  it('limits the draft to maxLength and passes autoComplete and type through', async () => {
    await render({ maxLength: 8, type: 'email', autoComplete: 'off' as never });
    expect(input().maxLength).toBe(8);
    expect(input().type).toBe('email');
    expect(input().getAttribute('autocomplete')).toBe('off');
    await render({ maxLength: 8 });
    await type('0123456789');
    expect(changes).toEqual(['01234567']);
  });

  it('Clear asks for null once, emits cleared once and returns focus to the field', async () => {
    await render({ clearable: true });
    const clear = host.querySelector<HTMLElement>('[aria-label="Clear"]')!;
    expect(clear).not.toBeNull();
    await act(async () => { clear.click(); });
    expect(document.activeElement).toBe(input());
    expect(changes).toEqual([null]);
    expect(events).toEqual(['cleared']);
    await render({ clearable: true, value: null });
    expect(host.querySelector('[aria-label="Clear"]')).toBeNull();
  });

  it('submits on Enter', async () => {
    await render();
    await act(async () => { input().focus(); });
    await act(async () => { input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    expect(events.filter(name => name === 'submitted')).toEqual(['submitted']);
    expect(document.activeElement).toBe(input());
    expect(events).not.toContain('blurred');
  });
});
