// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { registerL1Elements, type EmrNumberInputElement } from './l1-primitives.js';

registerL1Elements();

describe('emr-number-input', () => {
  let el: EmrNumberInputElement;
  const changes: Array<number | null> = [];
  const root = () => el.shadowRoot!;
  const input = () => root().querySelector<HTMLInputElement>('input')!;
  const button = (label: string) => root().querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
  const type = (text: string) => { input().value = text; input().dispatchEvent(new Event('input')); };
  const mount = async (props: Partial<EmrNumberInputElement> = {}) => {
    el = document.createElement('emr-number-input') as EmrNumberInputElement;
    el.label = 'Spherical power';
    Object.assign(el, props);
    document.body.append(el);
    el.addEventListener('valueChange', event => changes.push((event as CustomEvent).detail));
    await el.updateComplete;
  };

  beforeEach(() => { changes.length = 0; });
  afterEach(() => el.remove());

  it('steps by 1 by default, from the accepted value, and clamps to the bounds', async () => {
    await mount({ value: -1.75, showSteppers: true, min: -3, max: 0 });
    button('Increase value').click();
    button('Decrease value').click();
    expect(changes).toEqual([-0.75, -2.75]);
  });

  it('honours an explicit decimal step without float drift', async () => {
    await mount({ value: 1.25, showSteppers: true, step: 0.01 });
    button('Decrease value').click();
    expect(changes).toEqual([1.24]);
  });

  it('disables the step button at a bound', async () => {
    await mount({ value: 10, showSteppers: true, max: 10 });
    expect(button('Increase value').disabled).toBe(true);
    expect(button('Decrease value').disabled).toBe(false);
  });

  it('steps on ArrowUp and ArrowDown like the buttons', async () => {
    await mount({ value: 2, step: 0.5 });
    input().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', cancelable: true }));
    input().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', cancelable: true }));
    expect(changes).toEqual([2.5, 1.5]);
  });

  it('emits a complete in-range number or null, and keeps everything else as an unemitted draft', async () => {
    await mount({ value: 5, min: 0, max: 10 });
    for (const text of ['7.25', '', '-', '1.', 'abc', '11', '-1']) type(text);
    expect(changes).toEqual([7.25, null]);
  });

  it('never emits when readOnly or disabled and restores the accepted value', async () => {
    await mount({ value: 5, showSteppers: true });
    for (const lock of ['readOnly', 'disabled'] as const) {
      el[lock] = true;
      await el.updateComplete;
      type('9');
      expect(input().value).toBe('5');
      el[lock] = false;
      await el.updateComplete;
    }
    expect(changes).toEqual([]);
  });

  it('shows the unit with and without steppers', async () => {
    await mount({ value: 5, unit: 'D' });
    expect(root().textContent).toContain('D');
    el.showSteppers = true;
    await el.updateComplete;
    expect(root().textContent).toContain('D');
  });
});
