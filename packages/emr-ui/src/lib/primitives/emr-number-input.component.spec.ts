import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  canStepNumberInput as controllerCanStep,
  formatNumberInputText as controllerFormat,
  resolveNumberInputEdit as controllerEdit,
  stepNumberInputValue as controllerStep,
} from '@drguptavivek/emr-controller';
import { canStepNumberInput, formatNumberInputText, resolveNumberInputEdit, stepNumberInputValue } from './emr-inputs.logic';

const source = readFileSync(join(process.cwd(), 'packages/emr-ui/src/lib/primitives/emr-inputs.component.ts'), 'utf8');
const start = source.indexOf("selector: 'emr-number-input'");
const numberInput = source.slice(start, source.indexOf("selector: 'emr-date-input'"));

describe('emr-inputs.logic number policy parity with @drguptavivek/emr-controller', () => {
  const texts = ['', ' ', '7', '-1.75', '.5', '1.', '-', 'abc', '1,5', '1e3', '12', '11', '-1', '1.5'];
  const bounds = [{}, { mode: 'integer' as const }, { min: 0, max: 10 }, { mode: 'integer' as const, min: 1, max: 12 }];

  it('commits, drafts and locks identically for every proposed text', () => {
    for (const b of bounds) {
      for (const proposed of texts) {
        for (const locked of [false, true]) {
          const args = { ...b, locked, accepted: 5, proposed };
          expect(resolveNumberInputEdit(args)).toEqual(controllerEdit(args));
        }
      }
    }
  });

  it('steps and gates the stepper identically, including defaults', () => {
    const currents = [null, undefined, -1.75, 0, 0.1, 5, 9.5, 10, 4.25];
    for (const b of bounds) {
      for (const step of [undefined, 0.01, 0.2, 2.4]) {
        for (const current of currents) {
          for (const direction of [-1, 1] as const) {
            const args = { ...b, step, current, direction };
            expect(stepNumberInputValue(args)).toBe(controllerStep(args));
            expect(canStepNumberInput({ ...args, locked: false })).toBe(controllerCanStep({ ...args, locked: false }));
          }
        }
      }
    }
    expect(formatNumberInputText(null)).toBe(controllerFormat(null));
    expect(formatNumberInputText(0)).toBe('0');
  });
});

describe('EmrNumberInputComponent contract', () => {
  it('defaults the step to 1 like the other renderers', () => {
    expect(numberInput).toContain('readonly step = input(1, { transform: (value: number | undefined) => value ?? 1 });');
  });

  it('routes typed input and steps through the shared policy and never emits a draft', () => {
    expect(numberInput).toContain('resolveNumberInputEdit({');
    expect(numberInput).toContain('stepNumberInputValue({');
    expect(numberInput).toContain("if (edit.kind === 'draft') return;");
  });

  it('takes ArrowUp and ArrowDown through the same step as the buttons', () => {
    expect(numberInput).toContain('(keydown)="onKeydown($event)"');
    expect(numberInput).toContain("event.key !== 'ArrowUp' && event.key !== 'ArrowDown'");
  });

  it('renders the unit with and without steppers', () => {
    expect(numberInput.match(/emr-number-stepper-row__unit/g)?.length).toBe(2);
  });
});
