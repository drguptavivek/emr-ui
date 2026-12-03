// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { registerL1Elements, type EmrDateInputElement } from './l1-primitives.js';

registerL1Elements();

async function mount(): Promise<EmrDateInputElement> {
  const el = document.createElement('emr-date-input') as EmrDateInputElement;
  el.label = 'Review date';
  el.value = '2026-03-05';
  document.body.append(el);
  await el.updateComplete;
  return el;
}

describe('emr-date-input contract', () => {
  it('shows dd-mm-yyyy by default and narrows by precision', async () => {
    const el = await mount();
    const input = () => el.shadowRoot!.querySelector('input')!;
    expect(input().value).toBe('05-03-2026');
    expect(input().placeholder).toBe('dd-mm-yyyy');
    el.precision = 'month';
    await el.updateComplete;
    expect(input().value).toBe('03-2026');
    expect(input().placeholder).toBe('mm-yyyy');
    el.remove();
  });

  it('emits only complete in-range dates or null while typing', async () => {
    const el = await mount();
    el.min = '2026-01-01';
    el.max = '2026-12-31';
    await el.updateComplete;
    const events: unknown[] = [];
    el.addEventListener('valueChange', e => events.push((e as CustomEvent).detail));
    const input = el.shadowRoot!.querySelector('input')!;
    for (const text of ['07-04-2026', '07-04', '07-04-2027', '31-02-2026', '']) {
      input.value = text;
      input.dispatchEvent(new Event('input'));
    }
    expect(events).toEqual(['2026-04-07', null]);
    el.remove();
  });

  it('clears with a labelled button that emits value then cleared, and never when locked', async () => {
    const el = await mount();
    el.clearable = true;
    await el.updateComplete;
    const events: string[] = [];
    el.addEventListener('valueChange', e => events.push(`value:${(e as CustomEvent).detail}`));
    el.addEventListener('cleared', () => events.push('cleared'));
    el.shadowRoot!.querySelector<HTMLButtonElement>('button[aria-label="Clear Review date"]')!.click();
    expect(events).toEqual(['value:null', 'cleared']);
    el.value = '2026-03-05';
    el.readOnly = true;
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('button[aria-label="Clear Review date"]')).toBeNull();
    el.remove();
  });

  it('reports focus, blur and Enter, and caps a non-full-width control', async () => {
    const el = await mount();
    el.fullWidth = false;
    el.clearable = true;
    await el.updateComplete;
    const events: string[] = [];
    for (const name of ['focused', 'blurred', 'submitted']) el.addEventListener(name, () => events.push(name));
    const input = el.shadowRoot!.querySelector('input')!;
    input.dispatchEvent(new Event('focus'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    input.dispatchEvent(new Event('blur'));
    expect(events).toEqual(['focused', 'submitted', 'blurred']);
    expect(el.shadowRoot!.querySelector<HTMLElement>('.date-wrap')!.style.maxWidth).toBe('260px');
    el.remove();
  });
});
