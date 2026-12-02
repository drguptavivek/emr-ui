// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { registerL1Elements, type EmrPairedInputElement } from './l1-primitives.js';

registerL1Elements();

describe('emr-paired-input', () => {
  let el: EmrPairedInputElement;
  const events: Array<[string, unknown]> = [];
  const inputs = () => el.shadowRoot!.querySelectorAll<HTMLInputElement>('input');
  const type = (index: number, text: string) => {
    const field = inputs()[index]!;
    field.value = text;
    field.dispatchEvent(new Event('input'));
  };
  const mount = async (props: Partial<EmrPairedInputElement> = {}) => {
    el = document.createElement('emr-paired-input') as EmrPairedInputElement;
    el.label = 'Reading';
    el.firstLabel = 'OD';
    el.secondLabel = 'OS';
    Object.assign(el, props);
    document.body.append(el);
    for (const name of ['firstValueChange', 'secondValueChange', 'blurred']) {
      el.addEventListener(name, (e) => events.push([name, (e as CustomEvent).detail]));
    }
    await el.updateComplete;
  };

  beforeEach(() => { events.length = 0; });
  afterEach(() => el.remove());

  it('judges each side by its own type and bounds, and never emits rejected text', async () => {
    await mount({ firstInputType: 'integer', secondInputType: 'decimal', firstMin: 0, firstMax: 20, firstValue: '5', secondValue: '1.5' });
    type(0, 'abc'); type(0, '21'); type(0, '1.5');
    type(1, 'x'); type(1, '2,5'); type(1, '');
    expect(events).toEqual([['secondValueChange', '2.5'], ['secondValueChange', null]]);
  });

  it('marks a rejected draft invalid and snaps back to the accepted value on blur', async () => {
    await mount({ firstInputType: 'integer', firstValue: '5' });
    type(0, 'abc');
    await el.updateComplete;
    expect(inputs()[0]!.getAttribute('aria-invalid')).toBe('true');
    expect(inputs()[0]!.value).toBe('abc');
    inputs()[0]!.dispatchEvent(new Event('blur'));
    await el.updateComplete;
    expect(inputs()[0]!.value).toBe('5');
    expect(inputs()[0]!.hasAttribute('aria-invalid')).toBe(false);
    expect(events).toEqual([['blurred', null]]);
  });

  it('announces a per-side error on that side only, with its own text', async () => {
    await mount({ secondError: 'OS out of range', firstValue: '1', secondValue: '2' });
    expect(inputs()[0]!.hasAttribute('aria-invalid')).toBe(false);
    expect(inputs()[1]!.getAttribute('aria-invalid')).toBe('true');
    const id = inputs()[1]!.getAttribute('aria-describedby')!;
    expect(el.shadowRoot!.getElementById(id)!.textContent).toBe('OS out of range');
    expect(el.shadowRoot!.getElementById(id)!.getAttribute('role')).toBe('alert');
  });

  it('keeps an explicit empty side list empty and inherits only an unset one', async () => {
    const common = [{ value: '6/6', label: '6/6' }];
    await mount({ inputType: 'select', options: common, firstOptions: [] });
    const selects = el.shadowRoot!.querySelectorAll<HTMLElement & { options: unknown[] }>('emr-select');
    expect(selects[0]!.options).toEqual([]);
    expect(selects[1]!.options).toEqual(common);
  });

  it('keeps empty sides empty and never emits while locked', async () => {
    await mount({ firstValue: null, secondValue: null, readOnly: true });
    expect(inputs()[0]!.value).toBe('');
    type(0, '9');
    expect(events).toEqual([]);
    expect(inputs()[0]!.value).toBe('');
  });
});
