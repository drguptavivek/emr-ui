import { ChangeDetectionStrategy, Component, booleanAttribute, input, output } from '@angular/core';

/** One controlled radio option. Selection belongs to the caller or a higher-level group. */
@Component({
  selector: 'emr-radio',
  standalone: true,
  template: `
    <label
      class="emr-radio emr-radio--inline"
      [attr.data-checked]="checked() ? 'true' : null"
      [attr.data-readonly]="readOnly() ? 'true' : null"
      [attr.data-disabled]="disabled() ? 'true' : null"
    >
      <input
        class="emr-radio__native"
        type="radio"
        [id]="controlId() || null"
        [name]="name() || null"
        [value]="value()"
        [checked]="checked()"
        [required]="required()"
        [disabled]="disabled()"
        [attr.aria-readonly]="readOnly() || null"
        [attr.aria-label]="ariaLabel() || null"
        (click)="onClick($event)"
        (change)="onChange($event)"
      />
      <span class="emr-radio__circle" aria-hidden="true">
        @if (checked()) { <span class="emr-radio__dot"></span> }
      </span>
      <span class="option-label">{{ label() }}</span>
    </label>
  `,
  styles: [`
    .emr-radio.emr-radio--inline {
      border-radius: var(--emr-radius);
      user-select: none;
    }
    .emr-radio.emr-radio--inline:focus-within {
      outline: 2px solid var(--emr-focus);
      outline-offset: -2px;
    }
    .option-label {
      min-width: 0;
      overflow-wrap: anywhere;
      font: var(--emr-weight-regular) var(--emr-text-md)/1.4 var(--emr-font-family);
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmrRadioComponent {
  readonly controlId = input('');
  readonly name = input('');
  readonly value = input.required<string>();
  readonly label = input.required<string>();
  readonly ariaLabel = input('');
  readonly checked = input(false, { transform: booleanAttribute });
  readonly required = input(false, { transform: booleanAttribute });
  readonly readOnly = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });

  readonly checkedChange = output<boolean>();
  readonly valueChange = output<string>();

  onClick(event: MouseEvent): void {
    if (this.readOnly()) event.preventDefault();
  }

  onChange(event: Event): void {
    if (this.readOnly() || this.disabled()) {
      return;
    }
    const input = event.target as HTMLInputElement | null;
    if (!input?.checked) return;
    this.checkedChange.emit(true);
    this.valueChange.emit(this.value());
    input.checked = this.checked();
  }
}
