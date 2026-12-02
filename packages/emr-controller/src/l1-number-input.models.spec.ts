import { describe, expect, it } from 'vitest';
import { canStepNumberInput, formatNumberInputText, resolveNumberInputEdit, stepNumberInputValue } from './l1-primitives.models.js';

const edit = (proposed: string, extra: Partial<Parameters<typeof resolveNumberInputEdit>[0]> = {}) =>
  resolveNumberInputEdit({ locked: false, accepted: 5, proposed, ...extra });

describe('resolveNumberInputEdit', () => {
  it('commits a complete number and an empty draft as null', () => {
    expect(edit('7.25')).toEqual({ kind: 'commit', next: 7.25, restore: '5' });
    expect(edit('-1.75').next).toBe(-1.75);
    expect(edit('.5').next).toBe(0.5);
    expect(edit('')).toEqual({ kind: 'commit', next: null, restore: '5' });
    expect(edit('  ').kind).toBe('commit');
    expect(edit('1,5').next).toBe(1.5);
    expect(edit('-0').next).toBe(0);
  });

  it('keeps half-typed, non-numeric and fractional-integer text as a draft', () => {
    for (const text of ['-', '.', '1.', '-.', '1e3', 'abc', '1.2.3', '--1', '1,2,3']) {
      expect(edit(text)).toEqual({ kind: 'draft', next: 5, restore: '5' });
    }
    expect(edit('1.5', { mode: 'integer' }).kind).toBe('draft');
    expect(edit('12', { mode: 'integer' }).next).toBe(12);
  });

  it('never commits out-of-range text, but accepts the bounds themselves', () => {
    expect(edit('11', { max: 10 }).kind).toBe('draft');
    expect(edit('-1', { min: 0 }).kind).toBe('draft');
    expect(edit('10', { max: 10 }).next).toBe(10);
    expect(edit('0', { min: 0 }).next).toBe(0);
  });

  it('never emits when locked and restores the accepted value', () => {
    expect(resolveNumberInputEdit({ locked: true, accepted: 5, proposed: '9' })).toEqual({ kind: 'locked', next: 5, restore: '5' });
    expect(resolveNumberInputEdit({ locked: true, accepted: null, proposed: '9' })).toEqual({ kind: 'locked', next: null, restore: '' });
    expect(resolveNumberInputEdit({ locked: true, accepted: 5, proposed: '' }).kind).toBe('locked');
  });
});

describe('stepNumberInputValue', () => {
  it('defaults to a step of 1 in both modes and steps without float drift', () => {
    expect(stepNumberInputValue({ current: -1.75, direction: 1 })).toBe(-0.75);
    expect(stepNumberInputValue({ current: 0.1, direction: 1, step: 0.2 })).toBe(0.3);
    expect(stepNumberInputValue({ current: 1.25, direction: -1, step: 0.01 })).toBe(1.24);
    expect(stepNumberInputValue({ current: 4, direction: 1, mode: 'integer', step: 2.4 })).toBe(6);
    expect(stepNumberInputValue({ current: 4, direction: -1, mode: 'integer', step: 0.1 })).toBe(3);
    expect(stepNumberInputValue({ current: -1.75, direction: 1, mode: 'integer' })).toBe(-1);
    expect(stepNumberInputValue({ current: -1.75, direction: -1, mode: 'integer' })).toBe(-2);
  });

  it('steps an empty field from 0 and clamps into range', () => {
    expect(stepNumberInputValue({ current: null, direction: 1 })).toBe(1);
    expect(stepNumberInputValue({ current: null, direction: 1, min: 5 })).toBe(5);
    expect(stepNumberInputValue({ current: null, direction: -1, max: -3 })).toBe(-3);
    expect(stepNumberInputValue({ current: 9.5, direction: 1, max: 10 })).toBe(10);
    expect(stepNumberInputValue({ current: 0.5, direction: -1, min: 0 })).toBe(0);
    expect(stepNumberInputValue({ current: 1, direction: -1, step: 1 })).toBe(0);
  });
});

describe('canStepNumberInput', () => {
  it('is disabled at a bound and while locked, enabled otherwise', () => {
    expect(canStepNumberInput({ locked: false, current: 10, direction: 1, max: 10 })).toBe(false);
    expect(canStepNumberInput({ locked: false, current: 10, direction: -1, max: 10 })).toBe(true);
    expect(canStepNumberInput({ locked: false, current: null, direction: 1, min: 0 })).toBe(true);
    expect(canStepNumberInput({ locked: true, current: 1, direction: 1 })).toBe(false);
  });
});

describe('formatNumberInputText', () => {
  it('shows null as empty, never 0', () => {
    expect(formatNumberInputText(null)).toBe('');
    expect(formatNumberInputText(undefined)).toBe('');
    expect(formatNumberInputText(Number.NaN)).toBe('');
    expect(formatNumberInputText(0)).toBe('0');
  });
});
