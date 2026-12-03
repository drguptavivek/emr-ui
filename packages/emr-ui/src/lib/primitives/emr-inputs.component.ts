import {
  AfterViewChecked,
  ChangeDetectionStrategy,
  Component,
  Directive,
  ElementRef,
  ViewEncapsulation,
  booleanAttribute,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type {
  EmrBadge,
  EmrDateTimeDisplayFormat,
  EmrDateTimeHourCycle,
  EmrDateTimePrecision,
  EmrDateTimeSize,
  EmrDateTimeWireFormat,
  EmrOption,
  EmrQuantityNumericMode,
  EmrQuantitySize,
  EmrSelectSize,
  EmrSelectValue,
  EmrSelectVariant,
  EmrTimeHourCycle,
  EmrTimePrecision,
  EmrTimeSize,
  EmrTone,
} from '@drguptavivek/emr-controller';
import {
  EMR_UI_CALENDAR_MONTH_NAMES,
  EMR_UI_CALENDAR_MONTH_SHORT,
  EMR_UI_CALENDAR_WEEKDAYS,
  EMR_UI_HOURS_12,
  EMR_UI_HOURS_24,
  EMR_DATE_INPUT_DEFAULT_FORMAT,
  EMR_UI_MINUTES_60,
  type EmrDateInputFormat,
  buildUiCalendarMonthGrid,
  buildUiYearPage,
  emptyToNull,
  formatTextInputCount,
  resolveTextInputEdit,
  extractUiTimeParts,
  formatDateTimeEmission,
  formatDateInputText,
  formatIsoDateDisplay,
  formatTimeDisplay,
  formatUiTime24,
  isDateInputOutOfBounds,
  isDateTimeOutOfBounds,
  isTimeOutOfBounds,
  joinDateTimeParts,
  nowUiTime24,
  parseDateDisplayText,
  parseQuantityDraft,
  parseTimeText,
  parseUiIsoParts,
  resolveDateInputEdit,
  resolveDateInputFormat,
  resolveDateInputMaxWidth,
  resolveNumberInputEdit,
  resolvePairedSideEdit,
  resolvePairedSideOptions,
  resolveQuantityStep,
  resolveTimePlaceholder,
  sanitizeDateDisplayText,
  sanitizeDateInputText,
  sanitizeQuantityText,
  sanitizeTimeText,
  splitDateTimeParts,
  stepNumberInputValue,
  stepNumberValue,
  stepTemporalText,
  type EmrUiTemporalStepPattern,
  canStepNumberInput,
  formatNumberInputText,
  stepUiCalendarMonth,
  toDateBoundDomValue,
  toLocalDateTimeInputValue,
  todayUiCalendarParts,
} from './emr-inputs.logic';
import {
  buildEmrSelectTriggerSummary,
  clearEmrSelectValue,
  findNextEnabledEmrSelectOptionIndex,
  findTypeaheadEmrSelectOptionIndex,
  groupOptions,
  isEmrSelectClearable,
  isEmrSelectOptionBlockedByMax,
  normalizeEmrSelectMultiValue,
  normalizeEmrSelectSingleValue,
  removeEmrSelectChip,
  resolveEmrSelectCloseOnSelect,
  toggleEmrSelectOption,
} from './emr-wave2.logic';

let nextFieldBaseId = 0;

function stepTemporalInput(event: KeyboardEvent, pattern: EmrUiTemporalStepPattern, hourCycle: '12' | '24' = '24'): void {
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
  const el = event.target as HTMLInputElement;
  const next = stepTemporalText(el.value, el.selectionStart ?? 0, event.key === 'ArrowUp' ? 1 : -1, pattern, hourCycle);
  if (!next) return;
  event.preventDefault();
  el.value = next.text;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.setSelectionRange(next.start, next.end);
  // The controlled resync rewrites the text after the host answers, which drops the selection; keep the stepped segment.
  requestAnimationFrame(() => {
    if (el.value === next.text) el.setSelectionRange(next.start, next.end);
  });
}

interface PendingDomSync {
  readonly element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
  readonly getCanonical: () => string;
  readonly allowNumericEquivalent?: () => number | null;
}

@Directive()
abstract class EmrSignalFieldBase implements AfterViewChecked {
  readonly controlId = input<string>();
  readonly label = input('');
  readonly labelHidden = input(false, { transform: booleanAttribute });
  readonly hint = input('');
  readonly error = input('');
  readonly placeholder = input('');
  readonly required = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly readOnly = input(false, { transform: booleanAttribute });

  private readonly fallbackId = `emr-field-${++nextFieldBaseId}`;
  readonly resolvedId = computed(() => this.controlId() || this.fallbackId);

  protected readonly describedBy = computed(() => {
    const id = this.resolvedId();
    const ids: string[] = [];
    if (this.hint()) ids.push(`${id}-hint`);
    if (this.error()) ids.push(`${id}-error`);
    return ids.length ? ids.join(' ') : null;
  });

  private pendingSyncs: PendingDomSync[] = [];

  ngAfterViewChecked(): void {
    this.flushPendingSyncs(false);
  }

  protected scheduleDomSync(
    element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
    getCanonical: () => string,
    allowNumericEquivalent?: () => number | null,
  ): void {
    const sync: PendingDomSync = { element, getCanonical, allowNumericEquivalent };
    this.pendingSyncs = [...this.pendingSyncs.filter((item) => item.element !== element), sync];
    queueMicrotask(() => this.flushPendingSyncs(false));
  }

  protected syncElementNow(
    element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
    canonical: string,
  ): void {
    this.pendingSyncs = this.pendingSyncs.filter((item) => item.element !== element);
    if (element.value !== canonical) {
      element.value = canonical;
    }
  }

  private flushPendingSyncs(forceExact: boolean): void {
    if (this.pendingSyncs.length === 0) return;
    const current = this.pendingSyncs;
    this.pendingSyncs = [];
    for (const item of current) {
      const canonical = item.getCanonical();
      if (!forceExact && item.allowNumericEquivalent) {
        const acceptedNum = item.allowNumericEquivalent();
        const raw = item.element.value.trim();
        if (acceptedNum !== null && raw !== '' && Number(raw) === acceptedNum) {
          continue;
        }
      }
      if (item.element.value !== canonical) {
        item.element.value = canonical;
      }
    }
  }
}

@Component({
  selector: 'emr-text-input',
  standalone: true,
  template: `
    <div class="emr-field">
      <label class="emr-field__label" [class.emr-sr-only]="labelHidden()" [for]="resolvedId()">
        {{ label() }}
        @if (required()) {
          <span class="emr-field__required" aria-hidden="true">*</span>
        }
      </label>
      @if (prefix() || suffix() || clearable()) {
        <div
          class="emr-input-affix"
          [attr.data-invalid]="!!error() || null"
          [attr.data-readonly]="readOnly() || null"
          [attr.data-disabled]="disabled() || null"
        >
          @if (prefix()) {
            <span class="emr-input-affix__unit emr-input-affix__btn--leading" aria-hidden="true">{{ prefix() }}</span>
          }
          <input
            #field
            class="emr-input-affix__field"
            [type]="type()"
            [id]="resolvedId()"
            [value]="value() ?? ''"
            [placeholder]="placeholder()"
            [attr.maxlength]="maxLength() ?? null"
            [attr.autocomplete]="autocomplete() || null"
            [required]="required()"
            [disabled]="disabled()"
            [readOnly]="readOnly()"
            [attr.aria-label]="labelHidden() ? (label() || null) : null"
            [attr.aria-invalid]="!!error() || null"
            [attr.aria-describedby]="textDescribedBy()"
            (input)="onInput($event)"
            (focus)="focused.emit()"
            (blur)="onBlur($event)"
            (keydown.enter)="submitted.emit()"
          />
          @if (clearable() && value() && !readOnly() && !disabled()) {
            <button
              type="button"
              class="emr-input-affix__btn"
              aria-label="Clear"
              (click)="onClear(field)"
            >
              ×
            </button>
          }
          @if (suffix()) {
            <span class="emr-input-affix__unit" aria-hidden="true">{{ suffix() }}</span>
          }
        </div>
      } @else {
        <input
          class="emr-control"
          [type]="type()"
          [id]="resolvedId()"
          [value]="value() ?? ''"
          [placeholder]="placeholder()"
          [attr.maxlength]="maxLength() ?? null"
          [attr.autocomplete]="autocomplete() || null"
          [required]="required()"
          [disabled]="disabled()"
          [readOnly]="readOnly()"
          [attr.aria-label]="labelHidden() ? (label() || null) : null"
          [attr.aria-invalid]="!!error() || null"
          [attr.aria-describedby]="textDescribedBy()"
          (input)="onInput($event)"
          (focus)="focused.emit()"
          (blur)="onBlur($event)"
          (keydown.enter)="submitted.emit()"
        />
      }
      @if (showCount() && countText(); as count) {
        <span class="emr-field__hint">{{ count }}</span>
      }
      @if (!labelHidden() && hint()) {
        <span class="emr-field__hint" [id]="resolvedId() + '-hint'">{{ hint() }}</span>
      }
      @if (!labelHidden() && warning()) {
        <span class="emr-field__warning" role="status" [id]="resolvedId() + '-warning'">{{ warning() }}</span>
      }
      @if (!labelHidden() && error()) {
        <span class="emr-field__error" role="alert" [id]="resolvedId() + '-error'">{{ error() }}</span>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class EmrTextInputComponent extends EmrSignalFieldBase {
  readonly value = input<string | null>(null);
  readonly type = input<'text' | 'email' | 'tel' | 'url'>('text');
  readonly maxLength = input<number>();
  readonly showCount = input(false, { transform: booleanAttribute });
  readonly clearable = input(false, { transform: booleanAttribute });
  readonly prefix = input('');
  readonly suffix = input('');
  readonly autocomplete = input('');
  readonly warning = input('');
  readonly valueChange = output<string | null>();
  readonly cleared = output<void>();
  readonly focused = output<void>();
  readonly blurred = output<void>();
  readonly submitted = output<void>();

  /** Counter text (`n / max`), or null without a positive `maxLength`. */
  protected readonly countText = computed(() => formatTextInputCount(this.value(), this.maxLength()));

  /** Hint, warning and error each have their own id; the textbox is described by every line that renders (none when `labelHidden`, which is chromeless). */
  protected readonly textDescribedBy = computed(() => {
    if (this.labelHidden()) return null;
    const id = this.resolvedId();
    const ids = [this.hint() ? `${id}-hint` : '', this.warning() ? `${id}-warning` : '', this.error() ? `${id}-error` : ''].filter(Boolean);
    return ids.length ? ids.join(' ') : null;
  });

  protected onClear(field: HTMLInputElement): void {
    if (this.readOnly() || this.disabled()) return;
    this.valueChange.emit(null);
    this.cleared.emit();
    // The Clear button unmounts once the value is empty; keep keyboard focus in the field.
    field.focus();
    this.scheduleDomSync(field, () => this.value() ?? '');
  }

  protected onInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    const edit = resolveTextInputEdit({ locked: this.readOnly() || this.disabled(), accepted: this.value(), proposed: target.value, maxLength: this.maxLength() });
    if (!edit.emit) {
      this.syncElementNow(target, edit.restore);
      return;
    }
    this.scheduleDomSync(target, () => this.value() ?? '');
    this.valueChange.emit(edit.next);
  }

  protected onBlur(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.syncElementNow(target, this.value() ?? '');
    this.blurred.emit();
  }
}

@Component({
  selector: 'emr-number-input',
  standalone: true,
  template: `
    <div class="emr-field">
      <label class="emr-field__label" [class.emr-sr-only]="labelHidden()" [for]="resolvedId()">
        {{ label() }}
        @if (required()) {
          <span class="emr-field__required" aria-hidden="true">*</span>
        }
      </label>
      @if (showSteppers()) {
        <div class="emr-number-stepper-row" [style.width]="'fit-content'">
          <div
            class="emr-input-affix emr-input-affix--compact"
            [style.width]="stepperWidth()"
            [style.max-width]="'100%'"
            [attr.data-invalid]="!!error() || null"
            [attr.data-readonly]="readOnly() || null"
          >
            <button
              type="button"
              class="emr-input-affix__btn emr-input-affix__btn--leading"
              [disabled]="!canDecrement()"
              [attr.aria-label]="'Decrease ' + (label() || 'value')"
              (click)="stepBy(-1)"
            >
              −
            </button>
            <input
              class="emr-input-affix__field emr-input-affix__field--centered emr-number-input__control"
              [id]="resolvedId()"
              type="text"
              [attr.inputmode]="mode() === 'integer' ? 'numeric' : 'decimal'"
              [value]="domValue()"
              [placeholder]="placeholder()"
              [required]="required()"
              [disabled]="disabled()"
              [readOnly]="readOnly()"
              [attr.aria-label]="labelHidden() ? (label() || null) : null"
              [attr.aria-invalid]="!!error() || null"
              [attr.aria-describedby]="describedBy()"
              (keydown)="onKeydown($event)"
              (input)="onInput($event)"
              (blur)="onBlur($event)"
            />
            <button
              type="button"
              class="emr-input-affix__btn"
              [disabled]="!canIncrement()"
              [attr.aria-label]="'Increase ' + (label() || 'value')"
              (click)="stepBy(1)"
            >
              +
            </button>
          </div>
          @if (unit()) {
            <span class="emr-number-stepper-row__unit" aria-hidden="true">{{ unit() }}</span>
          }
        </div>
      } @else {
        <div class="emr-number-stepper-row" [style.width]="'fit-content'">
        <input
          class="emr-control emr-number-input__control"
          [style.width]="inputWidth()"
          [style.max-width]="'100%'"
          [id]="resolvedId()"
          type="text"
          [attr.inputmode]="mode() === 'integer' ? 'numeric' : 'decimal'"
          [value]="domValue()"
          [placeholder]="placeholder()"
          [required]="required()"
          [disabled]="disabled()"
          [readOnly]="readOnly()"
          [attr.aria-label]="labelHidden() ? (label() || null) : null"
          [attr.aria-invalid]="!!error() || null"
          [attr.aria-describedby]="describedBy()"
          (keydown)="onKeydown($event)"
          (input)="onInput($event)"
          (blur)="onBlur($event)"
        />
          @if (unit()) {
            <span class="emr-number-stepper-row__unit" aria-hidden="true">{{ unit() }}</span>
          }
        </div>
      }
      @if (!labelHidden() && hint()) {
        <span class="emr-field__hint" [id]="resolvedId() + '-hint'">{{ hint() }}</span>
      }
      @if (!labelHidden() && error()) {
        <span class="emr-field__error" [id]="resolvedId() + '-error'">{{ error() }}</span>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmrNumberInputComponent extends EmrSignalFieldBase {
  readonly mode = input<'integer' | 'decimal'>('decimal');
  readonly value = input<number | null>(null);
  readonly min = input<number>();
  readonly max = input<number>();
  readonly step = input(1, { transform: (value: number | undefined) => value ?? 1 });
  readonly inputChars = input(5);
  readonly showSteppers = input(false, { transform: booleanAttribute });
  readonly unit = input('');
  readonly valueChange = output<number | null>();
  readonly blurred = output<void>();

  protected readonly resolvedInputChars = computed(() => {
    const chars = Number(this.inputChars());
    return Number.isFinite(chars) ? Math.max(1, Math.floor(chars)) : 5;
  });
  protected readonly inputWidth = computed(() => `calc(${this.resolvedInputChars()}ch + 26px)`);
  protected readonly stepperWidth = computed(() => `calc(${this.resolvedInputChars()}ch + 114px)`);

  protected readonly domValue = computed(() => formatNumberInputText(this.value()));

  private readonly stepParams = computed(() => ({
    mode: this.mode(),
    min: this.min(),
    max: this.max(),
    step: this.step(),
    current: this.value(),
  }));

  private readonly locked = computed(() => this.disabled() || this.readOnly());

  protected readonly canDecrement = computed(() =>
    canStepNumberInput({ ...this.stepParams(), locked: this.locked(), direction: -1 }),
  );

  protected readonly canIncrement = computed(() =>
    canStepNumberInput({ ...this.stepParams(), locked: this.locked(), direction: 1 }),
  );

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    this.stepBy(event.key === 'ArrowUp' ? 1 : -1, event.target as HTMLInputElement);
  }

  protected stepBy(direction: -1 | 1, field?: HTMLInputElement): void {
    if (this.locked()) return;
    if (field) this.scheduleDomSync(field, () => this.domValue(), () => this.value());
    this.valueChange.emit(stepNumberInputValue({ ...this.stepParams(), direction }));
  }

  /** Shared draft/commit policy: only a complete in-range number (or empty) is emitted; the rest stays a draft until blur. */
  protected onInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    const edit = resolveNumberInputEdit({
      ...this.stepParams(),
      locked: this.locked(),
      accepted: this.value(),
      proposed: target.value,
    });
    if (edit.kind === 'locked') {
      this.syncElementNow(target, edit.restore);
      return;
    }
    if (edit.kind === 'draft') return;
    this.scheduleDomSync(target, () => this.domValue(), () => this.value());
    this.valueChange.emit(edit.next);
  }

  protected onBlur(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.syncElementNow(target, this.domValue());
    this.blurred.emit();
  }
}

@Component({
  selector: 'emr-date-input',
  standalone: true,
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'onDocumentEscape($event)',
  },
  template: `
    <div
      class="emr-field emr-time-input"
      [class.emr-time-input--sm]="size() === 'sm'"
      [class.emr-time-input--lg]="size() === 'lg'"
      [class.emr-time-input--invalid]="isInvalid()"
      [class.emr-time-input--warning]="!isInvalid() && !!warning()"
      [class.emr-time-input--readonly]="readOnly()"
      [class.emr-time-input--disabled]="disabled()"
    >
      <label class="emr-field__label" [class.emr-sr-only]="labelHidden()" [for]="resolvedId()">
        {{ label() }}
        @if (required()) {
          <span class="emr-field__required" aria-hidden="true">*</span>
        }
      </label>
      <div class="emr-temporal-anchor" [style.width.%]="fullWidth() ? 100 : null">
        <div class="emr-time-input__wrap" [style.max-width.px]="fullWidth() ? null : containerMaxWidth()">
          <input
            #dateTextInput
            class="emr-time-input__field"
            [id]="resolvedId()"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            [value]="displayedText()"
            [placeholder]="resolvedPlaceholder()"
            [required]="required()"
            [disabled]="disabled()"
            [readOnly]="readOnly()"
            [attr.aria-label]="ariaLabel() || (labelHidden() ? (label() || null) : null)"
            [attr.aria-required]="required() ? 'true' : null"
            [attr.aria-readonly]="readOnly() ? 'true' : null"
            [attr.aria-invalid]="isInvalid() ? 'true' : null"
            [attr.data-warning]="!isInvalid() && !!warning() ? 'true' : null"
            [attr.aria-describedby]="ariaDescribedBy() ?? describedBy()"
            (focus)="focused.emit()"
            (input)="onInput($event)"
            (blur)="onBlur($event)"
            (keydown.enter)="onEnter()"
            (keydown)="onStepKey($event)"
          />
          @if (clearable() && value() && !readOnly() && !disabled()) {
            <button
              type="button"
              class="emr-time-input__clear"
              [attr.aria-label]="'Clear ' + (ariaLabel() || label() || 'date')"
              (click)="onClear()"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          }
          <button
            #calTrigger
            type="button"
            class="emr-time-input__picker-btn"
            [class.emr-time-input__picker-btn--disabled]="disabled() || readOnly()"
            aria-label="Choose date"
            aria-haspopup="dialog"
            [attr.aria-expanded]="calOpen()"
            [disabled]="disabled() || readOnly()"
            (click)="toggleCalendar()"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="3" y="4" width="18" height="18" rx="2" />
              <path d="M16 2v4M8 2v4M3 10h18" />
            </svg>
          </button>
        </div>
        @if (calOpen() && !disabled() && !readOnly()) {
          <div class="emr-cal-popover" role="dialog" aria-label="Choose date">
            <div class="emr-cal-header">
              <button type="button" class="emr-cal-nav-btn" [attr.aria-label]="prevAriaLabel()" (click)="stepHeader(-1)">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6" /></svg>
              </button>
              <button type="button" class="emr-cal-title-btn" [disabled]="subView() === 'years' && precision() === 'year'" (click)="cycleSubView()">
                <span>{{ calHeaderTitle() }}</span>
              </button>
              <button type="button" class="emr-cal-nav-btn" [attr.aria-label]="nextAriaLabel()" (click)="stepHeader(1)">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6" /></svg>
              </button>
            </div>
            @if (subView() === 'days') {
              <div class="emr-cal-body" role="grid" [attr.aria-label]="calHeaderTitle()">
                <div class="emr-cal-weekdays" role="row">
                  @for (wd of weekdays; track wd) {
                    <span class="emr-cal-weekday" role="columnheader">{{ wd }}</span>
                  }
                </div>
                @for (week of calWeeks(); track $index) {
                  <div class="emr-cal-row" role="row">
                    @for (cell of week; track cell.iso) {
                      <span role="gridcell">
                        <button
                          type="button"
                          class="emr-cal-day"
                          [class.emr-cal-day--outside]="!cell.inMonth"
                          [class.emr-cal-day--today]="cell.isToday"
                          [class.emr-cal-day--selected]="cell.isSelected"
                          [attr.aria-label]="cell.ariaLabel"
                          [attr.aria-pressed]="cell.isSelected"
                          [attr.aria-current]="cell.isToday ? 'date' : null"
                          [disabled]="isIsoOutOfBounds(cell.iso)"
                          (click)="selectIso(cell.iso)"
                        >{{ cell.day }}</button>
                      </span>
                    }
                  </div>
                }
              </div>
            } @else if (subView() === 'months') {
              <div class="emr-cal-tile-grid">
                @for (mName of monthShortNames; track mName; let idx = $index) {
                  @let mNum = idx + 1;
                  @let ymIso = pad4(viewYear()) + '-' + pad2(mNum);
                  <button
                    type="button"
                    class="emr-cal-tile-btn"
                    [class.emr-cal-tile-btn--selected]="precision() === 'month' && value() === ymIso"
                    [disabled]="isIsoOutOfBounds(ymIso)"
                    (click)="onPickMonth(mNum, ymIso)"
                  >{{ mName }}</button>
                }
              </div>
            } @else {
              <div class="emr-cal-tile-grid">
                @for (yr of yearPage().years; track yr) {
                  @let yIso = pad4(yr);
                  <button
                    type="button"
                    class="emr-cal-tile-btn"
                    [class.emr-cal-tile-btn--selected]="precision() === 'year' && value() === yIso"
                    [disabled]="isIsoOutOfBounds(yIso)"
                    (click)="onPickYear(yr, yIso)"
                  >{{ yr }}</button>
                }
              </div>
            }
            <div class="emr-cal-footer">
              <button
                type="button"
                class="emr-cal-footer-btn emr-cal-footer-btn--today"
                [disabled]="isIsoOutOfBounds(todayTargetIso())"
                (click)="selectIso(todayTargetIso())"
              >{{ todayButtonLabel() }}</button>
              <button type="button" class="emr-cal-footer-btn" (click)="selectIso(null)">Clear</button>
            </div>
          </div>
        }
      </div>
      @if (!labelHidden() && error()) {
        <span class="emr-field__error" [id]="resolvedId() + '-error'" role="alert">{{ error() }}</span>
      } @else if (!labelHidden() && warning()) {
        <span class="emr-field__warning" [id]="resolvedId() + '-warning'" role="status">{{ warning() }}</span>
      } @else if (!labelHidden() && hint()) {
        <span class="emr-field__hint" [id]="resolvedId() + '-hint'">{{ hint() }}</span>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class EmrDateInputComponent extends EmrSignalFieldBase {
  private readonly hostEl = inject(ElementRef<HTMLElement>);
  private readonly calTriggerRef = viewChild<ElementRef<HTMLButtonElement>>('calTrigger');
  private readonly dateTextInputRef = viewChild<ElementRef<HTMLInputElement>>('dateTextInput');

  readonly ariaLabel = input<string | undefined>(undefined);
  readonly ariaDescribedBy = input<string | undefined>(undefined);
  readonly value = input<string | null>(null);
  readonly min = input<string>();
  readonly max = input<string>();
  readonly precision = input<'day' | 'month' | 'year'>('day');
  /** Unset shows `dd-mm-yyyy`, the same default as React and Lit. Month and year precision narrow it. */
  readonly displayFormat = input<EmrDateInputFormat | undefined>(undefined);
  readonly size = input<'sm' | 'md' | 'lg'>('md');
  readonly fullWidth = input<boolean, unknown>(true, { transform: booleanAttribute });
  readonly clearable = input<boolean, unknown>(false, { transform: booleanAttribute });
  readonly invalid = input<boolean, unknown>(false, { transform: booleanAttribute });
  readonly warning = input<string>('');
  readonly valueChange = output<string | null>();
  readonly cleared = output<void>();
  readonly focused = output<void>();
  readonly blurred = output<void>();
  readonly submitted = output<void>();

  protected readonly calOpen = signal(false);
  protected readonly subView = signal<'days' | 'months' | 'years'>('days');
  protected readonly viewYear = signal(todayUiCalendarParts().year);
  protected readonly viewMonth = signal(todayUiCalendarParts().month);
  protected readonly weekdays = EMR_UI_CALENDAR_WEEKDAYS;
  protected readonly monthShortNames = EMR_UI_CALENDAR_MONTH_SHORT;

  protected readonly pad2 = (n: number): string => String(n).padStart(2, '0');
  protected readonly pad4 = (n: number): string => String(n).padStart(4, '0');

  protected readonly isInvalid = computed(() => Boolean(this.invalid() || this.error()));
  protected readonly baseFormat = computed(() => this.displayFormat() ?? EMR_DATE_INPUT_DEFAULT_FORMAT);
  protected readonly format = computed(() => resolveDateInputFormat(this.baseFormat(), this.precision()));
  protected readonly displayedText = computed(() => formatDateInputText(this.value(), this.baseFormat(), this.precision()));
  protected readonly resolvedPlaceholder = computed(() => this.placeholder() || this.format());
  protected readonly containerMaxWidth = computed(() => resolveDateInputMaxWidth(this.precision(), this.clearable()));
  protected readonly yearPage = computed(() => buildUiYearPage(this.viewYear()));
  protected readonly calHeaderTitle = computed(() => {
    if (this.subView() === 'days') return `${EMR_UI_CALENDAR_MONTH_NAMES[this.viewMonth() - 1]} ${this.viewYear()}`;
    if (this.subView() === 'months') return `${this.viewYear()}`;
    const yp = this.yearPage();
    return `${yp.startYear} – ${yp.endYear}`;
  });
  protected readonly prevAriaLabel = computed(() =>
    this.subView() === 'days' ? 'Previous month' : this.subView() === 'months' ? 'Previous year' : 'Previous 12 years',
  );
  protected readonly nextAriaLabel = computed(() =>
    this.subView() === 'days' ? 'Next month' : this.subView() === 'months' ? 'Next year' : 'Next 12 years',
  );
  protected readonly calWeeks = computed(() => {
    if (this.subView() !== 'days') return [];
    const today = todayUiCalendarParts();
    const cells = buildUiCalendarMonthGrid(this.viewYear(), this.viewMonth(), this.value(), today.isoDay);
    const out: (typeof cells)[] = [];
    for (let i = 0; i < cells.length; i += 7) out.push(cells.slice(i, i + 7));
    return out;
  });
  protected readonly todayTargetIso = computed(() => {
    const t = todayUiCalendarParts();
    return this.precision() === 'year' ? t.isoYear : this.precision() === 'month' ? t.isoMonth : t.isoDay;
  });
  protected readonly todayButtonLabel = computed(() =>
    this.precision() === 'year' ? 'This year' : this.precision() === 'month' ? 'This month' : 'Today',
  );

  protected isIsoOutOfBounds(iso: string): boolean {
    return isDateInputOutOfBounds(iso, this.min(), this.max());
  }

  protected onDocumentClick(event: Event): void {
    if (!this.calOpen()) return;
    if (!this.hostEl.nativeElement.contains(event.target as Node)) {
      this.calOpen.set(false);
    }
  }

  protected onDocumentEscape(event: Event): void {
    if (!this.calOpen()) return;
    event.stopPropagation();
    this.calOpen.set(false);
    this.calTriggerRef()?.nativeElement.focus();
  }

  protected toggleCalendar(): void {
    if (this.disabled() || this.readOnly()) return;
    if (this.calOpen()) {
      this.calOpen.set(false);
      return;
    }
    const p = parseUiIsoParts(this.value());
    const t = todayUiCalendarParts();
    this.viewYear.set(p?.year ?? t.year);
    this.viewMonth.set(p?.month ?? t.month);
    this.subView.set(this.precision() === 'year' ? 'years' : this.precision() === 'month' ? 'months' : 'days');
    this.calOpen.set(true);
  }

  protected stepHeader(dir: -1 | 1): void {
    if (this.subView() === 'days') {
      const n = stepUiCalendarMonth(this.viewYear(), this.viewMonth(), dir);
      this.viewYear.set(n.year);
      this.viewMonth.set(n.month);
    } else if (this.subView() === 'months') {
      this.viewYear.set(Math.max(1, this.viewYear() + dir));
    } else {
      this.viewYear.set(Math.max(1, this.viewYear() + dir * 12));
    }
  }

  protected cycleSubView(): void {
    const cur = this.subView();
    if (cur === 'days') this.subView.set('months');
    else if (cur === 'months') this.subView.set('years');
    else if (this.precision() === 'month') this.subView.set('months');
    else if (this.precision() === 'day') this.subView.set('days');
  }

  protected onPickMonth(mNum: number, ymIso: string): void {
    if (this.precision() === 'month') {
      this.selectIso(ymIso);
    } else {
      this.viewMonth.set(mNum);
      this.subView.set('days');
    }
  }

  protected onPickYear(yr: number, yIso: string): void {
    if (this.precision() === 'year') {
      this.selectIso(yIso);
    } else {
      this.viewYear.set(yr);
      this.subView.set('months');
    }
  }

  protected selectIso(iso: string | null): void {
    if (this.readOnly() || this.disabled()) return;
    if (iso !== null && this.isIsoOutOfBounds(iso)) return;
    this.calOpen.set(false);
    const el = this.dateTextInputRef()?.nativeElement;
    if (el) {
      this.syncElementNow(el, formatDateInputText(iso, this.baseFormat(), this.precision()));
    }
    this.valueChange.emit(iso);
  }

  protected onInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    if (this.readOnly() || this.disabled()) {
      this.syncElementNow(target, this.displayedText());
      return;
    }
    const clean = sanitizeDateInputText(target.value, this.format());
    if (target.value !== clean) target.value = clean;
    const edit = resolveDateInputEdit({
      locked: false,
      text: clean,
      format: this.baseFormat(),
      precision: this.precision(),
      min: this.min(),
      max: this.max(),
    });
    if (!edit.emit) return;
    this.scheduleDomSync(target, () => this.displayedText());
    this.valueChange.emit(edit.next);
  }

  protected onClear(): void {
    if (this.readOnly() || this.disabled()) return;
    this.selectIso(null);
    this.cleared.emit();
  }

  protected onBlur(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.syncElementNow(target, this.displayedText());
    this.blurred.emit();
  }

  protected onEnter(): void {
    if (this.readOnly() || this.disabled()) return;
    this.submitted.emit();
  }

  /** ArrowUp / ArrowDown step the segment under the caret; the stepped text runs through `onInput`. */
  protected onStepKey(event: KeyboardEvent): void {
    if (this.readOnly() || this.disabled()) return;
    stepTemporalInput(event, this.format());
  }
}

/** Controlled time-of-day input. Wire value is always 24-hour `'HH:mm'` (or `'HH:mm:ss'`) or `null`. */
@Component({
  selector: 'emr-time-input',
  standalone: true,
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'onDocumentEscape($event)',
  },
  template: `
    <div
      class="emr-field emr-time-input"
      [class.emr-time-input--sm]="size() === 'sm'"
      [class.emr-time-input--lg]="size() === 'lg'"
      [class.emr-time-input--invalid]="isInvalid()"
      [class.emr-time-input--warning]="!isInvalid() && !!warning()"
      [class.emr-time-input--readonly]="readOnly()"
      [class.emr-time-input--disabled]="disabled()"
    >
      <label class="emr-field__label" [class.emr-sr-only]="labelHidden()" [for]="resolvedId()">
        {{ label() }}
        @if (required()) {
          <span class="emr-field__required" aria-hidden="true">*</span>
        }
      </label>
      <div class="emr-temporal-anchor" [style.width.%]="fullWidth() ? 100 : null">
        <div class="emr-time-input__wrap" [style.max-width.px]="fullWidth() ? null : containerMaxWidth()">
          <input
            #textInput
            class="emr-time-input__field"
            [id]="resolvedId()"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            [value]="displayedText()"
            [placeholder]="resolvedPlaceholder()"
            [required]="required()"
            [disabled]="disabled()"
            [readOnly]="readOnly()"
            [attr.aria-label]="ariaLabel() || (labelHidden() ? (label() || null) : null)"
            [attr.aria-required]="required() || null"
            [attr.aria-readonly]="readOnly() || null"
            [attr.aria-invalid]="isInvalid() ? 'true' : null"
            [attr.aria-describedby]="timeDescribedBy()"
            (focus)="onFocus()"
            (input)="onInput($event)"
            (blur)="onBlur($event)"
            (keydown.enter)="onEnter()"
            (keydown)="onStepKey($event)"
          />
          @if (showClear()) {
            <button
              type="button"
              class="emr-time-input__clear"
              [attr.aria-label]="'Clear ' + (ariaLabel() || label() || 'time')"
              (click)="onClear($event)"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          }
          <button
            #timeTrigger
            type="button"
            class="emr-time-input__picker-btn"
            [class.emr-time-input__picker-btn--disabled]="disabled() || readOnly()"
            aria-label="Choose time"
            aria-haspopup="dialog"
            [attr.aria-expanded]="timeOpen()"
            [disabled]="disabled() || readOnly()"
            (click)="toggleTimePicker()"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
          </button>
        </div>
        @if (timeOpen() && !disabled() && !readOnly()) {
          <div class="emr-cal-popover" role="dialog" aria-label="Choose time">
            <div class="emr-cal-header">
              <span style="font-weight:700;font-size:var(--emr-text-md);">Choose time</span>
              <span style="font-family:var(--emr-font-mono);font-weight:700;color:var(--emr-primary);font-size:var(--emr-text-md);">
                {{ previewDisplay() }}
              </span>
            </div>
            <div class="emr-time-cols">
              <div class="emr-time-col">
                <div class="emr-time-col-label">Hour</div>
                <div class="emr-time-scroll">
                  @for (h of hourChoices(); track h) {
                    @let active = is12h() ? h === current12Hour() : h === pickHour();
                    @let target24 = is12h() ? ((h % 12) + (currentPeriod() === 'PM' ? 12 : 0)) : h;
                    <button
                      type="button"
                      class="emr-time-cell"
                      [class.emr-time-cell--selected]="active"
                      [attr.aria-label]="'Hour ' + pad2(h)"
                      [attr.aria-pressed]="active"
                      (click)="pickHour.set(target24)"
                    >{{ pad2(h) }}</button>
                  }
                </div>
              </div>
              <div class="emr-time-col">
                <div class="emr-time-col-label">Min</div>
                <div class="emr-time-scroll">
                  @for (m of minutes60; track m) {
                    <button
                      type="button"
                      class="emr-time-cell"
                      [class.emr-time-cell--selected]="m === pickMinute()"
                      [attr.aria-label]="'Min ' + pad2(m)"
                      [attr.aria-pressed]="m === pickMinute()"
                      (click)="pickMinute.set(m)"
                    >{{ pad2(m) }}</button>
                  }
                </div>
              </div>
              @if (precision() === 'second') {
                <div class="emr-time-col">
                  <div class="emr-time-col-label">Sec</div>
                  <div class="emr-time-scroll">
                    @for (s of minutes60; track s) {
                      <button
                        type="button"
                        class="emr-time-cell"
                        [class.emr-time-cell--selected]="s === pickSecond()"
                        [attr.aria-label]="'Sec ' + pad2(s)"
                        [attr.aria-pressed]="s === pickSecond()"
                        (click)="pickSecond.set(s)"
                      >{{ pad2(s) }}</button>
                    }
                  </div>
                </div>
              }
              @if (is12h()) {
                <div class="emr-time-col" style="min-width:64px;flex:0.75;">
                  <div class="emr-time-col-label">AM/PM</div>
                  <div class="emr-time-scroll">
                    @for (mer of ['AM', 'PM']; track mer) {
                      <button
                        type="button"
                        class="emr-time-cell"
                        [class.emr-time-cell--selected]="mer === currentPeriod()"
                        [attr.aria-pressed]="mer === currentPeriod()"
                        (click)="pickHour.set((pickHour() % 12) + (mer === 'PM' ? 12 : 0))"
                      >{{ mer }}</button>
                    }
                  </div>
                </div>
              }
            </div>
            <div class="emr-cal-footer">
              <button
                type="button"
                class="emr-cal-footer-btn emr-cal-footer-btn--today"
                aria-label="Select current time"
                [disabled]="nowDisabled()"
                (click)="commitPickedTime(nowUiTime24(precision()))"
              >Now</button>
              <div style="display:inline-flex;gap:6px;">
                <button type="button" class="emr-cal-footer-btn" aria-label="Clear time" (click)="commitPickedTime(null)">Clear</button>
                <button
                  type="button"
                  class="emr-cal-footer-btn emr-cal-footer-btn--today"
                  aria-label="Done choosing time"
                  [disabled]="confirmDisabled()"
                  (click)="commitPickedTime(preview24())"
                >Done</button>
              </div>
            </div>
          </div>
        }
      </div>
      @if (!labelHidden() && error()) {
        <span class="emr-field__error" [id]="resolvedId() + '-error'" role="alert">{{ error() }}</span>
      } @else if (!labelHidden() && warning()) {
        <span class="emr-field__warning" [id]="resolvedId() + '-warning'" role="status">{{ warning() }}</span>
      } @else if (!labelHidden() && hint()) {
        <span class="emr-field__hint" [id]="resolvedId() + '-hint'">{{ hint() }}</span>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class EmrTimeInputComponent extends EmrSignalFieldBase {
  private readonly hostEl = inject(ElementRef<HTMLElement>);
  private readonly textInputRef = viewChild<ElementRef<HTMLInputElement>>('textInput');
  private readonly timeTriggerRef = viewChild<ElementRef<HTMLButtonElement>>('timeTrigger');

  readonly ariaLabel = input<string | undefined>(undefined);
  readonly ariaDescribedBy = input<string | undefined>(undefined);
  readonly fullWidth = input<boolean, unknown>(true, { transform: booleanAttribute });
  readonly value = input<string | null>(null);
  readonly precision = input<EmrTimePrecision>('minute');
  readonly hourCycle = input<EmrTimeHourCycle>('24');
  readonly min = input<string | undefined>(undefined);
  readonly max = input<string | undefined>(undefined);
  readonly step = input<number | undefined>(undefined);
  readonly size = input<EmrTimeSize>('md');
  readonly clearable = input<boolean, unknown>(false, { transform: booleanAttribute });
  readonly invalid = input<boolean, unknown>(false, { transform: booleanAttribute });
  readonly warning = input<string>('');

  readonly valueChange = output<string | null>();
  readonly cleared = output<void>();
  readonly focused = output<void>();
  readonly blurred = output<void>();
  readonly submitted = output<void>();

  protected readonly timeOpen = signal(false);
  protected readonly pickHour = signal(9);
  protected readonly pickMinute = signal(0);
  protected readonly pickSecond = signal(0);
  protected readonly minutes60 = EMR_UI_MINUTES_60;
  protected readonly nowUiTime24 = nowUiTime24;
  protected readonly pad2 = (n: number): string => String(n).padStart(2, '0');

  private draftText: string | null = null;
  private isFocused = false;
  private leftInvalid = false;

  protected readonly resolvedStep = computed(() =>
    this.step() ?? (this.precision() === 'second' ? 1 : 60),
  );
  protected readonly resolvedPlaceholder = computed(() =>
    resolveTimePlaceholder(this.precision(), this.hourCycle(), this.placeholder()),
  );
  protected readonly displayedText = computed(() =>
    formatTimeDisplay(this.value(), { precision: this.precision(), hourCycle: this.hourCycle() }),
  );
  protected readonly showClear = computed(() =>
    Boolean(this.clearable() && this.value() && !this.readOnly() && !this.disabled()),
  );
  protected readonly isInvalid = computed(() => Boolean(this.invalid() || this.error() || this.leftInvalid));
  protected readonly containerMaxWidth = computed(() => {
    const base = this.precision() === 'second' || this.hourCycle() === '12' ? 210 : 176;
    return this.clearable() ? base + 36 : base;
  });
  protected readonly is12h = computed(() => this.hourCycle() === '12');
  protected readonly hourChoices = computed(() => (this.is12h() ? EMR_UI_HOURS_12 : EMR_UI_HOURS_24));
  protected readonly currentPeriod = computed<'AM' | 'PM'>(() => (this.pickHour() >= 12 ? 'PM' : 'AM'));
  protected readonly current12Hour = computed(() => (this.pickHour() % 12 === 0 ? 12 : this.pickHour() % 12));
  protected readonly preview24 = computed(() =>
    formatUiTime24(this.pickHour(), this.pickMinute(), this.pickSecond(), this.precision()),
  );
  protected readonly previewDisplay = computed(() =>
    formatTimeDisplay(this.preview24(), { precision: this.precision(), hourCycle: this.hourCycle() }),
  );
  protected readonly nowDisabled = computed(() =>
    isTimeOutOfBounds(nowUiTime24(this.precision()), this.min(), this.max()),
  );
  protected readonly confirmDisabled = computed(() =>
    isTimeOutOfBounds(this.preview24(), this.min(), this.max()),
  );
  protected readonly timeDescribedBy = computed(() => {
    if (this.ariaDescribedBy()) return this.ariaDescribedBy()!;
    if (this.labelHidden()) return null;
    const id = this.resolvedId();
    if (this.error()) return `${id}-error`;
    if (this.warning()) return `${id}-warning`;
    if (this.hint()) return `${id}-hint`;
    return null;
  });

  protected onDocumentClick(event: Event): void {
    if (!this.timeOpen()) return;
    if (!this.hostEl.nativeElement.contains(event.target as Node)) {
      this.timeOpen.set(false);
    }
  }

  protected onDocumentEscape(event: Event): void {
    if (!this.timeOpen()) return;
    event.stopPropagation();
    this.timeOpen.set(false);
    this.timeTriggerRef()?.nativeElement.focus();
  }

  protected toggleTimePicker(): void {
    if (this.disabled() || this.readOnly()) return;
    if (this.timeOpen()) {
      this.timeOpen.set(false);
      return;
    }
    const p = extractUiTimeParts(this.value());
    this.pickHour.set(p.hour);
    this.pickMinute.set(p.minute);
    this.pickSecond.set(p.second);
    this.timeOpen.set(true);
  }

  protected commitPickedTime(next24: string | null): void {
    if (this.disabled() || this.readOnly()) return;
    if (next24 === null) {
      this.timeOpen.set(false);
      this.draftText = null;
      this.leftInvalid = false;
      const el = this.textInputRef()?.nativeElement;
      if (el) this.syncElementNow(el, '');
      this.valueChange.emit(null);
      this.cleared.emit();
      return;
    }
    if (isTimeOutOfBounds(next24, this.min(), this.max())) return;
    this.timeOpen.set(false);
    this.draftText = null;
    this.leftInvalid = false;
    const el = this.textInputRef()?.nativeElement;
    if (el) {
      this.syncElementNow(el, formatTimeDisplay(next24, { precision: this.precision(), hourCycle: this.hourCycle() }));
    }
    this.valueChange.emit(next24);
  }

  protected onFocus(): void {
    if (this.disabled()) return;
    this.isFocused = true;
    this.focused.emit();
  }

  protected onInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    if (this.readOnly() || this.disabled()) {
      this.syncElementNow(target, this.displayedText());
      return;
    }
    const cleaned = sanitizeTimeText(target.value, this.hourCycle());
    if (target.value !== cleaned) target.value = cleaned;
    this.draftText = cleaned;
    this.leftInvalid = false;
    const parsed = parseTimeText(cleaned, { precision: this.precision(), hourCycle: this.hourCycle() });
    if (parsed.kind === 'empty') {
      this.valueChange.emit(null);
      return;
    }
    if (parsed.kind === 'valid' && !isTimeOutOfBounds(parsed.value, this.min(), this.max())) {
      if (parsed.value !== this.value()) {
        this.valueChange.emit(parsed.value);
      }
    }
  }

  protected onBlur(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.isFocused = false;
    const raw = this.draftText ?? target.value;
    const parsed = parseTimeText(raw, { precision: this.precision(), hourCycle: this.hourCycle() });
    const oob = parsed.kind === 'valid' && isTimeOutOfBounds(parsed.value, this.min(), this.max());
    if (!this.readOnly() && !this.disabled() && (parsed.kind === 'draft' || oob)) {
      this.leftInvalid = true;
    } else {
      this.leftInvalid = false;
      this.draftText = null;
      this.syncElementNow(target, this.displayedText());
    }
    this.blurred.emit();
  }

  protected onEnter(): void {
    if (this.readOnly() || this.disabled()) return;
    this.submitted.emit();
  }

  /** ArrowUp / ArrowDown step the segment under the caret; the stepped text runs through `onInput`. */
  protected onStepKey(event: KeyboardEvent): void {
    if (this.readOnly() || this.disabled()) return;
    stepTemporalInput(event, this.precision() === 'second' ? 'time-seconds' : 'time', this.hourCycle());
  }

  protected onClear(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.readOnly() || this.disabled()) return;
    this.draftText = null;
    this.leftInvalid = false;
    const el = this.textInputRef()?.nativeElement;
    if (el) this.syncElementNow(el, '');
    this.valueChange.emit(null);
    this.cleared.emit();
  }

  protected onNativePick(event: Event): void {
    if (this.readOnly() || this.disabled()) return;
    const target = event.target as HTMLInputElement;
    const raw = emptyToNull(target.value);
    if (!raw) {
      this.valueChange.emit(null);
      return;
    }
    if (isTimeOutOfBounds(raw, this.min(), this.max())) return;
    const normalized = this.precision() === 'second' && raw.length === 5 ? `${raw}:00` : this.precision() === 'minute' ? raw.slice(0, 5) : raw;
    this.draftText = null;
    this.leftInvalid = false;
    this.valueChange.emit(normalized);
  }
}

/**
 * Controlled date-and-time primitive.
 * Renders paired Date + Time controls matching `displayFormat`, `timePrecision`, and `hourCycle`,
 * emitting canonical UTC ISO-8601 (`wireFormat='utc'`) or local wall-clock (`wireFormat='local'`) strings, and `null` when cleared.
 */
@Component({
  selector: 'emr-datetime-input',
  standalone: true,
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'onDocumentEscape($event)',
  },
  template: `
    <div
      class="emr-field emr-datetime-input emr-temporal-anchor"
      [class.emr-time-input--sm]="size() === 'sm'"
      [class.emr-time-input--lg]="size() === 'lg'"
      [class.emr-time-input--invalid]="isInvalid()"
      [class.emr-time-input--warning]="!isInvalid() && !!warning()"
      [class.emr-time-input--readonly]="readOnly()"
      [class.emr-time-input--disabled]="disabled()"
      role="group"
      [attr.aria-label]="ariaLabel() || label() || null"
      (focusin)="onGroupFocusIn()"
      (focusout)="onGroupFocusOut($event)"
    >
      <span class="emr-field__label" [class.emr-sr-only]="labelHidden()" [id]="resolvedId() + '-label'">
        {{ label() }}
        @if (required()) {
          <span class="emr-field__required" aria-hidden="true">*</span>
        }
      </span>
      <div class="emr-datetime-input__row">
        <div class="emr-temporal-anchor" style="flex:1 1 156px;min-width:0;">
          <div class="emr-time-input__wrap emr-datetime-input__date-box">
            <input
              #dateInput
              class="emr-time-input__field"
              [id]="resolvedId() + '-date'"
              type="text"
              inputmode="numeric"
              autocomplete="off"
              [value]="displayedDate()"
              [placeholder]="displayFormat()"
              [required]="required()"
              [disabled]="disabled()"
              [readOnly]="readOnly()"
              [attr.aria-label]="(ariaLabel() || label() || 'Date and time') + ', ' + dateLabel()"
              [attr.aria-required]="required() || null"
              [attr.aria-readonly]="readOnly() || null"
              [attr.aria-invalid]="isInvalid() ? 'true' : null"
              [attr.aria-describedby]="dtDescribedBy()"
              (input)="onDateInput($event)"
              (blur)="onDateBlur($event)"
              (keydown.enter)="onEnter()"
            />
            <button
              #dateTrigger
              type="button"
              class="emr-time-input__picker-btn"
              [class.emr-time-input__picker-btn--disabled]="disabled() || readOnly()"
              aria-label="Choose date"
              aria-haspopup="dialog"
              [attr.aria-expanded]="calOpen()"
              [disabled]="disabled() || readOnly()"
              (click)="toggleCalendar()"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="3" y="4" width="18" height="18" rx="2" />
                <path d="M16 2v4M8 2v4M3 10h18" />
              </svg>
            </button>
          </div>
          @if (calOpen() && !disabled() && !readOnly()) {
            <div class="emr-cal-popover" role="dialog" aria-label="Choose date">
              <div class="emr-cal-header">
                <button type="button" class="emr-cal-nav-btn" aria-label="Previous month" (click)="stepHeader(-1)">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6" /></svg>
                </button>
                <button type="button" class="emr-cal-title-btn" (click)="cycleSubView()">{{ calHeaderTitle() }}</button>
                <button type="button" class="emr-cal-nav-btn" aria-label="Next month" (click)="stepHeader(1)">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6" /></svg>
                </button>
              </div>
              @if (subView() === 'days') {
                <div class="emr-cal-body" role="grid" [attr.aria-label]="calHeaderTitle()">
                  <div class="emr-cal-weekdays" role="row">
                    @for (wd of weekdays; track wd) {
                      <span class="emr-cal-weekday" role="columnheader">{{ wd }}</span>
                    }
                  </div>
                  @for (week of calWeeks(); track $index) {
                    <div class="emr-cal-row" role="row">
                      @for (cell of week; track cell.iso) {
                        <span role="gridcell">
                          <button
                            type="button"
                            class="emr-cal-day"
                            [class.emr-cal-day--outside]="!cell.inMonth"
                            [class.emr-cal-day--today]="cell.isToday"
                            [class.emr-cal-day--selected]="cell.isSelected"
                            [attr.aria-label]="cell.ariaLabel"
                            [attr.aria-pressed]="cell.isSelected"
                            [attr.aria-current]="cell.isToday ? 'date' : null"
                            [disabled]="isDateIsoOutOfBounds(cell.iso)"
                            (click)="pickDateIso(cell.iso)"
                          >{{ cell.day }}</button>
                        </span>
                      }
                    </div>
                  }
                </div>
              } @else if (subView() === 'months') {
                <div class="emr-cal-tile-grid">
                  @for (mName of monthShortNames; track mName; let idx = $index) {
                    @let mNum = idx + 1;
                    <button
                      type="button"
                      class="emr-cal-tile-btn"
                      [class.emr-cal-tile-btn--selected]="mNum === viewMonth()"
                      (click)="viewMonth.set(mNum); subView.set('days')"
                    >{{ mName }}</button>
                  }
                </div>
              } @else {
                <div class="emr-cal-tile-grid">
                  @for (yr of yearPage().years; track yr) {
                    <button
                      type="button"
                      class="emr-cal-tile-btn"
                      [class.emr-cal-tile-btn--selected]="yr === viewYear()"
                      (click)="viewYear.set(yr); subView.set('months')"
                    >{{ yr }}</button>
                  }
                </div>
              }
              <div class="emr-cal-footer">
                <button
                  type="button"
                  class="emr-cal-footer-btn emr-cal-footer-btn--today"
                  [disabled]="isDateIsoOutOfBounds(todayDayIso)"
                  (click)="pickDateIso(todayDayIso)"
                >Today</button>
                <button type="button" class="emr-cal-footer-btn" (click)="pickDateIso(null)">Clear</button>
              </div>
            </div>
          }
        </div>

        <div class="emr-temporal-anchor" style="flex:1 1 140px;min-width:0;">
          <div class="emr-time-input__wrap emr-datetime-input__time-box">
            <input
              #timeInput
              class="emr-time-input__field"
              [id]="resolvedId() + '-time'"
              type="text"
              inputmode="numeric"
              autocomplete="off"
              [value]="displayedTime()"
              [placeholder]="resolvedTimePlaceholder()"
              [required]="required()"
              [disabled]="disabled()"
              [readOnly]="readOnly()"
              [attr.aria-label]="(ariaLabel() || label() || 'Date and time') + ', ' + timeLabel()"
              [attr.aria-required]="required() || null"
              [attr.aria-readonly]="readOnly() || null"
              [attr.aria-invalid]="isInvalid() ? 'true' : null"
              [attr.aria-describedby]="dtDescribedBy()"
              (input)="onTimeInput($event)"
              (blur)="onTimeBlur($event)"
              (keydown.enter)="onEnter()"
            />
            <button
              #timeTrigger
              type="button"
              class="emr-time-input__picker-btn"
              [class.emr-time-input__picker-btn--disabled]="disabled() || readOnly()"
              aria-label="Choose time"
              aria-haspopup="dialog"
              [attr.aria-expanded]="timeOpen()"
              [disabled]="disabled() || readOnly()"
              (click)="toggleTimePicker()"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </svg>
            </button>
          </div>
          @if (timeOpen() && !disabled() && !readOnly()) {
            <div class="emr-cal-popover" role="dialog" aria-label="Choose time">
              <div class="emr-cal-header">
                <span style="font-weight:700;font-size:var(--emr-text-md);">Choose time</span>
                <span style="font-family:var(--emr-font-mono);font-weight:700;color:var(--emr-primary);font-size:var(--emr-text-md);">
                  {{ previewTimeDisplay() }}
                </span>
              </div>
              <div class="emr-time-cols">
                <div class="emr-time-col">
                  <div class="emr-time-col-label">Hour</div>
                  <div class="emr-time-scroll">
                    @for (h of hourChoices(); track h) {
                      @let active = is12h() ? h === current12Hour() : h === pickHour();
                      @let target24 = is12h() ? ((h % 12) + (currentPeriod() === 'PM' ? 12 : 0)) : h;
                      <button
                        type="button"
                        class="emr-time-cell"
                        [class.emr-time-cell--selected]="active"
                        [attr.aria-label]="'Hour ' + pad2(h)"
                        [attr.aria-pressed]="active"
                        (click)="pickHour.set(target24)"
                      >{{ pad2(h) }}</button>
                    }
                  </div>
                </div>
                <div class="emr-time-col">
                  <div class="emr-time-col-label">Min</div>
                  <div class="emr-time-scroll">
                    @for (m of minutes60; track m) {
                      <button
                        type="button"
                        class="emr-time-cell"
                        [class.emr-time-cell--selected]="m === pickMinute()"
                        [attr.aria-label]="'Min ' + pad2(m)"
                        [attr.aria-pressed]="m === pickMinute()"
                        (click)="pickMinute.set(m)"
                      >{{ pad2(m) }}</button>
                    }
                  </div>
                </div>
                @if (effectivePrecision() === 'second') {
                  <div class="emr-time-col">
                    <div class="emr-time-col-label">Sec</div>
                    <div class="emr-time-scroll">
                      @for (s of minutes60; track s) {
                        <button
                          type="button"
                          class="emr-time-cell"
                          [class.emr-time-cell--selected]="s === pickSecond()"
                          [attr.aria-label]="'Sec ' + pad2(s)"
                          [attr.aria-pressed]="s === pickSecond()"
                          (click)="pickSecond.set(s)"
                        >{{ pad2(s) }}</button>
                      }
                    </div>
                  </div>
                }
                @if (is12h()) {
                  <div class="emr-time-col" style="min-width:64px;flex:0.75;">
                    <div class="emr-time-col-label">AM/PM</div>
                    <div class="emr-time-scroll">
                      @for (mer of ['AM', 'PM']; track mer) {
                        <button
                          type="button"
                          class="emr-time-cell"
                          [class.emr-time-cell--selected]="mer === currentPeriod()"
                          [attr.aria-pressed]="mer === currentPeriod()"
                          (click)="pickHour.set((pickHour() % 12) + (mer === 'PM' ? 12 : 0))"
                        >{{ mer }}</button>
                      }
                    </div>
                  </div>
                }
              </div>
              <div class="emr-cal-footer">
                <button
                  type="button"
                  class="emr-cal-footer-btn emr-cal-footer-btn--today"
                  aria-label="Select current date and time"
                  (click)="commitNow()"
                >Now</button>
                <div style="display:inline-flex;gap:6px;">
                  <button type="button" class="emr-cal-footer-btn" aria-label="Clear time" (click)="pickTime24(null)">Clear</button>
                  <button
                    type="button"
                    class="emr-cal-footer-btn emr-cal-footer-btn--today"
                    aria-label="Done choosing time"
                    (click)="pickTime24(previewTime24())"
                  >Done</button>
                </div>
              </div>
            </div>
          }
        </div>

        @if (showClear()) {
          <button
            type="button"
            class="emr-datetime-input__clear"
            [attr.aria-label]="'Clear ' + (ariaLabel() || label() || 'date and time')"
            (click)="onClear($event)"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        }
      </div>
      @if (!labelHidden() && error()) {
        <span class="emr-field__error" [id]="resolvedId() + '-error'" role="alert">{{ error() }}</span>
      } @else if (!labelHidden() && warning()) {
        <span class="emr-field__warning" [id]="resolvedId() + '-warning'" role="status">{{ warning() }}</span>
      } @else if (!labelHidden() && hint()) {
        <span class="emr-field__hint" [id]="resolvedId() + '-hint'">{{ hint() }}</span>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class EmrDateTimeInputComponent extends EmrSignalFieldBase {
  private readonly hostEl = inject(ElementRef<HTMLElement>);
  private readonly dateTriggerRef = viewChild<ElementRef<HTMLButtonElement>>('dateTrigger');
  private readonly timeTriggerRef = viewChild<ElementRef<HTMLButtonElement>>('timeTrigger');

  readonly ariaLabel = input<string | undefined>(undefined);
  readonly ariaDescribedBy = input<string | undefined>(undefined);
  readonly value = input<string | null>(null);
  readonly displayFormat = input<EmrDateTimeDisplayFormat>('dd-mm-yyyy');
  readonly timePrecision = input<EmrDateTimePrecision>('minute');
  readonly precision = input<EmrDateTimePrecision | undefined>(undefined);
  readonly hourCycle = input<EmrDateTimeHourCycle>('24');
  readonly wireFormat = input<EmrDateTimeWireFormat>('utc');
  readonly min = input<string | undefined>(undefined);
  readonly max = input<string | undefined>(undefined);
  readonly size = input<EmrDateTimeSize>('md');
  readonly clearable = input<boolean, unknown>(false, { transform: booleanAttribute });
  readonly dateLabel = input<string>('Date');
  readonly timeLabel = input<string>('Time');
  readonly invalid = input<boolean, unknown>(false, { transform: booleanAttribute });
  readonly warning = input<string>('');

  readonly valueChange = output<string | null>();
  readonly cleared = output<void>();
  readonly focused = output<void>();
  readonly blurred = output<void>();
  readonly submitted = output<void>();

  private readonly dateInputRef = viewChild<ElementRef<HTMLInputElement>>('dateInput');
  private readonly timeInputRef = viewChild<ElementRef<HTMLInputElement>>('timeInput');
  private dateDraft: string | null = null;
  private timeDraft: string | null = null;
  private leftInvalid = false;
  private focusInside = false;

  protected readonly calOpen = signal(false);
  protected readonly timeOpen = signal(false);
  protected readonly subView = signal<'days' | 'months' | 'years'>('days');
  protected readonly viewYear = signal(todayUiCalendarParts().year);
  protected readonly viewMonth = signal(todayUiCalendarParts().month);
  protected readonly pickHour = signal(9);
  protected readonly pickMinute = signal(0);
  protected readonly pickSecond = signal(0);
  protected readonly weekdays = EMR_UI_CALENDAR_WEEKDAYS;
  protected readonly monthShortNames = EMR_UI_CALENDAR_MONTH_SHORT;
  protected readonly minutes60 = EMR_UI_MINUTES_60;
  protected readonly todayDayIso = todayUiCalendarParts().isoDay;
  protected readonly pad2 = (n: number): string => String(n).padStart(2, '0');

  protected readonly effectivePrecision = computed<EmrDateTimePrecision>(
    () => this.precision() ?? this.timePrecision(),
  );
  protected readonly parts = computed(() => splitDateTimeParts(this.value(), this.effectivePrecision()));
  protected readonly displayedDate = computed(() =>
    formatIsoDateDisplay(this.parts().date, this.displayFormat()),
  );
  protected readonly displayedTime = computed(() =>
    formatTimeDisplay(this.parts().time, { precision: this.effectivePrecision(), hourCycle: this.hourCycle() }),
  );
  protected readonly resolvedTimePlaceholder = computed(() =>
    resolveTimePlaceholder(this.effectivePrecision(), this.hourCycle()),
  );
  protected readonly showClear = computed(() =>
    Boolean(this.clearable() && this.value() && !this.readOnly() && !this.disabled()),
  );
  protected readonly isInvalid = computed(() => Boolean(this.invalid() || this.error() || this.leftInvalid));
  protected readonly is12h = computed(() => this.hourCycle() === '12');
  protected readonly hourChoices = computed(() => (this.is12h() ? EMR_UI_HOURS_12 : EMR_UI_HOURS_24));
  protected readonly currentPeriod = computed<'AM' | 'PM'>(() => (this.pickHour() >= 12 ? 'PM' : 'AM'));
  protected readonly current12Hour = computed(() => (this.pickHour() % 12 === 0 ? 12 : this.pickHour() % 12));
  protected readonly previewTime24 = computed(() =>
    formatUiTime24(this.pickHour(), this.pickMinute(), this.pickSecond(), this.effectivePrecision()),
  );
  protected readonly previewTimeDisplay = computed(() =>
    formatTimeDisplay(this.previewTime24(), { precision: this.effectivePrecision(), hourCycle: this.hourCycle() }),
  );
  protected readonly yearPage = computed(() => buildUiYearPage(this.viewYear()));
  protected readonly calHeaderTitle = computed(() => {
    if (this.subView() === 'days') return `${EMR_UI_CALENDAR_MONTH_NAMES[this.viewMonth() - 1]} ${this.viewYear()}`;
    if (this.subView() === 'months') return String(this.viewYear());
    const yp = this.yearPage();
    return `${yp.startYear} – ${yp.endYear}`;
  });
  protected readonly calWeeks = computed(() => {
    if (this.subView() !== 'days') return [];
    const cells = buildUiCalendarMonthGrid(this.viewYear(), this.viewMonth(), this.parts().date, this.todayDayIso);
    const out: (typeof cells)[] = [];
    for (let i = 0; i < cells.length; i += 7) out.push(cells.slice(i, i + 7));
    return out;
  });

  protected isDateIsoOutOfBounds(iso: string): boolean {
    const mn = this.min()?.slice(0, 10);
    const mx = this.max()?.slice(0, 10);
    if (mn && iso < mn) return true;
    if (mx && iso > mx) return true;
    return false;
  }

  protected onDocumentClick(event: Event): void {
    if (!this.calOpen() && !this.timeOpen()) return;
    if (!this.hostEl.nativeElement.contains(event.target as Node)) {
      this.calOpen.set(false);
      this.timeOpen.set(false);
    }
  }

  protected onDocumentEscape(event: Event): void {
    if (!this.calOpen() && !this.timeOpen()) return;
    event.stopPropagation();
    const wasCal = this.calOpen();
    this.calOpen.set(false);
    this.timeOpen.set(false);
    if (wasCal) this.dateTriggerRef()?.nativeElement.focus();
    else this.timeTriggerRef()?.nativeElement.focus();
  }

  protected toggleCalendar(): void {
    if (this.disabled() || this.readOnly()) return;
    this.timeOpen.set(false);
    if (this.calOpen()) {
      this.calOpen.set(false);
      return;
    }
    const p = parseUiIsoParts(this.parts().date);
    const t = todayUiCalendarParts();
    this.viewYear.set(p?.year ?? t.year);
    this.viewMonth.set(p?.month ?? t.month);
    this.subView.set('days');
    this.calOpen.set(true);
  }

  protected toggleTimePicker(): void {
    if (this.disabled() || this.readOnly()) return;
    this.calOpen.set(false);
    if (this.timeOpen()) {
      this.timeOpen.set(false);
      return;
    }
    const tp = extractUiTimeParts(this.parts().time);
    this.pickHour.set(tp.hour);
    this.pickMinute.set(tp.minute);
    this.pickSecond.set(tp.second);
    this.timeOpen.set(true);
  }

  protected stepHeader(dir: -1 | 1): void {
    if (this.subView() === 'days') {
      const n = stepUiCalendarMonth(this.viewYear(), this.viewMonth(), dir);
      this.viewYear.set(n.year);
      this.viewMonth.set(n.month);
    } else if (this.subView() === 'months') {
      this.viewYear.set(Math.max(1, this.viewYear() + dir));
    } else {
      this.viewYear.set(Math.max(1, this.viewYear() + dir * 12));
    }
  }

  protected cycleSubView(): void {
    const cur = this.subView();
    if (cur === 'days') this.subView.set('months');
    else if (cur === 'months') this.subView.set('years');
    else this.subView.set('days');
  }

  protected pickDateIso(iso: string | null): void {
    if (this.readOnly() || this.disabled()) return;
    this.calOpen.set(false);
    if (iso === null) {
      this.onClear(new Event('click'));
      return;
    }
    if (this.isDateIsoOutOfBounds(iso)) return;
    const dEl = this.dateInputRef()?.nativeElement;
    if (dEl) this.syncElementNow(dEl, formatIsoDateDisplay(iso, this.displayFormat()));
    this.dateDraft = formatIsoDateDisplay(iso, this.displayFormat());
    const tRaw = this.parts().time ?? formatUiTime24(new Date().getHours(), new Date().getMinutes(), new Date().getSeconds(), this.effectivePrecision());
    const tEl = this.timeInputRef()?.nativeElement;
    if (tEl && !this.parts().time) {
      const disp = formatTimeDisplay(tRaw, { precision: this.effectivePrecision(), hourCycle: this.hourCycle() });
      this.syncElementNow(tEl, disp);
      this.timeDraft = disp;
    }
    this.tryCommit(iso, tRaw, false, false);
  }

  protected pickTime24(next24: string | null): void {
    if (this.readOnly() || this.disabled()) return;
    this.timeOpen.set(false);
    if (next24 === null) {
      this.onClear(new Event('click'));
      return;
    }
    const dIso = this.parts().date ?? todayUiCalendarParts().isoDay;
    const dEl = this.dateInputRef()?.nativeElement;
    if (dEl && !this.parts().date) {
      const dDisp = formatIsoDateDisplay(dIso, this.displayFormat());
      this.syncElementNow(dEl, dDisp);
      this.dateDraft = dDisp;
    }
    const tEl = this.timeInputRef()?.nativeElement;
    const tDisp = formatTimeDisplay(next24, { precision: this.effectivePrecision(), hourCycle: this.hourCycle() });
    if (tEl) this.syncElementNow(tEl, tDisp);
    this.timeDraft = tDisp;
    this.tryCommit(dIso, next24, false, false);
  }

  protected commitNow(): void {
    if (this.readOnly() || this.disabled()) return;
    this.timeOpen.set(false);
    this.calOpen.set(false);
    const dIso = todayUiCalendarParts().isoDay;
    const tRaw = nowUiTime24(this.effectivePrecision());
    const dEl = this.dateInputRef()?.nativeElement;
    const tEl = this.timeInputRef()?.nativeElement;
    const dDisp = formatIsoDateDisplay(dIso, this.displayFormat());
    const tDisp = formatTimeDisplay(tRaw, { precision: this.effectivePrecision(), hourCycle: this.hourCycle() });
    if (dEl) this.syncElementNow(dEl, dDisp);
    if (tEl) this.syncElementNow(tEl, tDisp);
    this.dateDraft = dDisp;
    this.timeDraft = tDisp;
    this.tryCommit(dIso, tRaw, false, false);
  }
  protected readonly dtDescribedBy = computed(() => {
    if (this.ariaDescribedBy()) return this.ariaDescribedBy()!;
    if (this.labelHidden()) return null;
    const id = this.resolvedId();
    if (this.error()) return `${id}-error`;
    if (this.warning()) return `${id}-warning`;
    if (this.hint()) return `${id}-hint`;
    return null;
  });

  protected onGroupFocusIn(): void {
    if (!this.focusInside && !this.disabled()) {
      this.focusInside = true;
      this.focused.emit();
    }
  }

  protected onGroupFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    const cur = event.currentTarget as HTMLElement | null;
    if (next && cur?.contains(next)) return;
    this.focusInside = false;
    this.blurred.emit();
  }

  private tryCommit(nextDateIso: string | null, nextTime24: string | null, dateEmpty: boolean, timeEmpty: boolean): void {
    if (dateEmpty && timeEmpty) {
      this.leftInvalid = false;
      if (this.value() !== null) this.valueChange.emit(null);
      return;
    }
    if (!nextDateIso || !nextTime24) return;
    const joined = joinDateTimeParts(nextDateIso, nextTime24, this.wireFormat(), this.effectivePrecision());
    if (!joined) return;
    if (isDateTimeOutOfBounds(joined, this.min(), this.max(), this.wireFormat())) {
      this.leftInvalid = true;
      return;
    }
    this.leftInvalid = false;
    if (joined !== this.value()) {
      this.valueChange.emit(joined);
    }
  }

  protected onDateInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    if (this.readOnly() || this.disabled()) {
      this.syncElementNow(target, this.displayedDate());
      return;
    }
    const clean = sanitizeDateDisplayText(target.value, this.displayFormat());
    if (target.value !== clean) target.value = clean;
    this.dateDraft = clean;
    this.leftInvalid = false;

    const dp = parseDateDisplayText(clean, this.displayFormat());
    const tRaw = this.timeDraft ?? this.displayedTime();
    const tp = parseTimeText(tRaw, { precision: this.effectivePrecision(), hourCycle: this.hourCycle() });
    this.tryCommit(
      dp.kind === 'valid' ? dp.value : null,
      tp.kind === 'valid' ? tp.value : null,
      dp.kind === 'empty',
      tp.kind === 'empty',
    );
  }

  protected onDateBlur(event: Event): void {
    const target = event.target as HTMLInputElement;
    const raw = this.dateDraft ?? target.value;
    const dp = parseDateDisplayText(raw, this.displayFormat());
    const tRaw = this.timeDraft ?? this.displayedTime();
    const tp = parseTimeText(tRaw, { precision: this.effectivePrecision(), hourCycle: this.hourCycle() });
    const halfTyped = (dp.kind === 'valid' && tp.kind === 'empty') || (dp.kind === 'empty' && tp.kind === 'valid');
    if (!this.readOnly() && !this.disabled() && (dp.kind === 'draft' || halfTyped)) {
      this.leftInvalid = true;
    } else if (dp.kind === 'empty' && tp.kind === 'empty') {
      this.leftInvalid = false;
      this.dateDraft = null;
      this.syncElementNow(target, '');
    } else if (dp.kind === 'valid') {
      this.dateDraft = null;
      this.syncElementNow(target, formatIsoDateDisplay(dp.value, this.displayFormat()));
    }
  }

  protected onTimeInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    if (this.readOnly() || this.disabled()) {
      this.syncElementNow(target, this.displayedTime());
      return;
    }
    const clean = sanitizeTimeText(target.value, this.hourCycle());
    if (target.value !== clean) target.value = clean;
    this.timeDraft = clean;
    this.leftInvalid = false;

    const tp = parseTimeText(clean, { precision: this.effectivePrecision(), hourCycle: this.hourCycle() });
    const dRaw = this.dateDraft ?? this.displayedDate();
    const dp = parseDateDisplayText(dRaw, this.displayFormat());
    this.tryCommit(
      dp.kind === 'valid' ? dp.value : null,
      tp.kind === 'valid' ? tp.value : null,
      dp.kind === 'empty',
      tp.kind === 'empty',
    );
  }

  protected onTimeBlur(event: Event): void {
    const target = event.target as HTMLInputElement;
    const raw = this.timeDraft ?? target.value;
    const tp = parseTimeText(raw, { precision: this.effectivePrecision(), hourCycle: this.hourCycle() });
    const dRaw = this.dateDraft ?? this.displayedDate();
    const dp = parseDateDisplayText(dRaw, this.displayFormat());
    const halfTyped = (dp.kind === 'valid' && tp.kind === 'empty') || (dp.kind === 'empty' && tp.kind === 'valid');
    if (!this.readOnly() && !this.disabled() && (tp.kind === 'draft' || halfTyped)) {
      this.leftInvalid = true;
    } else if (dp.kind === 'empty' && tp.kind === 'empty') {
      this.leftInvalid = false;
      this.timeDraft = null;
      this.syncElementNow(target, '');
    } else if (tp.kind === 'valid') {
      this.timeDraft = null;
      this.syncElementNow(
        target,
        formatTimeDisplay(tp.value, { precision: this.effectivePrecision(), hourCycle: this.hourCycle() }),
      );
    }
  }

  protected onEnter(): void {
    if (this.readOnly() || this.disabled()) return;
    this.submitted.emit();
  }

  protected onClear(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.readOnly() || this.disabled()) return;
    this.dateDraft = null;
    this.timeDraft = null;
    this.leftInvalid = false;
    const dEl = this.dateInputRef()?.nativeElement;
    const tEl = this.timeInputRef()?.nativeElement;
    if (dEl) this.syncElementNow(dEl, '');
    if (tEl) this.syncElementNow(tEl, '');
    this.valueChange.emit(null);
    this.cleared.emit();
  }
}

@Component({
  selector: 'emr-select',
  standalone: true,
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'onDocumentEscape($event)',
  },
  template: `
    <div
      class="emr-field emr-select-field"
      [class.emr-select-field--sm]="size() === 'sm'"
      [class.emr-select-field--lg]="size() === 'lg'"
      [class.emr-select-field--tabular]="tabularNums()"
      [class.emr-select-field--filled]="variant() === 'filled'"
      [class.emr-select-field--subtle]="variant() === 'subtle'"
      [class.emr-select-field--invalid]="isInvalid()"
      [class.emr-select-field--warning]="isWarning()"
      [class.emr-select-field--readonly]="readOnly()"
      [class.emr-select-field--disabled]="disabled()"
      [class.emr-select-field--open]="open()"
    >
      @if (label()) {
        <label class="emr-field__label" [class.emr-sr-only]="labelHidden()" [for]="resolvedId()">
          {{ label() }}
          @if (required()) {
            <span class="emr-field__required" aria-hidden="true">*</span>
            <span class="emr-sr-only">Required</span>
          }
        </label>
      }
      <div class="emr-select-root">
        <div
          class="emr-select-shell"
          [attr.data-open]="open() ? 'true' : null"
          [attr.data-invalid]="isInvalid() ? 'true' : null"
          [attr.data-warning]="isWarning() ? 'true' : null"
          [attr.data-readonly]="readOnly() ? 'true' : null"
          [attr.data-disabled]="disabled() ? 'true' : null"
        >
          @if (multiple() && (triggerSummary().visibleChips.length || triggerSummary().overflowCount > 0)) {
            <div class="emr-select-chips" [attr.aria-label]="(label() || ariaLabel() || 'Selected') + ' items'">
              @for (chip of triggerSummary().visibleChips; track chip.value) {
                <span
                  class="emr-select-chip"
                  [attr.data-tone]="chip.tone ?? null"
                  [attr.data-readonly]="chip.readOnly ? 'true' : null"
                >
                  <span class="emr-select-chip__label">{{ chip.label }}</span>
                  @if (!readOnly() && !disabled() && !chip.readOnly && !chip.disabled) {
                    <button
                      type="button"
                      class="emr-select-chip__remove"
                      [attr.aria-label]="'Remove ' + chip.label"
                      (click)="onRemoveChip(chip.value)"
                    >
                      <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                        <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" />
                      </svg>
                    </button>
                  }
                </span>
              }
              @if (triggerSummary().overflowCount > 0) {
                <span class="emr-select-chip emr-select-chip--overflow">+{{ triggerSummary().overflowCount }}</span>
              }
            </div>
          }
          <button
            #triggerEl
            type="button"
            class="emr-select-trigger"
            [id]="resolvedId()"
            role="combobox"
            [attr.aria-expanded]="open()"
            aria-haspopup="listbox"
            [attr.aria-busy]="loading() ? 'true' : null"
            [attr.aria-controls]="open() ? resolvedId() + '-listbox' : null"
            [attr.aria-activedescendant]="activeDescendantId()"
            [attr.aria-label]="resolvedAriaLabel()"
            [attr.aria-required]="required() ? 'true' : null"
            [attr.aria-readonly]="readOnly() ? 'true' : null"
            [attr.aria-invalid]="isInvalid() ? 'true' : null"
            [attr.aria-describedby]="describedBy()"
            [disabled]="disabled()"
            (click)="toggleOpen()"
            (keydown)="onTriggerKeyDown($event)"
            (focus)="onTriggerFocus()"
            (blur)="onTriggerBlur($event)"
          >
            @if (!multiple() || (!triggerSummary().visibleChips.length && triggerSummary().overflowCount === 0)) {
              <span
                class="emr-select-trigger__text"
                [class.emr-select-trigger__text--placeholder]="!triggerSummary().hasSelection"
              >
                {{ triggerSummary().text }}
              </span>
            } @else {
              <span class="emr-select-trigger__spacer" aria-hidden="true"></span>
            }
            <span class="emr-select-trigger__chevron" aria-hidden="true">
              @if (loading()) {
                <svg class="emr-select-spinner" width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <circle cx="8" cy="8" r="6" stroke="currentColor" stroke-opacity="0.25" stroke-width="2" />
                  <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
                </svg>
              } @else {
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <path
                    [attr.d]="open() ? 'M4 10l4-4 4 4' : 'M4 6l4 4 4-4'"
                    stroke="currentColor"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              }
            </span>
          </button>
          @if (showClear()) {
            <button
              type="button"
              class="emr-select-clear"
              [attr.aria-label]="clearLabel() + ' ' + (label() || ariaLabel() || 'selection')"
              (click)="clearSelection()"
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" />
              </svg>
            </button>
          }
        </div>
        @if (open() && !readOnly() && !disabled()) {
          <div
            class="emr-select-menu"
            role="listbox"
            [id]="resolvedId() + '-listbox'"
            [attr.aria-label]="label() || ariaLabel() || 'Options'"
            [attr.aria-multiselectable]="multiple() ? 'true' : null"
            (keydown)="onMenuKeyDown($event)"
          >
            @if (loading()) {
              <div class="emr-select-state" role="status">
                <svg class="emr-select-spinner" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <circle cx="8" cy="8" r="6" stroke="currentColor" stroke-opacity="0.25" stroke-width="2" />
                  <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
                </svg>
                <span>Loading…</span>
              </div>
            } @else if (options().length === 0) {
              <div class="emr-select-state">{{ emptyMessage() }}</div>
            } @else {
              @for (grp of optionGroups(); track grp.label ?? '__ungrouped__'; let gIdx = $index) {
                @if (grp.label !== null) {
                  <div class="emr-select__group" role="group" [attr.aria-labelledby]="resolvedId() + '-grp-' + gIdx">
                    <div class="emr-select__group-label" [id]="resolvedId() + '-grp-' + gIdx">{{ grp.label }}</div>
                    @for (option of grp.options; track option.value) {
                      <button
                        type="button"
                        role="option"
                        class="emr-select-option"
                        [id]="optionDomId(option.value)"
                        [class.emr-select-option--selected]="isOptionSelected(option.value)"
                        [class.emr-select-option--active]="isOptionActive(option.value)"
                        [class.emr-select-option--readonly]="!!option.readOnly"
                        [attr.data-tone]="option.tone ?? null"
                        [attr.aria-selected]="isOptionSelected(option.value)"
                        [attr.aria-readonly]="option.readOnly ? 'true' : null"
                        [disabled]="isOptionDisabled(option)"
                        (click)="onSelectOption(option)"
                        (mouseenter)="setActiveByValue(option.value)"
                      >
                        <span class="emr-select-option__tick" aria-hidden="true">
                          @if (isOptionSelected(option.value)) {
                            <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                              <path d="M3.5 8.5l3 3 6-6.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
                            </svg>
                          }
                        </span>
                        <span class="emr-select-option__body">
                          <span class="emr-select-option__row">
                            <span class="emr-select-option__label">{{ option.label }}</span>
                            @if (badgeLabel(option.badge); as bText) {
                              <span class="emr-select-option__badge" [attr.data-tone]="badgeTone(option)">{{ bText }}</span>
                            }
                          </span>
                          @if (option.description) {
                            <span class="emr-select-option__desc">{{ option.description }}</span>
                          }
                        </span>
                      </button>
                    }
                  </div>
                } @else {
                  @for (option of grp.options; track option.value) {
                    <button
                      type="button"
                      role="option"
                      class="emr-select-option"
                      [id]="optionDomId(option.value)"
                      [class.emr-select-option--selected]="isOptionSelected(option.value)"
                      [class.emr-select-option--active]="isOptionActive(option.value)"
                      [class.emr-select-option--readonly]="!!option.readOnly"
                      [attr.data-tone]="option.tone ?? null"
                      [attr.aria-selected]="isOptionSelected(option.value)"
                      [attr.aria-readonly]="option.readOnly ? 'true' : null"
                      [disabled]="isOptionDisabled(option)"
                      (click)="onSelectOption(option)"
                      (mouseenter)="setActiveByValue(option.value)"
                    >
                      <span class="emr-select-option__tick" aria-hidden="true">
                        @if (isOptionSelected(option.value)) {
                          <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                            <path d="M3.5 8.5l3 3 6-6.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
                          </svg>
                        }
                      </span>
                      <span class="emr-select-option__body">
                        <span class="emr-select-option__row">
                          <span class="emr-select-option__label">{{ option.label }}</span>
                          @if (badgeLabel(option.badge); as bText) {
                            <span class="emr-select-option__badge" [attr.data-tone]="badgeTone(option)">{{ bText }}</span>
                          }
                        </span>
                        @if (option.description) {
                          <span class="emr-select-option__desc">{{ option.description }}</span>
                        }
                      </span>
                    </button>
                  }
                }
              }
            }
          </div>
        }
      </div>
      @if (hint()) {
        <span class="emr-field__hint" [class.emr-sr-only]="labelHidden()" [id]="resolvedId() + '-hint'">{{ hint() }}</span>
      }
      @if (warning()) {
        <span class="emr-field__warning" [class.emr-sr-only]="labelHidden()" role="status" [id]="resolvedId() + '-warning'">{{ warning() }}</span>
      }
      @if (error()) {
        <span class="emr-field__error" [class.emr-sr-only]="labelHidden()" role="alert" [id]="resolvedId() + '-error'">{{ error() }}</span>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class EmrSelectComponent extends EmrSignalFieldBase {
  private readonly hostEl = inject(ElementRef<HTMLElement>);
  private readonly triggerRef = viewChild<ElementRef<HTMLButtonElement>>('triggerEl');

  readonly ariaLabel = input('');
  readonly options = input<readonly EmrOption[]>([]);
  readonly multiple = input(false, { transform: booleanAttribute });
  readonly value = input<EmrSelectValue>(null);
  override readonly placeholder = input('Select…');
  readonly size = input<EmrSelectSize | 'lg'>('md');
  readonly tabularNums = input(false, { transform: booleanAttribute });
  readonly variant = input<EmrSelectVariant>('outline');
  readonly clearable = input(false, { transform: booleanAttribute });
  readonly clearLabel = input('Clear');
  readonly closeOnSelect = input<boolean | undefined>(undefined);
  readonly maxSelections = input<number | undefined>(undefined);
  readonly maxTagCount = input<number | undefined>(undefined);
  readonly emptyMessage = input('No options available');
  readonly loading = input(false, { transform: booleanAttribute });
  readonly invalid = input(false, { transform: booleanAttribute });
  readonly hasWarning = input(false, { transform: booleanAttribute });
  readonly warning = input('');
  readonly ariaDescribedBy = input<string | null>(null);

  readonly valueChange = output<EmrSelectValue>();
  readonly cleared = output<void>();
  readonly openChange = output<boolean>();
  readonly focused = output<void>();
  readonly blurred = output<void>();

  protected readonly open = signal(false);
  protected readonly activeIndex = signal(-1);
  private typeaheadBuffer = '';
  private typeaheadTimer: ReturnType<typeof setTimeout> | null = null;

  protected override readonly describedBy = computed(() => {
    const id = this.resolvedId();
    const ids: string[] = [];
    if (this.hint()) ids.push(`${id}-hint`);
    if (this.warning()) ids.push(`${id}-warning`);
    if (this.error()) ids.push(`${id}-error`);
    const ext = this.ariaDescribedBy()?.trim();
    if (ext) ids.push(ext);
    return ids.length ? ids.join(' ') : null;
  });

  protected readonly isInvalid = computed(() => Boolean(this.invalid() || this.error()));
  protected readonly isWarning = computed(() => !this.isInvalid() && Boolean(this.hasWarning() || this.warning()));
  protected readonly optionGroups = computed(() => groupOptions(this.options()));
  protected readonly flatOptions = computed(() => this.optionGroups().flatMap((g) => g.options));

  protected readonly selectedValues = computed<readonly string[]>(() => {
    if (this.multiple()) {
      return normalizeEmrSelectMultiValue(this.value());
    }
    const single = normalizeEmrSelectSingleValue(this.value());
    return single === null ? [] : [single];
  });

  protected readonly triggerSummary = computed(() =>
    buildEmrSelectTriggerSummary({
      multiple: this.multiple(),
      value: this.value(),
      options: this.options(),
      placeholder: this.placeholder() || 'Select…',
      maxTagCount: this.maxTagCount(),
    }),
  );

  protected readonly showClear = computed(() =>
    isEmrSelectClearable({
      clearable: this.clearable(),
      disabled: this.disabled(),
      readOnly: this.readOnly(),
      multiple: this.multiple(),
      value: this.value(),
      options: this.options(),
    }),
  );

  protected readonly resolvedAriaLabel = computed(() => {
    const base = this.ariaLabel().trim() || this.label().trim();
    const summary = this.triggerSummary().text;
    return base ? `${base}, ${summary}` : summary;
  });

  protected readonly activeDescendantId = computed(() => {
    if (!this.open()) return null;
    const idx = this.activeIndex();
    const list = this.flatOptions();
    const opt = idx >= 0 && idx < list.length ? list[idx] : undefined;
    return opt ? this.optionDomId(opt.value) : null;
  });

  protected optionDomId(val: string): string {
    return `${this.resolvedId()}-opt-${val.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  }

  protected isOptionSelected(val: string): boolean {
    return this.selectedValues().includes(val);
  }

  protected isOptionActive(val: string): boolean {
    const idx = this.activeIndex();
    const list = this.flatOptions();
    return idx >= 0 && idx < list.length && list[idx]?.value === val;
  }

  protected isOptionDisabled(option: EmrOption): boolean {
    if (option.disabled) return true;
    if (this.multiple() && isEmrSelectOptionBlockedByMax(option.value, this.selectedValues(), this.maxSelections())) {
      return true;
    }
    return false;
  }

  protected badgeLabel(badge: EmrBadge | string | undefined): string {
    if (!badge) return '';
    return typeof badge === 'string' ? badge : badge.label;
  }

  protected badgeTone(option: EmrOption): EmrTone {
    if (option.badge && typeof option.badge !== 'string') return option.badge.tone;
    return option.tone ?? 'neutral';
  }

  protected setActiveByValue(val: string): void {
    const idx = this.flatOptions().findIndex((o) => o.value === val);
    if (idx >= 0) this.activeIndex.set(idx);
  }

  protected toggleOpen(): void {
    if (this.readOnly() || this.disabled()) return;
    if (this.open()) {
      this.closeDropdown(true);
    } else {
      this.openDropdown();
    }
  }

  private openDropdown(): void {
    if (this.readOnly() || this.disabled() || this.open()) return;
    const list = this.flatOptions();
    const selectedIdx = list.findIndex((o) => !o.disabled && this.selectedValues().includes(o.value));
    const initialIdx =
      selectedIdx >= 0 ? selectedIdx : findNextEnabledEmrSelectOptionIndex(list, -1, 'ArrowDown');
    this.activeIndex.set(initialIdx);
    this.open.set(true);
    this.openChange.emit(true);
  }

  private closeDropdown(restoreFocus: boolean): void {
    if (!this.open()) return;
    this.open.set(false);
    this.activeIndex.set(-1);
    this.openChange.emit(false);
    if (restoreFocus) {
      this.triggerRef()?.nativeElement.focus();
    }
  }

  protected onDocumentClick(event: Event): void {
    if (!this.open()) return;
    const target = event.target as Node | null;
    if (target && !this.hostEl.nativeElement.contains(target)) {
      this.closeDropdown(false);
    }
  }

  protected onDocumentEscape(event: Event): void {
    if (!this.open()) return;
    event.stopPropagation();
    this.closeDropdown(true);
  }

  protected onTriggerFocus(): void {
    this.focused.emit();
  }

  protected onTriggerBlur(event: FocusEvent): void {
    const related = event.relatedTarget as Node | null;
    if (related && this.hostEl.nativeElement.contains(related)) return;
    this.blurred.emit();
  }

  protected onTriggerKeyDown(event: KeyboardEvent): void {
    if (this.readOnly() || this.disabled()) return;
    const list = this.flatOptions();
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      if (!this.open()) {
        this.openDropdown();
        if (event.key === 'End') {
          this.activeIndex.set(findNextEnabledEmrSelectOptionIndex(list, -1, 'End'));
        }
        return;
      }
      const next = findNextEnabledEmrSelectOptionIndex(list, this.activeIndex(), event.key);
      if (next >= 0) this.activeIndex.set(next);
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!this.open()) {
        this.openDropdown();
      } else {
        const idx = this.activeIndex();
        const opt = idx >= 0 && idx < list.length ? list[idx] : undefined;
        if (opt) this.onSelectOption(opt);
      }
      return;
    }
    if (event.key === 'Escape' && this.open()) {
      event.preventDefault();
      event.stopPropagation();
      this.closeDropdown(true);
      return;
    }
    this.handleTypeahead(event);
  }

  protected onMenuKeyDown(event: KeyboardEvent): void {
    if (this.readOnly() || this.disabled()) return;
    const list = this.flatOptions();
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const next = findNextEnabledEmrSelectOptionIndex(list, this.activeIndex(), event.key);
      if (next >= 0) this.activeIndex.set(next);
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const idx = this.activeIndex();
      const opt = idx >= 0 && idx < list.length ? list[idx] : undefined;
      if (opt) this.onSelectOption(opt);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.closeDropdown(true);
      return;
    }
    this.handleTypeahead(event);
  }

  private handleTypeahead(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) return;
    const list = this.flatOptions();
    if (list.length === 0) return;
    this.typeaheadBuffer += event.key;
    if (this.typeaheadTimer) clearTimeout(this.typeaheadTimer);
    this.typeaheadTimer = setTimeout(() => {
      this.typeaheadBuffer = '';
      this.typeaheadTimer = null;
    }, 500);
    const match = findTypeaheadEmrSelectOptionIndex(list, this.typeaheadBuffer, this.activeIndex());
    if (match >= 0) {
      if (!this.open()) {
        this.open.set(true);
        this.openChange.emit(true);
      }
      this.activeIndex.set(match);
    }
  }

  protected onSelectOption(option: EmrOption): void {
    if (this.readOnly() || this.disabled() || option.disabled || option.readOnly) return;
    const shouldClose = resolveEmrSelectCloseOnSelect(this.multiple(), this.closeOnSelect());
    if (this.multiple()) {
      const current = this.selectedValues();
      const next = toggleEmrSelectOption({
        optionValue: option.value,
        current,
        options: this.options(),
        maxSelections: this.maxSelections(),
      });
      if (next !== current) {
        this.valueChange.emit(next);
      }
      if (shouldClose) this.closeDropdown(true);
      return;
    }
    const single = normalizeEmrSelectSingleValue(this.value());
    if (shouldClose) this.closeDropdown(true);
    if (option.value !== single) {
      this.valueChange.emit(option.value);
    }
  }

  protected onRemoveChip(optionValue: string): void {
    if (this.readOnly() || this.disabled() || !this.multiple()) return;
    const current = this.selectedValues();
    const next = removeEmrSelectChip({ optionValue, current, options: this.options() });
    if (next !== current) {
      this.valueChange.emit(next);
    }
  }

  protected clearSelection(): void {
    if (!this.showClear()) return;
    const next = clearEmrSelectValue({
      multiple: this.multiple(),
      value: this.value(),
      options: this.options(),
    });
    this.closeDropdown(true);
    this.valueChange.emit(next);
    this.cleared.emit();
  }
}

@Component({
  selector: 'emr-quantity-input',
  standalone: true,
  imports: [EmrSelectComponent],
  template: `
    <div class="emr-field">
      <label
        class="emr-field__label"
        [class.emr-sr-only]="labelHidden()"
        [for]="resolvedId() + '-value'"
      >
        {{ label() }}
        @if (required() || valueRequired() || unitRequired()) {
          <span class="emr-field__required" aria-hidden="true">*</span>
        }
      </label>
      <div
        #quantityGroup
        class="emr-quantity"
        [class.emr-quantity--sm]="size() === 'sm'"
        [class.emr-quantity--lg]="size() === 'lg'"
        (focusin)="onControlFocus()"
        (focusout)="onControlBlur($event)"
      >
        @if (showSteppers()) {
          <div
            class="emr-input-affix emr-quantity__value"
            [attr.data-invalid]="numericInvalid() ? 'true' : null"
            [attr.data-warning]="numericWarning() ? 'true' : null"
            [attr.data-readonly]="readOnly() ? 'true' : null"
          >
            <button
              type="button"
              class="emr-input-affix__btn emr-input-affix__btn--leading"
              data-emr-print="hide"
              [disabled]="disabled() || readOnly() || !canDecrement()"
              [attr.aria-disabled]="readOnly() ? 'true' : null"
              [attr.aria-label]="'Decrease ' + (label() || 'value')"
              (focus)="onControlFocus()"
              (blur)="onControlBlur($event)"
              (click)="stepBy(-1)"
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M3.5 8h9" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" />
              </svg>
            </button>
            <input
              #valInput
              class="emr-input-affix__field emr-input-affix__field--centered"
              [id]="resolvedId() + '-value'"
              type="text"
              role="spinbutton"
              [attr.inputmode]="mode() === 'integer' ? 'numeric' : 'decimal'"
              [attr.aria-valuemin]="min() ?? null"
              [attr.aria-valuemax]="max() ?? null"
              [attr.aria-valuenow]="value() ?? null"
              [value]="domValue()"
              [placeholder]="placeholder()"
              [required]="valueRequired() ?? required()"
              [disabled]="disabled()"
              [readOnly]="readOnly()"
              [attr.aria-readonly]="readOnly() ? 'true' : null"
              [attr.aria-label]="(label() || 'Quantity') + ' value'"
              [attr.aria-invalid]="numericInvalid() ? 'true' : null"
              [attr.aria-describedby]="quantityDescribedBy()"
              (wheel)="onValueWheel($event)"
              (input)="emitQuantityValue($event)"
              (keydown)="onValueKeydown($event)"
              (focus)="onControlFocus()"
              (blur)="onValueBlur($event)"
            />
            <button
              type="button"
              class="emr-input-affix__btn"
              data-emr-print="hide"
              [disabled]="disabled() || readOnly() || !canIncrement()"
              [attr.aria-disabled]="readOnly() ? 'true' : null"
              [attr.aria-label]="'Increase ' + (label() || 'value')"
              (focus)="onControlFocus()"
              (blur)="onControlBlur($event)"
              (click)="stepBy(1)"
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M8 3.5v9M3.5 8h9" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" />
              </svg>
            </button>
          </div>
        } @else {
          <input
            #valInput
            class="emr-control emr-quantity__value"
            [id]="resolvedId() + '-value'"
            type="text"
            role="spinbutton"
            [attr.inputmode]="mode() === 'integer' ? 'numeric' : 'decimal'"
            [attr.aria-valuemin]="min() ?? null"
            [attr.aria-valuemax]="max() ?? null"
            [attr.aria-valuenow]="value() ?? null"
            [value]="domValue()"
            [placeholder]="placeholder()"
            [required]="valueRequired() ?? required()"
            [disabled]="disabled()"
            [readOnly]="readOnly()"
            [attr.aria-readonly]="readOnly() ? 'true' : null"
            [attr.aria-label]="(label() || 'Quantity') + ' value'"
            [attr.aria-invalid]="numericInvalid() ? 'true' : null"
            [attr.data-warning]="numericWarning() ? 'true' : null"
            [attr.aria-describedby]="quantityDescribedBy()"
            (wheel)="onValueWheel($event)"
            (input)="emitQuantityValue($event)"
            (keydown)="onValueKeydown($event)"
            (focus)="onControlFocus()"
            (blur)="onValueBlur($event)"
          />
        }

        <emr-select
          class="emr-quantity__unit-select"
          [controlId]="resolvedId() + '-unit'"
          [label]="(label() || 'Quantity') + ' ' + (unitLabel() || 'Unit')"
          [labelHidden]="true"
          [options]="selectableUnitOptions()"
          [value]="unit() ?? ''"
          [placeholder]="unitPlaceholder() || 'Unit'"
          [size]="size()"
          [required]="unitRequired() ?? required()"
          [disabled]="disabled()"
          [readOnly]="readOnly() || unitReadOnly()"
          [invalid]="unitInvalid()"
          [hasWarning]="unitWarningActive()"
          [ariaDescribedBy]="quantityDescribedBy()"
          (valueChange)="emitUnitValue($event)"
        />

        @if (showClearButton()) {
          <button
            type="button"
            class="emr-quantity__clear"
            data-emr-print="hide"
            [attr.aria-label]="clearLabel() + ' ' + (label() || 'quantity')"
            (focus)="onControlFocus()"
            (blur)="onControlBlur($event)"
            (click)="onClear()"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" />
            </svg>
          </button>
        }
      </div>
      @if (!labelHidden() && hint()) {
        <span class="emr-field__hint" [id]="resolvedId() + '-hint'">{{ hint() }}</span>
      }
      @if (!labelHidden() && combinedWarning() && !combinedError()) {
        <span class="emr-field__warning" [id]="resolvedId() + '-warning'" role="status">{{ combinedWarning() }}</span>
      }
      @if (!labelHidden() && combinedError()) {
        <span class="emr-field__error" [id]="resolvedId() + '-error'" role="alert">{{ combinedError() }}</span>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class EmrQuantityInputComponent extends EmrSignalFieldBase {
  readonly value = input<number | null>(null);
  readonly unit = input<string | null>(null);
  readonly units = input<readonly EmrOption[]>([]);
  readonly mode = input<EmrQuantityNumericMode>('decimal');
  readonly precision = input<number>();
  readonly min = input<number>();
  readonly max = input<number>();
  readonly step = input<number>();
  readonly showSteppers = input(true, { transform: booleanAttribute });
  readonly size = input<EmrQuantitySize>('md');
  readonly clearable = input(false, { transform: booleanAttribute });
  readonly clearLabel = input('Clear');
  readonly unitLabel = input('Unit');
  readonly unitPlaceholder = input('Unit');
  readonly valueRequired = input<boolean | undefined>(undefined);
  readonly unitRequired = input<boolean | undefined>(undefined);
  readonly unitReadOnly = input(false, { transform: booleanAttribute });
  readonly allowNegative = input<boolean | undefined, unknown>(undefined, {
    transform: (v) => (v === undefined || v === null ? undefined : booleanAttribute(v)),
  });
  readonly warning = input('');
  readonly valueWarning = input('');
  readonly unitWarning = input('');
  readonly valueError = input('');
  readonly unitError = input('');
  readonly ariaDescribedBy = input<string | null>(null);
  readonly clearEmitsChanges = input(true, { transform: booleanAttribute });

  readonly valueChange = output<number | null>();
  readonly unitChange = output<string | null>();
  readonly cleared = output<void>();
  readonly focused = output<void>();
  readonly blurred = output<void>();
  readonly submitted = output<void>();

  private readonly valInputRef = viewChild<ElementRef<HTMLInputElement>>('valInput');
  private readonly quantityGroupRef = viewChild<ElementRef<HTMLElement>>('quantityGroup');
  private groupFocused = false;

  protected readonly effectiveAllowNegative = computed(() => {
    const explicit = this.allowNegative();
    if (explicit !== undefined) return explicit;
    const min = this.min();
    return min === undefined || min < 0;
  });

  protected readonly effectiveStep = computed(() =>
    resolveQuantityStep({ mode: this.mode(), precision: this.precision(), step: this.step() }),
  );

  protected readonly selectableUnitOptions = computed<readonly EmrOption[]>(() => {
    const units = this.units();
    const canClearUnit = !this.unit() || (this.clearable() && !(this.unitRequired() ?? this.required()));
    if (!canClearUnit || units.some((option) => option.value === '')) return units;
    return [{ value: '', label: this.unitPlaceholder() || 'Unit' }, ...units];
  });

  protected readonly numericInvalid = computed(() => Boolean(this.error() || this.valueError()));
  protected readonly unitInvalid = computed(() => Boolean(this.error() || this.unitError()));
  protected readonly numericWarning = computed(
    () => !this.numericInvalid() && Boolean(this.warning() || this.valueWarning()),
  );
  protected readonly unitWarningActive = computed(
    () => !this.unitInvalid() && Boolean(this.warning() || this.unitWarning()),
  );
  protected readonly combinedError = computed(() =>
    [this.error(), this.valueError(), this.unitError()].filter(Boolean).join(' · '),
  );
  protected readonly combinedWarning = computed(() =>
    [this.warning(), this.valueWarning(), this.unitWarning()].filter(Boolean).join(' · '),
  );

  protected readonly quantityDescribedBy = computed(() => {
    if (this.labelHidden()) return this.ariaDescribedBy() || null;
    const id = this.resolvedId();
    const ids: string[] = [];
    if (this.hint()) ids.push(`${id}-hint`);
    if (this.combinedWarning() && !this.combinedError()) ids.push(`${id}-warning`);
    if (this.combinedError()) ids.push(`${id}-error`);
    return ids.length ? ids.join(' ') : null;
  });

  protected readonly domValue = computed(() => {
    const v = this.value();
    return v === null || v === undefined || Number.isNaN(v) ? '' : String(v);
  });

  protected readonly canDecrement = computed(() => {
    const min = this.min();
    const cur = this.value();
    if (min === undefined || cur === null || cur === undefined) return true;
    return cur - this.effectiveStep() >= min - 1e-9;
  });

  protected readonly canIncrement = computed(() => {
    const max = this.max();
    const cur = this.value();
    if (max === undefined || cur === null || cur === undefined) return true;
    return cur + this.effectiveStep() <= max + 1e-9;
  });

  protected readonly showClearButton = computed(
    () =>
      this.clearable() &&
      !this.disabled() &&
      !this.readOnly() &&
      (this.value() !== null || (this.unit() !== null && !this.unitReadOnly())),
  );

  protected stepBy(direction: -1 | 1): void {
    if (this.readOnly() || this.disabled()) return;
    const next = stepNumberValue(this.value(), direction, {
      mode: this.mode(),
      precision: this.precision(),
      step: this.step(),
      min: this.min(),
      max: this.max(),
    });
    const el = this.valInputRef()?.nativeElement;
    if (el) {
      this.scheduleDomSync(el, () => this.domValue(), () => this.value());
    }
    this.valueChange.emit(next);
  }

  protected onValueKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !this.disabled()) {
      this.submitted.emit();
    } else if (event.key === 'ArrowUp' && !this.readOnly() && !this.disabled()) {
      event.preventDefault();
      this.stepBy(1);
    } else if (event.key === 'ArrowDown' && !this.readOnly() && !this.disabled()) {
      event.preventDefault();
      this.stepBy(-1);
    }
  }

  protected onValueWheel(event: WheelEvent): void {
    (event.currentTarget as HTMLInputElement).blur();
  }

  protected onControlFocus(): void {
    if (!this.groupFocused) {
      this.groupFocused = true;
      this.focused.emit();
    }
  }

  protected onControlBlur(event: FocusEvent): void {
    const related = event.relatedTarget as Node | null;
    const group = this.quantityGroupRef()?.nativeElement;
    if (related && group?.contains(related)) return;
    if (this.groupFocused) {
      this.groupFocused = false;
      this.blurred.emit();
    }
  }

  protected emitQuantityValue(event: Event): void {
    const target = event.target as HTMLInputElement;
    if (this.readOnly() || this.disabled()) {
      this.syncElementNow(target, this.domValue());
      return;
    }
    const allowNegative = this.effectiveAllowNegative();
    const sanitized = sanitizeQuantityText(target.value, this.mode(), { allowNegative });
    if (target.value !== sanitized) {
      target.value = sanitized;
    }
    const parsed = parseQuantityDraft(sanitized, this.mode(), { allowNegative });
    if (parsed === 'incomplete') return;
    this.scheduleDomSync(target, () => this.domValue(), () => this.value());
    this.valueChange.emit(parsed);
  }

  protected onValueBlur(event: FocusEvent): void {
    this.syncElementNow(event.target as HTMLInputElement, this.domValue());
    this.onControlBlur(event);
  }

  protected emitUnitValue(value: EmrSelectValue): void {
    if (this.readOnly() || this.unitReadOnly() || this.disabled()) return;
    if (value !== null && typeof value !== 'string') return;
    this.unitChange.emit(emptyToNull(value ?? ''));
  }

  protected onClear(): void {
    if (this.readOnly() || this.disabled()) return;
    if (this.clearEmitsChanges()) {
      this.valueChange.emit(null);
      if (!this.unitReadOnly() && this.unit() !== null) {
        this.unitChange.emit(null);
      }
    }
    this.cleared.emit();
  }
}

@Component({
  selector: 'emr-paired-input',
  standalone: true,
  imports: [EmrSelectComponent],
  template: `
    <div class="emr-field">
      <label
        class="emr-field__label"
        [class.emr-sr-only]="labelHidden()"
        [for]="resolvedId() + '-first'"
      >
        {{ label() }}
        @if (required()) {
          <span class="emr-field__required" aria-hidden="true">*</span>
        }
      </label>
      <div
        class="emr-paired-control"
        [class.emr-paired-control--select]="effectiveFirstMode() === 'select' || effectiveSecondMode() === 'select'"
      >
        <span class="emr-paired-control__prefix" aria-hidden="true">{{ firstLabel() }}</span>
        @if (effectiveFirstMode() === 'select') {
          <emr-select
            [controlId]="resolvedId() + '-first'"
            [label]="(label() ? label() + ', ' : '') + firstLabel()"
            [labelHidden]="true"
            [options]="effectiveFirstOptions()"
            [value]="firstValue()"
            [placeholder]="firstPlaceholder() || placeholder() || 'Select…'"
            [required]="firstRequired() ?? required()"
            [invalid]="firstInvalid()"
            [disabled]="disabled()"
            [readOnly]="readOnly()"
            [ariaDescribedBy]="sideDescribedBy('first')"
            (valueChange)="firstValueChange.emit(typeof $event === 'string' ? $event : null)"
            (blurred)="blurred.emit()"
          />
        } @else {
          <input
            class="emr-control"
            [id]="resolvedId() + '-first'"
            [attr.inputmode]="effectiveFirstMode() === 'integer' ? 'numeric' : effectiveFirstMode() === 'decimal' ? 'decimal' : null"
            [value]="firstValue() ?? ''"
            [placeholder]="firstPlaceholder() || placeholder()"
            [required]="firstRequired() ?? required()"
            [disabled]="disabled()"
            [readOnly]="readOnly()"
            [attr.aria-label]="(label() ? label() + ', ' : '') + firstLabel()"
            [attr.aria-invalid]="firstInvalid() || null"
            [attr.aria-describedby]="sideDescribedBy('first')"
            (input)="onFirstInput($event)"
            (blur)="onFirstBlur($event)"
          />
        }
        <span class="emr-field-row__separator" aria-hidden="true">{{ separator() }}</span>
        <span class="emr-paired-control__prefix" aria-hidden="true">{{ secondLabel() }}</span>
        @if (effectiveSecondMode() === 'select') {
          <emr-select
            [controlId]="resolvedId() + '-second'"
            [label]="(label() ? label() + ', ' : '') + secondLabel()"
            [labelHidden]="true"
            [options]="effectiveSecondOptions()"
            [value]="secondValue()"
            [placeholder]="secondPlaceholder() || placeholder() || 'Select…'"
            [required]="secondRequired() ?? required()"
            [invalid]="secondInvalid()"
            [disabled]="disabled()"
            [readOnly]="readOnly()"
            [ariaDescribedBy]="sideDescribedBy('second')"
            (valueChange)="secondValueChange.emit(typeof $event === 'string' ? $event : null)"
            (blurred)="blurred.emit()"
          />
        } @else {
          <input
            class="emr-control"
            [id]="resolvedId() + '-second'"
            [attr.inputmode]="effectiveSecondMode() === 'integer' ? 'numeric' : effectiveSecondMode() === 'decimal' ? 'decimal' : null"
            [value]="secondValue() ?? ''"
            [placeholder]="secondPlaceholder() || placeholder()"
            [required]="secondRequired() ?? required()"
            [disabled]="disabled()"
            [readOnly]="readOnly()"
            [attr.aria-label]="(label() ? label() + ', ' : '') + secondLabel()"
            [attr.aria-invalid]="secondInvalid() || null"
            [attr.aria-describedby]="sideDescribedBy('second')"
            (input)="onSecondInput($event)"
            (blur)="onSecondBlur($event)"
          />
        }
      </div>
      @if (!labelHidden() && hint()) {
        <span class="emr-field__hint" [id]="resolvedId() + '-hint'">{{ hint() }}</span>
      }
      @if (!labelHidden() && error()) {
        <span class="emr-field__error" role="alert" [id]="resolvedId() + '-error'">{{ error() }}</span>
      }
      @if (!labelHidden() && firstError()) {
        <span class="emr-field__error" role="alert" [id]="resolvedId() + '-first-error'">{{ firstError() }}</span>
      }
      @if (!labelHidden() && secondError()) {
        <span class="emr-field__error" role="alert" [id]="resolvedId() + '-second-error'">{{ secondError() }}</span>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class EmrPairedInputComponent extends EmrSignalFieldBase {
  readonly firstLabel = input('First');
  readonly secondLabel = input('Second');
  readonly firstValue = input<string | null>(null);
  readonly secondValue = input<string | null>(null);
  readonly firstPlaceholder = input('');
  readonly secondPlaceholder = input('');
  readonly inputType = input<'text' | 'integer' | 'decimal' | 'select'>('text');
  readonly firstInputType = input<'text' | 'integer' | 'decimal' | 'select'>();
  readonly secondInputType = input<'text' | 'integer' | 'decimal' | 'select'>();
  /** Shared select options. A side's own list wins, even when empty; leave it unset to inherit. */
  readonly options = input<readonly EmrOption[]>([]);
  readonly firstOptions = input<readonly EmrOption[]>();
  readonly secondOptions = input<readonly EmrOption[]>();
  readonly min = input<number>();
  readonly max = input<number>();
  readonly firstMin = input<number>();
  readonly firstMax = input<number>();
  readonly secondMin = input<number>();
  readonly secondMax = input<number>();
  readonly firstRequired = input<boolean>();
  readonly secondRequired = input<boolean>();
  readonly firstError = input<string>();
  readonly secondError = input<string>();
  readonly separator = input('/');
  readonly firstValueChange = output<string | null>();
  readonly secondValueChange = output<string | null>();
  readonly blurred = output<void>();

  protected readonly effectiveFirstMode = computed(() => this.firstInputType() ?? this.inputType());
  protected readonly effectiveSecondMode = computed(() => this.secondInputType() ?? this.inputType());
  protected readonly effectiveFirstOptions = computed(() => resolvePairedSideOptions(this.firstOptions(), this.options()));
  protected readonly effectiveSecondOptions = computed(() => resolvePairedSideOptions(this.secondOptions(), this.options()));
  /** A rejected draft (text the policy would not emit) marks its side invalid until blur. */
  private readonly firstRejected = signal(false);
  private readonly secondRejected = signal(false);
  protected readonly firstInvalid = computed(() => !!(this.firstError() || this.error()) || this.firstRejected());
  protected readonly secondInvalid = computed(() => !!(this.secondError() || this.error()) || this.secondRejected());

  protected sideDescribedBy(key: 'first' | 'second'): string | null {
    const id = this.resolvedId();
    const sideError = key === 'first' ? this.firstError() : this.secondError();
    const ids = [this.hint() ? `${id}-hint` : '', this.error() ? `${id}-error` : '', sideError ? `${id}-${key}-error` : ''].filter(Boolean);
    return ids.length ? ids.join(' ') : null;
  }

  private onSideInput(key: 'first' | 'second', event: Event): void {
    const first = key === 'first';
    const target = event.target as HTMLInputElement;
    const accepted = first ? this.firstValue() : this.secondValue();
    const type = first ? this.effectiveFirstMode() : this.effectiveSecondMode();
    const edit = resolvePairedSideEdit({
      locked: this.readOnly() || this.disabled(),
      accepted,
      proposed: target.value,
      type,
      min: (first ? this.firstMin() : this.secondMin()) ?? this.min(),
      max: (first ? this.firstMax() : this.secondMax()) ?? this.max(),
    });
    if (edit.kind === 'locked') {
      this.syncElementNow(target, edit.restore);
      return;
    }
    (first ? this.firstRejected : this.secondRejected).set(edit.kind === 'draft');
    if (edit.kind === 'draft') return;
    // The typed text stays while it is numerically the accepted value (`6.0` for `6`); anything else snaps to the host.
    this.scheduleDomSync(target, () => (first ? this.firstValue() : this.secondValue()) ?? '', () => {
      const current = first ? this.firstValue() : this.secondValue();
      return type === 'text' || current === null || current === '' ? null : Number(current);
    });
    (first ? this.firstValueChange : this.secondValueChange).emit(edit.next);
  }

  private onSideBlur(key: 'first' | 'second', event: Event): void {
    (key === 'first' ? this.firstRejected : this.secondRejected).set(false);
    this.syncElementNow(event.target as HTMLInputElement, (key === 'first' ? this.firstValue() : this.secondValue()) ?? '');
    this.blurred.emit();
  }

  protected onFirstInput(event: Event): void {
    this.onSideInput('first', event);
  }

  protected onSecondInput(event: Event): void {
    this.onSideInput('second', event);
  }

  protected onFirstBlur(event: Event): void {
    this.onSideBlur('first', event);
  }

  protected onSecondBlur(event: Event): void {
    this.onSideBlur('second', event);
  }
}
