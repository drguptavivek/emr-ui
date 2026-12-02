'use client';

import { useId, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type {
  ClinicalAssessmentStatus,
  ClinicalAssessmentStatusOption,
  ClinicalFieldDefinition,
  ClinicalFieldState,
  EmrValidationMessage,
  FieldFrameIntent,
  FieldFrameLayout,
} from '@drguptavivek/emr-controller';
import { mergeFieldFrameMessages, normalizeFieldFrameLayout } from './l2-fields.logic';
import { FieldChrome } from './l1-field-chrome';
import { useEmrLabels } from './labels';
import { fontFamily, useEmrTheme } from './theme';
import { EmrBadgeView, EmrButton, EmrOptionChip, EmrRow } from './primitives';

/**
 * L2 field frame: wraps L1 `FieldChrome` and accepts structured `EmrValidationMessage[]`,
 * `definition`/`model`, `unit`, `note`, `layout`, and six-state `ClinicalAssessmentStatus`.
 */
export function EmrFieldFrame({
  label,
  labelHidden,
  labelNamesControl,
  controlId: controlIdProp,
  definition,
  model,
  required,
  unit,
  note,
  help,
  showMetadata = true,
  readOnly,
  layout,
  assessmentStatus,
  assessmentStatusOptions,
  hint,
  info,
  warning,
  error,
  messages,
  onIntent,
  children,
}: {
  label?: string;
  labelNamesControl?: boolean;
  labelHidden?: boolean;
  controlId?: string;
  definition?: ClinicalFieldDefinition;
  model?: ClinicalFieldState;
  required?: boolean;
  unit?: string;
  note?: string;
  help?: string;
  showMetadata?: boolean;
  readOnly?: boolean;
  layout?: FieldFrameLayout;
  assessmentStatus?: ClinicalAssessmentStatus;
  assessmentStatusOptions?: readonly ClinicalAssessmentStatusOption[];
  hint?: string;
  info?: string;
  warning?: string;
  error?: string;
  messages?: readonly EmrValidationMessage[];
  onIntent?: (intent: FieldFrameIntent) => void;
  children: ReactNode;
}) {
  const autoId = useId();
  const controlId = controlIdProp || autoId;
  const [helpOpen, setHelpOpen] = useState(false);
  const helpId = `${controlId}-help`;
  const theme = useEmrTheme();
  const resolvedLabel = label ?? definition?.label ?? '';
  const resolvedRequired = required ?? Boolean(definition?.required);
  const resolvedReadOnly = readOnly ?? false;
  const resolvedHint = hint ?? definition?.hint;
  const resolvedUnit = showMetadata ? (unit ?? definition?.unit) : undefined;
  const resolvedStatus = assessmentStatus ?? model?.assessmentStatus;
  const resolvedStatusOptions =
    assessmentStatusOptions ?? definition?.assessmentStatusOptions ?? [];
  const mergedMessages = mergeFieldFrameMessages(
    error ?? model?.error,
    warning ?? model?.warning,
    info,
    messages,
  );
  const labels = useEmrLabels();
  const showStrip =
    showMetadata && (Boolean(resolvedStatus) || (!resolvedReadOnly && resolvedStatusOptions.length > 0));

  return (
    <View style={styles.frame}>
      <FieldChrome
        label={resolvedLabel}
        labelHidden={labelHidden}
        labelNamesControl={labelNamesControl}
        controlId={controlId}
        required={resolvedRequired}
        unit={resolvedUnit}
        note={note}
        layout={normalizeFieldFrameLayout(layout)}
        hint={resolvedHint}
        messages={mergedMessages.map(m => ({ severity: m.severity, message: m.message }))}
      >
        {children}
        {showStrip ? (
          <AssessmentStatusStrip
            fieldLabel={resolvedLabel}
            status={resolvedStatus}
            statusOptions={resolvedStatusOptions}
            readOnly={resolvedReadOnly}
            onStatusChange={status => onIntent?.({ type: 'statusChangeRequested', status })}
          />
        ) : null}
      </FieldChrome>
      {help?.trim() ? (
        <View style={styles.help}>
          <EmrButton
            label={labels.help}
            variant="ghost"
            size="sm"
            expanded={helpOpen}
            onPress={() => setHelpOpen(open => !open)}
          />
          {helpOpen ? (
            <View nativeID={helpId} role="region" accessibilityLabel={labels.help}>
              <Text style={{ color: theme.textMuted, fontFamily: fontFamily(theme), fontSize: theme.textXs, lineHeight: 16 }}>{help}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Shared L2 six-state `ClinicalAssessmentStatus` strip: shows current status badge, selectable
 * option chips, and an explicit clear button when a status is set and `!readOnly`.
 */
export function AssessmentStatusStrip({
  fieldLabel,
  status,
  statusOptions = [],
  readOnly,
  disabled,
  onStatusChange,
}: {
  fieldLabel: string;
  status?: ClinicalAssessmentStatus;
  statusOptions?: readonly ClinicalAssessmentStatusOption[];
  readOnly?: boolean;
  disabled?: boolean;
  onStatusChange: (next: ClinicalAssessmentStatus | undefined) => void;
}) {
  const labels = useEmrLabels();
  if (!status && statusOptions.length === 0) return null;
  const matched = statusOptions.find(o => o.value === status);
  const badgeLabel = matched?.label ?? (status ? String(status).replaceAll('-', ' ') : '');

  return (
    <View style={styles.statusWrap}>
      {status ? (
        <View style={styles.statusHeader}>
          <EmrBadgeView badge={{ label: badgeLabel, tone: matched?.tone ?? 'neutral' }} />
          {!readOnly ? (
            <EmrButton
              small
              variant="ghost"
              label={labels.clear}
              accessibilityLabel={`${labels.clear} ${labels.assessmentStatus(fieldLabel)}`}
              disabled={disabled}
              onPress={() => onStatusChange(undefined)}
            />
          ) : null}
        </View>
      ) : null}
      {statusOptions.length > 0 && !readOnly ? (
        <View role="radiogroup" aria-label={labels.assessmentStatus(fieldLabel)}>
          <EmrRow>
            {statusOptions.map(option => (
              <EmrOptionChip
                key={option.value}
                label={option.label}
                selected={status === option.value}
                readOnly={readOnly}
                disabled={disabled}
                onPress={() => onStatusChange(status === option.value ? undefined : option.value)}
              />
            ))}
          </EmrRow>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { gap: 6, minWidth: 0 },
  help: { alignItems: 'flex-start', gap: 4 },
  statusWrap: { gap: 6, marginTop: 6 },
  statusHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
});
