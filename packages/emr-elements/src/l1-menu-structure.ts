import { html, nothing, type ReactiveController, type ReactiveControllerHost } from 'lit';
import {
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
  type EmrMenuCheckedChange,
  type EmrMenuEntry,
  type EmrMenuGroup,
  type EmrMenuItem,
  type EmrMenuRadioGroup,
  type EmrMenuRow,
  type EmrMenuSubmenu,
  type EmrSubmenuPlacement,
} from '@drguptavivek/emr-controller';
import { asLitIcon, renderEmrSvgIcon } from './icons.js';

/** Structured menu levels (groups, checkbox/radio rows, one submenu level) shared by EmrMenu and EmrSplitButton. */
const LIT_MENU_BACK_ROW_ID = 'emr-menu-back';

type LitMenuStructureHost = ReactiveControllerHost & HTMLElement & {
  items: readonly EmrMenuEntry[];
  openSubmenuId: string | null | undefined;
};

interface LitMenuStructureOptions {
  /** Root panel open and openable (the displayed state, not the request). */
  readonly rootOpen: () => boolean;
  readonly gate: () => { readonly disabled?: boolean; readonly readOnly?: boolean; readonly loading?: boolean };
  /** The component's existing action path: request close, then emit itemSelected. */
  readonly onSelect: (item: EmrMenuItem) => void;
}

interface LitMenuPendingFocus {
  /** Submenu id to focus into once displayed, or null to return to `triggerId` once hidden. */
  readonly into: string | null;
  readonly triggerId: string;
  readonly from: Element;
}

/**
 * Owns the transient submenu state of a structured menu: the uncontrolled submenu id, the
 * hover timer, submenu placement (flyout or drill-in) and focus that waits for host acceptance.
 * Root open state and its focus rules stay in the component.
 */
export class LitMenuStructure implements ReactiveController {
  private localSubmenuId: string | null = null;
  placement: EmrSubmenuPlacement | null = null;
  private placedFor: string | null = null;
  private lastPanelWidth = 0;
  private hoverTimer: ReturnType<typeof setTimeout> | undefined;
  private pendingFocus: LitMenuPendingFocus | null = null;
  private wasRootOpen = false;
  private levelKey: string | null = null;
  /** True while a render shows, hides or swaps a submenu level, so the removed row's focusout is not a dismissal. */
  swappingLevel = false;

  constructor(
    private readonly host: LitMenuStructureHost,
    private readonly options: LitMenuStructureOptions,
  ) {
    host.addController(this);
  }

  private readonly onViewportChange = () => this.updatePlacement();

  hostConnected(): void {
    this.host.ownerDocument.defaultView?.addEventListener('resize', this.onViewportChange);
    this.host.ownerDocument.defaultView?.addEventListener('scroll', this.onViewportChange, true);
  }

  hostDisconnected(): void {
    this.host.ownerDocument.defaultView?.removeEventListener('resize', this.onViewportChange);
    this.host.ownerDocument.defaultView?.removeEventListener('scroll', this.onViewportChange, true);
    this.cancelHover();
  }

  private get heldId(): string | null {
    return this.host.openSubmenuId !== undefined ? this.host.openSubmenuId : this.localSubmenuId;
  }

  /** The submenu currently displayed, or null. */
  get submenu(): EmrMenuSubmenu | null {
    return this.options.rootOpen() ? findEmrMenuSubmenu(this.host.items, this.heldId) : null;
  }

  get drill(): boolean {
    return this.submenu !== null && this.placement?.mode === 'drill';
  }

  hostUpdate(): void {
    const submenu = this.submenu;
    if (submenu && this.placedFor !== submenu.id) {
      this.placedFor = submenu.id;
      this.placement = this.measure(submenu.id);
    } else if (!submenu) {
      this.placedFor = null;
      this.placement = null;
    }
    const levelKey = submenu && this.placement ? `${submenu.id}:${this.placement.mode}` : null;
    this.swappingLevel = levelKey !== this.levelKey;
    this.levelKey = levelKey;
  }

  hostUpdated(): void {
    const rootOpen = this.options.rootOpen();
    if (this.wasRootOpen && !rootOpen) {
      this.cancelHover();
      this.pendingFocus = null;
      const held = this.heldId;
      this.localSubmenuId = null;
      if (held !== null) this.emitSubmenuChange(null);
    }
    this.wasRootOpen = rootOpen;
    if (rootOpen) {
      this.updatePlacement();
      this.applyPendingFocus();
    }
    this.swappingLevel = false;
  }

  /** Request a submenu change. Emits only when it differs from the displayed submenu. */
  request(next: string | null, focusFrom?: Element | null): void {
    this.cancelHover();
    const displayed = this.submenu?.id ?? null;
    if (focusFrom) this.pendingFocus = { into: next, triggerId: next ?? displayed ?? '', from: focusFrom };
    if (displayed === next) {
      this.applyPendingFocus();
      return;
    }
    if (this.host.openSubmenuId === undefined) this.localSubmenuId = next;
    this.emitSubmenuChange(next);
    this.host.requestUpdate();
  }

  activate(rowId: string, from: Element | null): void {
    const activation = resolveEmrMenuActivation(this.host.items, rowId, this.options.gate());
    if (activation.type === 'select') this.options.onSelect(activation.item);
    else if (activation.type === 'check') {
      this.host.dispatchEvent(new CustomEvent<EmrMenuCheckedChange>('checkedChange', {
        detail: activation.change, bubbles: true, composed: true,
      }));
    } else if (activation.type === 'open-submenu') this.request(activation.submenuId, from);
  }

  rowKeydown(event: KeyboardEvent, rowId: string, level: 'root' | 'sub'): void {
    const target = event.currentTarget as HTMLElement;
    const submenu = this.submenu;
    const levelRows = level === 'root' ? getEmrMenuRows(this.host.items) : getEmrMenuRows(submenu?.items ?? []);
    const rows: readonly EmrMenuRow[] = level === 'sub' && this.drill
      ? [{ id: LIT_MENU_BACK_ROW_ID, kind: 'action', label: '', disabled: false }, ...levelRows]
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
    if (event.pointerType !== 'mouse' || level !== 'root' || this.drill || row.disabled) return;
    this.cancelHover();
    const displayed = this.submenu?.id ?? null;
    let target: string | null;
    if (row.kind === 'submenu') {
      if (displayed === row.id) return;
      target = row.id;
    } else {
      if (displayed === null) return;
      target = null;
    }
    if (target !== null && this.wouldDrill(target)) return;
    this.hoverTimer = setTimeout(() => {
      this.hoverTimer = undefined;
      const active = this.host.shadowRoot?.activeElement ?? null;
      const focusInSubmenu = target === null && active !== null &&
        Boolean(active.closest('.menu-list--submenu'));
      this.request(target, focusInSubmenu ? active : null);
    }, EMR_MENU_SUBMENU_HOVER_DELAY_MS);
  }

  cancelHover(): void {
    if (this.hoverTimer) clearTimeout(this.hoverTimer);
    this.hoverTimer = undefined;
  }

  private emitSubmenuChange(next: string | null): void {
    this.host.dispatchEvent(new CustomEvent<string | null>('openSubmenuIdChange', { detail: next, bubbles: true, composed: true }));
  }

  private rtl(): boolean {
    return this.host.ownerDocument.defaultView?.getComputedStyle(this.host).direction === 'rtl';
  }

  private rootPanel(): HTMLElement | null {
    return this.host.shadowRoot?.querySelector<HTMLElement>('.menu-list:not(.menu-list--submenu)') ?? null;
  }

  private findRow(id: string): HTMLElement | null {
    const root = this.host.shadowRoot;
    if (!root) return null;
    if (id === LIT_MENU_BACK_ROW_ID) return root.querySelector<HTMLElement>('[data-menu-back="true"]');
    return Array.from(root.querySelectorAll<HTMLElement>('[data-item-id]')).find(el => el.dataset['itemId'] === id) ?? null;
  }

  private focusRow(id: string): void {
    this.findRow(id)?.focus();
  }

  private measure(submenuId: string): EmrSubmenuPlacement | null {
    const view = this.host.ownerDocument.defaultView;
    const rootPanel = this.rootPanel();
    if (!view || !rootPanel) return null;
    const subPanel = this.host.shadowRoot?.querySelector<HTMLElement>('.menu-list--submenu') ?? null;
    if (subPanel) this.lastPanelWidth = subPanel.scrollWidth;
    const trigger = this.drill ? null : this.findRow(submenuId);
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

  private wouldDrill(submenuId: string): boolean {
    return this.measure(submenuId)?.mode === 'drill';
  }

  private updatePlacement(): void {
    const submenu = this.submenu;
    if (!submenu) return;
    const next = this.measure(submenu.id);
    if (!next) return;
    const previous = this.placement;
    const same = previous?.mode === next.mode && (next.mode === 'drill' || (
      previous.mode === 'flyout' && previous.top === next.top && previous.left === next.left &&
      previous.width === next.width && previous.maxHeight === next.maxHeight
    ));
    if (!same) {
      this.placement = next;
      this.host.requestUpdate();
    }
  }

  private focusLost(from: Element): boolean {
    const root = this.host.shadowRoot;
    if (root?.activeElement === from) return true;
    if (from.isConnected || root?.activeElement) return false;
    const active = this.host.ownerDocument.activeElement;
    return !active || active === this.host.ownerDocument.body || active === this.host;
  }

  private applyPendingFocus(): void {
    const pending = this.pendingFocus;
    if (!pending) return;
    const submenu = this.submenu;
    if (pending.into !== null) {
      if (submenu?.id !== pending.into || !this.placement) return;
      this.pendingFocus = null;
      if (!this.focusLost(pending.from)) return;
      const first = this.drill ? LIT_MENU_BACK_ROW_ID : moveEmrMenuFocusId(getEmrMenuRows(submenu.items), null, 'Home');
      if (first) this.focusRow(first);
    } else {
      if (submenu) return;
      this.pendingFocus = null;
      if (this.focusLost(pending.from)) this.focusRow(pending.triggerId);
    }
  }
}

interface LitMenuLevelContext {
  readonly panelId: string;
  readonly level: 'root' | 'sub';
  /** Menu rows are tabindex -1; Split Button rows keep their default. */
  readonly rowTabIndex: boolean;
  readonly openSubmenuId: string | null;
  readonly openSubmenuPanelId: string | null;
  readonly structure: LitMenuStructure;
}

function renderLitMenuCheckGlyph(radio: boolean) {
  return radio
    ? html`<svg width="16" height="16" viewBox="0 0 16 16" focusable="false"><circle cx="8" cy="8" r="4" fill="currentColor"></circle></svg>`
    : html`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
}

/** Render one menu level: groups with labels, separators from `dividerBefore`, and every row kind. */
export function renderLitMenuLevel(level: readonly EmrMenuEntry[], ctx: LitMenuLevelContext) {
  const rows = getEmrMenuRows(level);
  const hasIndicator = emrMenuLevelHasIndicator(level);
  let rowIndex = 0;
  const separator = (show: boolean | undefined) => show ? html`<div class="menu-divider" role="separator"></div>` : nothing;
  const renderRow = (entry: { readonly id: string; readonly label: string; readonly description?: string; readonly shortcut?: string; readonly icon?: string; readonly tone?: 'default' | 'danger' }) => {
    const row = rows.find(candidate => candidate.id === entry.id)!;
    const index = rowIndex++;
    const isSubmenu = row.kind === 'submenu';
    const isOpen = isSubmenu && ctx.openSubmenuId === row.id;
    const checkable = row.kind === 'checkbox' || row.kind === 'radio';
    const icon = asLitIcon(entry.icon);
    const role = row.kind === 'checkbox' ? 'menuitemcheckbox' : row.kind === 'radio' ? 'menuitemradio' : 'menuitem';
    return html`<button
      type="button"
      role=${role}
      part="menu-item"
      id=${isSubmenu ? `${ctx.panelId}-item-${row.id}` : nothing}
      data-item-id=${row.id}
      data-item-index=${String(index)}
      tabindex=${ctx.rowTabIndex ? '-1' : nothing}
      class=${`menu-item${entry.tone === 'danger' ? ' menu-item--danger' : ''}${isOpen ? ' menu-item--open' : ''}`}
      ?disabled=${row.disabled}
      aria-disabled=${row.disabled ? 'true' : nothing}
      aria-checked=${checkable ? String(Boolean(row.checked)) : nothing}
      aria-haspopup=${isSubmenu ? 'menu' : nothing}
      aria-expanded=${isSubmenu ? String(isOpen) : nothing}
      aria-controls=${isOpen && ctx.openSubmenuPanelId ? ctx.openSubmenuPanelId : nothing}
      @keydown=${(e: KeyboardEvent) => ctx.structure.rowKeydown(e, row.id, ctx.level)}
      @click=${(e: MouseEvent) => ctx.structure.activate(row.id, e.currentTarget as Element)}
      @pointerenter=${(e: PointerEvent) => ctx.structure.rowPointerEnter(e, row, ctx.level)}
      @pointerleave=${() => ctx.structure.cancelHover()}
    >
      <span class="menu-item-lead">
        ${hasIndicator ? html`<span class="menu-indicator" aria-hidden="true">${checkable && row.checked ? renderLitMenuCheckGlyph(row.kind === 'radio') : nothing}</span>` : nothing}
        ${icon ? html`<span class="menu-item-icon" aria-hidden="true">${renderEmrSvgIcon(icon, 15)}</span>` : nothing}
        <span class="row-copy">
          <span>${entry.label}</span>
          ${entry.description ? html`<span class="row-desc">${entry.description}</span>` : nothing}
        </span>
      </span>
      ${entry.shortcut ? html`<kbd class="menu-shortcut" aria-hidden="true">${entry.shortcut}</kbd>` : nothing}
      ${isSubmenu ? html`<span class="menu-submenu-chevron" aria-hidden="true">${renderEmrSvgIcon('chevron-right', 14)}</span>` : nothing}
    </button>`;
  };
  const renderGroup = (id: string, label: string, labelHidden: boolean | undefined, children: unknown) => {
    const labelId = `${ctx.panelId}-group-${id}`;
    return html`<div class="menu-group" role="group" aria-labelledby=${labelId}>
      <div id=${labelId} class=${labelHidden ? 'menu-group-label sr-only' : 'menu-group-label'} part="menu-group-label">${label}</div>
      ${children}
    </div>`;
  };
  return level.map(entry => {
    const kind = getEmrMenuEntryKind(entry);
    if (kind === 'group') {
      const group = entry as EmrMenuGroup;
      return html`${separator(group.dividerBefore)}${renderGroup(group.id, group.label, group.labelHidden, group.items.map(child =>
        html`${separator(child.dividerBefore)}${renderRow(child as EmrMenuItem)}`))}`;
    }
    if (kind === 'radio-group') {
      const radio = entry as EmrMenuRadioGroup;
      return html`${separator(radio.dividerBefore)}${renderGroup(radio.id, radio.label, radio.labelHidden, radio.options.map(option => renderRow(option)))}`;
    }
    return html`${separator(entry.dividerBefore)}${renderRow(entry as EmrMenuItem)}`;
  });
}

/** Drill-in header: "Back, <label>" row and its separator. */
export function renderLitMenuBackRow(submenu: EmrMenuSubmenu, structure: LitMenuStructure, rowTabIndex: boolean) {
  return html`<button
      type="button"
      role="menuitem"
      part="menu-item"
      class="menu-item menu-back"
      data-menu-back="true"
      tabindex=${rowTabIndex ? '-1' : nothing}
      aria-label=${`Back, ${submenu.label}`}
      @keydown=${(e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
          e.preventDefault();
          e.stopPropagation();
          structure.request(null, e.currentTarget as Element);
          return;
        }
        structure.rowKeydown(e, LIT_MENU_BACK_ROW_ID, 'sub');
      }}
      @click=${(e: MouseEvent) => structure.request(null, e.currentTarget as Element)}
    >
      <span class="menu-item-lead">
        <span class="menu-item-icon menu-back-chevron" aria-hidden="true">${renderEmrSvgIcon('chevron-left', 14)}</span>
        <span class="menu-back-label">${submenu.label}</span>
      </span>
    </button>
    <div class="menu-divider" role="separator"></div>`;
}

/** 14. EmrMenu (`emr-menu`) */
