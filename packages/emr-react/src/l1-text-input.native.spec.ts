// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

// Android: no web-only props (a real `disabled` DOM attribute); locked state goes through `editable`.
vi.mock('react-native', async () => {
  const web = await import('react-native-web');
  return { ...web, Platform: { ...web.Platform, OS: 'android' } };
});

import { EmrTextInput } from './l1-inputs';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('EmrTextInput native path (Android)', () => {
  const mount = async (props: Record<string, unknown>) => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => root.render(createElement(EmrTextInput, { label: 'Phone', value: '5551234', onValueChange: () => undefined, ...props } as never)));
    return { host, unmount: () => act(async () => root.unmount()) };
  };

  it('locks through editable, without the web-only disabled attribute, and hides Clear', async () => {
    const { host, unmount } = await mount({ disabled: true, clearable: true });
    const input = host.querySelector('input')!;
    expect(input.hasAttribute('disabled')).toBe(false);
    expect(input.readOnly).toBe(true);
    expect(host.querySelector('[aria-label="Clear"]')).toBeNull();
    await unmount();
  });

  it('keeps the counter with a hidden label', async () => {
    const { host, unmount } = await mount({ type: 'tel', labelHidden: true, showCount: true, maxLength: 10 });
    expect(host.textContent).toContain('7 / 10');
    await unmount();
  });
});
