import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolvePairedSideEdit as controllerEdit, resolvePairedSideOptions as controllerOptions } from '@drguptavivek/emr-controller';
import { resolvePairedSideEdit, resolvePairedSideOptions } from './emr-inputs.logic';

const source = readFileSync(join(process.cwd(), 'packages/emr-ui/src/lib/primitives/emr-inputs.component.ts'), 'utf8');
const start = source.indexOf("selector: 'emr-paired-input'");
const pairedInput = source.slice(start, source.indexOf('\n}\n', source.indexOf('export class EmrPairedInputComponent', start)));

describe('emr-inputs.logic paired side policy parity with @drguptavivek/emr-controller', () => {
  it('commits, drafts and locks identically for every type, text and bound', () => {
    const texts = ['', ' ', '7', '-1.75', '.5', '1.', 'abc', '3,5', '21', '-1', '1.5', '6/9'];
    for (const type of ['text', 'integer', 'decimal', 'select'] as const) {
      for (const bounds of [{}, { min: 0, max: 20 }]) {
        for (const accepted of ['5', null]) {
          for (const locked of [false, true]) {
            for (const proposed of texts) {
              const args = { ...bounds, type, accepted, locked, proposed };
              expect(resolvePairedSideEdit(args)).toEqual(controllerEdit(args));
            }
          }
        }
      }
    }
  });

  it('resolves options identically', () => {
    const common = [{ value: 'a' }];
    for (const side of [undefined, [], [{ value: 'b' }]]) {
      expect(resolvePairedSideOptions(side, common)).toEqual(controllerOptions(side as never, common as never));
    }
  });
});

describe('EmrPairedInputComponent contract', () => {
  it('routes typed input through the shared per-side policy and never emits a draft', () => {
    expect(pairedInput).toContain('resolvePairedSideEdit({');
    expect(pairedInput).toContain("if (edit.kind === 'draft') return;");
  });

  it('uses side bounds over the shared bounds and keeps an explicit empty options list', () => {
    expect(pairedInput).toContain('(first ? this.firstMin() : this.secondMin()) ?? this.min()');
    expect(pairedInput).toContain('resolvePairedSideOptions(this.firstOptions(), this.options())');
  });

  it('emits blur for text and select sides and renders per-side errors with their own ids', () => {
    expect(pairedInput.match(/\(blurred\)="blurred\.emit\(\)"/g)?.length).toBe(2);
    expect(pairedInput).toContain("'-first-error'");
    expect(pairedInput).toContain("'-second-error'");
  });
});
