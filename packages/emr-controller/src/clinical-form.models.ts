import type { ClinicalAssessmentStatus, ClinicalOption, ClinicalQuantityValue, EmrBadge } from './models.js';
import type { EmrCodedValue, EmrFieldDefinition, EmrPartialDate, EmrWidgetHint } from './field-contract.models.js';
import type {
  EmrAttachmentRef,
  EmrDurationValue,
  EmrPairedFieldValue,
  EmrRangeValue,
  EmrSignatureStroke,
} from './l2-fields.models.js';

export type ClinicalFieldType =
  | 'text'
  | 'multiline'
  | 'integer'
  | 'decimal'
  | 'date'
  | 'time'
  | 'datetime'
  | 'select'
  | 'multiselect'
  | 'boolean'
  | 'quantity'
  | 'custom';

export type ClinicalFieldValue =
  | string
  | number
  | boolean
  | readonly string[]
  | ClinicalQuantityValue
  | EmrPartialDate
  | EmrCodedValue
  | readonly EmrCodedValue[]
  | readonly EmrAttachmentRef[]
  | EmrPairedFieldValue
  | EmrDurationValue
  | EmrRangeValue
  | readonly EmrSignatureStroke[]
  | null;

export interface ClinicalFieldDefinition {
  kind?: 'field';
  id: string;
  label: string;
  type: ClinicalFieldType;
  widget?: EmrWidgetHint;
  span?: 3 | 4 | 6 | 8 | 9 | 12;
  placeholder?: string;
  hint?: string;
  required?: boolean;
  unit?: string;
  precision?: number;
  min?: number;
  max?: number;
  step?: number;
  rows?: number;
  maxLength?: number;
  options?: readonly ClinicalOption[];
  assessmentStatusOptions?: readonly ClinicalAssessmentStatusOption[];
  customRendererKey?: string;
  /** Canonical field metadata retained when legacy form containers render authored fields. */
  fieldDefinition?: EmrFieldDefinition;
}

/** Default L3 grid span by field semantics; an authored legacy or canonical span always wins. */
export function clinicalFormFieldSpan(field: ClinicalFieldDefinition): number {
  const explicit = field.span ?? field.fieldDefinition?.presentation.span;
  if (explicit !== undefined) return explicit;

  const type = field.fieldDefinition?.contract.valueType ?? field.type;
  const widget = field.fieldDefinition?.presentation.widget ?? field.widget;
  if (type === 'coded' || type === 'attachment' || type === 'annotation' || type === 'custom' || type === 'multiline' || widget === 'textarea') return 12;
  if (widget === 'search' || widget === 'search-select') return 9;
  if (type === 'select' || type === 'multiselect' || type === 'scale' || widget === 'radio' || widget === 'chips' || widget === 'likert' || widget === 'vas') return 6;
  if (type === 'text' || type === 'integer' || type === 'decimal' || type === 'quantity' || type === 'boolean' || type === 'date' || type === 'time' || type === 'datetime' || type === 'partial-date') return 3;
  return 6;
}

export interface RepeatableGroupDefinition {
  kind: 'repeatable';
  id: string;
  label: string;
  description?: string;
  addLabel?: string;
  emptyMessage?: string;
  minItems?: number;
  maxItems?: number;
  fields: readonly ClinicalFieldDefinition[];
}

/**
 * Layout only: a rows × columns grid (e.g. IOP / CDR × OD / OS) whose every cell is an
 * ordinary field. Cell values live in `fields` under the cell's own id (IOP_RE, IOP_LE), so
 * intents, hidden/required and the logic engine treat them exactly like any other field.
 */
export interface ClinicalMatrixBlockDefinition {
  kind: 'matrix';
  id: string;
  label: string;
  description?: string;
  columns: readonly { id: string; label: string }[];
  rows: readonly ClinicalMatrixBlockRow[];
}

export interface ClinicalMatrixBlockRow {
  id: string;
  label: string;
  /** Keyed by column id. A missing column is not applicable to this row and renders empty. */
  cells: Readonly<Record<string, ClinicalFieldDefinition>>;
}

export type ClinicalFormBlock =
  | ClinicalFieldDefinition
  | RepeatableGroupDefinition
  | ClinicalMatrixBlockDefinition;

export interface ClinicalFormSection {
  id: string;
  label: string;
  description?: string;
  collapsible?: boolean;
  blocks: readonly ClinicalFormBlock[];
}

export interface ClinicalFormSchema {
  id: string;
  label: string;
  description?: string;
  sections: readonly ClinicalFormSection[];
}

export interface ClinicalFieldState {
  value: ClinicalFieldValue;
  assessmentStatus?: ClinicalAssessmentStatus;
  readOnly?: boolean;
  disabled?: boolean;
  /** Resolved by the logic engine (relevant). Capture screens skip it; review/print must still show a hidden field that holds a value. */
  hidden?: boolean;
  /** Resolved required-ness; overrides the definition's static `required` when present. */
  required?: boolean;
  info?: string;
  warning?: string;
  error?: string;
}

/** Controller-supplied status used when a clinical finding is not represented by a value. */
export interface ClinicalAssessmentStatusOption {
  value: ClinicalAssessmentStatus;
  label: string;
  tone?: EmrBadge['tone'];
}

export interface RepeatableItemState {
  id: string;
  label?: string;
  fields: Readonly<Record<string, ClinicalFieldState>>;
  readOnly?: boolean;
  badges?: readonly EmrBadge[];
  warning?: string;
  error?: string;
}

export interface ClinicalFormViewModel {
  schema: ClinicalFormSchema;
  fields: Readonly<Record<string, ClinicalFieldState>>;
  repeatableGroups: Readonly<Record<string, readonly RepeatableItemState[]>>;
  collapsedSectionIds?: readonly string[];
  sectionStatuses?: Readonly<Record<string, EmrBadge>>;
  readOnly?: boolean;
  emptyMessage?: string;
  /** Read-only record view: offer "Wrong patient? Request correction" (app-decided, app wording). */
  correction?: { label: string; description?: string };
}

export type ClinicalFormIntent =
  | { type: 'fieldEditRequested'; fieldId: string; value: ClinicalFieldValue }
  | { type: 'fieldStatusEditRequested'; fieldId: string; status: ClinicalAssessmentStatus | undefined }
  | { type: 'fieldFocused'; fieldId: string }
  | { type: 'repeatItemAddRequested'; groupId: string }
  | {
      type: 'repeatItemEditRequested';
      groupId: string;
      itemId: string;
      fieldId: string;
      value: ClinicalFieldValue;
    }
  | {
      type: 'repeatItemStatusEditRequested';
      groupId: string;
      itemId: string;
      fieldId: string;
      status: ClinicalAssessmentStatus | undefined;
    }
  | { type: 'repeatItemRemoveRequested'; groupId: string; itemId: string }
  | { type: 'sectionToggleRequested'; sectionId: string }
  | { type: 'correctionRequested' };
