// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('react-native-web'));

import { EmrPairedInput } from './l1-inputs';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Props = Parameters<typeof EmrPairedInput>[0];

describe('EmrPairedInput (React Web)', () => {
  let host: HTMLElement;
  let root: Root;
  const events: Array<[string, unknown]> = [];
  const inputs = () => host.querySelectorAll('input');
  const render = async (props: Partial<Props> = {}) => act(async () => root.render(createElement(EmrPairedInput, {
    label: 'Reading', firstLabel: 'OD', secondLabel: 'OS', firstValue: '5', secondValue: '1.5',
    onFirstValueChange: v => events.push(['first', v]),
    onSecondValueChange: v => events.push(['second', v]),
    onBlurred: () => events.push(['blurred', null]),
    ...props,
  })));
  const type = async (index: number, text: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(inputs()[index], text);
    inputs()[index]!.dispatchEvent(new Event('input', { bubbles: true }));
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
  });

  it('judges each side by its own type and bounds, and never emits rejected text', async () => {
    await render({ firstInputType: 'integer', secondInputType: 'decimal', firstMin: 0, firstMax: 20 });
    await type(0, 'abc'); await type(0, '21'); await type(0, '1.5');
    await type(1, 'x'); await type(1, '2,5'); await type(1, '');
    expect(events).toEqual([['second', '2.5'], ['second', null]]);
  });

  it('marks a rejected draft invalid and snaps back to the accepted value on blur', async () => {
    await render({ firstInputType: 'integer' });
    await type(0, 'abc');
    expect(inputs()[0]!.getAttribute('aria-invalid')).toBe('true');
    expect(inputs()[0]!.value).toBe('abc');
    await act(async () => { inputs()[0]!.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); inputs()[0]!.blur(); });
    expect(inputs()[0]!.value).toBe('5');
    expect(inputs()[0]!.hasAttribute('aria-invalid')).toBe(false);
  });

  it('announces a per-side error on that side only, with its own text', async () => {
    await render({ secondError: 'OS out of range' });
    expect(inputs()[0]!.hasAttribute('aria-invalid')).toBe(false);
    expect(inputs()[1]!.getAttribute('aria-invalid')).toBe('true');
    const alert = host.querySelector('[role="alert"]')!;
    expect(alert.textContent).toBe('OS out of range');
    expect(inputs()[1]!.getAttribute('aria-describedby')).toContain(alert.id);
  });

  it('keeps empty sides empty and never emits while locked', async () => {
    await render({ firstValue: null, secondValue: null, readOnly: true });
    expect(inputs()[0]!.value).toBe('');
    await type(0, '9');
    expect(events).toEqual([]);
  });
});
