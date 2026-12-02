// @vitest-environment jsdom
import { act } from 'react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('react-native-web'));

import { EmrRadio } from './radio';

describe('EmrRadio', () => {
  it('renders one accessible controlled option with a 44px target', () => {
    const markup = renderToStaticMarkup(createElement(EmrRadio, {
      controlId: 'priority-urgent',
      name: 'priority',
      value: 'urgent',
      label: 'Urgent',
      checked: true,
      required: true,
      onCheckedChange: vi.fn(),
    }));

    expect(markup).toContain('role="radio"');
    expect(markup).toContain('aria-checked="true"');
    expect(markup).toContain('Urgent');
    expect(markup).toContain('min-height:44px');
  });

  it('uses Pressable keyboard activation for Enter and handles Space once', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    const onCheckedChange = vi.fn();
    await act(async () => {
      root.render(createElement(EmrRadio, {
        value: 'urgent', label: 'Urgent', checked: false, onCheckedChange,
      }));
    });
    const radio = host.querySelector('[role="radio"]')!;

    await act(async () => {
      radio.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      radio.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 70));
    });
    expect(onCheckedChange).toHaveBeenCalledTimes(1);

    onCheckedChange.mockClear();
    await act(async () => {
      radio.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    });
    expect(onCheckedChange).toHaveBeenCalledTimes(1);

    await act(async () => root.unmount());
    host.remove();
  });
});
