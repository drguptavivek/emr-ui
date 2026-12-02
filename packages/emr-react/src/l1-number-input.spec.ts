// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('react-native-web'));

import { EmrNumberInput } from './l1-inputs';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Props = Parameters<typeof EmrNumberInput>[0];

describe('EmrNumberInput (React Web)', () => {
  let host: HTMLElement;
  let root: Root;
  const changes: Array<number | null> = [];
  const input = () => host.querySelector('input')!;
  const button = (label: string) => host.querySelector<HTMLElement>(`[aria-label="${label}"]`)!;
  const render = async (props: Partial<Props> = {}) => act(async () => root.render(createElement(EmrNumberInput, {
    label: 'Spherical power', value: 5, showSteppers: true, onValueChange: v => changes.push(v), ...props,
  })));
  const type = async (text: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input(), text);
    input().dispatchEvent(new Event('input', { bubbles: true }));
  });
  const click = async (label: string) => act(async () => { button(label).click(); });
  const key = async (name: string) => act(async () => { input().dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })); });

  beforeEach(() => {
    changes.length = 0;
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
  });

  it('steps by 1 by default (not 0.5) and clamps to the bounds', async () => {
    await render({ value: -1.75, min: -3, max: 0 });
    await click('Increase value');
    await click('Decrease value');
    expect(changes).toEqual([-0.75, -2.75]);
  });

  it('honours an explicit decimal step without float drift', async () => {
    await render({ value: 1.25, step: 0.01 });
    await click('Decrease value');
    expect(changes).toEqual([1.24]);
  });

  it('disables the step button at a bound', async () => {
    await render({ value: 10, max: 10 });
    expect(button('Increase value').getAttribute('aria-disabled')).toBe('true');
    expect(button('Decrease value').getAttribute('aria-disabled')).not.toBe('true');
  });

  it('steps on ArrowUp and ArrowDown like the buttons', async () => {
    await render({ value: 2, step: 0.5, showSteppers: false });
    await key('ArrowUp');
    await key('ArrowDown');
    expect(changes).toEqual([2.5, 1.5]);
  });

  it('emits a complete in-range number or null, and keeps everything else as an unemitted draft', async () => {
    await render({ min: 0, max: 10 });
    for (const text of ['7.25', '', '-', '1.', 'abc', '11', '-1']) await type(text);
    expect(changes).toEqual([7.25, null]);
  });

  it('never emits when locked and keeps the accepted value', async () => {
    await render({ readOnly: true });
    await type('9');
    await render({ disabled: true });
    await type('9');
    expect(changes).toEqual([]);
    expect(input().value).toBe('5');
  });

  it('shows the unit with and without steppers', async () => {
    await render({ unit: 'D' });
    expect(host.textContent).toContain('D');
    await render({ unit: 'D', showSteppers: false });
    expect(host.textContent).toContain('D');
  });
});
