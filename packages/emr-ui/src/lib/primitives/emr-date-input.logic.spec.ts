import { describe, expect, it } from 'vitest';
import * as controller from '@drguptavivek/emr-controller';
import * as ui from './emr-inputs.logic';

const formats = ['dd-mm-yyyy', 'dd/mm/yyyy', 'mm-dd-yyyy', 'mm/dd/yyyy', 'yyyy-mm-dd', 'mm-yyyy', 'yyyy-mm', 'yyyy'] as const;
const precisions = ['day', 'month', 'year'] as const;
const texts = ['', ' ', '05-03-2026', '05/03/2026', '2026-03-05', '05032026', '20260305', '03-2026', '2026-03', '2026', '05-03', '31-02-2026', '13-2026', 'abc', '0000'];

describe('emr-inputs.logic date input parity with @drguptavivek/emr-controller', () => {
  it('resolves, formats, parses and sanitizes identically', () => {
    expect(ui.EMR_DATE_INPUT_DEFAULT_FORMAT).toBe(controller.EMR_DATE_INPUT_DEFAULT_FORMAT);
    for (const format of formats) {
      for (const precision of precisions) {
        expect(ui.resolveDateInputFormat(format, precision)).toBe(controller.resolveDateInputFormat(format, precision));
        for (const text of texts) {
          expect(ui.parseDateInputText(text, format, precision)).toEqual(controller.parseDateInputText(text, format, precision));
          expect(ui.sanitizeDateInputText(text, format)).toBe(controller.sanitizeDateInputText(text, format));
        }
        for (const iso of [null, '2026-03-05', '2026-03', '2026', 'bad']) {
          expect(ui.formatDateInputText(iso, format, precision)).toBe(controller.formatDateInputText(iso, format, precision));
        }
      }
    }
  });

  it('bounds, edits and widths identically', () => {
    for (const iso of [null, '2026-01-31', '2026-02-01', '2026-02', '2025', '2027-01-01']) {
      for (const precision of [undefined, ...precisions]) {
        for (const [min, max] of [[undefined, undefined], ['2026-02-01', '2026-12-31'], ['2026', undefined], [undefined, '2026-06']] as const) {
          expect(ui.isDateInputOutOfBounds(iso, min, max, precision)).toBe(controller.isDateInputOutOfBounds(iso, min, max, precision));
        }
      }
    }
    for (const locked of [false, true]) {
      for (const text of texts) {
        const args = { locked, text, format: 'dd-mm-yyyy', precision: 'day', min: '2026-01-01', max: '2026-12-31' } as const;
        expect(ui.resolveDateInputEdit(args)).toEqual(controller.resolveDateInputEdit(args));
      }
    }
    for (const precision of precisions) {
      for (const clearable of [false, true]) {
        expect(ui.resolveDateInputMaxWidth(precision, clearable)).toBe(controller.resolveDateInputMaxWidth(precision, clearable));
      }
    }
  });
});

describe('emr-inputs.logic temporal stepping parity with @drguptavivek/emr-controller', () => {
  it('steps every pattern, caret and direction identically', () => {
    const cases = [
      ['dd-mm-yyyy', '31-12-2026'], ['mm/dd/yyyy', '02/29/2028'], ['yyyy-mm-dd', '2026-02-28'], ['mm-yyyy', '12-2026'],
      ['yyyy', '2026'], ['time', '23:59'], ['time-seconds', '00:00:59'], ['time', '12:05 PM'], ['dd-mm-yyyy', '45-1'], ['time', ''],
    ] as const;
    for (const [pattern, text] of cases) {
      for (let caret = 0; caret <= text.length; caret++) {
        for (const delta of [1, -1] as const) {
          for (const cycle of ['12', '24'] as const) {
            expect(ui.stepTemporalText(text, caret, delta, pattern, cycle)).toEqual(controller.stepTemporalText(text, caret, delta, pattern, cycle));
          }
        }
      }
    }
  });
});
