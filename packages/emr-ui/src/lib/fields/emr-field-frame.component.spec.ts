import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const source = readFileSync(join(process.cwd(), 'packages/emr-ui/src/lib/fields/emr-field-frame.component.ts'), 'utf8');

describe('EmrFieldFrame help disclosure', () => {
  it('exposes an optional help input with a keyboard-operable expanded disclosure', () => {
    expect(source).toContain("readonly help = input<string>()");
    expect(source).toContain('type="button"');
    expect(source).toContain('[attr.aria-expanded]="helpOpen()"');
    expect(source).toContain('[attr.aria-controls]="resolvedControlId() + \'-help\'"');
    expect(source).toContain('role="region"');
    expect(source).toContain("class=\"emr-button emr-button--ghost emr-button--small\"");
  });

  it('keeps authored instructions visible in Typed Field beside any inline hint', () => {
    const typedField = readFileSync(join(process.cwd(), 'packages/emr-ui/src/lib/fields/emr-typed-field.component.ts'), 'utf8');
    expect(typedField).toContain('[hint]="d.hint"');
    expect(typedField).toContain('[note]="d.instructions"');
  });
});
