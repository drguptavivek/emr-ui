// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

const announce = vi.hoisted(() => vi.fn());

// Android: no browser clipboard, no web-only props, native accessibility announcement.
vi.mock('react-native', async () => {
  const web = await import('react-native-web');
  return {
    ...web,
    Platform: { ...web.Platform, OS: 'android' },
    AccessibilityInfo: { ...web.AccessibilityInfo, announceForAccessibility: announce },
  };
});

import type { EmrCopyFailure } from '@drguptavivek/emr-controller';
import { EmrCopyButton } from './l1-wave2-navigation';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('EmrCopyButton native path (Android)', () => {
  const mount = async (props: Record<string, unknown>) => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => root.render(createElement(EmrCopyButton, { value: 'MRN-1', label: 'Copy MRN', ...props })));
    return { host, unmount: () => act(async () => root.unmount()) };
  };

  it('reports unavailable and announces the failed label without a clipboardWriter', async () => {
    announce.mockClear();
    const failed: EmrCopyFailure[] = [];
    const copied: string[] = [];
    const { host, unmount } = await mount({ onCopied: (v: string) => copied.push(v), onCopyFailed: (f: EmrCopyFailure) => failed.push(f) });
    expect(host.querySelector('[role="status"]')).toBeNull();
    await act(async () => { host.querySelector('button, [role="button"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    await act(async () => { await Promise.resolve(); });
    expect(copied).toEqual([]);
    expect(failed).toEqual([{ value: 'MRN-1', reason: 'unavailable' }]);
    expect(announce).toHaveBeenCalledWith('Copy failed');
    await unmount();
  });

  it('announces Copied when the host clipboardWriter succeeds', async () => {
    announce.mockClear();
    const writer = vi.fn(async () => undefined);
    const copied: string[] = [];
    const { host, unmount } = await mount({ clipboardWriter: writer, onCopied: (v: string) => copied.push(v) });
    await act(async () => { host.querySelector('button, [role="button"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    await act(async () => { await Promise.resolve(); });
    expect(writer).toHaveBeenCalledWith('MRN-1');
    expect(copied).toEqual(['MRN-1']);
    expect(announce).toHaveBeenCalledWith('Copied');
    await unmount();
  });
});
