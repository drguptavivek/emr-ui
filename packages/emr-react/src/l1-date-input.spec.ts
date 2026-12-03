// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('react-native-web'));

import { EmrDateInput } from './l1-inputs';
import { EmrLabelsProvider } from './labels';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Props = Parameters<typeof EmrDateInput>[0];

describe('EmrDateInput (React Web)', () => {
  let host: HTMLElement;
  let root: Root;
  const events: string[] = [];
  const input = () => host.querySelector('input')!;
  const render = async (props: Partial<Props> = {}) => act(async () => root.render(createElement(EmrDateInput, {
    label: 'Review date',
    value: '2026-03-05',
    onValueChange: v => events.push(`value:${v}`),
    onBlur: () => events.push('blur'),
    onSubmit: () => events.push('submit'),
    onCleared: () => events.push('cleared'),
    ...props,
  })));
  const type = async (text: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input(), text);
    input().dispatchEvent(new Event('input', { bubbles: true }));
  });

  beforeEach(() => {
    events.length = 0;
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.restoreAllMocks();
  });

  it('toggles an explicit displayFormat on and off without a hook error', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    await render({ displayFormat: 'yyyy-mm-dd' });
    expect(input().value).toBe('2026-03-05');
    await render({ displayFormat: undefined });
    expect(input().value).toBe('05-03-2026');
    await render({ displayFormat: 'mm/dd/yyyy' });
    expect(input().value).toBe('03/05/2026');
    await render({});
    expect(input().value).toBe('05-03-2026');
    expect(errors).not.toHaveBeenCalled();
  });

  it('falls back to the locale labels format, and an explicit format wins', async () => {
    await act(async () => root.render(createElement(EmrLabelsProvider, { labels: { dateFormat: 'yyyy-mm-dd' } },
      createElement(EmrDateInput, { label: 'Review date', value: '2026-03-05', onValueChange: () => {} }))));
    expect(input().value).toBe('2026-03-05');
    await act(async () => root.render(createElement(EmrLabelsProvider, { labels: { dateFormat: 'yyyy-mm-dd' } },
      createElement(EmrDateInput, { label: 'Review date', displayFormat: 'dd/mm/yyyy', value: '2026-03-05', onValueChange: () => {} }))));
    expect(input().value).toBe('05/03/2026');
  });

  it('emits only complete in-range dates or null while typing', async () => {
    await render({ min: '2026-01-01', max: '2026-12-31' });
    for (const text of ['07-04-2026', '07-04', '07-04-2027', '31-02-2026', '']) await type(text);
    expect(events).toEqual(['value:2026-04-07', 'value:null']);
  });

  it('shows the precision placeholder and caps a non-full-width control', async () => {
    await render({ value: null, precision: 'month', fullWidth: false });
    expect(input().placeholder).toBe('mm-yyyy');
    expect(getComputedStyle(input().parentElement!).maxWidth).toBe('180px');
  });

  it('clears with a labelled button that emits value then cleared', async () => {
    await render({ clearable: true });
    const clear = host.querySelector<HTMLElement>('[aria-label="Clear Review date"]')!;
    await act(async () => { clear.click(); });
    expect(events).toEqual(['value:null', 'cleared']);
    await render({ clearable: true, readOnly: true });
    expect(host.querySelector('[aria-label="Clear Review date"]')).toBeNull();
  });

  it('snaps a rejected draft back on blur and reports blur and Enter only while editable', async () => {
    await render();
    await act(async () => { input().focus(); });
    await type('31-02-2026');
    expect(input().value).toBe('31-02-2026');
    await act(async () => { input().blur(); });
    expect(input().value).toBe('05-03-2026');
    expect(events).toEqual(['blur']);
    await act(async () => { input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    expect(events).toContain('submit');
    events.length = 0;
    await render({ readOnly: true });
    await act(async () => { input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    expect(events).toEqual([]);
  });

  it('names the field by its label alone and exposes required through aria-required', async () => {
    await render({ required: true });
    expect(input().getAttribute('aria-label')).toBe('Review date');
    expect(input().hasAttribute('aria-labelledby')).toBe(false);
    expect(input().getAttribute('aria-required')).toBe('true');
  });
});
