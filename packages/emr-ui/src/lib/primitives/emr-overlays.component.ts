import { CdkTrapFocus } from '@angular/cdk/a11y';
import {
  AfterViewChecked,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  booleanAttribute,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  EMR_TOOLTIP_FOCUSABLE_SELECTOR,
  EMR_TOOLTIP_TOUCH_LONG_PRESS_MS,
  computeEmrTooltipPlacement,
  createInitialEmrTooltipState,
  isEmrTooltipOpen,
  mergeEmrAriaDescribedBy,
  normalizeEmrTooltipContent,
  reduceEmrTooltipState,
  removeEmrAriaDescribedBy,
  type EmrTooltipEvent,
  type EmrTooltipPlacement,
} from './emr-overlays.logic';

let nextOverlayId = 0;

@Component({
  selector: 'emr-dialog',
  standalone: true,
  imports: [CdkTrapFocus],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `
    @if (open()) {
      <div
        class="emr-dialog-backdrop"
        (click)="onBackdropClick($event)"
        (keydown.escape)="onEscape($event)"
      >
        <section
          class="emr-dialog"
          [class.emr-dialog--sm]="size() === 'sm'"
          [class.emr-dialog--lg]="size() === 'lg'"
          [class.emr-dialog--fullscreen]="size() === 'fullscreen'"
          cdkTrapFocus
          [cdkTrapFocusAutoCapture]="true"
          aria-modal="true"
          [attr.role]="role()"
          [attr.aria-labelledby]="resolvedHeadingId()"
          [attr.aria-describedby]="description() ? resolvedDescriptionId() : null"
          tabindex="-1"
        >
          <header class="emr-dialog__header">
            <div>
              <h2 class="emr-dialog__title" [id]="resolvedHeadingId()">{{ title() }}</h2>
              @if (description()) {
                <p class="emr-field__hint" [id]="resolvedDescriptionId()">{{ description() }}</p>
              }
            </div>
            @if (dismissible()) {
              <button
                type="button"
                class="emr-button emr-button--small emr-button--ghost"
                aria-label="Close dialog"
                (click)="closeRequested.emit()"
              >
                ✕
              </button>
            }
          </header>
          <div class="emr-dialog__body">
            <ng-content />
          </div>
          <footer class="emr-dialog__footer">
            <ng-content select="[dialogFooter]" />
          </footer>
        </section>
      </div>
    }
  `,
})
export class EmrDialogComponent {
  readonly open = input(false, { transform: booleanAttribute });
  readonly title = input.required<string>();
  readonly description = input('');
  readonly size = input<'sm' | 'md' | 'lg' | 'fullscreen'>('md');
  readonly role = input<'dialog' | 'alertdialog'>('dialog');
  readonly dismissible = input(true, { transform: booleanAttribute });
  readonly headingId = input<string>();

  readonly closeRequested = output<void>();

  private readonly fallbackId = `emr-dialog-${++nextOverlayId}`;
  readonly resolvedHeadingId = computed(() => this.headingId() || `${this.fallbackId}-title`);
  protected readonly resolvedDescriptionId = computed(() => `${this.fallbackId}-desc`);

  protected onBackdropClick(event: MouseEvent): void {
    if (!this.dismissible()) return;
    if (event.target === event.currentTarget) {
      this.closeRequested.emit();
    }
  }

  protected onEscape(event: Event): void {
    if (!this.dismissible()) return;
    event.preventDefault();
    event.stopPropagation();
    this.closeRequested.emit();
  }
}

@Component({
  selector: 'emr-popover',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `
    <div
      class="emr-popover-anchor"
      [attr.id]="resolvedId()"
      (keydown.escape)="onEscape($event)"
    >
      <ng-content select="[popoverTrigger]" />
      @if (open()) {
        <div
          class="emr-popover__panel"
          [class.emr-popover__panel--end]="align() === 'end'"
          [id]="resolvedId() + '-panel'"
          role="dialog"
          [attr.aria-label]="label()"
        >
          <ng-content />
        </div>
      }
    </div>
  `,
})
export class EmrPopoverComponent {
  readonly controlId = input<string>();
  readonly open = input(false, { transform: booleanAttribute });
  readonly label = input('Options');
  readonly align = input<'start' | 'end'>('start');

  readonly openChange = output<boolean>();

  private readonly fallbackId = `emr-popover-${++nextOverlayId}`;
  readonly resolvedId = computed(() => this.controlId() || this.fallbackId);

  protected onEscape(event: Event): void {
    if (!this.open()) return;
    event.preventDefault();
    event.stopPropagation();
    this.openChange.emit(false);
  }
}

@Component({
  selector: 'emr-tooltip',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: {
    '(document:keydown.escape)': 'onEscape($event)',
    '(document:pointerdown)': 'onDocumentPointerDown($event)',
  },
  template: `
    <span
      #tooltipWrap
      class="emr-tooltip-wrap"
      (mouseenter)="onPointerEnter()"
      (mouseleave)="onPointerLeave()"
      (focusin)="onFocusIn($event)"
      (focusout)="onFocusOut($event)"
      (touchstart)="onTouchStart()"
      (touchend)="cancelTouchTimer()"
      (touchcancel)="cancelTouchTimer()"
      (touchmove)="cancelTouchTimer()"
      (keydown.escape)="onEscape($event)"
    >
      <ng-content />
      @if (hasContent()) {
        <span
          #tooltipBubble
          class="emr-tooltip__bubble"
          [class.emr-tooltip__bubble--below]="placement() === 'bottom'"
          [attr.data-placement]="placement()"
          [style.--emr-tooltip-offset-x.px]="offsetX()"
          [hidden]="!isOpen()"
          role="tooltip"
          [id]="resolvedId()"
        >
          {{ normalizedContent() }}
        </span>
      }
    </span>
  `,
})
export class EmrTooltipComponent implements AfterViewChecked {
  private readonly destroyRef = inject(DestroyRef);

  readonly content = input.required<string>();
  readonly controlId = input<string>();
  readonly disabled = input(false, { transform: booleanAttribute });

  private readonly fallbackId = `emr-tooltip-${++nextOverlayId}`;
  readonly resolvedId = computed(() => this.controlId() || this.fallbackId);
  protected readonly normalizedContent = computed(() => normalizeEmrTooltipContent(this.content()));
  protected readonly hasContent = computed(() => !this.disabled() && this.normalizedContent().length > 0);
  private readonly wrapRef = viewChild<ElementRef<HTMLElement>>('tooltipWrap');
  private readonly bubbleRef = viewChild<ElementRef<HTMLElement>>('tooltipBubble');
  private readonly tooltipState = signal(createInitialEmrTooltipState());
  protected readonly placement = signal<EmrTooltipPlacement>('top');
  protected readonly offsetX = signal(0);
  protected readonly isOpen = computed(() =>
    isEmrTooltipOpen(this.tooltipState(), this.content(), this.disabled()),
  );

  private wiredTarget: HTMLElement | null = null;
  private wiredId: string | null = null;
  private touchTimer: ReturnType<typeof setTimeout> | null = null;
  private placementRafId: number | null = null;
  private destroyed = false;

  constructor() {
    effect(() => {
      const disabled = this.disabled();
      // Read reactive dependencies so ARIA stays synced when content, controlId, or disabled changes.
      this.resolvedId();
      this.hasContent();
      if (disabled) {
        const current = untracked(() => this.tooltipState());
        if (current.hovered || current.focused || current.touchOpen || current.dismissed) {
          this.tooltipState.set(reduceEmrTooltipState(current, { type: 'disabled' }));
        }
      }
      this.syncTriggerAccessibility();
    });

    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.cancelTouchTimer();
      this.cancelPlacementRaf();
      this.clearWiredTrigger();
    });
  }

  ngAfterViewChecked(): void {
    this.syncTriggerAccessibility();
  }

  protected onPointerEnter(): void {
    if (this.disabled()) return;
    this.dispatch({ type: 'pointerEnter' });
    this.updatePlacement();
  }

  protected onPointerLeave(): void {
    this.dispatch({ type: 'pointerLeave' });
  }

  protected onFocusIn(event: FocusEvent): void {
    if (this.disabled()) return;
    const focused = this.resolveEventTargetElement(event);
    this.syncTriggerAccessibility(focused);
    this.dispatch({ type: 'focusIn' });
    this.updatePlacement();
  }

  protected onFocusOut(event: FocusEvent): void {
    const wrap = this.wrapRef()?.nativeElement;
    const nextFocus = event.relatedTarget;
    if (wrap && nextFocus && typeof wrap.contains === 'function' && nextFocus instanceof Node && wrap.contains(nextFocus)) {
      return;
    }
    this.dispatch({ type: 'focusOut' });
  }

  protected onTouchStart(): void {
    if (this.disabled()) return;
    this.cancelTouchTimer();
    this.touchTimer = setTimeout(() => {
      this.touchTimer = null;
      this.dispatch({ type: 'touchToggle' });
      this.updatePlacement();
    }, EMR_TOOLTIP_TOUCH_LONG_PRESS_MS);
  }

  protected cancelTouchTimer(): void {
    if (this.touchTimer !== null) {
      clearTimeout(this.touchTimer);
      this.touchTimer = null;
    }
  }

  protected onEscape(event: Event): void {
    if (!this.isOpen()) return;
    event.stopPropagation();
    this.dispatch({ type: 'escape' });
  }

  protected onDocumentPointerDown(event: Event): void {
    if (!this.tooltipState().touchOpen) return;
    const wrap = this.wrapRef()?.nativeElement;
    const target = event.target;
    if (wrap && target instanceof Node && wrap.contains(target)) return;
    this.dispatch({ type: 'outsidePress' });
  }

  private dispatch(event: EmrTooltipEvent): void {
    this.tooltipState.update((current) => reduceEmrTooltipState(current, event));
  }

  private resolveEventTargetElement(event: Event): HTMLElement | null {
    const wrap = this.wrapRef()?.nativeElement;
    const bubble = this.bubbleRef()?.nativeElement ?? null;
    const candidate = event.target;
    if (
      !wrap ||
      !(candidate instanceof HTMLElement) ||
      candidate === wrap ||
      (bubble && bubble.contains(candidate)) ||
      !wrap.contains(candidate)
    ) {
      return null;
    }
    return candidate;
  }

  private findFocusableTarget(
    wrap: HTMLElement,
    bubble: HTMLElement | null,
    preferred?: HTMLElement | null,
  ): HTMLElement | null {
    if (preferred && preferred !== wrap && wrap.contains(preferred) && (!bubble || !bubble.contains(preferred))) {
      return preferred;
    }
    if (typeof wrap.querySelectorAll !== 'function') return null;
    const candidates = Array.from(wrap.querySelectorAll<HTMLElement>(EMR_TOOLTIP_FOCUSABLE_SELECTOR));
    for (const candidate of candidates) {
      if (!bubble || !bubble.contains(candidate)) {
        return candidate;
      }
    }
    return null;
  }

  private syncTriggerAccessibility(preferred?: HTMLElement | null): void {
    const wrap = this.wrapRef()?.nativeElement;
    if (!wrap || typeof wrap.querySelectorAll !== 'function') return;
    const bubble = this.bubbleRef()?.nativeElement ?? null;
    const id = this.resolvedId();

    if (!this.hasContent()) {
      this.clearWiredTrigger();
      return;
    }

    const nextTarget = this.findFocusableTarget(wrap, bubble, preferred ?? this.wiredTarget);
    if (!nextTarget) {
      this.clearWiredTrigger();
      return;
    }

    if (this.wiredTarget && (this.wiredTarget !== nextTarget || this.wiredId !== id)) {
      this.clearWiredTrigger();
    }

    const merged = mergeEmrAriaDescribedBy(nextTarget.getAttribute('aria-describedby'), id);
    if (merged && nextTarget.getAttribute('aria-describedby') !== merged) {
      nextTarget.setAttribute('aria-describedby', merged);
    }
    this.wiredTarget = nextTarget;
    this.wiredId = id;
  }

  private clearWiredTrigger(): void {
    if (this.wiredTarget && this.wiredId) {
      const next = removeEmrAriaDescribedBy(
        this.wiredTarget.getAttribute('aria-describedby'),
        this.wiredId,
      );
      if (next) this.wiredTarget.setAttribute('aria-describedby', next);
      else this.wiredTarget.removeAttribute('aria-describedby');
    }
    this.wiredTarget = null;
    this.wiredId = null;
  }

  private cancelPlacementRaf(): void {
    if (this.placementRafId !== null) {
      const view = this.wrapRef()?.nativeElement?.ownerDocument?.defaultView;
      view?.cancelAnimationFrame?.(this.placementRafId);
      this.placementRafId = null;
    }
  }

  private updatePlacement(): void {
    const wrap = this.wrapRef()?.nativeElement;
    if (!wrap || typeof wrap.getBoundingClientRect !== 'function') return;
    const measure = () => {
      if (this.destroyed) return;
      const target = this.wiredTarget ?? wrap;
      const triggerRect = target.getBoundingClientRect();
      const view = wrap.ownerDocument?.defaultView;
      const bubble = this.bubbleRef()?.nativeElement;
      const bubbleRect = bubble && !bubble.hidden ? bubble.getBoundingClientRect() : null;
      const result = computeEmrTooltipPlacement({
        triggerRect,
        viewportWidth: view?.innerWidth ?? 1280,
        viewportHeight: view?.innerHeight ?? 800,
        bubbleWidth: bubbleRect && bubbleRect.width > 0 ? bubbleRect.width : undefined,
        bubbleHeight: bubbleRect && bubbleRect.height > 0 ? bubbleRect.height : undefined,
      });
      this.placement.set(result.placement);
      this.offsetX.set(result.offsetX);
    };
    measure();
    this.cancelPlacementRaf();
    const view = wrap.ownerDocument?.defaultView;
    if (view?.requestAnimationFrame) {
      this.placementRafId = view.requestAnimationFrame(() => {
        this.placementRafId = null;
        if (!this.destroyed && this.isOpen()) measure();
      });
    }
  }
}
