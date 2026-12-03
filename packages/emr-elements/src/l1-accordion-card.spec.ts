// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { registerL1Elements } from './l1-primitives.js';
import { registerL1Wave2Elements } from './l1-primitives-wave2.js';

registerL1Elements();
registerL1Wave2Elements();

const items = [{ id: 'a', title: 'A', content: 'one' }, { id: 'b', title: 'B', content: 'two' }];
const host = document.createElement('div');
document.body.append(host);
afterEach(() => { host.innerHTML = ''; });

async function mountAccordion(props: Record<string, unknown>) {
  const el = document.createElement('emr-accordion') as HTMLElement & { updateComplete: Promise<boolean> };
  Object.assign(el, { items, ...props });
  host.append(el);
  await el.updateComplete;
  const events: unknown[] = [];
  el.addEventListener('expandedIdsChange', (e) => events.push((e as CustomEvent).detail));
  const open = () => [...el.shadowRoot!.querySelectorAll('button')].map((b) => b.getAttribute('aria-expanded'));
  const click = async (i: number) => { el.shadowRoot!.querySelectorAll('button')[i]!.click(); await el.updateComplete; };
  return { el, events, open, click };
}

describe('emr-accordion controlled state', () => {
  it('keeps an explicitly empty expandedIds collapsed despite defaultExpandedIds', async () => {
    const { open } = await mountAccordion({ expandedIds: [], defaultExpandedIds: ['a'] });
    expect(open()).toEqual(['false', 'false']);
  });
  it('emits intent without mutating controlled expandedIds (rejected change)', async () => {
    const ids: readonly string[] = ['a'];
    const { el, events, open, click } = await mountAccordion({ expandedIds: ids, multiple: true });
    await click(1);
    expect(events).toEqual([['a', 'b']]);
    expect(el.expandedIds).toBe(ids);
    expect(open()).toEqual(['true', 'false']);
  });
  it('applies defaultExpandedIds and local toggles only when uncontrolled', async () => {
    const { el, events, open, click } = await mountAccordion({ defaultExpandedIds: ['a'], multiple: true });
    expect(open()).toEqual(['true', 'false']);
    await click(1);
    expect(events).toEqual([['a', 'b']]);
    expect(open()).toEqual(['true', 'true']);
    expect(el.expandedIds).toBeUndefined();
  });
});

describe('emr-card projection and nested controls', () => {
  const mountCard = async (html: string, props: Record<string, unknown> = {}) => {
    const el = document.createElement('emr-card') as HTMLElement & { updateComplete: Promise<boolean> };
    Object.assign(el, { interactive: true, ...props });
    el.innerHTML = html;
    host.append(el);
    await el.updateComplete;
    const activated: unknown[] = [];
    el.addEventListener('activated', () => activated.push(1));
    return { el, activated };
  };
  const q = (el: HTMLElement, sel: string) => el.shadowRoot!.querySelector<HTMLElement>(sel)!;

  it('shows header-only and footer projection without a label', async () => {
    const { el } = await mountCard('<span slot="header">H</span><span slot="footer">F</span>body');
    await el.updateComplete;
    expect(q(el, '.emr-card__header').hasAttribute('hidden')).toBe(false);
    expect(q(el, '.emr-card__footer').hasAttribute('hidden')).toBe(false);
  });
  it('hides empty header and footer', async () => {
    const { el } = await mountCard('body');
    expect(q(el, '.emr-card__header').hasAttribute('hidden')).toBe(true);
    expect(q(el, '.emr-card__footer').hasAttribute('hidden')).toBe(true);
  });
  it('does not activate from a nested button or link, but does from plain content', async () => {
    const { el, activated } = await mountCard('<button id="b">go</button><a id="l" href="#x">l</a><p id="p">text</p>');
    el.querySelector<HTMLElement>('#b')!.click();
    el.querySelector<HTMLElement>('#l')!.click();
    expect(activated).toEqual([]);
    el.querySelector<HTMLElement>('#b')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));
    el.querySelector<HTMLElement>('#b')!.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, composed: true }));
    expect(activated).toEqual([]);
    el.querySelector<HTMLElement>('#p')!.click();
    expect(activated).toEqual([1]);
  });
});
