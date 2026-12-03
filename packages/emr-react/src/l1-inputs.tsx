'use client';

import { useId, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View, type PressableStateCallbackType } from 'react-native';
import type {
  EmrDateTimeDisplayFormat,
  EmrDateTimeHourCycle,
  EmrDateTimeSize,
  EmrDateTimeWireFormat,
  EmrOption,
  EmrPairedSideType,
  EmrQuantityNumericMode,
  EmrQuantitySize,
  EmrTimeHourCycle,
  EmrTimePrecision,
  EmrTimeSize,
} from '@drguptavivek/emr-controller';
import {
  formatTextInputCount,
  resolvePairedSideEdit,
  resolvePairedSideOptions,
  resolveQuantityStep,
  resolveTextInputEdit,
  resolveTimePlaceholder,
} from './l1-inputs.logic';
import { SvgIcon } from './icons';
import { EmrDateTimeText, EmrTypedText, NumberInput, ThemedInput } from './inputs-core';
import { FieldChrome } from './l1-field-chrome';
import {
  resolveDateFormat,
  resolveDateInputMaxWidth,
  type DateDisplayFormat,
  type DatePrecision,
  type TimePrecision,
} from './l1-inputs.logic';
import { useEmrLabels } from './labels';
import {
  EmrCheckbox,
  EmrRadioGroup,
  EmrSelect,
  EmrToggle,
  type EmrBooleanInputProps,
  type EmrCheckboxProps,
  type EmrToggleProps,
} from './primitives';
import { fontFamily, fontWeight, useEmrTheme } from './theme';

export {
  EmrCheckbox,
  EmrRadioGroup,
  EmrToggle,
  type EmrBooleanInputProps,
  type EmrCheckboxProps,
  type EmrToggleProps,
};

/** Built-in strings these inputs render. Override per locale via the matching prop; ponytail: fold into labels.tsx. */
const DEFAULTS = { unitLabel: 'unit' } as const;

/** Shared L1 field props. Everything but `value` and `onValueChange` is optional. */
export interface EmrFieldProps {
  controlId?: string;
  label: string;
  /** Matrix cells: the headers are the visible label; the control keeps it as its accessible name. */
  labelHidden?: boolean;
  hint?: string;
  warning?: string;
  error?: string;
  required?: boolean;
  /** Stays focusable and announced; never collapsed into `disabled`. */
  readOnly?: boolean;
  disabled?: boolean;
  placeholder?: string;
  onFocus?: () => void;
}

/** Id, accessible name and the props every themed input in this file shares. */
function useControl(p: EmrFieldProps) {
  const labels = useEmrLabels();
  const generated = useId();
  const id = p.controlId ?? generated;
  const hasMessage = !!(p.error || p.warning || p.hint);
  const input = {
    id,
    'aria-labelledby': p.labelHidden ? undefined : `${id}-label`,
    'aria-describedby': hasMessage ? `${id}-message` : undefined,
    'aria-label': p.required ? `${p.label}, ${labels.required}` : p.label,
    invalid: !!p.error,
    readOnly: !!p.readOnly,
    editable: !p.disabled && !p.readOnly,
    placeholder: p.placeholder,
    onFocus: p.onFocus,
  } as const;
  return { id, input };
}

function Frame({ id, p, children }: { id: string; p: EmrFieldProps; children: React.ReactNode }) {
  return (
    <FieldChrome
      label={p.label}
      labelHidden={p.labelHidden}
      controlId={id}
      required={p.required}
      hint={p.hint || undefined}
      warning={p.warning || undefined}
      error={p.error || undefined}
    >
      {children}
    </FieldChrome>
  );
}

// ---- text, number -------------------------------------------------------------------------

export function EmrTextInput(
  p: EmrFieldProps & {
    value: string | null;
    type?: 'text' | 'email' | 'tel' | 'url';
    maxLength?: number;
    showCount?: boolean;
    clearable?: boolean;
    prefix?: string;
    suffix?: string;
    autoComplete?: string;
    onValueChange: (value: string | null) => void;
    onCleared?: () => void;
    onSubmit?: () => void;
    onBlur?: () => void;
  },
) {
  // `labelHidden` is chromeless: the surrounding frame owns the label, hint, warning and error text (`aria-invalid` and the border stay).
  const chrome = p.labelHidden ? { ...p, hint: undefined, warning: undefined, error: undefined } : p;
  const { id, input: base } = useControl(chrome);
  const input = p.error ? { ...base, invalid: true } : base;
  const t = useEmrTheme();
  const canEdit = !p.disabled && !p.readOnly;
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const count = p.showCount ? formatTextInputCount(p.value, p.maxLength) : null;
  // Prefix, suffix or Clear put the border on a row wrapper; the bare input then has none.
  const wrapped = Boolean(p.prefix || p.suffix || p.clearable);
  const keyboardType = p.type === 'email' ? 'email-address' : p.type === 'tel' ? 'phone-pad' : p.type === 'url' ? 'url' : 'default';
  // Web matches Lit and Angular: a read-only control has a dashed border and a disabled one is dimmed.
  const lockedLook = Platform.OS === 'web' && (p.readOnly || p.disabled) ? { borderStyle: p.readOnly ? ('dashed' as const) : ('solid' as const), opacity: p.disabled ? 0.7 : 1 } : undefined;
  const inputEl = (
    <ThemedInput
      {...input}
      // RN gives an explicit `readOnly={false}` precedence over `editable={false}`, so on Android a disabled field stayed focusable with the keyboard up. Leave it unset unless read-only.
      readOnly={p.readOnly ? true : undefined}
      ref={inputRef}
      // react-native-web renders `editable={false}` as readonly; disabled must be a real disabled control (not focusable, not submitted).
      {...(Platform.OS === 'web' && p.disabled ? ({ disabled: true } as object) : null)}
      style={wrapped ? { flex: 1, borderWidth: 0, minHeight: Math.max(42, t.controlHeight - 2) } : lockedLook}
      value={p.value ?? ''}
      maxLength={p.maxLength}
      keyboardType={keyboardType}
      autoComplete={p.autoComplete as never}
      onBlur={() => p.onBlur?.()}
      // Native Return dismisses the keyboard; on web Enter submits and the field keeps focus like Lit and Angular.
      blurOnSubmit={Platform.OS !== 'web'}
      onSubmitEditing={() => p.onSubmit?.()}
      onChangeText={text => {
        // Gate at the handler too: a locked control never asks the host to change, and stays at the accepted value.
        const edit = resolveTextInputEdit({ locked: !canEdit, accepted: p.value, proposed: text, maxLength: p.maxLength });
        if (edit.emit) p.onValueChange(edit.next);
      }}
    />
  );
  return (
    <Frame id={id} p={chrome}>
      {wrapped ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            minHeight: t.controlHeight,
            borderWidth: 1,
            borderRadius: 8,
            borderColor: p.error ? t.danger : t.border,
            backgroundColor: p.disabled ? t.surfaceRaised : p.readOnly ? t.surfaceSoft : t.surface,
            overflow: 'hidden',
            ...lockedLook,
          }}
        >
          {p.prefix ? (
            <Text style={{ paddingHorizontal: 10, color: t.textMuted, fontSize: t.textXs, fontFamily: fontFamily(t) }}>
              {p.prefix}
            </Text>
          ) : null}
          <View style={{ flex: 1, minWidth: 0 }}>{inputEl}</View>
          {p.clearable && p.value && canEdit ? (
            <Pressable
              role="button"
              aria-label="Clear"
              onPress={() => {
                if (!canEdit) return;
                p.onValueChange(null);
                p.onCleared?.();
                // The Clear button unmounts once the value is empty; keep keyboard focus in the field.
                inputRef.current?.focus();
              }}
              style={({ hovered }: PressableStateCallbackType & { hovered?: boolean }) => ({
                minWidth: 44,
                minHeight: Math.max(42, t.controlHeight - 2),
                alignItems: 'center',
                justifyContent: 'center',
                borderLeftWidth: 1,
                borderColor: t.border,
                backgroundColor: hovered ? t.primaryHover : t.surfaceSoft,
              })}
            >
              <Text style={{ color: t.text, fontSize: t.textMd, fontWeight: fontWeight(t.weightBold) }}>×</Text>
            </Pressable>
          ) : null}
          {p.suffix ? (
            <Text style={{ paddingHorizontal: 10, color: t.textMuted, fontSize: t.textXs, fontFamily: fontFamily(t) }}>
              {p.suffix}
            </Text>
          ) : null}
        </View>
      ) : (
        inputEl
      )}
      {count ? (
        <Text style={{ color: t.textMuted, fontSize: t.textXs, fontFamily: fontFamily(t), marginTop: 2 }}>
          {count}
        </Text>
      ) : null}
    </Frame>
  );
}

/** Supports integer or decimal modes with − / + stepper buttons and min/max/step bounds. */
export function EmrNumberInput(
  p: EmrFieldProps & {
    value: number | null;
    mode?: 'integer' | 'decimal';
    inputChars?: number;
    showSteppers?: boolean;
    min?: number;
    max?: number;
    step?: number;
    unit?: string;
    onValueChange: (value: number | null) => void;
  },
) {
  const { id, input } = useControl(p);
  return (
    <Frame id={id} p={p}>
      <NumberInput
        {...input}
        min={p.min}
        max={p.max}
        step={p.step}
        unit={p.unit}
        inputChars={p.inputChars ?? 5}
        showSteppers={p.showSteppers ?? false}
        integer={p.mode === 'integer'}
        value={p.value ?? undefined}
        onNumber={p.onValueChange}
      />
    </Frame>
  );
}

// ---- date, time, datetime -----------------------------------------------------------------

/**
 * Shows and accepts full date (`dd-mm-yyyy` / `yyyy-mm-dd`), year-month (`mm-yyyy` / `yyyy-mm`),
 * or year-only (`yyyy`). `value` is always ISO (`YYYY-MM-DD`, `YYYY-MM`, or `YYYY`).
 */
export function EmrDateInput(
  p: EmrFieldProps & {
    value: string | null;
    min?: string;
    max?: string;
    /** Unset follows the locale labels (`dateFormat`, en-IN `dd-mm-yyyy`). */
    displayFormat?: DateDisplayFormat;
    precision?: DatePrecision;
    size?: EmrTimeSize;
    /** Fills its container (default). `false` caps the control at its precision's natural width. */
    fullWidth?: boolean;
    clearable?: boolean;
    onValueChange: (value: string | null) => void;
    onCleared?: () => void;
    onBlur?: () => void;
    onSubmit?: () => void;
  },
) {
  // Hooks first and unconditionally; only the value they return is chosen below.
  const { id, input } = useControl(p);
  const { dateFormat } = useEmrLabels();
  const precision = p.precision ?? 'day';
  const format = resolveDateFormat(p.displayFormat ?? dateFormat, precision);
  const canEdit = !p.disabled && !p.readOnly;
  return (
    <Frame id={id} p={p}>
      {/* key: switching the display order or precision re-seeds the draft from the value. */}
      <EmrTypedText
        key={format}
        {...input}
        // Name is the label alone and `aria-required` carries the rest, like Lit and Angular. `input` would name the field by
        // `aria-labelledby` -> the chrome label, which appends ", required".
        aria-labelledby={undefined}
        aria-label={p.label}
        aria-required={p.required || undefined}
        placeholder={p.placeholder ?? format}
        mode={format}
        min={p.min}
        max={p.max}
        size={p.size}
        clearable={p.clearable}
        maxWidth={p.fullWidth === false ? resolveDateInputMaxWidth(precision, p.clearable) : undefined}
        value={p.value}
        onValueChange={p.onValueChange}
        onCleared={p.onCleared}
        onBlur={() => p.onBlur?.()}
        // Native Return dismisses the keyboard; on web Enter commits and the field keeps focus like Lit and Angular.
        blurOnSubmit={Platform.OS !== 'web'}
        onSubmitEditing={() => {
          if (canEdit) p.onSubmit?.();
        }}
      />
    </Frame>
  );
}

/** `value` is `HH:mm` (or `HH:mm:ss` when `precision="second"`). */
export function EmrTimeInput(
  p: EmrFieldProps & {
    value: string | null;
    precision?: EmrTimePrecision;
    hourCycle?: EmrTimeHourCycle;
    min?: string;
    max?: string;
    step?: number;
    size?: EmrTimeSize;
    clearable?: boolean;
    onValueChange: (value: string | null) => void;
    onCleared?: () => void;
    onBlur?: () => void;
    onSubmit?: () => void;
  },
) {
  const { id, input } = useControl(p);
  const precision = p.precision ?? 'minute';
  const hourCycle = p.hourCycle ?? '24';
  const mode = precision === 'second' ? 'time-seconds' : 'time';
  const defaultPlaceholder = resolveTimePlaceholder(precision, hourCycle);
  return (
    <Frame id={id} p={p}>
      <EmrTypedText
        key={`${mode}-${hourCycle}`}
        {...input}
        placeholder={p.placeholder ?? defaultPlaceholder}
        mode={mode}
        hourCycle={hourCycle}
        min={p.min}
        max={p.max}
        step={p.step}
        size={p.size}
        clearable={p.clearable}
        warning={Boolean(p.warning && !p.error && !input.invalid)}
        value={p.value}
        onValueChange={p.onValueChange}
        onCleared={p.onCleared}
        onBlur={() => p.onBlur?.()}
        onSubmitEditing={() => p.onSubmit?.()}
      />
    </Frame>
  );
}

/** Date + time input supporting displayFormat, hourCycle, timePrecision, wireFormat, min/max, clearable, size, warning/invalid. */
export function EmrDateTimeInput(
  p: EmrFieldProps & {
    value: string | null;
    ariaLabel?: string;
    displayFormat?: EmrDateTimeDisplayFormat;
    timePrecision?: TimePrecision;
    hourCycle?: EmrDateTimeHourCycle;
    wireFormat?: EmrDateTimeWireFormat;
    min?: string;
    max?: string;
    size?: EmrDateTimeSize;
    clearable?: boolean;
    invalid?: boolean;
    dateLabel?: string;
    timeLabel?: string;
    onValueChange: (value: string | null) => void;
    onCleared?: () => void;
    onBlurred?: () => void;
    onSubmitted?: () => void;
  },
) {
  const { id, input } = useControl(p);
  const labels = useEmrLabels();
  return (
    <Frame id={id} p={p}>
      <EmrDateTimeText
        value={p.value}
        format={p.displayFormat ?? labels.dateFormat}
        timePrecision={p.timePrecision ?? 'minute'}
        hourCycle={p.hourCycle ?? '24'}
        wireFormat={p.wireFormat ?? 'utc'}
        min={p.min}
        max={p.max}
        size={p.size}
        clearable={p.clearable}
        warning={Boolean(p.warning && !p.error && !p.invalid && !input.invalid)}
        label={p.ariaLabel ?? p.label}
        dateLabel={p.dateLabel ?? labels.dateLabel}
        timeLabel={p.timeLabel ?? labels.timeLabel}
        invalid={Boolean(p.invalid || p.error || input.invalid)}
        readOnly={p.readOnly}
        editable={!p.disabled}
        onFocus={p.onFocus}
        onBlur={p.onBlurred}
        onCleared={p.onCleared}
        onSubmit={p.onSubmitted}
        onValueChange={p.onValueChange}
      />
    </Frame>
  );
}

// ---- quantity, paired ---------------------------------------------------------------------

/** Number plus a unit choice. Unit and value change independently. */
export function EmrQuantityInput(
  p: EmrFieldProps & {
    value: number | null;
    unit: string | null;
    units: readonly EmrOption[];
    mode?: EmrQuantityNumericMode;
    precision?: number;
    showSteppers?: boolean;
    size?: EmrQuantitySize;
    clearable?: boolean;
    clearLabel?: string;
    unitLabel?: string;
    unitPlaceholder?: string;
    valueRequired?: boolean;
    unitRequired?: boolean;
    unitReadOnly?: boolean;
    warning?: string;
    valueError?: string;
    unitError?: string;
    min?: number;
    max?: number;
    step?: number;
    onValueChange: (value: number | null) => void;
    onUnitChange: (unit: string | null) => void;
    onCleared?: () => void;
    onBlurred?: () => void;
    onSubmitted?: () => void;
  },
) {
  const { id, input } = useControl(p);
  const t = useEmrTheme();
  const labels = useEmrLabels();
  const mode = p.mode ?? 'decimal';
  const size = p.size ?? 'md';
  const showSteppers = p.showSteppers ?? true;
  const effectiveStep = resolveQuantityStep({ mode, precision: p.precision, step: p.step });
  const numericInvalid = Boolean(p.error || p.valueError);
  const unitInvalid = Boolean(p.error || p.unitError);
  const combinedError = [p.error, p.valueError, p.unitError].filter(Boolean).join(' · ') || undefined;
  const maxWidth = size === 'sm' ? 300 : undefined;
  const targetSize = size === 'lg' ? 48 : Math.max(44, t.controlHeight);
  const canClear =
    Boolean(p.clearable) &&
    !p.disabled &&
    !p.readOnly &&
    (p.value !== null || (p.unit !== null && !p.unitReadOnly));

  return (
    <Frame id={id} p={{ ...p, error: combinedError, warning: combinedError ? undefined : p.warning }}>
      <View style={[styles.pair, { flexWrap: 'wrap', alignItems: 'stretch', width: '100%', maxWidth }]}>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 168, minWidth: 148 }}>
          <NumberInput
            {...input}
            invalid={numericInvalid}
            warning={!numericInvalid && Boolean(p.warning)}
            min={p.min}
            max={p.max}
            step={effectiveStep}
            precision={p.precision}
            integer={mode === 'integer'}
            showSteppers={showSteppers}
            size={size}
            maxWidth="none"
            value={p.value ?? undefined}
            onNumber={p.onValueChange}
            onBlur={() => p.onBlurred?.()}
            onSubmitted={p.onSubmitted}
          />
        </View>
        <View style={{ flexGrow: 0, flexShrink: 1, flexBasis: 116, minWidth: 88 }}>
          <EmrSelect
            label={`${p.label} ${p.unitLabel ?? 'Unit'}`}
            labelHidden
            placeholder={p.unitPlaceholder ?? 'Unit'}
            options={p.units}
            value={p.unit}
            required={p.unitRequired ?? p.required}
            invalid={unitInvalid}
            readOnly={Boolean(p.readOnly || p.unitReadOnly)}
            disabled={p.disabled}
            onChange={(next) => {
              p.onUnitChange(next);
            }}
          />
        </View>
        {canClear ? (
          <Pressable
            role="button"
            aria-label={`${p.clearLabel ?? labels.clear ?? 'Clear'} ${p.label || 'quantity'}`}
            onPress={() => {
              p.onValueChange(null);
              if (!p.unitReadOnly && p.unit !== null) {
                p.onUnitChange(null);
              }
              p.onCleared?.();
            }}
            style={({ pressed, hovered }: PressableStateCallbackType & { hovered?: boolean }) => ({
              minWidth: targetSize,
              minHeight: targetSize,
              borderWidth: 1,
              borderColor: hovered ? t.focus : t.border,
              borderRadius: 8,
              backgroundColor: pressed ? t.surfaceRaised : hovered ? t.surfaceSoft : t.surface,
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            })}
          >
            <SvgIcon name="close" size={14} color={t.textMuted} />
          </Pressable>
        ) : null}
      </View>
    </Frame>
  );
}

/** Two inputs or dropdowns sharing one label (e.g. OD / OS), joined by `separator`. */
export type PairedSideInputType = EmrPairedSideType;

/**
 * One text, integer or decimal side. The typed text stays on screen while the host keeps the last accepted value:
 * only an edit the shared policy accepts is emitted, and a rejected edit shows as `aria-invalid` until blur snaps back.
 */
function PairedTextSide(p: {
  id: string;
  label: string;
  value: string | null;
  type: Exclude<EmrPairedSideType, 'select'>;
  min?: number;
  max?: number;
  placeholder?: string;
  required?: boolean;
  invalid: boolean;
  readOnly: boolean;
  disabled: boolean;
  describedBy?: string;
  onChange: (value: string | null) => void;
  onBlurred?: () => void;
}) {
  const [draft, setDraft] = useState<{ text: string; base: string | null; emitted?: string | null; ok: boolean } | null>(null);
  const live = draft && (p.value === draft.base || p.value === draft.emitted) ? draft : null;
  return (
    <ThemedInput
      id={p.id}
      placeholder={p.placeholder}
      invalid={p.invalid || Boolean(live && !live.ok)}
      aria-required={p.required}
      aria-describedby={p.describedBy}
      inputMode={p.type === 'integer' ? 'numeric' : p.type === 'decimal' ? 'decimal' : undefined}
      aria-label={p.label}
      readOnly={p.readOnly}
      editable={!p.disabled && !p.readOnly}
      value={live ? live.text : (p.value ?? '')}
      onChangeText={text => {
        const edit = resolvePairedSideEdit({ locked: p.readOnly || p.disabled, accepted: p.value, proposed: text, type: p.type, min: p.min, max: p.max });
        if (edit.kind === 'locked') return;
        setDraft({ text, base: p.value, emitted: edit.kind === 'commit' ? edit.next : undefined, ok: edit.kind === 'commit' });
        if (edit.kind === 'commit') p.onChange(edit.next);
      }}
      onBlur={() => {
        setDraft(null);
        p.onBlurred?.();
      }}
    />
  );
}

export function EmrPairedInput(
  p: EmrFieldProps & {
    firstLabel: string;
    secondLabel: string;
    firstValue: string | null;
    secondValue: string | null;
    firstPlaceholder?: string;
    secondPlaceholder?: string;
    inputType?: PairedSideInputType;
    firstInputType?: PairedSideInputType;
    secondInputType?: PairedSideInputType;
    /** Shared select options. A side's own list wins, even when empty. */
    options?: readonly EmrOption[];
    firstOptions?: readonly EmrOption[];
    secondOptions?: readonly EmrOption[];
    /** Bounds for integer and decimal sides; a side's own bound wins. */
    min?: number;
    max?: number;
    firstMin?: number;
    firstMax?: number;
    secondMin?: number;
    secondMax?: number;
    firstRequired?: boolean;
    secondRequired?: boolean;
    firstError?: string;
    secondError?: string;
    separator?: string;
    onFirstValueChange: (value: string | null) => void;
    onSecondValueChange: (value: string | null) => void;
    onBlurred?: () => void;
  },
) {
  // The shared `error` goes through the frame; each side's own error renders under the row with its own id.
  const { id, input } = useControl(p);
  const t = useEmrTheme();
  const resolvedFirstType = p.firstInputType ?? p.inputType ?? 'text';
  const resolvedSecondType = p.secondInputType ?? p.inputType ?? 'text';
  const side = (
    key: 'first' | 'second',
    sideLabel: string,
    value: string | null,
    change: (value: string | null) => void,
    sideType: PairedSideInputType,
    sideOptions: readonly EmrOption[] | undefined,
    sideError: string | undefined,
    sideRequired: boolean | undefined,
    sidePlaceholder: string | undefined,
    sideMin: number | undefined,
    sideMax: number | undefined,
  ) => {
    const sideId = `${id}-${key}`;
    const describedBy = [p.error || p.warning || p.hint ? `${id}-message` : '', sideError ? `${sideId}-error` : ''].filter(Boolean).join(' ') || undefined;
    return (
      <View style={styles.pair}>
        <Text aria-hidden style={{ color: t.textMuted, fontSize: t.textSm, fontWeight: fontWeight(t.weightBold), fontFamily: fontFamily(t) }}>
          {sideLabel}
        </Text>
        <View style={styles.flex}>
          {sideType === 'select' ? (
            <EmrSelect
              controlId={sideId}
              label={`${p.label}, ${sideLabel}`}
              labelHidden
              placeholder={sidePlaceholder ?? p.placeholder ?? 'Select…'}
              options={resolvePairedSideOptions(sideOptions, p.options)}
              value={value}
              required={Boolean(sideRequired ?? p.required)}
              invalid={Boolean(sideError || p.error)}
              ariaDescribedBy={describedBy}
              readOnly={Boolean(p.readOnly)}
              disabled={Boolean(p.disabled)}
              onChange={(next) => change(typeof next === 'string' ? next : null)}
              onBlurred={p.onBlurred}
            />
          ) : (
            <PairedTextSide
              id={sideId}
              label={`${p.label}, ${sideLabel}`}
              value={value}
              type={sideType}
              min={sideMin ?? p.min}
              max={sideMax ?? p.max}
              placeholder={sidePlaceholder ?? p.placeholder}
              required={sideRequired ?? p.required}
              invalid={Boolean(sideError || p.error)}
              readOnly={Boolean(p.readOnly)}
              disabled={Boolean(p.disabled)}
              describedBy={describedBy}
              onChange={change}
              onBlurred={p.onBlurred}
            />
          )}
        </View>
      </View>
    );
  };
  const sideError = (key: 'first' | 'second', message: string | undefined) =>
    message ? (
      <Text
        key={key}
        role="alert"
        nativeID={`${id}-${key}-error`}
        style={{ color: t.danger, fontSize: t.textXs, lineHeight: 16, fontWeight: fontWeight(600), fontFamily: fontFamily(t) }}
      >
        {message}
      </Text>
    ) : null;
  return (
    <Frame id={id} p={p}>
      <View
        role="group"
        aria-labelledby={p.labelHidden ? undefined : `${id}-label`}
        aria-label={input['aria-label']}
        style={[styles.pair, { flexWrap: 'wrap', width: '100%', minWidth: 0 }]}
      >
        <View style={styles.flex}>
          {side('first', p.firstLabel, p.firstValue, p.onFirstValueChange, resolvedFirstType, p.firstOptions, p.firstError, p.firstRequired, p.firstPlaceholder, p.firstMin, p.firstMax)}
        </View>
        <Text aria-hidden style={{ color: t.textMuted, fontSize: t.textMd, fontFamily: fontFamily(t) }}>
          {p.separator ?? '/'}
        </Text>
        <View style={styles.flex}>
          {side('second', p.secondLabel, p.secondValue, p.onSecondValueChange, resolvedSecondType, p.secondOptions, p.secondError, p.secondRequired, p.secondPlaceholder, p.secondMin, p.secondMax)}
        </View>
      </View>
      {sideError('first', p.firstError)}
      {sideError('second', p.secondError)}
    </Frame>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pair: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
