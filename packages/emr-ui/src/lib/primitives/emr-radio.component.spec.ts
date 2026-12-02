import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(
  join(process.cwd(), 'packages/emr-ui/src/lib/primitives/emr-radio.component.ts'),
  'utf8',
);

describe('EmrRadioComponent contract', () => {
  it('is one controlled native radio option and reports selection to its caller', () => {
    expect(source).toContain("selector: 'emr-radio'");
    expect(source).toContain('readonly checked = input(false');
    expect(source).toContain('readonly checkedChange = output<boolean>()');
    expect(source).toContain('readonly valueChange = output<string>()');
    expect(source).toContain('type="radio"');
    expect(source).toContain('this.checkedChange.emit(true)');
    expect(source).toContain('this.valueChange.emit(this.value())');
  });
});
