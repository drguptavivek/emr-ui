import { describe, expect, it } from 'vitest';
import { resolvePairedSideEdit, resolvePairedSideOptions } from './l1-primitives.models.js';

const edit = (proposed: string, extra: Partial<Parameters<typeof resolvePairedSideEdit>[0]> = {}) =>
  resolvePairedSideEdit({ locked: false, accepted: '5', proposed, type: 'text', ...extra });

describe('resolvePairedSideEdit', () => {
  it('commits text unchanged and blank text as null', () => {
    expect(edit('6/9')).toEqual({ kind: 'commit', next: '6/9', restore: '5' });
    expect(edit('abc').next).toBe('abc');
    expect(edit('')).toEqual({ kind: 'commit', next: null, restore: '5' });
    expect(edit('  ').next).toBeNull();
  });

  it('keeps non-numeric, half-typed and out-of-range text on a numeric side as a draft', () => {
    for (const text of ['abc', '-', '1.', '1e3']) {
      expect(edit(text, { type: 'decimal' })).toEqual({ kind: 'draft', next: '5', restore: '5' });
    }
    expect(edit('1.5', { type: 'integer' }).kind).toBe('draft');
    expect(edit('21', { type: 'integer', min: 0, max: 20 }).kind).toBe('draft');
    expect(edit('-1', { type: 'integer', min: 0, max: 20 }).kind).toBe('draft');
    expect(edit('20', { type: 'integer', min: 0, max: 20 }).next).toBe('20');
  });

  it('normalizes accepted numeric text and keeps an empty side empty', () => {
    expect(edit('3,5', { type: 'decimal' }).next).toBe('3.5');
    expect(edit('007', { type: 'integer' }).next).toBe('7');
    expect(edit('', { type: 'decimal' })).toEqual({ kind: 'commit', next: null, restore: '5' });
    expect(edit('x', { type: 'decimal', accepted: null })).toEqual({ kind: 'draft', next: null, restore: '' });
  });

  it('never emits when locked and restores the accepted value', () => {
    expect(edit('9', { locked: true, type: 'decimal' })).toEqual({ kind: 'locked', next: '5', restore: '5' });
    expect(edit('', { locked: true, accepted: null })).toEqual({ kind: 'locked', next: null, restore: '' });
  });
});

describe('resolvePairedSideOptions', () => {
  const common = [{ value: 'a', label: 'A' }];
  const own = [{ value: 'b', label: 'B' }];
  it('inherits only when the side list is unset; an explicit empty list stays empty', () => {
    expect(resolvePairedSideOptions(undefined, common)).toBe(common);
    expect(resolvePairedSideOptions(own, common)).toBe(own);
    expect(resolvePairedSideOptions([], common)).toEqual([]);
    expect(resolvePairedSideOptions(undefined, undefined)).toEqual([]);
  });
});
