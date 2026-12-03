// @vitest-environment jsdom
import { act, createElement, forwardRef } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

// Spy on the props that reach React Native's TextInput. RN gives `readOnly={false}` precedence over `editable={false}`.
const seen: Array<Record<string, unknown>> = [];
vi.mock('react-native', async () => {
  const web = await import('react-native-web');
  const TextInput = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    seen.push(props);
    return createElement(web.TextInput as never, { ...props, ref } as never);
  });
  return { ...web, TextInput, Platform: { ...web.Platform, OS: 'android' } };
});

import { EmrDateInput, EmrDateTimeInput, EmrNumberInput, EmrPairedInput, EmrTextInput, EmrTimeInput } from './l1-inputs';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const noop = () => undefined;
const base = { label: 'Field', value: null, onValueChange: noop };
const renderers: Record<string, (state: Record<string, unknown>) => unknown> = {
  text: s => createElement(EmrTextInput, { ...base, ...s } as never),
  number: s => createElement(EmrNumberInput, { ...base, ...s } as never),
  date: s => createElement(EmrDateInput, { ...base, ...s } as never),
  time: s => createElement(EmrTimeInput, { ...base, ...s } as never),
  dateTime: s => createElement(EmrDateTimeInput, { ...base, ...s } as never),
  paired: s => createElement(EmrPairedInput, { label: 'Field', left: null, right: null, onChange: noop, ...s } as never),
};

const mount = async (kind: string, state: Record<string, unknown>) => {
  seen.length = 0;
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(renderers[kind]!(state) as never));
  const props = [...seen];
  await act(async () => root.unmount());
  host.remove();
  return props;
};

describe('native lock: readOnly never accompanies editable=false as false', () => {
  for (const kind of Object.keys(renderers)) {
    it(`${kind}: disabled is editable=false with no readOnly=false`, async () => {
      const all = await mount(kind, { disabled: true });
      expect(all.length).toBeGreaterThan(0);
      for (const p of all) {
        expect(p.editable).toBe(false);
        expect(p.readOnly).not.toBe(false);
      }
    });
  }

  for (const kind of ['text', 'number', 'date', 'time']) {
    it(`${kind}: readOnly is readOnly=true and not editable; plain is editable with readOnly unset`, async () => {
      for (const p of await mount(kind, { readOnly: true })) {
        expect(p.readOnly).toBe(true);
        expect(p.editable).toBe(false);
      }
      for (const p of await mount(kind, {})) {
        expect(p.editable).not.toBe(false);
        expect(p.readOnly).not.toBe(false);
      }
    });
  }
});
