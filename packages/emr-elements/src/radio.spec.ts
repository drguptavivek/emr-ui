// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { EmrRadioElement } from './radio.js';

if (!customElements.get('emr-radio-test')) customElements.define('emr-radio-test', EmrRadioElement);

describe('EmrRadioElement', () => {
  it('emits a checked change and the selected option value', async () => {
    const el = document.createElement('emr-radio-test') as EmrRadioElement;
    el.value = 'urgent';
    el.label = 'Urgent';
    document.body.append(el);
    await el.updateComplete;
    const checked: boolean[] = [];
    const values: string[] = [];
    el.addEventListener('checkedChange', (event) => checked.push((event as CustomEvent<boolean>).detail));
    el.addEventListener('valueChange', (event) => values.push((event as CustomEvent<string>).detail));

    const input = el.shadowRoot!.querySelector('input')!;
    input.click();

    expect(checked).toEqual([true]);
    expect(values).toEqual(['urgent']);
    expect(input.checked).toBe(false);
    el.remove();
  });
});
