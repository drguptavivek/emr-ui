import {
  AfterViewChecked,
  afterEveryRender,
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  contentChildren,
  ElementRef,
  TemplateRef,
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
  viewChildren,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { EmrAccordionPanelDirective } from './emr-accordion-panel.directive';
import { Clipboard } from '@angular/cdk/clipboard';
import type {
  EmrAccordionItem,
  EmrBadge,
  EmrBreadcrumbItem,
  EmrClipboardWriter,
  EmrColorSwatch,
  EmrCopyFailure,
  EmrMenuCheckedChange,
  EmrMenuEntry,
  EmrMenuGroup,
  EmrMenuItem,
  EmrMenuRadioGroup,
  EmrMenuRow,
  EmrMenuSubmenu,
  EmrSubmenuPlacement,
} from '@drguptavivek/emr-controller';
import {
  formatEmrBadgeCount,
  normalizeEmrBadgeShape,
  normalizeEmrBadgeSize,
  normalizeEmrBadgeTone,
  normalizeEmrBadgeVariant,
} from './emr-feedback.logic';
import {
  DEFAULT_CLINICAL_COLOR_SWATCHES,
  canClearEmrColorPicker,
  canCopyEmrValue,
  canOpenEmrMenu,
  getEmrMenuPlacement,
  canOpenEmrSplitMenu,
  canSelectEmrBreadcrumb,
  canToggleAccordionItem,
  canTriggerEmrSplitPrimary,
  collapseBreadcrumbs,
  EMR_MENU_SUBMENU_HOVER_DELAY_MS,
  emrMenuLevelHasIndicator,
  findEmrMenuSubmenu,
  findEmrMenuTypeaheadId,
  getEmrMenuEntryKind,
  getEmrMenuHorizontalIntent,
  getEmrMenuRows,
  getEmrSubmenuPlacement,
  moveEmrMenuFocusId,
  resolveEmrMenuActivation,
  formatCopyButtonLabel,
  getContrastCheckTone,
  moveAccordionFocusIndex,
  moveColorSwatchFocusIndex,
  normalizeHexColor,
  resolveAccordionExpandedIds,
  resolveColorSwatchTabStopIndex,
  resolveCopyFeedbackDurationMs,
  resolveWave2NavIconPaths,
  runEmrClipboardCopy,
  toggleAccordionId,
} from './emr-wave2.logic';

let nextWave2NavId = 0;

function computeEmrMenuViewportPlacement(anchor: HTMLElement, panel: HTMLElement, align: 'start' | 'end') {
  const view = anchor.ownerDocument.defaultView;
  return getEmrMenuPlacement({
    anchor: anchor.getBoundingClientRect(),
    viewportWidth: view?.innerWidth ?? 1280,
    viewportHeight: view?.innerHeight ?? 800,
    panelWidth: panel.scrollWidth,
    panelHeight: panel.scrollHeight,
    align,
    rtl: view?.getComputedStyle(anchor).direction === 'rtl',
  });
}

// ─────────────────────────────────────────────────────────────
// Structured menu levels shared by EmrMenu and EmrSplitButton
// (groups, checkbox/radio rows, one submenu level). Mirrors the Lit `LitMenuStructure`.
// ─────────────────────────────────────────────────────────────

const EMR_MENU_BACK_ROW_ID = 'emr-menu-back';

interface MenuLevelStructureOptions {
  readonly items: () => readonly EmrMenuEntry[];
  /** Controlled submenu id; `undefined` keeps it uncontrolled. */
  readonly controlled: () => string | null | undefined;
  /** Root panel open and openable (the displayed state, not the request). */
  readonly rootOpen: () => boolean;
  readonly gate: () => { readonly disabled?: boolean; readonly readOnly?: boolean; readonly loading?: boolean };
  /** The component's existing action path: request close, then emit itemSelected. */
  readonly onSelect: (item: EmrMenuItem) => void;
  readonly emitChecked: (change: EmrMenuCheckedChange) => void;
  readonly emitSubmenu: (id: string | null) => void;
  readonly host: () => HTMLElement;
  readonly rootPanel: () => HTMLElement | undefined;
  readonly subPanel: () => HTMLElement | undefined;
  readonly levels: () => readonly MenuLevelRows[];
}

interface MenuLevelPendingFocus {
  /** Submenu id to focus into once displayed, or null to return to `triggerId` once hidden. */
  readonly into: string | null;
  readonly triggerId: string;
  readonly from: Element;
}

/**
 * Owns the transient submenu state: the uncontrolled submenu id, the hover timer, submenu
 * placement (flyout or drill-in) and focus that waits for host acceptance. Root open state and
 * its focus rules stay in the component. Create it in an injection context.
 */
export class MenuLevelStructure {
  private readonly localSubmenuId = signal<string | null>(null);
  readonly placement = signal<EmrSubmenuPlacement | null>(null);
  private placedFor: string | null = null;
  private lastPanelWidth = 0;
  private hoverTimer: ReturnType<typeof setTimeout> | undefined;
  private pendingFocus: MenuLevelPendingFocus | null = null;
  private wasRootOpen = false;
  private levelKey: string | null = null;
  /** True while a render shows, hides or swaps a submenu level, so the removed row's focusout is not a dismissal. */
  swappingLevel = false;

  private readonly heldId = computed(() => {
    const controlled = this.options.controlled();
    return controlled !== undefined ? controlled : this.localSubmenuId();
  });
  /** The submenu currently displayed, or null. */
  readonly submenu = computed(() => (this.options.rootOpen() ? findEmrMenuSubmenu(this.options.items(), this.heldId()) : null));
  readonly drill = computed(() => this.submenu() !== null && this.placement()?.mode === 'drill');
  readonly flyout = computed(() => {
    const placement = this.placement();
    return this.submenu() && placement?.mode === 'flyout' ? placement : null;
  });

  constructor(private readonly options: MenuLevelStructureOptions) {
    // Runs before the template: accepted-close emission and the initial placement of a newly shown submenu.
    effect(() => {
      const rootOpen = this.options.rootOpen();
      const submenu = this.submenu();
      untracked(() => {
        if (this.wasRootOpen && !rootOpen) {
          this.cancelHover();
          this.pendingFocus = null;
          const held = this.heldId();
          this.localSubmenuId.set(null);
          if (held !== null) this.options.emitSubmenu(null);
        }
        this.wasRootOpen = rootOpen;
        if (submenu && this.placedFor !== submenu.id) {
          this.placedFor = submenu.id;
          this.placement.set(this.measure(submenu.id));
        } else if (!submenu) {
          this.placedFor = null;
          this.placement.set(null);
        }
      });
    });
    effect(() => {
      const submenu = this.submenu();
      const placement = this.placement();
      const levelKey = submenu && placement ? `${submenu.id}:${placement.mode}` : null;
      if (levelKey !== this.levelKey) this.swappingLevel = true;
      this.levelKey = levelKey;
    });
    afterEveryRender(() => {
      if (this.options.rootOpen()) {
        this.updatePlacement();
        this.applyPendingFocus();
      }
      this.swappingLevel = false;
    });
    const view = () => this.options.host().ownerDocument.defaultView;
    const onViewportChange = () => this.updatePlacement();
    afterNextRender(() => {
      view()?.addEventListener('resize', onViewportChange);
      view()?.addEventListener('scroll', onViewportChange, true);
    });
    inject(DestroyRef).onDestroy(() => {
      view()?.removeEventListener('resize', onViewportChange);
      view()?.removeEventListener('scroll', onViewportChange, true);
      this.cancelHover();
    });
  }

  /** Request a submenu change. Emits only when it differs from the displayed submenu. */
  request(next: string | null, focusFrom?: Element | null): void {
    this.cancelHover();
    const displayed = this.submenu()?.id ?? null;
    if (focusFrom) this.pendingFocus = { into: next, triggerId: next ?? displayed ?? '', from: focusFrom };
    if (displayed === next) {
      this.applyPendingFocus();
      return;
    }
    if (this.options.controlled() === undefined) this.localSubmenuId.set(next);
    this.options.emitSubmenu(next);
  }

  activate(rowId: string, from: Element | null): void {
    const activation = resolveEmrMenuActivation(this.options.items(), rowId, this.options.gate());
    if (activation.type === 'select') this.options.onSelect(activation.item);
    else if (activation.type === 'check') this.options.emitChecked(activation.change);
    else if (activation.type === 'open-submenu') this.request(activation.submenuId, from);
  }

  rowKeydown(event: KeyboardEvent, rowId: string, level: 'root' | 'sub'): void {
    const target = event.currentTarget as HTMLElement;
    const levelRows = getEmrMenuRows(level === 'root' ? this.options.items() : this.submenu()?.items ?? []);
    const rows: readonly EmrMenuRow[] = level === 'sub' && this.drill()
      ? [{ id: EMR_MENU_BACK_ROW_ID, kind: 'action', label: '', disabled: false }, ...levelRows]
      : levelRows;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      const next = moveEmrMenuFocusId(rows, rowId, event.key);
      if (next) {
        event.preventDefault();
        this.focusRow(next);
      }
      return;
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const match = findEmrMenuTypeaheadId(rows, event.key, rowId);
      if (match) {
        event.preventDefault();
        this.focusRow(match);
      }
      return;
    }
    const intent = getEmrMenuHorizontalIntent(event.key, this.rtl());
    const row = rows.find(candidate => candidate.id === rowId);
    if (level === 'root' && intent === 'open-submenu' && row?.kind === 'submenu') {
      event.preventDefault();
      this.activate(rowId, target);
    } else if (level === 'sub' && (intent === 'close-submenu' || event.key === 'Escape')) {
      event.preventDefault();
      event.stopPropagation();
      this.request(null, target);
    }
  }

  rowPointerEnter(event: PointerEvent, row: EmrMenuRow, level: 'root' | 'sub'): void {
    if (event.pointerType !== 'mouse' || level !== 'root' || this.drill() || row.disabled) return;
    this.cancelHover();
    const displayed = this.submenu()?.id ?? null;
    let target: string | null;
    if (row.kind === 'submenu') {
      if (displayed === row.id) return;
      target = row.id;
    } else {
      if (displayed === null) return;
      target = null;
    }
    if (target !== null && this.measure(target)?.mode === 'drill') return;
    this.hoverTimer = setTimeout(() => {
      this.hoverTimer = undefined;
      const active = this.options.host().ownerDocument.activeElement;
      const focusInSubmenu = target === null && Boolean(active && this.options.subPanel()?.contains(active));
      this.request(target, focusInSubmenu ? active : null);
    }, EMR_MENU_SUBMENU_HOVER_DELAY_MS);
  }

  cancelHover(): void {
    if (this.hoverTimer) clearTimeout(this.hoverTimer);
    this.hoverTimer = undefined;
  }

  focusRow(id: string): void {
    this.findRow(id)?.focus();
  }

  private findRow(id: string): HTMLElement | null {
    for (const level of this.options.levels()) {
      const row = level.rowElement(id);
      if (row) return row;
    }
    return null;
  }

  private rtl(): boolean {
    const host = this.options.host();
    return host.ownerDocument.defaultView?.getComputedStyle(host).direction === 'rtl';
  }

  private measure(submenuId: string): EmrSubmenuPlacement | null {
    const view = this.options.host().ownerDocument.defaultView;
    const rootPanel = this.options.rootPanel();
    if (!view || !rootPanel) return null;
    const subPanel = this.options.subPanel();
    if (subPanel) this.lastPanelWidth = subPanel.scrollWidth;
    const trigger = untracked(() => this.drill()) ? null : this.findRow(submenuId);
    return getEmrSubmenuPlacement({
      anchor: trigger?.getBoundingClientRect() ?? { top: 0, bottom: 0 },
      rootPanel: rootPanel.getBoundingClientRect(),
      viewportWidth: view.innerWidth,
      viewportHeight: view.innerHeight,
      panelWidth: this.lastPanelWidth,
      panelHeight: subPanel?.scrollHeight ?? 0,
      rtl: this.rtl(),
    });
  }

  private updatePlacement(): void {
    const submenu = untracked(() => this.submenu());
    if (!submenu) return;
    const next = this.measure(submenu.id);
    if (!next) return;
    const previous = untracked(() => this.placement());
    const same = previous?.mode === next.mode && (next.mode === 'drill' || (
      previous.mode === 'flyout' && previous.top === next.top && previous.left === next.left &&
      previous.width === next.width && previous.maxHeight === next.maxHeight
    ));
    if (!same) this.placement.set(next);
  }

  private focusLost(from: Element): boolean {
    const doc = this.options.host().ownerDocument;
    if (doc.activeElement === from) return true;
    if (from.isConnected) return false;
    return !doc.activeElement || doc.activeElement === doc.body;
  }

  private applyPendingFocus(): void {
    const pending = this.pendingFocus;
    if (!pending) return;
    const submenu = untracked(() => this.submenu());
    if (pending.into !== null) {
      if (submenu?.id !== pending.into || !untracked(() => this.placement())) return;
      if (!untracked(() => this.drill()) && !this.options.subPanel()) return;
      this.pendingFocus = null;
      if (!this.focusLost(pending.from)) return;
      const first = untracked(() => this.drill())
        ? EMR_MENU_BACK_ROW_ID
        : moveEmrMenuFocusId(getEmrMenuRows(submenu.items), null, 'Home');
      if (first) this.focusRow(first);
    } else {
      if (submenu) return;
      this.pendingFocus = null;
      if (this.focusLost(pending.from)) this.focusRow(pending.triggerId);
    }
  }
}

/**
 * Internal level renderer applied to a `role="menu"` panel: groups with labels, separators from
 * `dividerBefore`, every row kind, the indicator column, and the drill-in back row.
 */
@Component({
  selector: '[emrMenuRows]',
  standalone: true,
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `
    @if (menuBackSubmenu(); as back) {
      <button
        type="button"
        role="menuitem"
        class="emr-menu__item emr-menu__back"
        [attr.tabindex]="menuRowTabIndex() ? -1 : null"
        [attr.aria-label]="'Back, ' + back.label"
        (click)="menuStructure().request(null, $any($event.currentTarget))"
        (keydown)="onBackKeydown($event)"
      >
        <span class="emr-menu__item-lead">
          <span class="emr-menu__item-icon emr-menu__back-chevron" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="m15 18-6-6 6-6" /></svg>
          </span>
          <span class="emr-menu__back-label">{{ back.label }}</span>
        </span>
      </button>
      <div class="emr-menu__divider" role="separator"></div>
    }
    @for (entry of emrMenuRows(); track entry.id) {
      @if (entry.dividerBefore) {
        <div class="emr-menu__divider" role="separator"></div>
      }
      @switch (kindOf(entry)) {
        @case ('group') {
          <div class="emr-menu__group" role="group" [attr.aria-labelledby]="labelId(entry.id)">
            <div class="emr-menu__group-label" [class.emr-sr-only]="asGroup(entry).labelHidden" [id]="labelId(entry.id)">{{ entry.label }}</div>
            @for (child of asGroup(entry).items; track child.id) {
              @if (child.dividerBefore) {
                <div class="emr-menu__divider" role="separator"></div>
              }
              <ng-container [ngTemplateOutlet]="rowTpl" [ngTemplateOutletContext]="{ $implicit: child }" />
            }
          </div>
        }
        @case ('radio-group') {
          <div class="emr-menu__group" role="group" [attr.aria-labelledby]="labelId(entry.id)">
            <div class="emr-menu__group-label" [class.emr-sr-only]="asRadio(entry).labelHidden" [id]="labelId(entry.id)">{{ entry.label }}</div>
            @for (option of asRadio(entry).options; track option.id) {
              <ng-container [ngTemplateOutlet]="rowTpl" [ngTemplateOutletContext]="{ $implicit: option }" />
            }
          </div>
        }
        @default {
          <ng-container [ngTemplateOutlet]="rowTpl" [ngTemplateOutletContext]="{ $implicit: entry }" />
        }
      }
    }
    <ng-template #rowTpl let-entry>
      @let row = rowOf(entry.id);
      @let itemPaths = iconPaths(entry.icon);
      @let isOpen = row.kind === 'submenu' && menuOpenSubmenuId() === row.id;
      <button
        type="button"
        class="emr-menu__item"
        [class.emr-menu__item--danger]="entry.tone === 'danger'"
        [class.emr-menu__item--open]="isOpen"
        [attr.role]="roleOf(row)"
        [attr.id]="row.kind === 'submenu' ? menuPanelId() + '-item-' + row.id : null"
        [attr.data-item-id]="structured() ? row.id : null"
        [disabled]="row.disabled"
        [attr.tabindex]="menuRowTabIndex() ? -1 : null"
        [attr.aria-disabled]="row.disabled ? 'true' : null"
        [attr.aria-checked]="row.kind === 'checkbox' || row.kind === 'radio' ? (row.checked ? 'true' : 'false') : null"
        [attr.aria-haspopup]="row.kind === 'submenu' ? 'menu' : null"
        [attr.aria-expanded]="row.kind === 'submenu' ? (isOpen ? 'true' : 'false') : null"
        [attr.aria-controls]="isOpen ? menuOpenSubmenuPanelId() : null"
        (click)="menuStructure().activate(row.id, $any($event.currentTarget))"
        (keydown)="menuStructure().rowKeydown($event, row.id, menuLevel())"
        (pointerenter)="menuStructure().rowPointerEnter($event, row, menuLevel())"
        (pointerleave)="menuStructure().cancelHover()"
      >
        <span class="emr-menu__item-lead">
          @if (hasIndicator()) {
            <span class="emr-menu__indicator" aria-hidden="true">
              @if (row.checked) {
                @if (row.kind === 'radio') {
                  <svg width="16" height="16" viewBox="0 0 16 16" focusable="false"><circle cx="8" cy="8" r="4" fill="currentColor" /></svg>
                } @else {
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false"><polyline points="20 6 9 17 4 12" /></svg>
                }
              }
            </span>
          }
          @if (itemPaths.length > 0) {
            <span class="emr-menu__item-icon" aria-hidden="true">
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                focusable="false"
              >
                @for (d of itemPaths; track $index) {
                  <path [attr.d]="d" />
                }
              </svg>
            </span>
          }
          <span class="emr-choice-option-copy">
            <span>{{ entry.label }}</span>
            @if (entry.description) {
              <span class="emr-choice-option-desc">{{ entry.description }}</span>
            }
          </span>
        </span>
        @if (entry.shortcut) {
          <kbd class="emr-menu__shortcut" aria-hidden="true">{{ entry.shortcut }}</kbd>
        }
        @if (row.kind === 'submenu') {
          <span class="emr-menu__chevron" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="m9 18 6-6-6-6" /></svg>
          </span>
        }
      </button>
    </ng-template>
  `,
})
export class MenuLevelRows {
  readonly emrMenuRows = input.required<readonly EmrMenuEntry[]>();
  readonly menuPanelId = input.required<string>();
  readonly menuLevel = input<'root' | 'sub'>('root');
  /** Menu rows are tabindex -1; Split Button rows keep their default. */
  readonly menuRowTabIndex = input(false);
  readonly menuOpenSubmenuId = input<string | null>(null);
  readonly menuOpenSubmenuPanelId = input<string | null>(null);
  readonly menuBackSubmenu = input<EmrMenuSubmenu | null>(null);
  readonly menuStructure = input.required<MenuLevelStructure>();

  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly rows = computed(() => getEmrMenuRows(this.emrMenuRows()));
  protected readonly hasIndicator = computed(() => emrMenuLevelHasIndicator(this.emrMenuRows()));
  /** Flat `EmrMenuItem[]` levels keep today's DOM, so ids are only exposed on structured levels. */
  protected readonly structured = computed(() => this.emrMenuRows().some(entry => 'kind' in entry));

  protected kindOf(entry: EmrMenuEntry) {
    return getEmrMenuEntryKind(entry);
  }

  protected asGroup(entry: EmrMenuEntry): EmrMenuGroup {
    return entry as EmrMenuGroup;
  }

  protected asRadio(entry: EmrMenuEntry): EmrMenuRadioGroup {
    return entry as EmrMenuRadioGroup;
  }

  protected labelId(groupId: string): string {
    return `${this.menuPanelId()}-group-${groupId}`;
  }

  protected rowOf(id: string): EmrMenuRow {
    return this.rows().find(row => row.id === id)!;
  }

  protected roleOf(row: EmrMenuRow): string {
    return row.kind === 'checkbox' ? 'menuitemcheckbox' : row.kind === 'radio' ? 'menuitemradio' : 'menuitem';
  }

  protected iconPaths(name?: string): readonly string[] {
    return resolveWave2NavIconPaths(name);
  }

  protected onBackKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault();
      event.stopPropagation();
      this.menuStructure().request(null, event.currentTarget as Element);
      return;
    }
    this.menuStructure().rowKeydown(event, EMR_MENU_BACK_ROW_ID, 'sub');
  }

  /** The rendered row button for an id (DOM order equals `getEmrMenuRows` order), or the back row. */
  rowElement(id: string): HTMLElement | null {
    const host = this.hostRef.nativeElement;
    if (id === EMR_MENU_BACK_ROW_ID) return host.querySelector<HTMLElement>(':scope > .emr-menu__back');
    const index = this.rows().findIndex(row => row.id === id);
    if (index < 0) return null;
    const buttons = host.querySelectorAll<HTMLElement>(
      ':scope > .emr-menu__item:not(.emr-menu__back), :scope > .emr-menu__group > .emr-menu__item',
    );
    return buttons[index] ?? null;
  }
}

@Component({
  selector: 'emr-menu',
  standalone: true,
  imports: [MenuLevelRows],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: {
    '(document:pointerdown)': 'onDocumentPointerDown($event)',
  },
  template: `
    <div
      class="emr-menu-anchor"
      [id]="resolvedId()"
      (focusin)="onFocusIn()"
      (focusout)="onFocusOut($event)"
    >
      <button
        #triggerBtn
        type="button"
        [id]="resolvedId() + '-trigger'"
        [class]="'emr-button emr-button--' + resolvedVariant() + (size() === 'sm' ? ' emr-button--small' : '')"
        [disabled]="disabled()"
        [attr.aria-label]="ariaLabel() || (!resolvedLabel() ? 'Actions' : null)"
        [attr.aria-haspopup]="'menu'"
        [attr.aria-expanded]="isOpen()"
        [attr.aria-controls]="resolvedId() + '-menu'"
        [attr.aria-disabled]="disabled() || readOnly() || items().length === 0 ? 'true' : null"
        (click)="toggleMenu()"
        (keydown)="onTriggerKeydown($event)"
      >
        @if (triggerIconPaths().length > 0) {
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            @for (d of triggerIconPaths(); track $index) {
              <path [attr.d]="d" />
            }
          </svg>
        }
        @if (resolvedLabel()) {
          <span>{{ resolvedLabel() }}</span>
        }
        <span
          class="emr-menu__trigger-chevron"
          [class.emr-menu__trigger-chevron--open]="isOpen()"
          aria-hidden="true"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            focusable="false"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </button>

      @if (isOpen()) {
        <div
          class="emr-menu__list"
          [class.emr-menu__list--end]="align() === 'end'"
          #menuPanel
          role="menu"
          [style.position]="menuViewportPlacement() ? 'fixed' : 'absolute'"
          [style.top.px]="menuViewportPlacement()?.top ?? null"
          [style.left.px]="menuViewportPlacement()?.left ?? null"
          [style.width.px]="menuViewportPlacement()?.width ?? null"
          [style.max-height.px]="menuViewportPlacement()?.maxHeight ?? null"
          [style.overflow-y]="menuViewportPlacement() ? 'auto' : null"
          [id]="resolvedId() + '-menu'"
          [attr.aria-labelledby]="drillSubmenu() ? null : resolvedId() + '-trigger'"
          [attr.aria-label]="drillSubmenu()?.label ?? (ariaLabel() || resolvedLabel() || 'Menu')"
          (keydown)="onMenuKeydown($event)"
          [emrMenuRows]="drillSubmenu()?.items ?? items()"
          [menuPanelId]="drillSubmenu() ? submenuPanelId()! : resolvedId() + '-menu'"
          [menuLevel]="drillSubmenu() ? 'sub' : 'root'"
          [menuRowTabIndex]="true"
          [menuOpenSubmenuId]="drillSubmenu() ? null : (structure.submenu()?.id ?? null)"
          [menuOpenSubmenuPanelId]="submenuPanelId()"
          [menuBackSubmenu]="drillSubmenu()"
          [menuStructure]="structure"
        ></div>
        @if (structure.flyout(); as flyout) {
          <div
            class="emr-menu__list emr-menu__list--submenu"
            #submenuPanel
            role="menu"
            [id]="submenuPanelId()"
            [attr.aria-labelledby]="resolvedId() + '-menu-item-' + structure.submenu()!.id"
            [style.position]="'fixed'"
            [style.top.px]="flyout.top"
            [style.left.px]="flyout.left"
            [style.width.px]="flyout.width"
            [style.max-height.px]="flyout.maxHeight"
            [style.overflow-y]="'auto'"
            (keydown)="onMenuKeydown($event)"
            (pointerenter)="structure.cancelHover()"
            [emrMenuRows]="structure.submenu()!.items"
            [menuPanelId]="submenuPanelId()!"
            [menuLevel]="'sub'"
            [menuRowTabIndex]="true"
            [menuStructure]="structure"
          ></div>
        }
      }
    </div>
  `,
})
export class EmrMenu {
  readonly controlId = input<string>();
  readonly label = input<string | undefined>(undefined);
  readonly triggerLabel = input<string | undefined>(undefined);
  readonly ariaLabel = input<string | undefined>(undefined);
  readonly triggerIcon = input<string | undefined>(undefined);
  readonly items = input<readonly EmrMenuEntry[]>([]);
  /** Controlled submenu id; `undefined` keeps the submenu uncontrolled. */
  readonly openSubmenuId = input<string | null | undefined>(undefined);
  readonly variant = input<'primary' | 'secondary' | 'outline' | 'ghost' | undefined>(undefined);
  readonly triggerVariant = input<'primary' | 'secondary' | 'outline' | 'ghost' | undefined>(undefined);
  readonly size = input<'sm' | 'md'>('md');
  readonly align = input<'start' | 'end'>('start');
  readonly open = input<boolean | undefined>(undefined);
  readonly defaultOpen = input(false, { transform: booleanAttribute });
  readonly readOnly = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });

  readonly itemSelected = output<EmrMenuItem>();
  readonly openChange = output<boolean>();
  readonly checkedChange = output<EmrMenuCheckedChange>();
  readonly openSubmenuIdChange = output<string | null>();
  readonly focused = output<void>();
  readonly blurred = output<void>();

  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly fallbackId = `emr-menu-${++nextWave2NavId}`;
  readonly resolvedId = computed(() => this.controlId() || this.fallbackId);
  protected readonly resolvedLabel = computed(() => this.label() ?? this.triggerLabel() ?? 'Actions');
  protected readonly resolvedVariant = computed(() => this.variant() ?? this.triggerVariant() ?? 'outline');

  protected readonly localOpen = signal(false);
  private defaultInitialized = false;
  private isFocusWithin = false;
  private pointerDismissPending = false;
  private tabDismissPending = false;
  private pointerDismissTimer: ReturnType<typeof setTimeout> | undefined;
  private restoreFocusOnAcceptedClose = false;
  private pendingOpenFocusId: string | null = null;
  private previousOpen = false;

  protected readonly triggerIconPaths = computed(() =>
    resolveWave2NavIconPaths(this.triggerIcon()),
  );

  protected readonly isOpen = computed(() => {
    if (!canOpenEmrMenu({ disabled: this.disabled(), readOnly: this.readOnly(), itemsCount: this.items().length })) {
      return false;
    }
    const controlled = this.open();
    return controlled !== undefined ? controlled : this.localOpen();
  });

  private readonly triggerRef = viewChild<ElementRef<HTMLButtonElement>>('triggerBtn');
  private readonly menuPanelRef = viewChild<string, ElementRef<HTMLDivElement>>('menuPanel', { read: ElementRef });
  private readonly submenuPanelRef = viewChild<string, ElementRef<HTMLDivElement>>('submenuPanel', { read: ElementRef });
  private readonly rowLevels = viewChildren(MenuLevelRows);
  protected readonly menuViewportPlacement = signal<ReturnType<typeof computeEmrMenuViewportPlacement> | null>(null);

  protected readonly structure = new MenuLevelStructure({
    items: () => this.items(),
    controlled: () => this.openSubmenuId(),
    rootOpen: () => this.isOpen(),
    gate: () => ({ disabled: this.disabled(), readOnly: this.readOnly() }),
    onSelect: item => {
      this.setOpen(false, true);
      this.itemSelected.emit(item);
    },
    emitChecked: change => this.checkedChange.emit(change),
    emitSubmenu: id => this.openSubmenuIdChange.emit(id),
    host: () => this.hostRef.nativeElement,
    rootPanel: () => this.menuPanelRef()?.nativeElement,
    subPanel: () => this.submenuPanelRef()?.nativeElement,
    levels: () => this.rowLevels(),
  });
  protected readonly drillSubmenu = computed(() => (this.structure.drill() ? this.structure.submenu() : null));
  protected readonly submenuPanelId = computed(() => {
    const submenu = this.structure.submenu();
    return submenu ? `${this.resolvedId()}-sub-${submenu.id}` : null;
  });

  constructor() {
    effect(() => {
      const def = this.defaultOpen();
      if (!this.defaultInitialized) {
        this.defaultInitialized = true;
        if (def && untracked(() => this.open() === undefined)) {
          this.localOpen.set(true);
        }
      }
    });
    effect(() => {
      const open = this.isOpen();
      const levels = this.rowLevels();
      if (open && this.pendingOpenFocusId !== null) {
        const rowId = this.pendingOpenFocusId;
        const trigger = this.triggerRef()?.nativeElement;
        if (!trigger || trigger.ownerDocument.activeElement !== trigger) {
          this.pendingOpenFocusId = null;
        } else {
          const target = levels[0]?.rowElement(rowId);
          if (target) {
            this.pendingOpenFocusId = null;
            target.focus();
          }
        }
      }
      if (this.previousOpen && !open && this.restoreFocusOnAcceptedClose) {
        this.restoreFocusOnAcceptedClose = false;
        this.triggerRef()?.nativeElement.focus();
      }
      this.previousOpen = open;
    });
    effect(onCleanup => {
      const panel = this.menuPanelRef()?.nativeElement;
      const anchor = this.triggerRef()?.nativeElement;
      if (!panel || !anchor || !this.isOpen()) {
        this.menuViewportPlacement.set(null);
        return;
      }
      const view = anchor.ownerDocument.defaultView;
      if (!view) return;
      const place = () => {
        const next = computeEmrMenuViewportPlacement(anchor, panel, this.align());
        this.menuViewportPlacement.update(previous =>
          previous && previous.top === next.top && previous.left === next.left &&
            previous.width === next.width && previous.maxHeight === next.maxHeight
            ? previous
            : next,
        );
      };
      place();
      view.addEventListener('resize', place);
      view.addEventListener('scroll', place, true);
      const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
      observer?.observe(panel);
      onCleanup(() => {
        view.removeEventListener('resize', place);
        view.removeEventListener('scroll', place, true);
        observer?.disconnect();
      });
    });
  }

  protected onFocusIn(): void {
    if (!this.isFocusWithin) {
      this.isFocusWithin = true;
      this.focused.emit();
    }
  }

  protected onFocusOut(event: FocusEvent): void {
    const nextTarget = event.relatedTarget as Node | null;
    if (nextTarget && this.hostRef.nativeElement.contains(nextTarget)) return;
    if (this.structure.swappingLevel) return;
    this.pendingOpenFocusId = null;
    if (this.isOpen()) this.restoreFocusOnAcceptedClose = false;
    if (!this.pointerDismissPending && !this.tabDismissPending && this.isOpen()) this.setOpen(false);
    if (this.isFocusWithin) {
      this.isFocusWithin = false;
      this.blurred.emit();
    }
  }

  protected onDocumentPointerDown(event: Event): void {
    if (!this.isOpen()) return;
    const target = event.target as Node | null;
    if (target && !this.hostRef.nativeElement.contains(target)) {
      this.restoreFocusOnAcceptedClose = false;
      this.pointerDismissPending = true;
      if (this.pointerDismissTimer) clearTimeout(this.pointerDismissTimer);
      this.pointerDismissTimer = setTimeout(() => {
        this.pointerDismissPending = false;
        this.pointerDismissTimer = undefined;
      }, 0);
      this.setOpen(false);
    }
  }

  protected toggleMenu(): void {
    if (!canOpenEmrMenu({ disabled: this.disabled(), readOnly: this.readOnly(), itemsCount: this.items().length })) {
      return;
    }
    this.setOpen(!this.isOpen());
  }

  protected onTriggerKeydown(event: KeyboardEvent): void {
    if (
      !canOpenEmrMenu({
        disabled: this.disabled(),
        readOnly: this.readOnly(),
        itemsCount: this.items().length,
      })
    ) {
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.openAndFocus('Home');
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.openAndFocus('End');
    } else if (event.key === 'Escape' && this.isOpen()) {
      event.preventDefault();
      event.stopPropagation();
      this.setOpen(false);
    } else if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault();
      if (this.isOpen()) this.setOpen(false);
      else this.openAndFocus('Home');
    }
  }

  protected onMenuKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.setOpen(false, true);
    } else if (event.key === 'Tab') {
      this.restoreFocusOnAcceptedClose = false;
      this.tabDismissPending = true;
      setTimeout(() => {
        this.tabDismissPending = false;
        this.setOpen(false);
      }, 0);
    }
  }

  private openAndFocus(edge: 'Home' | 'End'): void {
    this.restoreFocusOnAcceptedClose = false;
    const targetId = moveEmrMenuFocusId(getEmrMenuRows(this.items()), null, edge);
    this.pendingOpenFocusId = targetId;
    if (this.isOpen()) {
      this.pendingOpenFocusId = null;
      if (targetId) this.structure.focusRow(targetId);
      return;
    }
    this.setOpen(true, false, true);
  }

  private setOpen(next: boolean, restoreFocus = false, preservePendingOpenFocus = false): void {
    if (next && !canOpenEmrMenu({ disabled: this.disabled(), readOnly: this.readOnly(), itemsCount: this.items().length })) {
      return;
    }
    if (next && !preservePendingOpenFocus) this.pendingOpenFocusId = null;
    if (next) this.restoreFocusOnAcceptedClose = false;
    else if (restoreFocus) this.restoreFocusOnAcceptedClose = true;
    const wasOpen = this.isOpen();
    if (this.open() === undefined) {
      this.localOpen.set(next);
    }
    if (wasOpen !== next) {
      this.openChange.emit(next);
    }
  }
}

@Component({
  selector: 'emr-split-button',
  standalone: true,
  imports: [MenuLevelRows],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: {
    '(document:pointerdown)': 'onDocumentPointerDown($event)',
  },
  template: `
    <div
      class="emr-split-button"
      #splitGroup
      [id]="resolvedId()"
      role="group"
      [attr.aria-label]="label()"
      (focusin)="onFocusIn()"
      (focusout)="onFocusOut($event)"
    >
      <button
        type="button"
        [id]="resolvedId() + '-primary'"
        [class]="'emr-button emr-split-button__primary emr-button--' + variant() + sizeClass()"
        [disabled]="disabled() || loading()"
        [attr.aria-label]="label()"
        [attr.aria-disabled]="!canPrimary() ? 'true' : null"
        [attr.aria-busy]="loading() ? 'true' : null"
        (click)="onPrimaryClick()"
      >
        @if (loading()) {
          <svg
            class="emr-button__spinner"
            viewBox="0 0 32 32"
            fill="none"
            stroke="currentColor"
            stroke-width="4"
            aria-hidden="true"
            focusable="false"
          >
            <circle cx="16" cy="16" r="14" opacity="0.2"></circle>
            <circle cx="16" cy="16" r="14" stroke-dasharray="80" stroke-dashoffset="60"></circle>
          </svg>
        }
        <span class="emr-button__label">{{ label() }}</span>
      </button>
      <button
        #toggleBtn
        type="button"
        [id]="resolvedId() + '-toggle'"
        [class]="'emr-button emr-split-button__toggle emr-button--' + variant() + sizeClass()"
        [disabled]="disabled() || loading()"
        [attr.aria-label]="menuLabel() || label() + ' options'"
        [attr.aria-haspopup]="'menu'"
        [attr.aria-expanded]="isOpen()"
        [attr.aria-controls]="resolvedId() + '-menu'"
        [attr.aria-disabled]="!canMenu() ? 'true' : null"
        (click)="toggleMenu()"
        (keydown)="onToggleKeydown($event)"
      >
        <span
          class="emr-menu__trigger-chevron"
          [class.emr-menu__trigger-chevron--open]="isOpen()"
          aria-hidden="true"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            focusable="false"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </button>

      @if (isOpen()) {
        <div
          class="emr-menu__list"
          [class.emr-menu__list--end]="align() === 'end'"
          role="menu"
          [id]="resolvedId() + '-menu'"
          #menuPanel
          [style.position]="menuViewportPlacement() ? 'fixed' : 'absolute'"
          [style.top.px]="menuViewportPlacement()?.top ?? null"
          [style.left.px]="menuViewportPlacement()?.left ?? null"
          [style.right]="menuViewportPlacement() ? 'auto' : null"
          [style.width.px]="menuViewportPlacement()?.width ?? null"
          [style.max-height.px]="menuViewportPlacement()?.maxHeight ?? null"
          [style.overflow-y]="menuViewportPlacement() ? 'auto' : null"
          [style.z-index]="menuViewportPlacement() ? '70' : null"
          [attr.aria-label]="drillSubmenu()?.label ?? (menuLabel() || label() + ' options')"
          (keydown)="onMenuKeydown($event)"
          [emrMenuRows]="drillSubmenu()?.items ?? items()"
          [menuPanelId]="drillSubmenu() ? submenuPanelId()! : resolvedId() + '-menu'"
          [menuLevel]="drillSubmenu() ? 'sub' : 'root'"
          [menuOpenSubmenuId]="drillSubmenu() ? null : (structure.submenu()?.id ?? null)"
          [menuOpenSubmenuPanelId]="submenuPanelId()"
          [menuBackSubmenu]="drillSubmenu()"
          [menuStructure]="structure"
        ></div>
        @if (structure.flyout(); as flyout) {
          <div
            class="emr-menu__list emr-menu__list--submenu"
            #submenuPanel
            role="menu"
            [id]="submenuPanelId()"
            [attr.aria-labelledby]="resolvedId() + '-menu-item-' + structure.submenu()!.id"
            [style.position]="'fixed'"
            [style.top.px]="flyout.top"
            [style.left.px]="flyout.left"
            [style.right]="'auto'"
            [style.width.px]="flyout.width"
            [style.max-height.px]="flyout.maxHeight"
            [style.overflow-y]="'auto'"
            (keydown)="onMenuKeydown($event)"
            (pointerenter)="structure.cancelHover()"
            [emrMenuRows]="structure.submenu()!.items"
            [menuPanelId]="submenuPanelId()!"
            [menuLevel]="'sub'"
            [menuStructure]="structure"
          ></div>
        }
      }
    </div>
  `,
})
export class EmrSplitButton {
  readonly controlId = input<string>();
  readonly label = input.required<string>();
  readonly menuLabel = input<string | undefined>(undefined);
  readonly items = input<readonly EmrMenuEntry[]>([]);
  /** Controlled submenu id; `undefined` keeps the submenu uncontrolled. */
  readonly openSubmenuId = input<string | null | undefined>(undefined);
  readonly variant = input<'primary' | 'secondary' | 'outline' | 'danger'>('primary');
  readonly size = input<'sm' | 'md' | 'lg'>('md');
  readonly align = input<'start' | 'end'>('end');
  readonly open = input<boolean | undefined>(undefined);
  readonly defaultOpen = input(false, { transform: booleanAttribute });
  readonly loading = input(false, { transform: booleanAttribute });
  readonly readOnly = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });

  readonly clicked = output<void>();
  readonly itemSelected = output<EmrMenuItem>();
  readonly openChange = output<boolean>();
  readonly checkedChange = output<EmrMenuCheckedChange>();
  readonly openSubmenuIdChange = output<string | null>();
  readonly focused = output<void>();
  readonly blurred = output<void>();

  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly fallbackId = `emr-split-button-${++nextWave2NavId}`;
  readonly resolvedId = computed(() => this.controlId() || this.fallbackId);

  protected readonly localOpen = signal(false);
  private defaultInitialized = false;
  private isFocusWithin = false;
  private focusToggleAfterClose = false;
  private pendingKeyboardOpenEdge: 'Home' | 'End' | null = null;
  private pendingKeyboardOpenToggle: HTMLButtonElement | null = null;
  private pointerDismissPending = false;
  private tabDismissPending = false;
  private dismissTimer: ReturnType<typeof setTimeout> | undefined;
  readonly canPrimary = computed(() =>
    canTriggerEmrSplitPrimary({ disabled: this.disabled(), readOnly: this.readOnly(), loading: this.loading() }),
  );
  readonly canMenu = computed(() =>
    canOpenEmrSplitMenu({
      disabled: this.disabled(),
      readOnly: this.readOnly(),
      loading: this.loading(),
      itemsCount: this.items().length,
    }),
  );
  protected readonly menuViewportPlacement = signal<ReturnType<typeof computeEmrMenuViewportPlacement> | null>(null);

  protected readonly sizeClass = computed(() => {
    const s = this.size();
    return s === 'sm' ? ' emr-button--small' : s === 'lg' ? ' emr-button--large' : '';
  });

  protected readonly isOpen = computed(() => {
    if (!this.canMenu()) return false;
    const controlled = this.open();
    return controlled !== undefined ? controlled : this.localOpen();
  });

  private readonly toggleRef = viewChild<ElementRef<HTMLButtonElement>>('toggleBtn');
  private readonly splitGroupRef = viewChild<ElementRef<HTMLDivElement>>('splitGroup');
  private readonly menuPanelRef = viewChild<string, ElementRef<HTMLDivElement>>('menuPanel', { read: ElementRef });
  private readonly submenuPanelRef = viewChild<string, ElementRef<HTMLDivElement>>('submenuPanel', { read: ElementRef });
  private readonly rowLevels = viewChildren(MenuLevelRows);

  protected readonly structure = new MenuLevelStructure({
    items: () => this.items(),
    controlled: () => this.openSubmenuId(),
    rootOpen: () => this.isOpen(),
    gate: () => ({ disabled: this.disabled(), readOnly: this.readOnly(), loading: this.loading() }),
    onSelect: item => {
      this.focusToggleAfterClose = true;
      this.setOpen(false);
      this.itemSelected.emit(item);
    },
    emitChecked: change => this.checkedChange.emit(change),
    emitSubmenu: id => this.openSubmenuIdChange.emit(id),
    host: () => this.hostRef.nativeElement,
    rootPanel: () => this.menuPanelRef()?.nativeElement,
    subPanel: () => this.submenuPanelRef()?.nativeElement,
    levels: () => this.rowLevels(),
  });
  protected readonly drillSubmenu = computed(() => (this.structure.drill() ? this.structure.submenu() : null));
  protected readonly submenuPanelId = computed(() => {
    const submenu = this.structure.submenu();
    return submenu ? `${this.resolvedId()}-sub-${submenu.id}` : null;
  });

  constructor() {
    effect(() => {
      const def = this.defaultOpen();
      if (!this.defaultInitialized) {
        this.defaultInitialized = true;
        if (def && untracked(() => this.open() === undefined)) {
          this.localOpen.set(true);
        }
      }
    });
    effect(() => {
      if (!this.isOpen() && this.focusToggleAfterClose) {
        this.focusToggleAfterClose = false;
        this.toggleRef()?.nativeElement.focus();
      }
    });
    effect(() => {
      const isOpen = this.isOpen();
      const edge = this.pendingKeyboardOpenEdge;
      if (!edge || !isOpen) return;
      const toggle = this.pendingKeyboardOpenToggle;
      const targetId = moveEmrMenuFocusId(getEmrMenuRows(this.items()), null, edge);
      const target = targetId ? this.rowLevels()[0]?.rowElement(targetId) : null;
      if (!toggle || !target) return;
      this.pendingKeyboardOpenEdge = null;
      this.pendingKeyboardOpenToggle = null;
      if (toggle.ownerDocument.activeElement === toggle) target.focus();
    });
    effect(onCleanup => {
      const panel = this.menuPanelRef()?.nativeElement;
      const anchor = this.splitGroupRef()?.nativeElement;
      if (!panel || !anchor || !this.isOpen()) {
        this.menuViewportPlacement.set(null);
        return;
      }
      const view = anchor.ownerDocument.defaultView;
      if (!view) return;
      const place = () => {
        const next = computeEmrMenuViewportPlacement(anchor, panel, this.align());
        this.menuViewportPlacement.update(previous =>
          previous && previous.top === next.top && previous.left === next.left &&
            previous.width === next.width && previous.maxHeight === next.maxHeight
            ? previous
            : next,
        );
      };
      place();
      view.addEventListener('resize', place);
      view.addEventListener('scroll', place, true);
      const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
      observer?.observe(panel);
      onCleanup(() => {
        view.removeEventListener('resize', place);
        view.removeEventListener('scroll', place, true);
        observer?.disconnect();
      });
    });
  }

  protected onFocusIn(): void {
    if (!this.isFocusWithin) {
      this.isFocusWithin = true;
      this.focused.emit();
    }
  }

  protected onFocusOut(event: FocusEvent): void {
    const nextTarget = event.relatedTarget as Node | null;
    if (nextTarget && this.hostRef.nativeElement.contains(nextTarget)) return;
    if (this.structure.swappingLevel) return;
    this.pendingKeyboardOpenEdge = null;
    this.pendingKeyboardOpenToggle = null;
    if (this.pointerDismissPending) {
      this.pointerDismissPending = false;
      if (this.dismissTimer) clearTimeout(this.dismissTimer);
      this.dismissTimer = undefined;
    } else if (this.tabDismissPending) {
      // The Tab handler owns the single close request for this focus transition.
    } else if (this.isOpen()) {
      this.focusToggleAfterClose = false;
      this.setOpen(false);
    }
    if (this.isFocusWithin) {
      this.isFocusWithin = false;
      this.blurred.emit();
    }
  }

  protected onDocumentPointerDown(event: Event): void {
    const target = event.target as Node | null;
    if (target && !this.hostRef.nativeElement.contains(target)) {
      this.pendingKeyboardOpenEdge = null;
      this.pendingKeyboardOpenToggle = null;
      if (!this.isOpen()) return;
      this.pointerDismissPending = true;
      if (this.dismissTimer) clearTimeout(this.dismissTimer);
      this.dismissTimer = setTimeout(() => {
        this.pointerDismissPending = false;
        this.dismissTimer = undefined;
      }, 0);
      this.focusToggleAfterClose = false;
      this.setOpen(false);
    }
  }

  protected onPrimaryClick(): void {
    if (
      !canTriggerEmrSplitPrimary({
        disabled: this.disabled(),
        readOnly: this.readOnly(),
        loading: this.loading(),
      })
    ) {
      return;
    }
    this.pendingKeyboardOpenEdge = null;
    this.pendingKeyboardOpenToggle = null;
    this.focusToggleAfterClose = false;
    this.setOpen(false);
    this.clicked.emit();
  }

  protected toggleMenu(): void {
    if (
      !canOpenEmrSplitMenu({
        disabled: this.disabled(),
        readOnly: this.readOnly(),
        loading: this.loading(),
        itemsCount: this.items().length,
      })
    ) {
      return;
    }
    this.pendingKeyboardOpenEdge = null;
    this.pendingKeyboardOpenToggle = null;
    this.setOpen(!this.isOpen());
  }

  protected onToggleKeydown(event: KeyboardEvent): void {
    if (
      !canOpenEmrSplitMenu({
        disabled: this.disabled(),
        readOnly: this.readOnly(),
        loading: this.loading(),
        itemsCount: this.items().length,
      })
    ) {
      return;
    }
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault();
      if (this.isOpen()) this.setOpen(false);
      else this.openAndFocus('Home');
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.openAndFocus('Home');
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.openAndFocus('End');
    } else if (event.key === 'Escape' && this.isOpen()) {
      event.preventDefault();
      event.stopPropagation();
      this.focusToggleAfterClose = true;
      this.setOpen(false);
    }
  }

  protected onMenuKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.focusToggleAfterClose = true;
      this.setOpen(false);
    } else if (event.key === 'Tab') {
      this.pendingKeyboardOpenEdge = null;
      this.pendingKeyboardOpenToggle = null;
      this.focusToggleAfterClose = false;
      this.tabDismissPending = true;
      setTimeout(() => {
        this.tabDismissPending = false;
        this.setOpen(false);
      }, 0);
    }
  }

  private openAndFocus(edge: 'Home' | 'End'): void {
    this.pendingKeyboardOpenEdge = edge;
    this.pendingKeyboardOpenToggle = this.toggleRef()?.nativeElement ?? null;
    this.setOpen(true, true);
  }

  private setOpen(next: boolean, keepKeyboardIntent = false): void {
    if (
      next &&
      !canOpenEmrSplitMenu({
        disabled: this.disabled(),
        readOnly: this.readOnly(),
        loading: this.loading(),
        itemsCount: this.items().length,
      })
    ) {
      return;
    }
    if (next && !keepKeyboardIntent) {
      this.pendingKeyboardOpenEdge = null;
      this.pendingKeyboardOpenToggle = null;
    }
    if (next) this.focusToggleAfterClose = false;
    const wasOpen = this.isOpen();
    if (this.open() === undefined) {
      this.localOpen.set(next);
    }
    if (wasOpen !== next) {
      this.openChange.emit(next);
    }
  }
}

@Component({
  selector: 'emr-accordion',
  standalone: true,
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `
    <div
      [class]="'emr-accordion emr-accordion--' + variant() + (size() === 'sm' ? ' emr-accordion--sm' : '')"
      [id]="resolvedId()"
      (focusin)="onFocusIn()"
      (focusout)="onFocusOut($event)"
    >
      @for (item of items(); track item.id; let idx = $index) {
        @let expanded = isExpanded(item.id);
        @let itemIconPaths = iconPaths(item.icon);
        @let badgeView = resolveBadge(item.badge);
        <div class="emr-accordion__item">
          <div class="emr-accordion__heading" role="heading" [attr.aria-level]="headingLevel()">
            <button
              #headerBtn
              type="button"
              class="emr-accordion__trigger"
              [id]="resolvedId() + '-header-' + item.id"
              [disabled]="disabled() || !!item.disabled"
              [attr.aria-expanded]="expanded"
              [attr.aria-controls]="resolvedId() + '-panel-' + item.id"
              [attr.aria-readonly]="readOnly() ? 'true' : null"
              (click)="onToggle(item)"
              (keydown)="onHeaderKeydown(idx, $event)"
            >
              <span class="emr-accordion__title-row">
                @if (itemIconPaths.length > 0) {
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.75"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                    focusable="false"
                  >
                    @for (d of itemIconPaths; track $index) {
                      <path [attr.d]="d" />
                    }
                  </svg>
                }
                <span class="emr-choice-option-copy">
                  <span>{{ item.title }}</span>
                  @if (item.subtitle) {
                    <span class="emr-choice-option-desc">{{ item.subtitle }}</span>
                  }
                </span>
              </span>
              <span class="emr-chip-row">
                @if (badgeView) {
                  <span
                    [class]="badgeView.classes"
                    [attr.role]="badgeView.isDotOnly ? 'img' : null"
                    [attr.aria-label]="badgeView.isDotOnly ? (badgeView.assistiveText || 'Status indicator') : null"
                  >
                    @if (badgeView.dot && !badgeView.isDotOnly) {
                      <span class="emr-badge__dot" aria-hidden="true"></span>
                    }
                    @if (badgeView.countText !== null) {
                      <span class="emr-badge__count">{{ badgeView.countText }}</span>
                    } @else if (badgeView.label) {
                      <span>{{ badgeView.label }}</span>
                    }
                    @if (!badgeView.isDotOnly && badgeView.assistiveText) {
                      <span class="emr-sr-only"> {{ badgeView.assistiveText }}</span>
                    }
                  </span>
                }
                <span
                  class="emr-accordion__chevron"
                  [class.emr-accordion__chevron--open]="expanded"
                  aria-hidden="true"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.75"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    focusable="false"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </span>
              </span>
            </button>
          </div>
          <div
            class="emr-accordion__panel"
            role="region"
            [id]="resolvedId() + '-panel-' + item.id"
            [attr.aria-labelledby]="resolvedId() + '-header-' + item.id"
            [hidden]="!expanded"
          >
            @if (item.content) {
              <div>{{ item.content }}</div>
            }
            @if (panelFor(item.id); as panelTpl) {
              <ng-container [ngTemplateOutlet]="panelTpl" />
            }
          </div>
        </div>
      }
    </div>
  `,
})
export class EmrAccordionComponent {
  private readonly panels = contentChildren(EmrAccordionPanelDirective);
  protected panelFor(id: string): TemplateRef<unknown> | null {
    return this.panels().find((panel) => panel.itemId() === id)?.template ?? null;
  }

  readonly controlId = input<string>();
  readonly items = input<readonly EmrAccordionItem[]>([]);
  readonly expandedIds = input<readonly string[] | undefined>(undefined);
  readonly defaultExpandedIds = input<readonly string[]>([]);
  readonly multiple = input(false, { transform: booleanAttribute });
  readonly variant = input<'outlined' | 'flush' | 'card'>('outlined');
  readonly size = input<'sm' | 'md'>('md');
  readonly headingLevel = input<2 | 3 | 4 | 5 | 6>(3);
  readonly readOnly = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });

  readonly expandedIdsChange = output<readonly string[]>();
  readonly itemToggled = output<{ readonly id: string; readonly expanded: boolean }>();
  readonly focused = output<void>();
  readonly blurred = output<void>();

  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly fallbackId = `emr-accordion-${++nextWave2NavId}`;
  readonly resolvedId = computed(() => this.controlId() || this.fallbackId);

  protected readonly localExpandedIds = signal<readonly string[]>([]);
  private defaultInitialized = false;
  private isFocusWithin = false;

  protected readonly activeExpandedIds = computed(() => {
    const raw = this.expandedIds() !== undefined ? this.expandedIds()! : this.localExpandedIds();
    return resolveAccordionExpandedIds(this.items(), raw, this.multiple());
  });

  private readonly headerBtns = viewChildren<ElementRef<HTMLButtonElement>>('headerBtn');

  constructor() {
    effect(() => {
      const def = this.defaultExpandedIds();
      if (!this.defaultInitialized) {
        this.defaultInitialized = true;
        if (def.length > 0 && untracked(() => this.expandedIds() === undefined)) {
          this.localExpandedIds.set(def);
        }
      }
    });
  }

  protected iconPaths(name?: string): readonly string[] {
    return resolveWave2NavIconPaths(name);
  }

  protected resolveBadge(badge?: EmrBadge) {
    if (!badge) return null;
    const tone = normalizeEmrBadgeTone(badge.tone);
    const variant = normalizeEmrBadgeVariant(badge.variant);
    const size = normalizeEmrBadgeSize(badge.size);
    const shape = normalizeEmrBadgeShape(badge.shape);
    const countInfo = formatEmrBadgeCount(badge.count, badge.maxCount ?? 99, Boolean(badge.showZero));
    const visible = countInfo.visible || Boolean(badge.label) || Boolean(badge.dot);
    if (!visible) return null;
    const isDotOnly = Boolean(badge.dot) && countInfo.text === null && !badge.label;
    const classes =
      `emr-badge emr-tone-${tone} emr-badge--${variant}` +
      (size === 'sm' ? ' emr-badge--sm' : '') +
      (shape === 'rounded' ? ' emr-badge--rounded' : '') +
      (isDotOnly ? ' emr-badge--dot-only' : '');
    return {
      classes,
      dot: Boolean(badge.dot),
      isDotOnly,
      countText: countInfo.text,
      label: badge.label,
      assistiveText: badge.assistiveText,
    };
  }

  protected isExpanded(id: string): boolean {
    return this.activeExpandedIds().includes(id);
  }

  protected onFocusIn(): void {
    if (!this.isFocusWithin) {
      this.isFocusWithin = true;
      this.focused.emit();
    }
  }

  protected onFocusOut(event: FocusEvent): void {
    const nextTarget = event.relatedTarget as Node | null;
    if (nextTarget && this.hostRef.nativeElement.contains(nextTarget)) return;
    if (this.isFocusWithin) {
      this.isFocusWithin = false;
      this.blurred.emit();
    }
  }

  protected onToggle(item: EmrAccordionItem): void {
    if (!canToggleAccordionItem(item, this.disabled(), this.readOnly())) return;
    const next = toggleAccordionId(this.activeExpandedIds(), item.id, this.multiple());
    if (this.expandedIds() === undefined) {
      this.localExpandedIds.set(next);
    }
    const expanded = next.includes(item.id);
    this.itemToggled.emit({ id: item.id, expanded });
    this.expandedIdsChange.emit(next);
  }

  protected onHeaderKeydown(index: number, event: KeyboardEvent): void {
    if (
      event.key !== 'ArrowDown' &&
      event.key !== 'ArrowUp' &&
      event.key !== 'Home' &&
      event.key !== 'End'
    ) {
      return;
    }
    if (this.disabled()) return;
    const nextIdx = moveAccordionFocusIndex(this.items(), index, event.key);
    if (nextIdx >= 0) {
      event.preventDefault();
      this.headerBtns()[nextIdx]?.nativeElement.focus();
    }
  }
}

@Component({
  selector: 'emr-breadcrumbs',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `
    <nav [id]="resolvedId()" [attr.aria-label]="ariaLabel() || 'Breadcrumb'">
      <ol [class]="'emr-breadcrumbs' + (size() === 'sm' ? ' emr-breadcrumbs--sm' : '')">
        @for (item of displayedLeading(); track item.id; let isFirst = $first) {
          @if (!isFirst) {
            <li class="emr-breadcrumbs__sep" aria-hidden="true">
              @if (separator() === 'chevron') {
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.75"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  focusable="false"
                >
                  <path d="m9 18 6-6-6-6" />
                </svg>
              } @else {
                {{ separator() }}
              }
            </li>
          }
          @let itemPaths = iconPaths(item.icon);
          <li class="emr-breadcrumbs__item">
            @if (isLastOverall(item.id)) {
              <span class="emr-breadcrumbs__current" aria-current="page">
                @if (itemPaths.length > 0) {
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.75"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                    focusable="false"
                  >
                    @for (d of itemPaths; track $index) {
                      <path [attr.d]="d" />
                    }
                  </svg>
                }
                <span class="emr-breadcrumbs__label">{{ item.label }}</span>
              </span>
            } @else if (item.href && !item.disabled) {
              <a
                #crumbBtn
                class="emr-breadcrumbs__btn"
                [attr.data-crumb-id]="item.id"
                [href]="item.href"
                (click)="onAnchorSelect($event, item)"
              >
                @if (itemPaths.length > 0) {
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.75"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                    focusable="false"
                  >
                    @for (d of itemPaths; track $index) {
                      <path [attr.d]="d" />
                    }
                  </svg>
                }
                <span class="emr-breadcrumbs__label">{{ item.label }}</span>
              </a>
            } @else {
              <button
                #crumbBtn
                type="button"
                class="emr-breadcrumbs__btn"
                [attr.data-crumb-id]="item.id"
                [disabled]="item.disabled"
                [attr.aria-disabled]="item.disabled ? 'true' : null"
                (click)="onSelect(item)"
              >
                @if (itemPaths.length > 0) {
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.75"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                    focusable="false"
                  >
                    @for (d of itemPaths; track $index) {
                      <path [attr.d]="d" />
                    }
                  </svg>
                }
                <span class="emr-breadcrumbs__label">{{ item.label }}</span>
              </button>
            }
          </li>
        }

        @if (hasHiddenItems()) {
          <li class="emr-breadcrumbs__sep" aria-hidden="true">
            @if (separator() === 'chevron') {
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                focusable="false"
              >
                <path d="m9 18 6-6-6-6" />
              </svg>
            } @else {
              {{ separator() }}
            }
          </li>
          <li class="emr-breadcrumbs__item">
            <button
              type="button"
              class="emr-breadcrumbs__btn"
              data-expand-breadcrumbs="true"
              [attr.aria-label]="'Show ' + hiddenCount() + ' hidden levels'"
              (click)="onExpandOverflow()"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M5 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0-2 0" />
                <path d="M12 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0-2 0" />
                <path d="M19 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0-2 0" />
              </svg>
            </button>
          </li>
        }

        @for (item of displayedTrailing(); track item.id) {
          <li class="emr-breadcrumbs__sep" aria-hidden="true">
            @if (separator() === 'chevron') {
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                focusable="false"
              >
                <path d="m9 18 6-6-6-6" />
              </svg>
            } @else {
              {{ separator() }}
            }
          </li>
          @let itemPaths = iconPaths(item.icon);
          <li class="emr-breadcrumbs__item">
            @if (isLastOverall(item.id)) {
              <span class="emr-breadcrumbs__current" aria-current="page">
                @if (itemPaths.length > 0) {
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.75"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                    focusable="false"
                  >
                    @for (d of itemPaths; track $index) {
                      <path [attr.d]="d" />
                    }
                  </svg>
                }
                <span class="emr-breadcrumbs__label">{{ item.label }}</span>
              </span>
            } @else if (item.href && !item.disabled) {
              <a
                #crumbBtn
                class="emr-breadcrumbs__btn"
                [attr.data-crumb-id]="item.id"
                [href]="item.href"
                (click)="onAnchorSelect($event, item)"
              >
                @if (itemPaths.length > 0) {
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.75"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                    focusable="false"
                  >
                    @for (d of itemPaths; track $index) {
                      <path [attr.d]="d" />
                    }
                  </svg>
                }
                <span class="emr-breadcrumbs__label">{{ item.label }}</span>
              </a>
            } @else {
              <button
                #crumbBtn
                type="button"
                class="emr-breadcrumbs__btn"
                [attr.data-crumb-id]="item.id"
                [disabled]="item.disabled"
                [attr.aria-disabled]="item.disabled ? 'true' : null"
                (click)="onSelect(item)"
              >
                @if (itemPaths.length > 0) {
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.75"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                    focusable="false"
                  >
                    @for (d of itemPaths; track $index) {
                      <path [attr.d]="d" />
                    }
                  </svg>
                }
                <span class="emr-breadcrumbs__label">{{ item.label }}</span>
              </button>
            }
          </li>
        }
      </ol>
    </nav>
  `,
})
export class EmrBreadcrumbsComponent {
  readonly controlId = input<string>();
  readonly ariaLabel = input<string>('Breadcrumb');
  readonly items = input<readonly EmrBreadcrumbItem[]>([]);
  readonly maxItems = input<number | undefined>(undefined);
  readonly separator = input<string>('/');
  readonly size = input<'sm' | 'md'>('md');

  readonly itemSelected = output<EmrBreadcrumbItem>();
  readonly overflowExpanded = output<readonly EmrBreadcrumbItem[]>();

  private readonly fallbackId = `emr-breadcrumbs-${++nextWave2NavId}`;
  readonly resolvedId = computed(() => this.controlId() || this.fallbackId);

  protected readonly expanded = signal(false);

  private readonly crumbBtns = viewChildren<ElementRef<HTMLElement>>('crumbBtn');

  protected readonly collapsedState = computed(() =>
    this.expanded()
      ? { leading: this.items(), hidden: [], trailing: [] }
      : collapseBreadcrumbs(this.items(), this.maxItems()),
  );

  protected readonly displayedLeading = computed(() => this.collapsedState().leading);
  protected readonly displayedTrailing = computed(() => this.collapsedState().trailing);
  protected readonly hasHiddenItems = computed(() => this.collapsedState().hidden.length > 0);
  protected readonly hiddenCount = computed(() => this.collapsedState().hidden.length);

  constructor() {
    effect(() => {
      this.items();
      this.maxItems();
      this.expanded.set(false);
    });
  }

  protected iconPaths(name?: string): readonly string[] {
    return resolveWave2NavIconPaths(name);
  }

  protected isLastOverall(id: string): boolean {
    const all = this.items();
    return all.length > 0 && all[all.length - 1]?.id === id;
  }

  protected onExpandOverflow(): void {
    const hidden = this.collapsedState().hidden;
    const firstHidden = hidden.find((item) => !item.disabled);
    this.expanded.set(true);
    this.overflowExpanded.emit(hidden);
    if (firstHidden) {
      queueMicrotask(() => {
        const target = this.crumbBtns().find(
          (ref) => ref.nativeElement.getAttribute('data-crumb-id') === firstHidden.id,
        );
        target?.nativeElement.focus();
      });
    }
  }

  protected onAnchorSelect(event: MouseEvent, item: EmrBreadcrumbItem): void {
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
    }
    this.onSelect(item);
  }

  protected onSelect(item: EmrBreadcrumbItem): void {
    if (!canSelectEmrBreadcrumb(item, this.isLastOverall(item.id))) return;
    this.itemSelected.emit(item);
  }
}

@Component({
  selector: 'emr-color-picker',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `
    <div
      class="emr-field"
      (focusin)="onFocusIn()"
      (focusout)="onFocusOut($event)"
    >
      <div [class.emr-choice-header]="showClear()">
        <span
          class="emr-field__label"
          [class.emr-sr-only]="labelHidden()"
          [id]="resolvedId() + '-label'"
        >
          {{ label() }}
          @if (required()) {
            <span class="emr-field__required" aria-hidden="true">*</span>
          }
        </span>
      </div>

      <div
        class="emr-color-swatches"
        role="radiogroup"
        [id]="resolvedId()"
        [attr.aria-label]="labelHidden() || !label() ? (label() || 'Color') : null"
        [attr.aria-labelledby]="!labelHidden() && label() ? resolvedId() + '-label' : null"
        [attr.aria-required]="required() ? 'true' : null"
        [attr.aria-readonly]="readOnly() ? 'true' : null"
        [attr.aria-invalid]="isInvalid() ? 'true' : null"
        [attr.aria-describedby]="describedBy()"
      >
        @for (swatch of swatches(); track swatch.value; let idx = $index) {
          @let selected = isSelectedSwatch(swatch.value);
          @let checkTone = contrastTone(swatch.value);
          <button
            #swatchBtn
            type="button"
            class="emr-color-swatch"
            [class.emr-color-swatch--sm]="size() === 'sm'"
            [class.emr-color-swatch--check-dark]="selected && checkTone === 'dark'"
            [class.emr-color-swatch--check-light]="selected && checkTone === 'light'"
            role="radio"
            [style.background]="swatch.value"
            [disabled]="disabled()"
            [tabIndex]="swatchTabIndex(idx)"
            [attr.aria-label]="swatch.label + ' (' + swatch.value + ')'"
            [attr.aria-checked]="selected"
            [attr.aria-readonly]="readOnly() ? 'true' : null"
            (click)="selectColor(swatch.value)"
            (keydown)="onSwatchKeydown(idx, $event)"
          >
            @if (selected) {
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.25"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M20 6 9 17l-5-5" />
              </svg>
            }
          </button>
        }
      </div>

      @if (allowCustomHex() || showClear()) {
        <div class="emr-color-hex-row">
          @if (allowCustomHex()) {
            <span
              class="emr-color-preview-dot"
              [style.background]="normalizedValue() || null"
              aria-hidden="true"
            ></span>
            <input
              #hexInput
              [class]="'emr-control emr-color-hex-input' + (size() === 'sm' ? ' emr-control--sm' : '')"
              type="text"
              placeholder="#RRGGBB"
              maxlength="7"
              [value]="hexDraft()"
              [disabled]="disabled()"
              [readOnly]="readOnly()"
              [attr.aria-label]="(label() || 'Color') + ' hex code'"
              [attr.aria-invalid]="isInvalid() || draftInvalid() ? 'true' : null"
              [attr.aria-describedby]="describedBy()"
              (input)="onHexInput($event)"
              (blur)="onHexBlur()"
            />
          }
          @if (showClear()) {
            <button
              type="button"
              class="emr-color-clear"
              data-emr-print="hide"
              [attr.aria-label]="'Clear ' + (label() || 'color')"
              (click)="clearColor()"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M18 6 6 18" />
                <path d="M6 6l12 12" />
              </svg>
              <span>Clear</span>
            </button>
          }
        </div>
      }

      @if (error()) {
        <span class="emr-field__error" role="alert" [id]="resolvedId() + '-error'">{{ error() }}</span>
      }
      @if (warning() && !isInvalid()) {
        <span class="emr-field__warning" role="status" [id]="resolvedId() + '-warning'">{{ warning() }}</span>
      }
      @if (hint()) {
        <span class="emr-field__hint" [id]="resolvedId() + '-hint'">{{ hint() }}</span>
      }
    </div>
  `,
})
export class EmrColorPickerComponent implements AfterViewChecked {
  readonly controlId = input<string>();
  readonly label = input<string>('Color');
  readonly labelHidden = input(false, { transform: booleanAttribute });
  readonly value = input<string | null>(null);
  readonly swatches = input<readonly EmrColorSwatch[]>(DEFAULT_CLINICAL_COLOR_SWATCHES);
  readonly allowCustomHex = input(true, { transform: booleanAttribute });
  readonly clearable = input(true, { transform: booleanAttribute });
  readonly size = input<'sm' | 'md'>('md');
  readonly required = input(false, { transform: booleanAttribute });
  readonly readOnly = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly invalid = input(false, { transform: booleanAttribute });
  readonly hint = input<string>('');
  readonly warning = input<string>('');
  readonly error = input<string>('');

  readonly valueChange = output<string | null>();
  readonly cleared = output<void>();
  readonly focused = output<void>();
  readonly blurred = output<void>();

  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly fallbackId = `emr-color-picker-${++nextWave2NavId}`;
  readonly resolvedId = computed(() => this.controlId() || this.fallbackId);

  protected readonly hexDraft = signal('');
  protected readonly draftInvalid = signal(false);
  private isFocusWithin = false;

  protected readonly normalizedValue = computed(() => normalizeHexColor(this.value()));
  protected readonly isInvalid = computed(() => Boolean(this.invalid() || this.error()));
  protected readonly tabStopIndex = computed(() =>
    resolveColorSwatchTabStopIndex(this.swatches(), this.value(), this.disabled()),
  );
  protected readonly showClear = computed(() =>
    canClearEmrColorPicker({
      clearable: this.clearable(),
      value: this.value(),
      disabled: this.disabled(),
      readOnly: this.readOnly(),
    }),
  );

  protected readonly describedBy = computed(() => {
    const id = this.resolvedId();
    const ids: string[] = [];
    if (this.error()) ids.push(`${id}-error`);
    if (this.warning() && !this.isInvalid()) ids.push(`${id}-warning`);
    if (this.hint()) ids.push(`${id}-hint`);
    return ids.length ? ids.join(' ') : null;
  });

  private readonly hexRef = viewChild<ElementRef<HTMLInputElement>>('hexInput');
  private readonly swatchBtns = viewChildren<ElementRef<HTMLButtonElement>>('swatchBtn');
  private needsDomSync = false;

  constructor() {
    effect(() => {
      const v = this.value();
      const locked = this.readOnly() || this.disabled();
      const expected = normalizeHexColor(v) ?? v ?? '';
      if (locked || !this.draftInvalid()) {
        this.hexDraft.set(expected);
        this.draftInvalid.set(false);
        this.needsDomSync = true;
      }
    });
  }

  ngAfterViewChecked(): void {
    if (this.needsDomSync) {
      this.needsDomSync = false;
      this.syncDom();
    }
  }

  protected onFocusIn(): void {
    if (!this.isFocusWithin) {
      this.isFocusWithin = true;
      this.focused.emit();
    }
  }

  protected onFocusOut(event: FocusEvent): void {
    const nextTarget = event.relatedTarget as Node | null;
    if (nextTarget && this.hostRef.nativeElement.contains(nextTarget)) return;
    if (this.isFocusWithin) {
      this.isFocusWithin = false;
      this.blurred.emit();
    }
  }

  protected swatchTabIndex(idx: number): number {
    if (this.disabled()) return -1;
    return idx === this.tabStopIndex() ? 0 : -1;
  }

  protected contrastTone(hex: string): 'light' | 'dark' {
    return getContrastCheckTone(hex);
  }

  protected isSelectedSwatch(swatchHex: string): boolean {
    const active = this.normalizedValue();
    const swatchNorm = normalizeHexColor(swatchHex);
    return Boolean(active && swatchNorm && active === swatchNorm);
  }

  protected selectColor(hex: string): void {
    if (this.readOnly() || this.disabled()) return;
    const normalized = normalizeHexColor(hex) ?? hex;
    this.hexDraft.set(normalized);
    this.draftInvalid.set(false);
    this.scheduleDomSync();
    this.valueChange.emit(normalized);
  }

  protected onSwatchKeydown(index: number, event: KeyboardEvent): void {
    if (
      event.key !== 'ArrowLeft' &&
      event.key !== 'ArrowRight' &&
      event.key !== 'ArrowUp' &&
      event.key !== 'ArrowDown' &&
      event.key !== 'Home' &&
      event.key !== 'End'
    ) {
      return;
    }
    const nextIdx = moveColorSwatchFocusIndex(this.swatches(), index, event.key, this.disabled());
    if (nextIdx < 0) return;
    event.preventDefault();
    this.swatchBtns()[nextIdx]?.nativeElement.focus();
    const targetSwatch = this.swatches()[nextIdx];
    if (targetSwatch && !this.readOnly() && !this.disabled()) {
      this.selectColor(targetSwatch.value);
    }
  }

  protected onHexInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    if (this.readOnly() || this.disabled()) {
      this.syncDom();
      return;
    }
    const raw = target.value;
    this.hexDraft.set(raw);
    if (!raw.trim()) {
      this.draftInvalid.set(false);
      if (this.clearable()) {
        this.valueChange.emit(null);
        this.cleared.emit();
      }
      return;
    }
    const normalized = normalizeHexColor(raw);
    if (normalized) {
      this.draftInvalid.set(false);
      this.valueChange.emit(normalized);
    } else {
      this.draftInvalid.set(true);
    }
  }

  protected onHexBlur(): void {
    const expected = this.normalizedValue() ?? this.value() ?? '';
    this.hexDraft.set(expected);
    this.draftInvalid.set(false);
    this.syncDom();
  }

  protected clearColor(): void {
    if (this.readOnly() || this.disabled()) return;
    this.hexDraft.set('');
    this.draftInvalid.set(false);
    this.scheduleDomSync();
    this.valueChange.emit(null);
    this.cleared.emit();
  }

  private scheduleDomSync(): void {
    this.needsDomSync = true;
    queueMicrotask(() => {
      if (this.needsDomSync) {
        this.needsDomSync = false;
        this.syncDom();
      }
    });
  }

  protected syncDom(): void {
    const el = this.hexRef()?.nativeElement;
    if (!el) return;
    const expected = this.hexDraft();
    if (el.value !== expected) el.value = expected;
  }
}

@Component({
  selector: 'emr-copy-button',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `
    <span class="emr-chip-row" [id]="resolvedId()">
      <button
        type="button"
        [class]="
          'emr-button emr-copy-button emr-button--' +
          variant() +
          (size() === 'sm' ? ' emr-button--small' : size() === 'lg' ? ' emr-button--large' : '') +
          (copiedState() ? ' emr-copy-button--copied' : '') +
          (failedState() ? ' emr-copy-button--failed' : '') +
          (iconOnly() ? ' emr-copy-button--icon-only' : '')
        "
        [disabled]="!canCopy()"
        [attr.data-copied]="copiedState() ? 'true' : 'false'"
        [attr.data-copy-state]="failedState() ? 'failed' : copiedState() ? 'copied' : 'idle'"
        [attr.aria-label]="resolvedAriaLabel()"
        (click)="onCopy()"
        (focus)="focused.emit()"
        (blur)="blurred.emit()"
      >
        @if (copiedState()) {
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
        } @else if (failedState()) {
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M18 6 6 18" />
            <path d="M6 6l12 12" />
          </svg>
        } @else {
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M9 9h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2z" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
        }
        @if (!iconOnly()) {
          <span class="emr-copy-button__label">
            <span>{{ displayLabel() }}</span>
            <!-- Every feedback label is laid out at zero height so the control keeps one width. -->
            <span class="emr-copy-button__sizer" aria-hidden="true">{{ label() || 'Copy' }}</span>
            <span class="emr-copy-button__sizer" aria-hidden="true">{{ copiedLabel() || 'Copied' }}</span>
            <span class="emr-copy-button__sizer" aria-hidden="true">{{ failedLabel() || 'Copy failed' }}</span>
          </span>
        }
      </button>
      <span class="emr-sr-only" role="status" aria-live="polite">
        <!-- A new node per outcome so a repeated message is announced again. -->
        @for (outcome of [outcomeSeq()]; track outcome) {
          <span>{{ statusText() }}</span>
        }
      </span>
    </span>
  `,
})
export class EmrCopyButtonComponent {
  readonly controlId = input<string>();
  readonly value = input.required<string>();
  readonly label = input<string>('Copy');
  readonly copiedLabel = input<string>('Copied');
  /** Shown and announced after a failed copy. */
  readonly failedLabel = input<string>('Copy failed');
  readonly iconOnly = input(false, { transform: booleanAttribute });
  readonly ariaLabel = input<string | undefined>(undefined);
  readonly variant = input<'primary' | 'secondary' | 'outline' | 'ghost'>('outline');
  readonly size = input<'sm' | 'md' | 'lg'>('sm');
  /** Feedback reset delay; `0` keeps the feedback until the next copy or `value` change. */
  readonly feedbackDurationMs = input<number>(2000);
  readonly disabled = input(false, { transform: booleanAttribute });
  /** Overrides the Angular CDK clipboard; return or resolve `false`, throw or reject to report failure. */
  readonly clipboardWriter = input<EmrClipboardWriter | undefined>(undefined);

  /** Emits once per effective copy, only after the clipboard write succeeded. */
  readonly copied = output<string>();
  /** Emits once per effective copy attempt that did not reach the clipboard. */
  readonly copyFailed = output<EmrCopyFailure>();
  readonly focused = output<void>();
  readonly blurred = output<void>();

  private readonly clipboard = inject(Clipboard, { optional: true });
  private readonly destroyRef = inject(DestroyRef);
  private readonly fallbackId = `emr-copy-button-${++nextWave2NavId}`;
  readonly resolvedId = computed(() => this.controlId() || this.fallbackId);

  protected readonly feedback = signal<'idle' | 'copied' | 'failed'>('idle');
  protected readonly outcomeSeq = signal(0);
  protected readonly copiedState = computed(() => this.feedback() === 'copied');
  protected readonly failedState = computed(() => this.feedback() === 'failed');
  private copyTimer: ReturnType<typeof setTimeout> | null = null;
  // Bumped on every activation, value/disabled change and destroy: a late write result is ignored.
  private requestId = 0;

  protected readonly canCopy = computed(() => canCopyEmrValue(this.value(), this.disabled()));
  protected readonly displayLabel = computed(() =>
    formatCopyButtonLabel(
      this.copiedState(),
      this.label(),
      this.copiedLabel(),
      this.failedState(),
      this.failedLabel(),
    ),
  );
  protected readonly statusText = computed(() =>
    this.copiedState() ? this.copiedLabel() : this.failedState() ? this.failedLabel() : '',
  );
  protected readonly resolvedAriaLabel = computed(
    () => this.ariaLabel() || this.displayLabel(),
  );

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.requestId += 1;
      this.clearCopyTimer();
    });
    effect(() => {
      this.value();
      this.canCopy();
      this.requestId += 1;
      this.clearCopyTimer();
      this.feedback.set('idle');
    });
  }

  protected onCopy(): void {
    const text = this.value();
    if (!canCopyEmrValue(text, this.disabled())) return;
    const request = ++this.requestId;
    this.clearCopyTimer();
    const clipboard = this.clipboard;
    const writer = this.clipboardWriter() ?? (clipboard ? (t: string) => clipboard.copy(t) : undefined);
    void runEmrClipboardCopy(text, writer).then(result => {
      if (request !== this.requestId) return;
      this.feedback.set(result.ok ? 'copied' : 'failed');
      this.outcomeSeq.update(seq => seq + 1);
      if (result.ok) this.copied.emit(text);
      else this.copyFailed.emit({ value: text, reason: result.reason });
      const duration = resolveCopyFeedbackDurationMs(this.feedbackDurationMs());
      if (duration > 0) {
        this.copyTimer = setTimeout(() => {
          this.copyTimer = null;
          this.feedback.set('idle');
        }, duration);
      }
    });
  }

  private clearCopyTimer(): void {
    if (this.copyTimer !== null) {
      clearTimeout(this.copyTimer);
      this.copyTimer = null;
    }
  }
}
