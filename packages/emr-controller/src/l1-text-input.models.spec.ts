import { describe, expect, it } from 'vitest';
import { formatTextInputCount, resolveTextInputEdit } from './l1-primitives.models.js';

describe('resolveTextInputEdit', () => {
  it('asks the host for a trimmed-to-null empty draft and keeps text as typed', () => {
    expect(resolveTextInputEdit({ locked: false, accepted: 'a', proposed: 'ab' })).toEqual({ emit: true, next: 'ab', restore: 'a' });
    expect(resolveTextInputEdit({ locked: false, accepted: 'a', proposed: '' })).toEqual({ emit: true, next: null, restore: 'a' });
    expect(resolveTextInputEdit({ locked: false, accepted: null, proposed: '  ' }).next).toBe('  ');
  });

  it('never emits when locked and restores the accepted value', () => {
    expect(resolveTextInputEdit({ locked: true, accepted: 'kept', proposed: 'hostile' })).toEqual({ emit: false, next: 'kept', restore: 'kept' });
    expect(resolveTextInputEdit({ locked: true, accepted: null, proposed: 'hostile' })).toEqual({ emit: false, next: null, restore: '' });
  });

  it('clips to a positive maxLength only', () => {
    expect(resolveTextInputEdit({ locked: false, accepted: '', proposed: 'abcdef', maxLength: 4 }).next).toBe('abcd');
    for (const maxLength of [0, -1, Number.NaN, undefined]) {
      expect(resolveTextInputEdit({ locked: false, accepted: '', proposed: 'abcdef', maxLength }).next).toBe('abcdef');
    }
  });
});

describe('formatTextInputCount', () => {
  it('reads n / max and is absent without a positive maxLength', () => {
    expect(formatTextInputCount('abc', 10)).toBe('3 / 10');
    expect(formatTextInputCount(null, 10)).toBe('0 / 10');
    expect(formatTextInputCount('abc', 0)).toBeNull();
    expect(formatTextInputCount('abc')).toBeNull();
    expect(formatTextInputCount('abc', Number.NaN)).toBeNull();
  });
});
