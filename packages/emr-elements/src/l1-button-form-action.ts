import type { ReactiveController, ReactiveControllerHost } from 'lit';

interface FormActionOptions {
  type: 'button' | 'submit' | 'reset';
  disabled: boolean;
}

const FORM_ACTION_SLOT = 'emr-internal-form-action';

/** Places a native submit/reset control in the host's light DOM so the browser owns form activation. */
export class EmrButtonFormAction implements ReactiveController {
  private proxy?: HTMLButtonElement;
  private formObserver?: MutationObserver;

  constructor(
    private readonly host: HTMLElement & ReactiveControllerHost,
    private readonly options: () => FormActionOptions,
    private readonly onActivate: () => void,
  ) {
    host.addController(this);
  }

  hostConnected(): void {
    this.formObserver = new MutationObserver(() => this.syncFormOwner());
    this.formObserver.observe(this.host, { attributeFilter: ['form'] });
    this.sync();
  }

  hostDisconnected(): void {
    this.formObserver?.disconnect();
    this.formObserver = undefined;
    this.removeProxy();
  }

  hostUpdate(): void {
    this.sync();
  }

  activate(event: MouseEvent): void {
    if (event.defaultPrevented || this.options().disabled) return;
    this.sync();
    if (this.proxy) this.proxy.click();
    else this.onActivate();
  }

  private activateProxy = (event: MouseEvent): void => {
    event.stopPropagation();
    const options = this.options();
    if (options.disabled || options.type !== this.proxy?.type) {
      event.preventDefault();
      return;
    }
    this.onActivate();
  };

  private sync(): void {
    const { type, disabled } = this.options();
    if (!this.host.isConnected || type === 'button') {
      this.removeProxy();
      return;
    }
    if (!this.proxy) {
      const button = this.host.ownerDocument.createElement('button');
      button.type = type;
      button.hidden = true;
      button.tabIndex = -1;
      button.slot = FORM_ACTION_SLOT;
      button.setAttribute('aria-hidden', 'true');
      button.addEventListener('click', this.activateProxy);
      this.proxy = button;
    }
    this.proxy.type = type;
    this.proxy.disabled = disabled;
    this.syncFormOwner();
    if (this.proxy.parentNode !== this.host) this.host.append(this.proxy);
  }

  private syncFormOwner(): void {
    const form = this.host.getAttribute('form');
    if (!this.proxy) return;
    if (form === null) this.proxy.removeAttribute('form');
    else this.proxy.setAttribute('form', form);
  }

  private removeProxy(): void {
    this.proxy?.removeEventListener('click', this.activateProxy);
    this.proxy?.remove();
    this.proxy = undefined;
  }
}
