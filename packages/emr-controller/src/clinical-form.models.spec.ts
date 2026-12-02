import { describe, expect, it } from 'vitest';
import { clinicalFormFieldSpan } from './clinical-form.models.js';
import type { ClinicalFieldDefinition } from './clinical-form.models.js';

const field = (type: ClinicalFieldDefinition['type'], extra: Partial<ClinicalFieldDefinition> = {}): ClinicalFieldDefinition => ({
  id: 'field',
  label: 'Field',
  type,
  ...extra,
});

describe('clinicalFormFieldSpan', () => {
  it('uses compact defaults for short text, numeric, and temporal fields', () => {
    for (const type of ['text', 'integer', 'decimal', 'quantity', 'boolean', 'date', 'time', 'datetime'] as const) {
      expect(clinicalFormFieldSpan(field(type)), type).toBe(3);
    }
  });

  it('gives coded/search entries and multiline content more room', () => {
    expect(clinicalFormFieldSpan(field('text', { widget: 'search' }))).toBe(9);
    expect(clinicalFormFieldSpan(field('text', { widget: 'search-select' }))).toBe(9);
    expect(clinicalFormFieldSpan(field('multiline'))).toBe(12);
    expect(clinicalFormFieldSpan({
      ...field('text'),
      fieldDefinition: {
        schemaVersion: '1.0',
        contract: { linkId: 'diagnosis', valueType: 'coded', cardinality: { min: 0, max: 1 }, terminology: [], validation: [] },
        presentation: { label: 'Diagnosis', widget: 'search' },
      },
    })).toBe(12);
  });

  it('preserves explicit legacy and canonical spans', () => {
    expect(clinicalFormFieldSpan(field('text', { span: 8 }))).toBe(8);
    expect(clinicalFormFieldSpan({
      ...field('text'),
      fieldDefinition: {
        schemaVersion: '1.0',
        contract: { linkId: 'wide-text', valueType: 'text', cardinality: { min: 0, max: 1 }, terminology: [], validation: [] },
        presentation: { label: 'Wide text', span: 4 },
      },
    })).toBe(4);
  });
});
