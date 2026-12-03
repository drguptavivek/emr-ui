import { describe, expect, it } from 'vitest';
import {
  isEmrCardNestedControlEvent,
  resolveAccordionActiveIds,
  type EmrAccordionItem,
} from './l1-primitives.models.js';

const items: EmrAccordionItem[] = [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }];

describe('resolveAccordionActiveIds', () => {
  it('treats an explicitly empty host selection as controlled', () => {
    expect(resolveAccordionActiveIds(items, [], ['a'])).toEqual([]);
  });
  it('uses local state only when the host passes undefined', () => {
    expect(resolveAccordionActiveIds(items, undefined, ['b'])).toEqual(['b']);
  });
  it('drops unknown ids and clamps single mode', () => {
    expect(resolveAccordionActiveIds(items, ['x', 'a', 'b'], [], false)).toEqual(['a']);
    expect(resolveAccordionActiveIds(items, ['x', 'a', 'b'], [], true)).toEqual(['a', 'b']);
  });
});

const node = (tagName: string, attrs: Record<string, string> = {}) => ({
  tagName,
  getAttribute: (name: string) => attrs[name] ?? null,
});

describe('isEmrCardNestedControlEvent', () => {
  const card = node('SECTION', { role: 'button' });
  it('flags events from nested buttons, links, fields and ARIA widgets', () => {
    expect(isEmrCardNestedControlEvent([node('SPAN'), node('BUTTON'), card], card)).toBe(true);
    expect(isEmrCardNestedControlEvent([node('A', { href: '#x' }), card], card)).toBe(true);
    expect(isEmrCardNestedControlEvent([node('INPUT'), card], card)).toBe(true);
    expect(isEmrCardNestedControlEvent([node('DIV', { role: 'checkbox' }), card], card)).toBe(true);
    expect(isEmrCardNestedControlEvent([node('DIV', { contenteditable: 'true' }), card], card)).toBe(true);
  });
  it('does not flag plain content, anchors without href, or the card itself', () => {
    expect(isEmrCardNestedControlEvent([node('SPAN'), node('A'), card], card)).toBe(false);
    expect(isEmrCardNestedControlEvent([card, node('BUTTON')], card)).toBe(false);
    expect(isEmrCardNestedControlEvent([], card)).toBe(false);
  });
});
