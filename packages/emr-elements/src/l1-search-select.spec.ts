// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { registerL1Elements, type EmrSearchSelectElement } from './l1-primitives.js';

registerL1Elements();

describe('emr-search-select capacity (maxSelections)', () => {
  let el: EmrSearchSelectElement;
  const events: Array<[string, unknown]> = [];
  const input = () => el.shadowRoot!.querySelector<HTMLInputElement>('input')!;
  const rows = () => [...el.shadowRoot!.querySelectorAll<HTMLButtonElement>('button[role="option"]')];
  const type = async (text: string) => {
    input().value = text;
    input().dispatchEvent(new Event('input'));
    await el.updateComplete;
  };
  const enter = async () => {
    input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await el.updateComplete;
  };
  const mount = async (props: Partial<EmrSearchSelectElement> = {}) => {
    el = document.createElement('emr-search-select') as EmrSearchSelectElement;
    Object.assign(el, {
      label: 'Dx', multiple: true, creatable: true, filterMode: 'local', open: true, maxSelections: 2, value: ['a', 'b'],
      options: [
        { value: 'a', label: 'Alpha', group: 'G1' },
        { value: 'b', label: 'Beta', group: 'G1' },
        { value: 'c', label: 'Gamma', group: 'G2' },
      ],
    }, props);
    for (const name of ['valueChange', 'optionSelected', 'createRequested', 'removeRequested']) {
      el.addEventListener(name, (e) => events.push([name, (e as CustomEvent).detail]));
    }
    document.body.append(el);
    await el.updateComplete;
  };

  beforeEach(() => { events.length = 0; });
  afterEach(() => el.remove());

  it('blocks select and create by pointer at capacity across groups, but removes', async () => {
    await mount();
    const gamma = rows().find(r => r.textContent?.includes('Gamma'))!;
    expect(gamma.disabled).toBe(true);
    gamma.click();
    expect(events).toEqual([]);
    rows().find(r => r.textContent?.includes('Alpha'))!.click();
    expect(events).toEqual([['removeRequested', 'a'], ['valueChange', ['b']]]);
    events.length = 0;
    await type('Zeta');
    const create = el.shadowRoot!.querySelector<HTMLButtonElement>('[data-custom-option="true"]')!;
    expect(create.getAttribute('aria-disabled')).toBe('true');
    create.click();
    expect(events.filter(([name]) => name !== 'queryChange')).toEqual([]);
  });

  it('blocks create and select by Enter at capacity and keeps the typed query', async () => {
    await mount();
    await type('Zeta');
    await enter();
    await type('Gam');
    await enter();
    expect(events.filter(([name]) => name !== 'queryChange')).toEqual([]);
    expect(input().value).toBe('Gam');
  });

  it('creates below capacity and does not exceed it', async () => {
    await mount({ value: ['a'] });
    await type('Zeta');
    await enter();
    expect(events.map(([name]) => name)).toEqual(['createRequested', 'optionSelected', 'valueChange']);
    expect(events.at(-1)).toEqual(['valueChange', ['a', 'Zeta']]);
  });

  it('ignores every intent when read only', async () => {
    await mount({ value: ['a'], readOnly: true });
    el.open = true;
    await el.updateComplete;
    await type('Zeta');
    await enter();
    expect(events).toEqual([]);
  });
});
