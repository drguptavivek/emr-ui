import { describe, expect, it } from 'vitest';
import { resolveSearchSelectCommit } from './l1-primitives.models.js';

const commit = (extra: Partial<Parameters<typeof resolveSearchSelectCommit>[0]> = {}) =>
  resolveSearchSelectCommit({
    value: 'c',
    isCreate: false,
    multiple: true,
    locked: false,
    selectedValues: ['a', 'b'],
    maxSelections: 3,
    ...extra,
  });

describe('resolveSearchSelectCommit', () => {
  it('selects and creates below capacity', () => {
    expect(commit()).toEqual({ kind: 'select', next: ['a', 'b', 'c'] });
    expect(commit({ isCreate: true })).toEqual({ kind: 'create', next: ['a', 'b', 'c'] });
  });

  it('ignores select and create at capacity, but still removes', () => {
    const full = { selectedValues: ['a', 'b', 'c'], maxSelections: 3 };
    expect(commit({ ...full, value: 'd' })).toEqual({ kind: 'ignore' });
    expect(commit({ ...full, value: 'd', isCreate: true })).toEqual({ kind: 'ignore' });
    expect(commit({ ...full, value: 'b' })).toEqual({ kind: 'remove', next: ['a', 'c'] });
  });

  it('treats a missing, zero or non-finite maxSelections as unlimited', () => {
    for (const maxSelections of [undefined, 0, -1, Number.NaN]) {
      expect(commit({ maxSelections, selectedValues: ['a', 'b', 'c'], value: 'd' }).kind).toBe('select');
    }
  });

  it('never duplicates a created value that is already selected', () => {
    expect(commit({ value: 'a', isCreate: true })).toEqual({ kind: 'ignore' });
  });

  it('ignores everything when locked and ignores disabled or read-only options', () => {
    expect(commit({ locked: true }).kind).toBe('ignore');
    expect(commit({ locked: true, value: 'a' }).kind).toBe('ignore');
    expect(commit({ option: { disabled: true } }).kind).toBe('ignore');
    expect(commit({ option: { readOnly: true }, value: 'a' }).kind).toBe('ignore');
  });

  it('replaces the value in single mode regardless of maxSelections', () => {
    expect(commit({ multiple: false, maxSelections: 1, selectedValues: ['a'] })).toEqual({ kind: 'select', next: 'c' });
    expect(commit({ multiple: false, isCreate: true })).toEqual({ kind: 'create', next: 'c' });
  });
});
