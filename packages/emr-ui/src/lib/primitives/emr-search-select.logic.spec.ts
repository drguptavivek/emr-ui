import { describe, expect, it } from 'vitest';
import { resolveSearchSelectCommit as controller } from '@drguptavivek/emr-controller';
import { resolveSearchSelectCommit } from './emr-wave2.logic';

describe('emr-wave2.logic search-select commit parity with @drguptavivek/emr-controller', () => {
  it('decides identically for every mode, capacity, lock and intent', () => {
    for (const multiple of [true, false]) {
      for (const maxSelections of [undefined, 0, 1, 2, 3]) {
        for (const selectedValues of [[], ['a'], ['a', 'b'], ['a', 'b', 'c']]) {
          for (const value of ['a', 'z']) {
            for (const isCreate of [true, false]) {
              for (const locked of [true, false]) {
                for (const option of [undefined, { disabled: true }, { readOnly: true }]) {
                  const args = { multiple, maxSelections, selectedValues, value, isCreate, locked, option };
                  expect(resolveSearchSelectCommit(args)).toEqual(controller(args));
                }
              }
            }
          }
        }
      }
    }
  });
});
