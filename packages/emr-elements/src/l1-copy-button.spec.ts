// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EmrCopyFailure } from '@drguptavivek/emr-controller';
import { EmrCopyButtonElement, registerL1Wave2Elements } from './l1-primitives-wave2';

registerL1Wave2Elements();

const flush = async (element: EmrCopyButtonElement) => {
  await vi.advanceTimersByTimeAsync(0);
  await element.updateComplete;
};

describe('emr-copy-button clipboard outcomes', () => {
  let host: HTMLElement;
  let copy: EmrCopyButtonElement;
  const copied: string[] = [];
  const failed: EmrCopyFailure[] = [];
  const button = () => copy.shadowRoot!.querySelector<HTMLButtonElement>('button')!;
  const status = () => copy.shadowRoot!.querySelector('[role="status"]')!.textContent;

  beforeEach(async () => {
    vi.useFakeTimers();
    copied.length = 0;
    failed.length = 0;
    host = document.createElement('div');
    document.body.append(host);
    copy = document.createElement('emr-copy-button') as EmrCopyButtonElement;
    copy.value = 'MRN-1';
    host.append(copy);
    copy.addEventListener('copied', event => copied.push((event as CustomEvent<string>).detail));
    copy.addEventListener('copyFailed', event => failed.push((event as CustomEvent<EmrCopyFailure>).detail));
    await copy.updateComplete;
  });
  afterEach(() => {
    host.remove();
    vi.useRealTimers();
  });

  it('emits copied only after the write resolves', async () => {
    let finish!: () => void;
    const writer = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
    copy.clipboardWriter = writer;
    button().click();
    await flush(copy);
    expect(writer).toHaveBeenCalledWith('MRN-1');
    expect(copied).toEqual([]);
    expect(button().dataset['copyState']).toBe('idle');
    finish();
    await flush(copy);
    expect(copied).toEqual(['MRN-1']);
    expect(button().dataset['copyState']).toBe('copied');
    expect(status()).toBe('Copied');
  });

  it.each([
    ['rejection', () => Promise.reject(new Error('denied')), 'rejected'],
    ['throw', () => { throw new Error('blocked'); }, 'rejected'],
    ['false return', () => false, 'rejected'],
  ] as const)('reports a %s as copyFailed without copied', async (_name, writer, reason) => {
    copy.clipboardWriter = writer;
    button().click();
    await flush(copy);
    expect(copied).toEqual([]);
    expect(failed).toEqual([{ value: 'MRN-1', reason }]);
    expect(button().dataset['copyState']).toBe('failed');
    expect(button().getAttribute('aria-label')).toBe('Copy failed');
    expect(status()).toBe('Copy failed');
  });

  it('reports rejected when the browser has no working clipboard', async () => {
    button().click();
    await flush(copy);
    expect(failed).toEqual([{ value: 'MRN-1', reason: 'rejected' }]);
  });

  it('resets feedback after the delay and 0 keeps it until the next copy', async () => {
    copy.clipboardWriter = () => undefined;
    copy.feedbackDurationMs = 500;
    button().click();
    await flush(copy);
    await vi.advanceTimersByTimeAsync(499);
    await copy.updateComplete;
    expect(button().dataset['copyState']).toBe('copied');
    await vi.advanceTimersByTimeAsync(2);
    await copy.updateComplete;
    expect(button().dataset['copyState']).toBe('idle');
    copy.feedbackDurationMs = 0;
    button().click();
    await flush(copy);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(button().dataset['copyState']).toBe('copied');
  });

  it('lets the latest of repeated activations win and restarts the timer', async () => {
    const resolvers: Array<() => void> = [];
    copy.clipboardWriter = () => new Promise<void>(resolve => resolvers.push(resolve));
    button().click();
    button().click();
    button().click();
    await flush(copy);
    resolvers.forEach(resolve => resolve());
    await flush(copy);
    expect(copied).toEqual(['MRN-1']);
    copy.clipboardWriter = () => undefined;
    await vi.advanceTimersByTimeAsync(1500);
    button().click();
    await flush(copy);
    expect(copied).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1500);
    await copy.updateComplete;
    expect(button().dataset['copyState']).toBe('copied');
  });

  it('ignores a late result after value change, disabled or disconnect', async () => {
    let finish!: () => void;
    copy.clipboardWriter = () => new Promise<void>(resolve => { finish = resolve; });
    button().click();
    copy.value = 'MRN-2';
    await copy.updateComplete;
    finish();
    await flush(copy);
    expect(copied).toEqual([]);
    button().click();
    copy.disabled = true;
    await copy.updateComplete;
    finish();
    await flush(copy);
    expect(copied).toEqual([]);
    expect(button().disabled).toBe(true);
    button().click();
    await flush(copy);
    expect(copied).toEqual([]);
    expect(failed).toEqual([]);
  });

  it('uses the feedback label when ariaLabel is empty and re-announces a repeated outcome', async () => {
    copy.clipboardWriter = () => undefined;
    copy.ariaLabel = '';
    await copy.updateComplete;
    expect(button().getAttribute('aria-label')).toBe('Copy');
    const added: string[] = [];
    const observer = new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => added.push(node.textContent ?? ''))));
    observer.observe(copy.shadowRoot!.querySelector('[role="status"]')!, { childList: true, subtree: true });
    button().click();
    await flush(copy);
    button().click();
    await flush(copy);
    await Promise.resolve();
    observer.disconnect();
    expect(added.filter(text => text.includes('Copied'))).toHaveLength(2);
  });

  it('does not run a write for an empty value', async () => {
    const writer = vi.fn();
    copy.clipboardWriter = writer;
    copy.value = '';
    await copy.updateComplete;
    button().click();
    await flush(copy);
    expect(writer).not.toHaveBeenCalled();
  });
});
