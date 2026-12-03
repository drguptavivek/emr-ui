import { describe, expect, it } from 'vitest';
import {
  EMR_DATE_INPUT_DEFAULT_FORMAT,
  formatDateInputText,
  isDateInputOutOfBounds,
  parseDateInputText,
  resolveDateInputEdit,
  resolveDateInputFormat,
  resolveDateInputMaxWidth,
  sanitizeDateInputText,
} from './l1-primitives.models.js';

describe('date input format', () => {
  it('defaults to day-first and narrows by precision', () => {
    expect(EMR_DATE_INPUT_DEFAULT_FORMAT).toBe('dd-mm-yyyy');
    expect(resolveDateInputFormat(undefined, 'day')).toBe('dd-mm-yyyy');
    expect(resolveDateInputFormat('yyyy-mm-dd', 'month')).toBe('yyyy-mm');
    expect(resolveDateInputFormat('dd/mm/yyyy', 'month')).toBe('mm-yyyy');
    expect(resolveDateInputFormat('dd-mm-yyyy', 'year')).toBe('yyyy');
  });

  it('formats and parses every order round trip', () => {
    for (const format of ['dd-mm-yyyy', 'dd/mm/yyyy', 'mm-dd-yyyy', 'mm/dd/yyyy', 'yyyy-mm-dd'] as const) {
      const text = formatDateInputText('2026-03-05', format);
      expect(parseDateInputText(text, format)).toEqual({ kind: 'valid', value: '2026-03-05' });
    }
    expect(formatDateInputText('2026-03-05', undefined, 'month')).toBe('03-2026');
    expect(formatDateInputText('2026-03-05', undefined, 'year')).toBe('2026');
    expect(formatDateInputText(null)).toBe('');
    expect(formatDateInputText('garbage')).toBe('');
  });

  it('reads bare digits in display order and always accepts canonical ISO', () => {
    expect(parseDateInputText('05032026', 'dd-mm-yyyy')).toEqual({ kind: 'valid', value: '2026-03-05' });
    expect(parseDateInputText('20260305', 'yyyy-mm-dd')).toEqual({ kind: 'valid', value: '2026-03-05' });
    expect(parseDateInputText('2026-03-05', 'dd-mm-yyyy')).toEqual({ kind: 'valid', value: '2026-03-05' });
  });

  it('treats partial and impossible dates as drafts, blank as empty', () => {
    for (const text of ['0', '05-03', '31-02-2026', '05-13-2026', '5-3-26', 'abc']) {
      expect(parseDateInputText(text, 'dd-mm-yyyy').kind).toBe('draft');
    }
    expect(parseDateInputText('  ')).toEqual({ kind: 'empty' });
    expect(parseDateInputText('0000', 'yyyy').kind).toBe('draft');
    expect(parseDateInputText('13-2026', 'mm-yyyy').kind).toBe('draft');
    expect(sanitizeDateInputText('05a/03x/2026999', 'dd-mm-yyyy')).toBe('05/03/2026');
  });
});

describe('date input bounds and edits', () => {
  it('compares at the value precision', () => {
    expect(isDateInputOutOfBounds('2026-01-31', '2026-02-01', '2026-12-31')).toBe(true);
    expect(isDateInputOutOfBounds('2027-01-01', '2026-02-01', '2026-12-31')).toBe(true);
    expect(isDateInputOutOfBounds('2026-02-01', '2026-02-01', '2026-12-31')).toBe(false);
    expect(isDateInputOutOfBounds('2026-02', '2026-02-15', undefined)).toBe(false);
    expect(isDateInputOutOfBounds('2026', '2026-02-15', '2026-03-01', 'year')).toBe(false);
    expect(isDateInputOutOfBounds('2025', '2026-02-15', undefined, 'year')).toBe(true);
    expect(isDateInputOutOfBounds(null, '2026-01-01')).toBe(false);
  });

  it('emits only complete, in-range, unlocked edits', () => {
    const edit = (text: string, extra = {}) => resolveDateInputEdit({ locked: false, text, min: '2026-01-01', max: '2026-12-31', ...extra });
    expect(edit('05-03-2026')).toEqual({ status: 'valid', emit: true, next: '2026-03-05' });
    expect(edit('')).toEqual({ status: 'empty', emit: true, next: null });
    expect(edit('05-03')).toEqual({ status: 'draft', emit: false, next: null });
    expect(edit('05-03-2027')).toEqual({ status: 'out-of-range', emit: false, next: null });
    expect(edit('05-03-2026', { locked: true })).toEqual({ status: 'locked', emit: false, next: null });
  });

  it('caps a non-full-width control by precision, plus the Clear button', () => {
    expect(resolveDateInputMaxWidth('day')).toBe(224);
    expect(resolveDateInputMaxWidth('month')).toBe(180);
    expect(resolveDateInputMaxWidth('year')).toBe(140);
    expect(resolveDateInputMaxWidth('day', true)).toBe(260);
  });
});
