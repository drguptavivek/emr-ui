import { describe, expect, it } from 'vitest';
import { stepTemporalText } from './temporal-step.models.js';

const step = (text: string, caret: number, delta: 1 | -1, pattern: Parameters<typeof stepTemporalText>[3], cycle?: '12' | '24') =>
  stepTemporalText(text, caret, delta, pattern, cycle)?.text;

describe('stepTemporalText', () => {
  it('steps the segment under the caret and selects it', () => {
    expect(stepTemporalText('14-10-2026', 0, 1, 'dd-mm-yyyy')).toEqual({ text: '15-10-2026', start: 0, end: 2 });
    expect(step('14-10-2026', 4, 1, 'dd-mm-yyyy')).toBe('14-11-2026');
    expect(step('14-10-2026', 10, -1, 'dd-mm-yyyy')).toBe('14-10-2025');
    expect(step('2026-10-14', 10, 1, 'yyyy-mm-dd')).toBe('2026-10-15');
    expect(step('10/14/2026', 0, 1, 'mm/dd/yyyy')).toBe('11/14/2026');
    expect(step('09:30', 0, 1, 'time')).toBe('10:30');
    expect(step('09:30', 5, -1, 'time')).toBe('09:29');
    expect(step('09:30:59', 8, 1, 'time-seconds')).toBe('09:30:00');
  });

  it('wraps each segment without carrying, like native spin segments', () => {
    expect(step('31-01-2026', 0, 1, 'dd-mm-yyyy')).toBe('01-01-2026');
    expect(step('28-02-2026', 0, 1, 'dd-mm-yyyy')).toBe('01-02-2026');
    expect(step('28-02-2028', 0, 1, 'dd-mm-yyyy')).toBe('29-02-2028');
    expect(step('01-12-2026', 3, 1, 'dd-mm-yyyy')).toBe('01-01-2026');
    expect(step('23:00', 0, 1, 'time')).toBe('00:00');
    expect(step('00:00', 4, -1, 'time')).toBe('00:59');
    expect(step('9999', 0, 1, 'yyyy')).toBe('9999');
  });

  it('handles 12-hour time and AM/PM', () => {
    expect(step('12:15 PM', 0, 1, 'time', '12')).toBe('01:15 PM');
    expect(step('12:15 PM', 7, 1, 'time', '12')).toBe('12:15 AM');
  });

  it('pulls a half-typed out-of-range segment back into range', () => {
    expect(step('45-10-2026', 0, 1, 'dd-mm-yyyy')).toBe('31-10-2026');
  });

  it('does nothing without digits or past the pattern', () => {
    expect(stepTemporalText('', 0, 1, 'time')).toBeNull();
    expect(stepTemporalText('ab', 0, 1, 'dd-mm-yyyy')).toBeNull();
  });
});
