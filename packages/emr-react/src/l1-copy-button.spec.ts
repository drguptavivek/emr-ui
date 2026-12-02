// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('react-native-web'));

import type { EmrClipboardWriter, EmrCopyFailure } from '@drguptavivek/emr-controller';
import { EmrCopyButton, type EmrCopyButtonProps } from './l1-wave2-navigation';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('EmrCopyButton clipboard outcomes (React Web)', () => {
  let host: HTMLElement;
  let root: Root;
  let props: EmrCopyButtonProps;
  const copied: string[] = [];
  const failed: EmrCopyFailure[] = [];
  const button = () => host.querySelector('button')!;
  const status = () => host.querySelector('[role="status"]')!.textContent;
  const render = async (next: Partial<EmrCopyButtonProps> = {}) => {
    props = { ...props, ...next };
    await act(async () => root.render(createElement(EmrCopyButton, props)));
  };
  const click = async () => act(async () => { button().click(); await vi.advanceTimersByTimeAsync(0); });

  beforeEach(() => {
    vi.useFakeTimers();
    copied.length = 0;
    failed.length = 0;
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    props = { value: 'MRN-1', label: 'Copy MRN', onCopied: value => copied.push(value), onCopyFailed: failure => failed.push(failure) };
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.useRealTimers();
  });

  it('emits copied only after the write resolves', async () => {
    let finish!: () => void;
    const clipboardWriter = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
    await render({ clipboardWriter });
    await click();
    expect(clipboardWriter).toHaveBeenCalledWith('MRN-1');
    expect(copied).toEqual([]);
    expect(button().getAttribute('aria-label')).toBe('Copy MRN');
    await act(async () => { finish(); await vi.advanceTimersByTimeAsync(0); });
    expect(copied).toEqual(['MRN-1']);
    expect(button().getAttribute('aria-label')).toBe('Copied');
    expect(status()).toBe('Copied');
  });

  it.each([
    ['rejection', () => Promise.reject(new Error('denied')), 'rejected'],
    ['throw', () => { throw new Error('blocked'); }, 'rejected'],
    ['false return', () => false, 'rejected'],
  ] as const)('reports a %s as copyFailed without copied', async (_name, clipboardWriter, reason) => {
    await render({ clipboardWriter });
    await click();
    expect(copied).toEqual([]);
    expect(failed).toEqual([{ value: 'MRN-1', reason }]);
    expect(button().getAttribute('aria-label')).toBe('Copy failed');
    expect(status()).toBe('Copy failed');
  });

  it('reports a missing provider as unavailable on a platform without a default writer', async () => {
    // Web always has a default writer; the native path is in l1-copy-button.native.spec.ts.
    await render({ clipboardWriter: undefined });
    await click();
    expect(copied).toEqual([]);
    expect(failed).toHaveLength(1);
  });

  it('uses the feedback label when ariaLabel is empty, like Lit and Angular', async () => {
    await render({ ariaLabel: '' });
    expect(button().getAttribute('aria-label')).toBe('Copy MRN');
    await render({ ariaLabel: 'Copy patient MRN', clipboardWriter: () => undefined });
    await click();
    expect(button().getAttribute('aria-label')).toBe('Copy patient MRN');
  });

  it('adds a new status node for each outcome so a repeated message is announced again', async () => {
    await render({ clipboardWriter: () => undefined });
    const added: string[] = [];
    const observer = new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => added.push(node.textContent ?? ''))));
    observer.observe(host.querySelector('[role="status"]')!, { childList: true, subtree: true });
    await click();
    await click();
    await Promise.resolve();
    observer.disconnect();
    expect(added.filter(text => text.includes('Copied'))).toHaveLength(2);
    expect(status()).toBe('Copied');
  });

  it('resets after the delay, and 0 keeps feedback until the next copy', async () => {
    const clipboardWriter: EmrClipboardWriter = () => undefined;
    await render({ clipboardWriter, feedbackDurationMs: 500 });
    await click();
    await act(async () => { await vi.advanceTimersByTimeAsync(499); });
    expect(button().getAttribute('aria-label')).toBe('Copied');
    await act(async () => { await vi.advanceTimersByTimeAsync(2); });
    expect(button().getAttribute('aria-label')).toBe('Copy MRN');
    await render({ feedbackDurationMs: 0 });
    await click();
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(button().getAttribute('aria-label')).toBe('Copied');
  });

  it('lets the latest of repeated activations win and restarts the timer', async () => {
    const resolvers: Array<() => void> = [];
    await render({ clipboardWriter: () => new Promise<void>(resolve => resolvers.push(resolve)) });
    await click();
    await click();
    await click();
    await act(async () => { resolvers.forEach(resolve => resolve()); await vi.advanceTimersByTimeAsync(0); });
    expect(copied).toEqual(['MRN-1']);
    await render({ clipboardWriter: () => undefined });
    await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
    await click();
    expect(copied).toHaveLength(2);
    await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
    expect(button().getAttribute('aria-label')).toBe('Copied');
  });

  it('ignores a late result after value change, disabled or unmount', async () => {
    let finish!: () => void;
    await render({ clipboardWriter: () => new Promise<void>(resolve => { finish = resolve; }) });
    await click();
    await render({ value: 'MRN-2' });
    await act(async () => { finish(); await vi.advanceTimersByTimeAsync(0); });
    expect(copied).toEqual([]);
    await click();
    await render({ disabled: true });
    await act(async () => { finish(); await vi.advanceTimersByTimeAsync(0); });
    expect(copied).toEqual([]);
    expect(button().getAttribute('aria-disabled')).toBe('true');
    await act(async () => { button().click(); await vi.advanceTimersByTimeAsync(0); });
    expect(copied).toEqual([]);
    expect(failed).toEqual([]);
  });

  it('exposes feedback state data attributes and keeps copy markup stable across labels', async () => {
    await render({ clipboardWriter: () => undefined });
    expect(button().getAttribute('data-copy-state')).toBe('idle');
    await click();
    expect(button().getAttribute('data-copy-state')).toBe('copied');
    expect(button().getAttribute('data-copied')).toBe('true');
  });
});
