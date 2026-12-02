import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(join(process.cwd(), 'packages/emr-ui/src/lib/primitives/emr-inputs.component.ts'), 'utf8');
const start = source.indexOf("selector: 'emr-text-input'");
const textInput = source.slice(start, source.indexOf("selector: 'emr-number-input'"));

describe('EmrTextInputComponent contract', () => {
  it('names the textbox from its label only: hint, warning, error, count and Clear sit outside the label', () => {
    expect(textInput).toContain('<div class="emr-field">');
    expect(textInput).toContain('<label class="emr-field__label" [class.emr-sr-only]="labelHidden()" [for]="resolvedId()">');
    expect(textInput).not.toContain('<label class="emr-field" [for]');
  });

  it('describes the textbox by hint, warning and error, each with its own id', () => {
    for (const suffix of ['-hint', '-warning', '-error']) expect(textInput).toContain("resolvedId() + '" + suffix + "'");
    expect(textInput).toContain('[attr.aria-describedby]="textDescribedBy()"');
    expect(textInput).not.toContain('[attr.aria-describedby]="describedBy()"');
  });

  it('is chromeless with a hidden label: no hint, warning, error or description, but the counter stays', () => {
    for (const line of ['hint', 'warning', 'error']) expect(textInput).toContain('@if (!labelHidden() && ' + line + '())');
    expect(textInput).toContain('@if (showCount() && countText(); as count)');
    expect(textInput).toContain('if (this.labelHidden()) return null;');
  });

  it('routes typed input through the shared edit logic so a hostile edit is clipped to maxLength', () => {
    expect(textInput).toContain('resolveTextInputEdit({');
    expect(textInput).toContain('maxLength: this.maxLength()');
    expect(textInput).not.toContain('emptyToNull(target.value)');
  });

  it('gates Clear at the handler, restores the accepted value and returns focus to the field', () => {
    expect(textInput).toContain('protected onClear(field: HTMLInputElement)');
    expect(textInput).toContain("if (this.readOnly() || this.disabled()) return;");
    expect(textInput).toContain('field.focus()');
    expect(textInput).toContain('this.scheduleDomSync(field');
  });
});
