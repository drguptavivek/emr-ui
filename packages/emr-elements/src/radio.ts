import { css, html, nothing } from 'lit';
import { property } from 'lit/decorators.js';
import { defineEmrElement, EmrLitElement } from './foundations.js';

/** One controlled radio option. Selection and coordination belong to the caller. */
export class EmrRadioElement extends EmrLitElement {
  static override styles = [
    css`
      :host {
        display: inline-block;
        max-width: 100%;
        color: var(--emr-text);
        font: var(--emr-weight-regular) var(--emr-text-md)/1.4 var(--emr-font-family);
      }
      label {
        box-sizing: border-box;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        min-width: 44px;
        min-height: 44px;
        padding: 4px 2px;
        border-radius: var(--emr-radius);
        user-select: none;
        cursor: pointer;
      }
      label:focus-within { outline: 2px solid var(--emr-focus); outline-offset: -2px; }
      input {
        position: absolute;
        width: 1px;
        height: 1px;
        opacity: 0;
        margin: 0;
      }
      .circle {
        box-sizing: border-box;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: 0 0 20px;
        width: 20px;
        height: 20px;
        border: 1.5px solid var(--emr-border);
        border-radius: 50%;
        background: var(--emr-surface);
      }
      .dot { width: 10px; height: 10px; border-radius: 50%; background: var(--emr-primary); }
      :host([checked]) .circle { border-color: var(--emr-primary); }
      :host([disabled]) { opacity: .55; }
      :host([disabled]) label { cursor: not-allowed; }
      :host([readonly]) label { cursor: default; }
      .label { min-width: 0; overflow-wrap: anywhere; font-size: var(--emr-text-md); font-weight: var(--emr-weight-regular); }
    `,
  ];

  @property({ type: String }) controlId = '';
  @property({ type: String }) name = '';
  @property({ type: String }) value = '';
  @property({ type: String }) label = '';
  @property({ type: String }) override ariaLabel = '';
  @property({ type: Boolean, reflect: true }) checked = false;
  @property({ type: Boolean }) required = false;
  @property({ type: Boolean, reflect: true }) disabled = false;
  @property({ type: Boolean, reflect: true }) readOnly = false;

  private rejectReadonlyClick(event: Event): void {
    if (this.readOnly) event.preventDefault();
  }

  private onChange(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    if (!input.checked || this.disabled || this.readOnly) return;
    this.dispatchEvent(new CustomEvent<boolean>('checkedChange', { detail: true, bubbles: true, composed: true }));
    this.emitValueChange(this.value);
    input.checked = this.checked;
  }

  override render() {
    const id = this.controlId || undefined;
    return html`<label for=${id ?? nothing}>
      <input
        id=${id ?? nothing}
        type="radio"
        name=${this.name || nothing}
        .value=${this.value}
        .checked=${this.checked}
        ?required=${this.required}
        ?disabled=${this.disabled}
        aria-readonly=${this.readOnly ? 'true' : nothing}
        aria-label=${this.ariaLabel || nothing}
        @click=${this.rejectReadonlyClick}
        @change=${this.onChange}
      />
      <span class="circle" aria-hidden="true">${this.checked ? html`<span class="dot"></span>` : nothing}</span>
      <span class="label">${this.label}</span>
    </label>`;
  }
}

export function registerRadioElement(): void {
  defineEmrElement('emr-radio', EmrRadioElement);
}
