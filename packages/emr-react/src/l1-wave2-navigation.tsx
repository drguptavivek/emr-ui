'use client';

import type {
  EmrAccordionItem,
  EmrBreadcrumbItem,
  EmrCollapsedBreadcrumbs,
  EmrClipboardWriter,
  EmrColorSwatch,
  EmrCopyFailure,
  EmrMenuCheckboxItem,
  EmrMenuCheckedChange,
  EmrMenuEntry,
  EmrMenuGroup,
  EmrMenuItem,
  EmrMenuRadioGroup,
  EmrMenuRadioOption,
  EmrMenuRow,
  EmrMenuSubmenu,
  EmrMenuSubmenuEntry,
  EmrSubmenuPlacement,
} from '@drguptavivek/emr-controller';
import { type ComponentRef, Fragment, type ReactNode, type RefObject, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  I18nManager,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableStateCallbackType,
} from 'react-native';
import { isEmrIconName, SvgIcon } from './icons';
import { ActionMenuViewport, useNativeActionMenuFocus } from './l1-native-action-menu';
import { ButtonLoadingIndicator } from './l1-button-loading-indicator';
import { FieldChrome, type FieldValidationLine } from './l1-field-chrome';
import { webProps, type WebKeyEvent } from './l1-interactive-shared';
import {
  canClearEmrColorPicker,
  canCopyEmrValue,
  canOpenEmrMenu,
  getEmrMenuPlacement,
  canOpenEmrSplitMenu,
  resolveEmrMenuActivation,
  canSelectEmrBreadcrumb,
  canToggleAccordionItem,
  canTriggerEmrSplitPrimary,
  collapseBreadcrumbs,
  DEFAULT_CLINICAL_COLOR_SWATCHES,
  EMR_MENU_SUBMENU_HOVER_DELAY_MS,
  emrMenuLevelHasIndicator,
  findEmrMenuSubmenu,
  findEmrMenuTypeaheadId,
  formatCopyButtonLabel,
  getEmrMenuEntryKind,
  getEmrMenuHorizontalIntent,
  getEmrMenuRows,
  getEmrSubmenuPlacement,
  getContrastCheckTone,
  moveAccordionFocusIndex,
  moveColorSwatchFocusIndex,
  moveEmrMenuFocusId,
  normalizeHexColor,
  resolveAccordionExpandedIds,
  resolveColorSwatchTabStopIndex,
  resolveCopyFeedbackDurationMs,
  runEmrClipboardCopy,
  toggleAccordionId,
  writeEmrWebClipboard,
} from './l1-wave2.logic';
import { EmrBadgeView, resolveButtonPalette, type EmrButtonVariant } from './primitives';
import { focusRing, fontFamily, fontWeight, useEmrTheme } from './theme';

type PressState = PressableStateCallbackType & { focused?: boolean; hovered?: boolean };

export type {
  EmrAccordionItem,
  EmrBreadcrumbItem,
  EmrCollapsedBreadcrumbs,
  EmrColorSwatch,
  EmrMenuCheckboxItem,
  EmrMenuCheckedChange,
  EmrMenuEntry,
  EmrMenuGroup,
  EmrMenuItem,
  EmrMenuRadioGroup,
  EmrMenuRadioOption,
  EmrMenuSubmenu,
  EmrMenuSubmenuEntry,
};

function focusNodeRef(node: unknown): void {
  (node as { focus?: () => void } | null | undefined)?.focus?.();
}

function containsDomNode(container: unknown, target: unknown): boolean {
  const el = container as { contains?: (n: unknown) => boolean } | null | undefined;
  return Boolean(el && typeof el.contains === 'function' && el.contains(target));
}

function placeEmrMenu(anchor: HTMLElement, panel: HTMLElement, align: 'start' | 'end') {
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

function useAnchoredMenuPosition(
  anchorRef: RefObject<ComponentRef<typeof View> | null>,
  panelRef: RefObject<ComponentRef<typeof View> | null>,
  open: boolean,
  align: 'start' | 'end',
): ReturnType<typeof placeEmrMenu> | null {
  const [placement, setPlacement] = useState<ReturnType<typeof placeEmrMenu> | null>(null);
  useLayoutEffect(() => {
    if (!open || Platform.OS !== 'web' || typeof window === 'undefined') {
      setPlacement(null);
      return;
    }
    const place = () => {
      const anchor = anchorRef.current as unknown as HTMLElement | null;
      const panel = panelRef.current as unknown as HTMLElement | null;
      if (!anchor || !panel) return;
      const next = placeEmrMenu(anchor, panel, align);
      setPlacement(previous =>
        previous && previous.top === next.top && previous.left === next.left &&
          previous.width === next.width && previous.maxHeight === next.maxHeight
          ? previous
          : next,
      );
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    const panel = panelRef.current as unknown as HTMLElement | null;
    const observer = typeof ResizeObserver === 'undefined' || !panel ? null : new ResizeObserver(place);
    if (observer && panel) observer.observe(panel);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      observer?.disconnect();
    };
  }, [align, anchorRef, open, panelRef]);
  return placement;
}

function renderOptionalSvgIcon(name: string | undefined, size: number, color: string) {
  if (!name || !isEmrIconName(name)) return null;
  return <SvgIcon name={name} size={size} color={color} />;
}

// ─────────────────────────────────────────────────────────────
// Structured menu levels shared by EmrMenu and EmrSplitButton
// ─────────────────────────────────────────────────────────────

const EMR_MENU_BACK_ROW_ID = 'emr-menu-back';
const EMR_MENU_DRILL: EmrSubmenuPlacement = { mode: 'drill' };
type MenuRowKeyEvent = WebKeyEvent & {
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  stopPropagation?: () => void;
  currentTarget?: unknown;
};

interface EmrMenuStructureOptions {
  readonly items: readonly EmrMenuEntry[];
  readonly openSubmenuId: string | null | undefined;
  /** Root panel displayed (open and openable). */
  readonly rootOpen: boolean;
  readonly gate: { readonly disabled?: boolean; readonly readOnly?: boolean; readonly loading?: boolean };
  readonly rootPanelRef: RefObject<ComponentRef<typeof View> | null>;
  /** The component's existing action path: request close, then emit itemSelected. */
  readonly onSelect: (item: EmrMenuItem) => void;
  readonly onCheckedChange?: (change: EmrMenuCheckedChange) => void;
  readonly onOpenSubmenuIdChange?: (id: string | null) => void;
}

interface EmrMenuPendingFocus {
  /** Submenu id to focus into once displayed, or null to return to `triggerId` once hidden. */
  readonly into: string | null;
  readonly triggerId: string;
  readonly from: HTMLElement;
}

function sameSubmenuPlacement(a: EmrSubmenuPlacement, b: EmrSubmenuPlacement): boolean {
  if (a.mode === 'drill' || b.mode === 'drill') return a.mode === b.mode;
  return a.top === b.top && a.left === b.left && a.width === b.width && a.maxHeight === b.maxHeight && a.side === b.side;
}

/**
 * Transient submenu state of a structured menu: the uncontrolled submenu id, hover timer,
 * flyout/drill placement and focus that waits for host acceptance. Mirrors Lit `LitMenuStructure`;
 * root open state and its focus rules stay in the component.
 */
function useEmrMenuStructure(options: EmrMenuStructureOptions) {
  const isWeb = Platform.OS === 'web';
  const [localSubmenuId, setLocalSubmenuId] = useState<string | null>(null);
  const [placement, setPlacement] = useState<{ readonly id: string; readonly value: EmrSubmenuPlacement } | null>(null);
  const [rtl, setRtl] = useState(I18nManager.isRTL);
  const rowRefs = useRef(new Map<string, unknown>());
  const backRowRef = useRef<unknown>(null);
  const subPanelRef = useRef<ComponentRef<typeof View> | null>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingFocusRef = useRef<EmrMenuPendingFocus | null>(null);
  const lastPanelWidthRef = useRef(0);
  const wasRootOpenRef = useRef(options.rootOpen);
  const committedLevelKeyRef = useRef<string | null>(null);
  /** True while a render swaps the displayed level, so the removed row's blur is not a dismissal. */
  const swappingLevelRef = useRef(false);

  const controlled = options.openSubmenuId !== undefined;
  const heldId = controlled ? options.openSubmenuId ?? null : localSubmenuId;
  const submenu = options.rootOpen ? findEmrMenuSubmenu(options.items, heldId) : null;
  const resolvedPlacement = !submenu ? null : !isWeb ? EMR_MENU_DRILL : placement?.id === submenu.id ? placement.value : null;
  const drill = resolvedPlacement?.mode === 'drill';
  const levelKey = submenu && resolvedPlacement ? `${submenu.id}:${resolvedPlacement.mode}` : null;
  swappingLevelRef.current = levelKey !== committedLevelKeyRef.current;

  const cancelHover = () => {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = null;
  };

  const focusRow = (id: string) => focusNodeRef(id === EMR_MENU_BACK_ROW_ID ? backRowRef.current : rowRefs.current.get(id));

  const measure = (submenuId: string): EmrSubmenuPlacement | null => {
    const rootPanel = options.rootPanelRef.current as unknown as HTMLElement | null;
    const view = rootPanel?.ownerDocument?.defaultView;
    if (!rootPanel || !view) return null;
    const subPanel = subPanelRef.current as unknown as HTMLElement | null;
    if (subPanel) lastPanelWidthRef.current = subPanel.scrollWidth;
    const trigger = rowRefs.current.get(submenuId) as HTMLElement | undefined;
    return getEmrSubmenuPlacement({
      anchor: trigger?.getBoundingClientRect?.() ?? { top: 0, bottom: 0 },
      rootPanel: rootPanel.getBoundingClientRect(),
      viewportWidth: view.innerWidth,
      viewportHeight: view.innerHeight,
      panelWidth: lastPanelWidthRef.current,
      panelHeight: subPanel?.scrollHeight ?? 0,
      rtl: view.getComputedStyle(rootPanel).direction === 'rtl',
    });
  };

  const place = (submenuId: string) => {
    const next = measure(submenuId);
    if (!next) return;
    setPlacement(previous =>
      previous && previous.id === submenuId && sameSubmenuPlacement(previous.value, next) ? previous : { id: submenuId, value: next });
  };

  const focusLost = (from: HTMLElement): boolean => {
    const doc = from.ownerDocument;
    if (doc.activeElement === from) return true;
    if (from.isConnected) return false;
    return !doc.activeElement || doc.activeElement === doc.body;
  };

  const applyPendingFocus = () => {
    const pending = pendingFocusRef.current;
    if (!pending) return;
    if (pending.into !== null) {
      if (submenu?.id !== pending.into || !resolvedPlacement) return;
      pendingFocusRef.current = null;
      if (!focusLost(pending.from)) return;
      const first = drill ? EMR_MENU_BACK_ROW_ID : moveEmrMenuFocusId(getEmrMenuRows(submenu.items), null, 'Home');
      if (first) focusRow(first);
    } else {
      if (submenu) return;
      pendingFocusRef.current = null;
      if (focusLost(pending.from)) focusRow(pending.triggerId);
    }
  };

  /** Request a submenu change. Emits only when it differs from the displayed submenu. */
  const request = (next: string | null, from?: unknown) => {
    cancelHover();
    const displayed = submenu?.id ?? null;
    if (from && isWeb) pendingFocusRef.current = { into: next, triggerId: next ?? displayed ?? '', from: from as HTMLElement };
    if (displayed === next) {
      applyPendingFocus();
      return;
    }
    if (!controlled) setLocalSubmenuId(next);
    options.onOpenSubmenuIdChange?.(next);
  };
  const requestRef = useRef(request);
  requestRef.current = request;

  const activate = (rowId: string) => {
    const activation = resolveEmrMenuActivation(options.items, rowId, options.gate);
    if (activation.type === 'select') options.onSelect(activation.item);
    else if (activation.type === 'check') options.onCheckedChange?.(activation.change);
    else if (activation.type === 'open-submenu') request(activation.submenuId, rowRefs.current.get(rowId));
  };

  const rowKeyDown = (event: MenuRowKeyEvent, rowId: string, level: 'root' | 'sub') => {
    const levelRows = level === 'root' ? getEmrMenuRows(options.items) : getEmrMenuRows(submenu?.items ?? []);
    const rows: readonly EmrMenuRow[] = level === 'sub' && drill
      ? [{ id: EMR_MENU_BACK_ROW_ID, kind: 'action', label: '', disabled: false }, ...levelRows]
      : levelRows;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      const next = moveEmrMenuFocusId(rows, rowId, event.key);
      if (next) {
        event.preventDefault();
        focusRow(next);
      }
      return;
    }
    // react-native-web presses non-button roles on Enter only; Space activates like a native button.
    if (event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault();
      if (rowId === EMR_MENU_BACK_ROW_ID) request(null, backRowRef.current);
      else activate(rowId);
      return;
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const match = findEmrMenuTypeaheadId(rows, event.key, rowId);
      if (match) {
        event.preventDefault();
        focusRow(match);
      }
      return;
    }
    const intent = getEmrMenuHorizontalIntent(event.key, rtl);
    const row = rows.find(candidate => candidate.id === rowId);
    if (level === 'root' && intent === 'open-submenu' && row?.kind === 'submenu') {
      event.preventDefault();
      activate(rowId);
    } else if (level === 'sub' && (intent === 'close-submenu' || event.key === 'Escape')) {
      event.preventDefault();
      event.stopPropagation?.();
      request(null, rowId === EMR_MENU_BACK_ROW_ID ? backRowRef.current : rowRefs.current.get(rowId));
    }
  };

  const rowPointerEnter = (event: { pointerType?: string }, row: EmrMenuRow, level: 'root' | 'sub') => {
    if (!isWeb || event.pointerType !== 'mouse' || level !== 'root' || drill || row.disabled) return;
    cancelHover();
    const displayed = submenu?.id ?? null;
    let target: string | null;
    if (row.kind === 'submenu') {
      if (displayed === row.id) return;
      target = row.id;
    } else {
      if (displayed === null) return;
      target = null;
    }
    if (target !== null && measure(target)?.mode === 'drill') return;
    hoverTimerRef.current = setTimeout(() => {
      hoverTimerRef.current = null;
      const subPanel = subPanelRef.current as unknown as HTMLElement | null;
      const active = subPanel?.ownerDocument.activeElement ?? null;
      requestRef.current(target, target === null && active && subPanel?.contains(active) ? active : null);
    }, EMR_MENU_SUBMENU_HOVER_DELAY_MS);
  };

  // Placement and reading direction after every web render while a submenu is displayed.
  useLayoutEffect(() => {
    if (!isWeb || !options.rootOpen) return;
    const rootPanel = options.rootPanelRef.current as unknown as HTMLElement | null;
    const view = rootPanel?.ownerDocument?.defaultView;
    if (rootPanel && view) {
      const nextRtl = view.getComputedStyle(rootPanel).direction === 'rtl';
      if (nextRtl !== rtl) setRtl(nextRtl);
    }
    if (submenu) place(submenu.id);
  });

  const displayedSubmenuId = submenu?.id ?? null;
  useEffect(() => {
    if (!isWeb || !displayedSubmenuId || typeof window === 'undefined') return;
    const onViewportChange = () => place(displayedSubmenuId);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  });

  useLayoutEffect(() => {
    committedLevelKeyRef.current = levelKey;
    if (isWeb) applyPendingFocus();
    swappingLevelRef.current = false;
  });

  // An accepted root close drops the submenu and reports it once, after openChange/itemSelected.
  useEffect(() => {
    const wasOpen = wasRootOpenRef.current;
    wasRootOpenRef.current = options.rootOpen;
    if (!wasOpen || options.rootOpen) return;
    cancelHover();
    pendingFocusRef.current = null;
    setLocalSubmenuId(null);
    setPlacement(null);
    if (heldId !== null) options.onOpenSubmenuIdChange?.(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options.rootOpen]);

  useEffect(() => () => {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
  }, []);

  return {
    submenu,
    drill,
    flyout: resolvedPlacement?.mode === 'flyout' ? resolvedPlacement : null,
    rtl,
    rowRefs,
    backRowRef,
    subPanelRef,
    swappingLevelRef,
    focusRow,
    request,
    activate,
    rowKeyDown,
    rowPointerEnter,
    cancelHover,
  };
}

type EmrMenuStructure = ReturnType<typeof useEmrMenuStructure>;

interface EmrMenuLevelContext {
  readonly structure: EmrMenuStructure;
  readonly panelId: string;
  readonly level: 'root' | 'sub';
  /** Menu rows are tabIndex -1; Split Button rows keep the Pressable default. */
  readonly rowTabIndex: boolean;
  readonly openSubmenuPanelId: string | null;
  readonly nativeFocus: ReturnType<typeof useNativeActionMenuFocus>;
  readonly t: ReturnType<typeof useEmrTheme>;
}

const visuallyHidden = { position: 'absolute', width: 1, height: 1, margin: -1, overflow: 'hidden', opacity: 0 } as const;

function renderMenuDivider(t: ReturnType<typeof useEmrTheme>) {
  return (
    <View
      style={[styles.menuDivider, { backgroundColor: t.border }]}
      {...webProps({ role: 'separator' })}
      {...(Platform.OS === 'web' ? null : { importantForAccessibility: 'no' as const, accessibilityElementsHidden: true })}
    />
  );
}

/** Render one menu level: groups with labels, separators from `dividerBefore`, and every row kind. */
function renderEmrMenuLevel(level: readonly EmrMenuEntry[], ctx: EmrMenuLevelContext): ReactNode {
  const { structure, t } = ctx;
  const isWeb = Platform.OS === 'web';
  const rows = getEmrMenuRows(level);
  const hasIndicator = emrMenuLevelHasIndicator(level);
  const monoFont = isWeb ? t.fontMono : undefined;
  const decorative = { importantForAccessibility: 'no-hide-descendants' as const, ...webProps({ 'aria-hidden': true }) };

  const renderRow = (entry: { readonly id: string; readonly label: string; readonly description?: string; readonly shortcut?: string; readonly icon?: string; readonly tone?: 'default' | 'danger' }) => {
    const row = rows.find(candidate => candidate.id === entry.id)!;
    const isSubmenu = row.kind === 'submenu';
    const isOpen = isSubmenu && structure.submenu?.id === row.id;
    const checkable = row.kind === 'checkbox' || row.kind === 'radio';
    const checked = Boolean(row.checked);
    const isDanger = entry.tone === 'danger';
    const textColor = isDanger ? t.danger : t.text;
    const webRole = row.kind === 'checkbox' ? 'menuitemcheckbox' : row.kind === 'radio' ? 'menuitemradio' : undefined;
    return (
      <Pressable
        ref={(el: unknown) => {
          if (el) structure.rowRefs.current.set(row.id, el);
          else structure.rowRefs.current.delete(row.id);
        }}
        {...ctx.nativeFocus}
        accessibilityRole={checkable ? row.kind as 'checkbox' | 'radio' : 'menuitem'}
        accessibilityState={isWeb
          ? { disabled: row.disabled }
          : checkable ? { checked, disabled: row.disabled } : isSubmenu ? { expanded: false, disabled: row.disabled } : { disabled: row.disabled }}
        disabled={row.disabled}
        onPress={() => structure.activate(row.id)}
        {...webProps({
          role: webRole,
          id: isSubmenu ? `${ctx.panelId}-item-${row.id}` : undefined,
          'aria-disabled': row.disabled || undefined,
          'aria-checked': checkable ? checked : undefined,
          'aria-haspopup': isSubmenu ? 'menu' : undefined,
          'aria-expanded': isSubmenu ? isOpen : undefined,
          'aria-controls': isOpen && ctx.openSubmenuPanelId ? ctx.openSubmenuPanelId : undefined,
          tabIndex: ctx.rowTabIndex ? -1 : undefined,
          onKeyDown: (e: MenuRowKeyEvent) => structure.rowKeyDown(e, row.id, ctx.level),
          onPointerEnter: (e: { pointerType?: string }) => structure.rowPointerEnter(e, row, ctx.level),
          onPointerLeave: structure.cancelHover,
        })}
        style={({ hovered, focused }: PressState) => [
          styles.menuItemRow,
          focusRing(t, focused),
          {
            backgroundColor: (hovered || isOpen) && !row.disabled ? t.surfaceRaised : 'transparent',
            borderRadius: Math.max(0, t.radius - 1),
            opacity: row.disabled ? 0.48 : 1,
          },
        ]}
      >
        <View style={styles.menuItemLead}>
          {hasIndicator ? (
            <View style={styles.menuIndicator} {...decorative}>
              {checkable && checked
                ? row.kind === 'radio'
                  ? <View style={[styles.menuRadioDot, { backgroundColor: textColor }]} />
                  : <SvgIcon name="check" size={14} color={textColor} />
                : null}
            </View>
          ) : null}
          {entry.icon && isEmrIconName(entry.icon) ? (
            <View style={{ paddingTop: 2 }}>
              <SvgIcon name={entry.icon} size={15} color={textColor} />
            </View>
          ) : null}
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontSize: t.textSm, fontWeight: fontWeight(t.weightMedium), color: textColor, fontFamily: fontFamily(t) }}>
              {entry.label}
            </Text>
            {entry.description ? (
              <Text style={{ fontSize: t.textXs, color: t.textMuted, fontFamily: fontFamily(t) }}>
                {entry.description}
              </Text>
            ) : null}
          </View>
        </View>
        {entry.shortcut ? (
          <Text style={{ fontSize: t.text2xs, color: t.textMuted, fontFamily: monoFont }} {...webProps({ 'aria-hidden': true })}>
            {entry.shortcut}
          </Text>
        ) : null}
        {isSubmenu ? (
          <View style={structure.rtl ? styles.menuMirrored : null} {...decorative}>
            <SvgIcon name="chevron-right" size={14} color={t.textMuted} />
          </View>
        ) : null}
      </Pressable>
    );
  };

  const renderGroup = (id: string, label: string, labelHidden: boolean | undefined, radio: boolean, children: ReactNode) => {
    const labelId = `${ctx.panelId}-group-${id}`;
    const nativeGroup = radio
      ? { accessibilityRole: 'radiogroup' as const, accessibilityLabel: label }
      : { accessible: false };
    return (
      <View style={styles.menuGroup} {...webProps({ role: 'group', 'aria-labelledby': labelId })} {...(isWeb ? null : nativeGroup)}>
        {isWeb || !labelHidden ? (
          <Text
            {...webProps({ id: labelId })}
            {...(isWeb ? null : { accessibilityRole: 'header' as const })}
            style={[
              styles.menuGroupLabel,
              { color: t.textMuted, fontSize: t.textXs, lineHeight: t.textXs * 1.4, fontFamily: fontFamily(t) },
              labelHidden ? visuallyHidden : null,
            ]}
          >
            {label}
          </Text>
        ) : null}
        {children}
      </View>
    );
  };

  // Structured levels keep separators as siblings in the panel/group gap, matching Lit and Angular.
  // Flat levels keep today's wrapper so their DOM and spacing are unchanged.
  const structured = level.some(entry => 'kind' in entry);
  return level.map(entry => {
    const kind = getEmrMenuEntryKind(entry);
    let body: ReactNode;
    if (kind === 'group') {
      const group = entry as EmrMenuGroup;
      body = renderGroup(group.id, group.label, group.labelHidden, false, group.items.map(child => (
        <Fragment key={child.id}>
          {child.dividerBefore ? renderMenuDivider(t) : null}
          {renderRow(child as EmrMenuItem)}
        </Fragment>
      )));
    } else if (kind === 'radio-group') {
      const radio = entry as EmrMenuRadioGroup;
      body = renderGroup(radio.id, radio.label, radio.labelHidden, true, radio.options.map(option => (
        <Fragment key={option.id}>{renderRow(option)}</Fragment>
      )));
    } else {
      body = renderRow(entry as EmrMenuItem);
    }
    const divider = entry.dividerBefore ? renderMenuDivider(t) : null;
    return structured
      ? <Fragment key={entry.id}>{divider}{body}</Fragment>
      : <View key={entry.id}>{divider}{body}</View>;
  });
}

/** Drill-in header: "Back, <label>" row and its separator, then the submenu level. */
function renderEmrMenuDrill(submenu: EmrMenuSubmenu, ctx: EmrMenuLevelContext): ReactNode {
  const { structure, t } = ctx;
  return (
    <>
      <View key={EMR_MENU_BACK_ROW_ID}>
        <Pressable
          ref={(el: unknown) => {
            structure.backRowRef.current = el;
          }}
          {...ctx.nativeFocus}
          accessibilityRole={Platform.OS === 'web' ? 'menuitem' : 'button'}
          accessibilityLabel={`Back, ${submenu.label}`}
          onPress={() => structure.request(null, structure.backRowRef.current)}
          {...webProps({
            tabIndex: ctx.rowTabIndex ? -1 : undefined,
            onKeyDown: (e: MenuRowKeyEvent) => structure.rowKeyDown(e, EMR_MENU_BACK_ROW_ID, 'sub'),
          })}
          style={({ hovered, focused }: PressState) => [
            styles.menuItemRow,
            focusRing(t, focused),
            { backgroundColor: hovered ? t.surfaceRaised : 'transparent', borderRadius: Math.max(0, t.radius - 1) },
          ]}
        >
          <View style={[styles.menuItemLead, { alignItems: 'center' }]}>
            <View
              style={structure.rtl ? styles.menuMirrored : null}
              importantForAccessibility="no-hide-descendants"
              {...webProps({ 'aria-hidden': true })}
            >
              <SvgIcon name="chevron-left" size={14} color={t.text} />
            </View>
            <Text style={{ fontSize: t.textSm, fontWeight: fontWeight(t.weightBold), color: t.text, fontFamily: fontFamily(t) }}>
              {submenu.label}
            </Text>
          </View>
        </Pressable>
        {renderMenuDivider(t)}
      </View>
      {renderEmrMenuLevel(submenu.items, ctx)}
    </>
  );
}

/** Web flyout panel: a sibling of the root panel, fixed beside the submenu trigger row. */
function renderEmrSubmenuFlyout(
  ctx: EmrMenuLevelContext,
  panelId: string,
  triggerId: string,
  onKeyDown: (e: WebKeyEvent) => void,
): ReactNode {
  const { structure, t } = ctx;
  const flyout = structure.flyout;
  const submenu = structure.submenu;
  if (Platform.OS !== 'web' || !flyout || !submenu) return null;
  return (
    <View
      ref={structure.subPanelRef}
      style={[
        styles.menuSurface,
        {
          position: 'fixed',
          top: flyout.top,
          left: flyout.left,
          width: flyout.width,
          maxHeight: flyout.maxHeight,
          overflowY: 'auto',
          zIndex: 71,
          backgroundColor: t.surface,
          borderColor: t.border,
          borderRadius: t.radius,
          boxShadow: 'var(--emr-shadow, 0 8px 24px rgba(15, 23, 42, 0.09))',
        } as object,
      ]}
      {...webProps({
        id: panelId,
        role: 'menu',
        'aria-labelledby': triggerId,
        onKeyDown,
        onPointerEnter: structure.cancelHover,
      })}
    >
      {renderEmrMenuLevel(submenu.items, ctx)}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// 1. EmrMenu
// ─────────────────────────────────────────────────────────────

export interface EmrMenuProps {
  readonly items: readonly EmrMenuEntry[];
  /** Controlled submenu id; `undefined` keeps the submenu uncontrolled. */
  readonly openSubmenuId?: string | null;
  readonly label?: string;
  /** @deprecated Use `label`. */
  readonly triggerLabel?: string;
  readonly ariaLabel?: string;
  readonly triggerIcon?: string;
  readonly variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
  /** @deprecated Use `variant`. */
  readonly triggerVariant?: 'primary' | 'secondary' | 'outline' | 'ghost';
  readonly size?: 'sm' | 'md';
  readonly align?: 'start' | 'end';
  readonly open?: boolean;
  readonly defaultOpen?: boolean;
  readonly readOnly?: boolean;
  readonly disabled?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  readonly onItemSelected?: (item: EmrMenuItem) => void;
  /** @deprecated Use `onItemSelected`. */
  readonly onSelect?: (id: string, item: EmrMenuItem) => void;
  readonly onCheckedChange?: (change: EmrMenuCheckedChange) => void;
  readonly onOpenSubmenuIdChange?: (id: string | null) => void;
  readonly onFocused?: () => void;
  readonly onBlurred?: () => void;
  readonly controlId?: string;
}

export function EmrMenu({
  items,
  openSubmenuId,
  onCheckedChange,
  onOpenSubmenuIdChange,
  label,
  triggerLabel,
  ariaLabel,
  triggerIcon,
  variant,
  triggerVariant,
  size = 'md',
  align = 'start',
  open,
  defaultOpen = false,
  readOnly = false,
  disabled = false,
  onOpenChange,
  onItemSelected,
  onSelect,
  onFocused,
  onBlurred,
  controlId,
}: EmrMenuProps) {
  const t = useEmrTheme();
  const reactId = useId().replace(/:/g, '');
  const id = controlId ?? `emr-menu-${reactId}`;

  const resolvedLabel = label ?? triggerLabel ?? 'Actions';
  const resolvedVariant = variant ?? triggerVariant ?? 'outline';
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const canOpen = canOpenEmrMenu({ disabled, readOnly, itemsCount: items.length });
  const isOpen = canOpen && (open ?? uncontrolledOpen);

  const containerRef = useRef<ComponentRef<typeof View> | null>(null);
  const triggerRef = useRef<ComponentRef<typeof Pressable> | null>(null);
  const menuSurfaceRef = useRef<ComponentRef<typeof View> | null>(null);
  const focusWithinRef = useRef(false);
  const pointerDismissPendingRef = useRef(false);
  const tabDismissPendingRef = useRef(false);
  const pointerDismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restoreFocusOnAcceptedCloseRef = useRef(false);
  const pendingOpenFocusIdRef = useRef<string | null>(null);
  const previousOpenRef = useRef(isOpen);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;
  useEffect(() => {
    const wasOpen = previousOpenRef.current;
    previousOpenRef.current = isOpen;
    if (!wasOpen && isOpen && pendingOpenFocusIdRef.current !== null && Platform.OS === 'web') {
      const rowId = pendingOpenFocusIdRef.current;
      pendingOpenFocusIdRef.current = null;
      const trigger = triggerRef.current as unknown as HTMLElement | null;
      if (trigger && trigger.ownerDocument.activeElement === trigger) {
        structure.focusRow(rowId);
      }
    }
    if (wasOpen && !isOpen && restoreFocusOnAcceptedCloseRef.current && Platform.OS === 'web') {
      restoreFocusOnAcceptedCloseRef.current = false;
      focusNodeRef(triggerRef.current);
    }
  }, [isOpen]);
  const nativeFocus = useNativeActionMenuFocus(onFocused, onBlurred);
  const menuPlacement = useAnchoredMenuPosition(containerRef, menuSurfaceRef, isOpen, align);
  const structure = useEmrMenuStructure({
    items,
    openSubmenuId,
    rootOpen: isOpen,
    gate: { disabled, readOnly },
    rootPanelRef: menuSurfaceRef,
    onSelect: item => {
      closeAndRestoreFocus();
      if (onItemSelected) onItemSelected(item);
      else onSelect?.(item.id, item);
    },
    onCheckedChange,
    onOpenSubmenuIdChange,
  });

  useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    const trigger = triggerRef.current as unknown as HTMLElement | null;
    if (!trigger) return;
    if (disabled || readOnly || items.length === 0) trigger.setAttribute('aria-disabled', 'true');
    else trigger.removeAttribute('aria-disabled');
  }, [disabled, items.length, readOnly]);

  const setMenuOpen = (next: boolean) => {
    if (next && !canOpen) return;
    if (open === undefined) {
      setUncontrolledOpen(next);
    }
    if (isOpen !== next) {
      onOpenChange?.(next);
    }
  };

  const closeAndRestoreFocus = () => {
    if (Platform.OS === 'web') restoreFocusOnAcceptedCloseRef.current = true;
    setMenuOpen(false);
  };

  useEffect(() => {
    if (!isOpen || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onPointerDown = (ev: Event) => {
      if (!containsDomNode(containerRef.current, ev.target)) {
        restoreFocusOnAcceptedCloseRef.current = false;
        pointerDismissPendingRef.current = true;
        if (pointerDismissTimerRef.current) clearTimeout(pointerDismissTimerRef.current);
        pointerDismissTimerRef.current = setTimeout(() => {
          pointerDismissPendingRef.current = false;
          pointerDismissTimerRef.current = null;
        }, 0);
        setMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      if (pointerDismissTimerRef.current) clearTimeout(pointerDismissTimerRef.current);
    };
  });


  const openAndFocus = (edge: 'Home' | 'End') => {
    if (!canOpen) return;
    restoreFocusOnAcceptedCloseRef.current = false;
    const targetId = moveEmrMenuFocusId(getEmrMenuRows(items), null, edge);
    if (Platform.OS === 'web') {
      pendingOpenFocusIdRef.current = targetId;
      if (isOpen) {
        pendingOpenFocusIdRef.current = null;
        if (targetId) structure.focusRow(targetId);
        return;
      }
    }
    setMenuOpen(true);
  };

  const handleFocusIn = () => {
    if (!focusWithinRef.current) {
      focusWithinRef.current = true;
      onFocused?.();
    }
  };

  const handleFocusOut = (ev: { relatedTarget?: unknown }) => {
    if (ev.relatedTarget && containsDomNode(containerRef.current, ev.relatedTarget)) return;
    if (structure.swappingLevelRef.current) return;
    pendingOpenFocusIdRef.current = null;
    if (pointerDismissPendingRef.current) {
      pointerDismissPendingRef.current = false;
      if (pointerDismissTimerRef.current) clearTimeout(pointerDismissTimerRef.current);
      pointerDismissTimerRef.current = null;
    } else if (tabDismissPendingRef.current) {
      // The Tab handler owns the single dismissal request for this focus transition.
    } else if (isOpen) {
      restoreFocusOnAcceptedCloseRef.current = false;
      setMenuOpen(false);
    }
    if (focusWithinRef.current) {
      focusWithinRef.current = false;
      onBlurred?.();
    }
  };

  const onPanelKeyDown = (e: WebKeyEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeAndRestoreFocus();
    } else if (e.key === 'Tab') {
      restoreFocusOnAcceptedCloseRef.current = false;
      tabDismissPendingRef.current = true;
      setTimeout(() => {
        tabDismissPendingRef.current = false;
        if (isOpenRef.current) setMenuOpen(false);
      }, 0);
    }
  };
  const submenuPanelId = structure.submenu ? `${id}-sub-${structure.submenu.id}` : null;
  const levelContext: EmrMenuLevelContext = {
    structure,
    panelId: `${id}-menu`,
    level: 'root',
    rowTabIndex: true,
    openSubmenuPanelId: structure.flyout ? submenuPanelId : null,
    nativeFocus,
    t,
  };

  const triggerHeight = Math.max(44, t.controlHeight);
  const triggerPadX = size === 'sm' ? 12 : 16;

  return (
    <View
      ref={containerRef}
      collapsable={false}
      nativeID={Platform.OS === 'web' ? undefined : id}
      style={[
        styles.menuContainer,
        Platform.OS === 'web' && isOpen ? ({ zIndex: 70 } as object) : null,
      ]}
      {...webProps({
        id,
        onFocus: handleFocusIn,
        onBlur: handleFocusOut,
      })}
    >
      <Pressable
        ref={triggerRef}
        {...nativeFocus}
        accessibilityRole="button"
        accessibilityLabel={ariaLabel ?? (resolvedLabel || 'Actions')}
        accessibilityState={{ expanded: isOpen, disabled: disabled || readOnly || items.length === 0 }}
        disabled={disabled}
        onPress={() => {
          if (canOpen) setMenuOpen(!isOpen);
        }}
        {...webProps({
          id: `${id}-trigger`,
          'aria-haspopup': 'menu',
          'aria-expanded': isOpen,
          'aria-controls': `${id}-menu`,
          'aria-disabled': disabled || readOnly || items.length === 0 || undefined,
          onKeyDown: (e: WebKeyEvent) => {
            if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
              e.preventDefault();
              if (isOpen) setMenuOpen(false);
              else openAndFocus('Home');
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              openAndFocus('Home');
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              openAndFocus('End');
            } else if (e.key === 'Escape' && isOpen) {
              e.preventDefault();
              setMenuOpen(false);
            }
          },
        })}
        style={({ pressed, hovered, focused }: PressState) => {
          const pal = resolveButtonPalette(
            t,
            resolvedVariant,
            Boolean((pressed || hovered) && !disabled && !readOnly),
          );
          return [
            styles.menuTriggerBtn,
            focusRing(t, focused),
            {
              minHeight: triggerHeight,
              paddingHorizontal: triggerPadX,
              backgroundColor: pal.backgroundColor,
              borderColor: pal.borderColor,
              opacity: disabled ? 0.55 : 1,
            },
          ];
        }}
      >
        {({ pressed, hovered }: PressState) => {
          const pal = resolveButtonPalette(
            t,
            resolvedVariant,
            Boolean((pressed || hovered) && !disabled && !readOnly),
          );
          return (
            <View style={styles.menuTriggerInner}>
              {renderOptionalSvgIcon(triggerIcon, 16, pal.textColor)}
              {resolvedLabel ? (
                <Text
                  numberOfLines={1}
                  style={{
                    color: pal.textColor,
                    fontSize: size === 'sm' ? t.textSm : t.textMd,
                    fontWeight: fontWeight(t.weightBold),
                    fontFamily: fontFamily(t),
                  }}
                >
                  {resolvedLabel}
                </Text>
              ) : null}
              <SvgIcon
                name={isOpen ? 'chevron-up' : 'chevron-down'}
                size={14}
                color={pal.textColor}
              />
            </View>
          );
        }}
      </Pressable>

      {isOpen ? (
        <ActionMenuViewport
          anchorRef={containerRef}
          label={structure.drill && structure.submenu ? structure.submenu.label : ariaLabel ?? (resolvedLabel || 'Menu')}
          align={align}
          itemCount={getEmrMenuRows(structure.drill && structure.submenu ? structure.submenu.items : items).length + (structure.drill ? 1 : 0)}
          panelStyle={[styles.menuSurface, { backgroundColor: t.surface, borderColor: t.border, borderRadius: t.radius }]}
          onDismissRequested={() => setMenuOpen(false)}
          onBackRequested={() => {
            if (structure.submenu) structure.request(null);
            else setMenuOpen(false);
          }}
        >
          <View
            ref={menuSurfaceRef}
            style={Platform.OS === 'web' ? [
              styles.menuSurface,
              menuPlacement ? {
                position: 'fixed',
                top: menuPlacement.top,
                left: menuPlacement.left,
                width: menuPlacement.width,
                maxHeight: menuPlacement.maxHeight,
                overflowY: 'auto',
                zIndex: 70,
              } as object : {
                position: 'absolute',
                top: '100%',
                marginTop: 4,
                zIndex: 70,
                maxWidth: 320,
                ...(align === 'end' ? { right: 0 } : { left: 0 }),
              },
              {
                backgroundColor: t.surface,
                borderColor: t.border,
                borderRadius: t.radius,
                boxShadow: 'var(--emr-shadow, 0 8px 24px rgba(15, 23, 42, 0.09))',
              },
            ] : undefined}
            {...webProps({
              id: `${id}-menu`,
              role: 'menu',
              'aria-labelledby': structure.drill ? undefined : `${id}-trigger`,
              'aria-label': structure.drill && structure.submenu ? structure.submenu.label : ariaLabel ?? (resolvedLabel || 'Menu'),
              onKeyDown: onPanelKeyDown,
            })}
          >
            {structure.drill && structure.submenu
              ? renderEmrMenuDrill(structure.submenu, { ...levelContext, panelId: submenuPanelId!, level: 'sub', openSubmenuPanelId: null })
              : renderEmrMenuLevel(items, levelContext)}
          </View>
        </ActionMenuViewport>
      ) : null}
      {isOpen && structure.submenu
        ? renderEmrSubmenuFlyout(
          { ...levelContext, panelId: submenuPanelId!, level: 'sub', openSubmenuPanelId: null },
          submenuPanelId!,
          `${id}-menu-item-${structure.submenu.id}`,
          onPanelKeyDown,
        )
        : null}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// 2. EmrSplitButton
// ─────────────────────────────────────────────────────────────

export interface EmrSplitButtonProps {
  readonly label: string;
  readonly menuLabel?: string;
  readonly items: readonly EmrMenuEntry[];
  /** Controlled submenu id; `undefined` keeps the submenu uncontrolled. */
  readonly openSubmenuId?: string | null;
  readonly variant?: 'primary' | 'secondary' | 'outline' | 'danger';
  readonly size?: 'sm' | 'md' | 'lg';
  readonly align?: 'start' | 'end';
  readonly open?: boolean;
  readonly defaultOpen?: boolean;
  readonly loading?: boolean;
  readonly readOnly?: boolean;
  readonly disabled?: boolean;
  readonly onClicked?: () => void;
  /** @deprecated Use `onClicked`. */
  readonly onPress?: () => void;
  readonly onItemSelected?: (item: EmrMenuItem) => void;
  /** @deprecated Use `onItemSelected`. */
  readonly onSelect?: (id: string, item: EmrMenuItem) => void;
  readonly onOpenChange?: (open: boolean) => void;
  readonly onCheckedChange?: (change: EmrMenuCheckedChange) => void;
  readonly onOpenSubmenuIdChange?: (id: string | null) => void;
  readonly onFocused?: () => void;
  readonly onBlurred?: () => void;
  readonly controlId?: string;
}

export function EmrSplitButton({
  label,
  menuLabel,
  items,
  openSubmenuId,
  onCheckedChange,
  onOpenSubmenuIdChange,
  variant = 'primary',
  size = 'md',
  align = 'end',
  open,
  defaultOpen = false,
  loading = false,
  readOnly = false,
  disabled = false,
  onClicked,
  onPress,
  onItemSelected,
  onSelect,
  onOpenChange,
  onFocused,
  onBlurred,
  controlId,
}: EmrSplitButtonProps) {
  const t = useEmrTheme();
  const reactId = useId().replace(/:/g, '');
  const id = controlId ?? `emr-split-btn-${reactId}`;

  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const canPrimary = canTriggerEmrSplitPrimary({ disabled, readOnly, loading });
  const canMenu = canOpenEmrSplitMenu({ disabled, readOnly, loading, itemsCount: items.length });
  const menuOpen = canMenu && (open ?? uncontrolledOpen);

  const containerRef = useRef<ComponentRef<typeof View> | null>(null);
  const primaryRef = useRef<ComponentRef<typeof Pressable> | null>(null);
  const toggleRef = useRef<ComponentRef<typeof Pressable> | null>(null);
  const focusWithinRef = useRef(false);
  const focusToggleAfterCloseRef = useRef(false);
  const pendingKeyboardOpenRef = useRef<{ edge: 'Home' | 'End'; toggle: unknown } | null>(null);
  const pointerDismissPendingRef = useRef(false);
  const tabDismissPendingRef = useRef(false);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const menuPanelRef = useRef<ComponentRef<typeof View> | null>(null);
  const menuPlacement = useAnchoredMenuPosition(containerRef, menuPanelRef, menuOpen, align);
  const nativeFocus = useNativeActionMenuFocus(onFocused, onBlurred);
  const structure = useEmrMenuStructure({
    items,
    openSubmenuId,
    rootOpen: menuOpen,
    gate: { disabled, readOnly, loading },
    rootPanelRef: menuPanelRef,
    onSelect: item => {
      focusToggleAfterCloseRef.current = true;
      setMenuOpen(false);
      if (onItemSelected) onItemSelected(item);
      else onSelect?.(item.id, item);
    },
    onCheckedChange,
    onOpenSubmenuIdChange,
  });

  useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    const primary = primaryRef.current as unknown as HTMLElement | null;
    const toggle = toggleRef.current as unknown as HTMLElement | null;
    const syncDisabledState = (element: HTMLElement | null, isDisabled: boolean) => {
      if (!element) return;
      if (isDisabled) element.setAttribute('aria-disabled', 'true');
      else element.removeAttribute('aria-disabled');
    };
    syncDisabledState(primary, !canPrimary);
    syncDisabledState(toggle, !canMenu);
  }, [canMenu, canPrimary, id]);

  useLayoutEffect(() => {
    if (!menuOpen || Platform.OS !== 'web') return;
    const pending = pendingKeyboardOpenRef.current;
    if (!pending) return;
    pendingKeyboardOpenRef.current = null;
    const toggle = pending.toggle as HTMLElement | null;
    if (toggle && toggle.ownerDocument.activeElement === toggle) {
      const targetId = moveEmrMenuFocusId(getEmrMenuRows(items), null, pending.edge);
      if (targetId) structure.focusRow(targetId);
    }
  }, [items, menuOpen]);

  const setMenuOpen = (next: boolean, keepKeyboardIntent = false) => {
    if (next && !canMenu) return;
    if (next) {
      focusToggleAfterCloseRef.current = false;
      if (!keepKeyboardIntent) pendingKeyboardOpenRef.current = null;
    }
    if (open === undefined) {
      setUncontrolledOpen(next);
    }
    if (menuOpen !== next) {
      onOpenChange?.(next);
    }
  };

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onPointerDown = (ev: Event) => {
      if (!containsDomNode(containerRef.current, ev.target)) {
        pendingKeyboardOpenRef.current = null;
        focusToggleAfterCloseRef.current = false;
        if (menuOpen) {
          pointerDismissPendingRef.current = true;
          if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
          dismissTimerRef.current = setTimeout(() => {
            pointerDismissPendingRef.current = false;
            dismissTimerRef.current = null;
          }, 0);
          setMenuOpen(false);
        }
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
      pointerDismissPendingRef.current = false;
    };
  });

  useEffect(() => {
    if (!menuOpen && focusToggleAfterCloseRef.current) {
      focusToggleAfterCloseRef.current = false;
      focusNodeRef(toggleRef.current);
    }
  }, [menuOpen]);

  const openAndFocus = (edge: 'Home' | 'End') => {
    if (!canMenu) return;
    pendingKeyboardOpenRef.current = { edge, toggle: toggleRef.current };
    setMenuOpen(true, true);
  };

  const handleFocusIn = () => {
    if (!focusWithinRef.current) {
      focusWithinRef.current = true;
      onFocused?.();
    }
  };

  const handleFocusOut = (ev: { relatedTarget?: unknown }) => {
    if (ev.relatedTarget && containsDomNode(containerRef.current, ev.relatedTarget)) return;
    if (structure.swappingLevelRef.current) return;
    pendingKeyboardOpenRef.current = null;
    if (pointerDismissPendingRef.current) {
      pointerDismissPendingRef.current = false;
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    } else if (tabDismissPendingRef.current) {
      // The Tab handler owns the single close request for this focus transition.
    } else if (menuOpen) {
      focusToggleAfterCloseRef.current = false;
      setMenuOpen(false);
    }
    if (focusWithinRef.current) {
      focusWithinRef.current = false;
      onBlurred?.();
    }
  };

  const onPanelKeyDown = (e: WebKeyEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      focusToggleAfterCloseRef.current = true;
      setMenuOpen(false);
    } else if (e.key === 'Tab') {
      pendingKeyboardOpenRef.current = null;
      focusToggleAfterCloseRef.current = false;
      tabDismissPendingRef.current = true;
      setTimeout(() => {
        tabDismissPendingRef.current = false;
        setMenuOpen(false);
      }, 0);
    } else {
      focusToggleAfterCloseRef.current = false;
    }
  };
  const submenuPanelId = structure.submenu ? `${id}-sub-${structure.submenu.id}` : null;
  const levelContext: EmrMenuLevelContext = {
    structure,
    panelId: `${id}-menu`,
    level: 'root',
    rowTabIndex: false,
    openSubmenuPanelId: structure.flyout ? submenuPanelId : null,
    nativeFocus,
    t,
  };

  const height = Math.max(44, size === 'lg' ? 48 : t.controlHeight);
  // Match the shared web button tokens; the caret segment already has its own fixed padding.
  const padX = size === 'sm' ? 13 : size === 'lg' ? 21 : 17;
  const textSize = size === 'sm' ? t.textSm : size === 'lg' ? t.textLg : t.textMd;
  const basePalette = resolveButtonPalette(t, variant as EmrButtonVariant, false);
  const inert = Boolean(disabled || loading);
  const segmentRadius = Math.max(0, t.radius - 1);

  return (
    <View
      ref={containerRef}
      collapsable={false}
      nativeID={Platform.OS === 'web' ? undefined : id}
      style={[
        styles.splitWrap,
        Platform.OS === 'web' && menuOpen ? ({ zIndex: 70 } as object) : null,
      ]}
      {...webProps({
        id,
        role: 'group',
        'aria-label': label,
        onFocus: handleFocusIn,
        onBlur: handleFocusOut,
      })}
    >
      <View
        style={[
          styles.splitButtonBar,
          {
            borderColor: basePalette.borderColor,
            borderRadius: t.radius,
            opacity: disabled ? 0.55 : 1,
          },
        ]}
      >
        <Pressable
          ref={primaryRef}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ disabled: !canPrimary, busy: loading }}
          {...nativeFocus}
          disabled={inert}
          onPress={() => {
            if (!canPrimary) return;
            pendingKeyboardOpenRef.current = null;
            focusToggleAfterCloseRef.current = false;
            setMenuOpen(false);
            if (onClicked) onClicked();
            else onPress?.();
          }}
          {...webProps({
            id: `${id}-primary`,
            'aria-label': label,
            tabIndex: readOnly && !inert ? 0 : undefined,
            'aria-busy': loading || undefined,
          })}
          style={({ pressed, hovered, focused }: PressState) => {
            const pal = resolveButtonPalette(
              t,
              variant as EmrButtonVariant,
              Boolean((pressed || hovered) && canPrimary),
            );
            return [
              styles.splitPrimaryHit,
              focusRing(t, focused),
              {
                borderTopLeftRadius: segmentRadius,
                borderBottomLeftRadius: segmentRadius,
                backgroundColor: pal.backgroundColor,
                minHeight: height,
                paddingHorizontal: padX,
              },
            ];
          }}
        >
          {({ pressed, hovered }: PressState) => {
            const pal = resolveButtonPalette(
              t,
              variant as EmrButtonVariant,
              Boolean((pressed || hovered) && canPrimary),
            );
            return (
              <>
                <View style={[styles.splitPrimaryInner, loading && { opacity: 0 }]}>
                  <Text
                    style={{
                      fontSize: textSize,
                      fontWeight: fontWeight(t.weightBold),
                      color: pal.textColor,
                      fontFamily: fontFamily(t),
                    }}
                  >
                    {label}
                  </Text>
                </View>
                {loading ? <ButtonLoadingIndicator color={pal.textColor} /> : null}
              </>
            );
          }}
        </Pressable>

        <View
          style={{
            width: 1,
            backgroundColor: basePalette.borderColor,
          }}
        />

        <Pressable
          ref={toggleRef}
          accessibilityRole="button"
          accessibilityLabel={menuLabel ?? `${label} options`}
          accessibilityState={{ expanded: menuOpen, disabled: !canMenu }}
          {...nativeFocus}
          disabled={inert}
          onPress={() => {
            if (canMenu) setMenuOpen(!menuOpen);
          }}
          {...webProps({
            id: `${id}-toggle`,
            'aria-expanded': menuOpen,
            'aria-haspopup': 'menu',
            'aria-controls': `${id}-menu`,
            tabIndex: !canMenu && !inert ? 0 : undefined,
            onKeyDown: (e: WebKeyEvent) => {
              if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
                e.preventDefault();
                if (menuOpen) setMenuOpen(false);
                else openAndFocus('Home');
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                openAndFocus('Home');
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                openAndFocus('End');
              } else if (e.key === 'Escape' && menuOpen) {
                e.preventDefault();
                focusToggleAfterCloseRef.current = true;
                setMenuOpen(false);
              } else if (e.key !== 'Escape') {
                focusToggleAfterCloseRef.current = false;
              }
            },
          })}
          style={({ pressed, hovered, focused }: PressState) => {
            const pal = resolveButtonPalette(
              t,
              variant as EmrButtonVariant,
              Boolean((pressed || hovered) && canMenu),
            );
            return [
              styles.splitChevronHit,
              focusRing(t, focused),
              {
                borderTopRightRadius: segmentRadius,
                borderBottomRightRadius: segmentRadius,
                backgroundColor: pal.backgroundColor,
                minHeight: height,
              },
            ];
          }}
        >
          {({ pressed, hovered }: PressState) => {
            const pal = resolveButtonPalette(
              t,
              variant as EmrButtonVariant,
              Boolean((pressed || hovered) && canMenu),
            );
            return (
              <SvgIcon
                name={menuOpen ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={pal.textColor}
              />
            );
          }}
        </Pressable>
      </View>

      {menuOpen ? (
        <ActionMenuViewport
          anchorRef={containerRef}
          label={structure.drill && structure.submenu ? structure.submenu.label : menuLabel ?? `${label} options`}
          align={align}
          itemCount={getEmrMenuRows(structure.drill && structure.submenu ? structure.submenu.items : items).length + (structure.drill ? 1 : 0)}
          panelStyle={[styles.menuSurface, { backgroundColor: t.surface, borderColor: t.border, borderRadius: t.radius }]}
          onDismissRequested={() => setMenuOpen(false)}
          onBackRequested={() => {
            if (structure.submenu) structure.request(null);
            else setMenuOpen(false);
          }}
        >
          <View
            ref={menuPanelRef}
            style={Platform.OS === 'web' ? [
              styles.menuSurface,
              menuPlacement ? {
                position: 'fixed',
                top: menuPlacement.top,
                left: menuPlacement.left,
                width: menuPlacement.width,
                maxHeight: menuPlacement.maxHeight,
                overflowY: 'auto',
                zIndex: 70,
              } as object : {
                position: 'absolute',
                top: '100%',
                marginTop: 4,
                zIndex: 70,
                maxWidth: 320,
                ...(align === 'end' ? { right: 0 } : { left: 0 }),
              },
              {
                backgroundColor: t.surface,
                borderColor: t.border,
                borderRadius: t.radius,
                boxShadow: 'var(--emr-shadow, 0 8px 24px rgba(15, 23, 42, 0.09))',
              },
            ] : undefined}
            {...webProps({
              id: `${id}-menu`,
              role: 'menu',
              'aria-label': structure.drill && structure.submenu ? structure.submenu.label : menuLabel ?? `${label} options`,
              onKeyDown: onPanelKeyDown,
            })}
          >
            {structure.drill && structure.submenu
              ? renderEmrMenuDrill(structure.submenu, { ...levelContext, panelId: submenuPanelId!, level: 'sub', openSubmenuPanelId: null })
              : renderEmrMenuLevel(items, levelContext)}
          </View>
        </ActionMenuViewport>
      ) : null}
      {menuOpen && structure.submenu
        ? renderEmrSubmenuFlyout(
          { ...levelContext, panelId: submenuPanelId!, level: 'sub', openSubmenuPanelId: null },
          submenuPanelId!,
          `${id}-menu-item-${structure.submenu.id}`,
          onPanelKeyDown,
        )
        : null}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// 3. EmrAccordion
// ─────────────────────────────────────────────────────────────

export interface EmrAccordionProps {
  readonly items: readonly EmrAccordionItem[];
  readonly expandedIds?: readonly string[];
  readonly defaultExpandedIds?: readonly string[];
  readonly onExpandedIdsChange?: (expandedIds: readonly string[]) => void;
  /** @deprecated Use `onExpandedIdsChange`. */
  readonly onExpandedChange?: (expandedIds: readonly string[]) => void;
  readonly onItemToggled?: (event: { readonly id: string; readonly expanded: boolean }) => void;
  readonly onFocused?: () => void;
  readonly onBlurred?: () => void;
  readonly multiple?: boolean;
  readonly variant?: 'outlined' | 'flush' | 'card';
  readonly size?: 'sm' | 'md';
  readonly headingLevel?: 2 | 3 | 4 | 5 | 6;
  readonly readOnly?: boolean;
  readonly disabled?: boolean;
  readonly renderContent?: (item: EmrAccordionItem) => ReactNode;
  readonly controlId?: string;
}

export function EmrAccordion({
  items,
  expandedIds,
  defaultExpandedIds = [],
  onExpandedIdsChange,
  onExpandedChange,
  onItemToggled,
  onFocused,
  onBlurred,
  multiple = false,
  variant = 'outlined',
  size = 'md',
  headingLevel = 3,
  readOnly = false,
  disabled = false,
  renderContent,
  controlId,
}: EmrAccordionProps) {
  const t = useEmrTheme();
  const reactId = useId().replace(/:/g, '');
  const id = controlId ?? `emr-accordion-${reactId}`;

  const [uncontrolledIds, setUncontrolledIds] =
    useState<readonly string[]>(defaultExpandedIds);
  const activeIds = resolveAccordionExpandedIds(
    items,
    expandedIds ?? uncontrolledIds,
    multiple,
  );

  const containerRef = useRef<ComponentRef<typeof View> | null>(null);
  const headerRefs = useRef<Array<unknown>>([]);
  const focusWithinRef = useRef(false);

  const handleToggle = (item: EmrAccordionItem) => {
    if (!canToggleAccordionItem(item, disabled, readOnly)) return;
    const next = toggleAccordionId(activeIds, item.id, multiple);
    if (expandedIds === undefined) {
      setUncontrolledIds(next);
    }
    const expanded = next.includes(item.id);
    onItemToggled?.({ id: item.id, expanded });
    onExpandedIdsChange?.(next);
    onExpandedChange?.(next);
  };

  const handleFocusIn = () => {
    if (!focusWithinRef.current) {
      focusWithinRef.current = true;
      onFocused?.();
    }
  };

  const handleFocusOut = (ev: { relatedTarget?: unknown }) => {
    if (ev.relatedTarget && containsDomNode(containerRef.current, ev.relatedTarget)) return;
    if (focusWithinRef.current) {
      focusWithinRef.current = false;
      onBlurred?.();
    }
  };

  const isFlush = variant === 'flush';
  const isCard = variant === 'card';
  const headerMinHeight = size === 'sm' ? 44 : 48;

  return (
    <View
      ref={containerRef}
      style={[
        styles.accordionBox,
        isFlush
          ? {
              borderWidth: 0,
              borderTopWidth: 1,
              borderBottomWidth: 1,
              borderColor: t.border,
              borderRadius: 0,
              backgroundColor: 'transparent',
            }
          : isCard
            ? {
                borderWidth: 0,
                gap: 10,
                backgroundColor: 'transparent',
              }
            : {
                borderColor: t.border,
                borderRadius: 10,
                backgroundColor: t.surface,
              },
        { opacity: disabled ? 0.6 : 1 },
      ]}
      {...webProps({
        id,
        onFocus: handleFocusIn,
        onBlur: handleFocusOut,
      })}
    >
      {items.map((item, idx) => {
        const isExpanded = activeIds.includes(item.id);
        const headerId = `${id}-header-${item.id}`;
        const panelId = `${id}-panel-${item.id}`;
        const itemDisabled = Boolean(disabled || item.disabled);
        return (
          <View
            key={item.id}
            style={[
              isCard
                ? {
                    borderWidth: 1,
                    borderColor: t.border,
                    borderRadius: 10,
                    backgroundColor: t.surface,
                    overflow: 'hidden',
                  }
                : idx > 0
                  ? { borderTopWidth: 1, borderTopColor: t.border }
                  : null,
            ]}
          >
            <View
              accessibilityRole="header"
              {...webProps({
                role: 'heading',
                'aria-level': headingLevel,
              })}
            >
              <Pressable
                ref={(el: unknown) => {
                  headerRefs.current[idx] = el;
                }}
                accessibilityRole="button"
                accessibilityState={{
                  expanded: isExpanded,
                  disabled: itemDisabled,
                }}
                disabled={itemDisabled}
                onPress={() => handleToggle(item)}
                {...webProps({
                  id: headerId,
                  'aria-controls': panelId,
                  'aria-readonly': readOnly || undefined,
                  onKeyDown: (e: WebKeyEvent) => {
                    if (
                      e.key === 'ArrowDown' ||
                      e.key === 'ArrowUp' ||
                      e.key === 'Home' ||
                      e.key === 'End'
                    ) {
                      if (disabled) return;
                      const nextIdx = moveAccordionFocusIndex(items, idx, e.key);
                      if (nextIdx >= 0) {
                        e.preventDefault();
                        focusNodeRef(headerRefs.current[nextIdx]);
                      }
                    }
                  },
                })}
                style={({ hovered, focused }: PressState) => [
                  styles.accordionHeader,
                  focusRing(t, focused),
                  {
                    borderTopLeftRadius: idx === 0 ? 10 : 0,
                    borderTopRightRadius: idx === 0 ? 10 : 0,
                    borderBottomLeftRadius: idx === items.length - 1 && !isExpanded ? 10 : 0,
                    borderBottomRightRadius: idx === items.length - 1 && !isExpanded ? 10 : 0,
                    outlineOffset: -3,
                    minHeight: headerMinHeight,
                    backgroundColor:
                      hovered && !itemDisabled
                        ? t.surfaceRaised
                        : isExpanded
                          ? t.surfaceSoft
                          : isFlush
                            ? 'transparent'
                            : t.surface,
                    opacity: item.disabled ? 0.5 : 1,
                  },
                ]}
              >
                <View style={styles.accordionTitleLead}>
                  {renderOptionalSvgIcon(item.icon, 16, t.text)}
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={styles.accordionTitleRow}>
                      <Text
                        style={{
                          fontSize: size === 'sm' ? t.textSm : t.textMd,
                          fontWeight: fontWeight(t.weightBold),
                          color: t.text,
                          fontFamily: fontFamily(t),
                        }}
                      >
                        {item.title}
                      </Text>
                    </View>
                    {item.subtitle ? (
                      <Text
                        style={{
                          fontSize: t.textSm,
                          color: t.textMuted,
                          fontFamily: fontFamily(t),
                        }}
                      >
                        {item.subtitle}
                      </Text>
                    ) : null}
                  </View>
                </View>
                <View style={styles.accordionActions}>
                  {item.badge ? <EmrBadgeView badge={item.badge} /> : null}
                  <SvgIcon
                    name={isExpanded ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color={t.textMuted}
                  />
                </View>
              </Pressable>
            </View>

            {Platform.OS === 'web' || isExpanded ? (
              <View
                nativeID={panelId}
                style={[
                  styles.accordionPanel,
                  { borderTopColor: t.border },
                  Platform.OS === 'web' && !isExpanded ? ({ display: 'none' } as object) : null,
                ]}
                {...webProps({
                  role: 'region',
                  'aria-labelledby': headerId,
                  hidden: !isExpanded || undefined,
                  className: 'emr-accordion__panel',
                })}
              >
                {renderContent ? (
                  renderContent(item)
                ) : item.content ? (
                  <Text
                    style={{
                      fontSize: size === 'sm' ? t.textXs : t.textSm,
                      color: t.text,
                      fontFamily: fontFamily(t),
                    }}
                  >
                    {item.content}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// 4. EmrBreadcrumbs
// ─────────────────────────────────────────────────────────────

export interface EmrBreadcrumbsProps {
  readonly items: readonly EmrBreadcrumbItem[];
  readonly ariaLabel?: string;
  readonly maxItems?: number;
  readonly separator?: string;
  readonly size?: 'sm' | 'md';
  readonly onItemSelected?: (item: EmrBreadcrumbItem) => void;
  /** @deprecated Use `onItemSelected`. */
  readonly onNavigate?: (id: string, item: EmrBreadcrumbItem) => void;
  readonly onOverflowExpanded?: (revealed: readonly EmrBreadcrumbItem[]) => void;
  readonly controlId?: string;
}

export function EmrBreadcrumbs({
  items,
  ariaLabel = 'Breadcrumb',
  maxItems,
  separator = '/',
  size = 'md',
  onItemSelected,
  onNavigate,
  onOverflowExpanded,
  controlId,
}: EmrBreadcrumbsProps) {
  const t = useEmrTheme();
  const reactId = useId().replace(/:/g, '');
  const id = controlId ?? `emr-breadcrumbs-${reactId}`;

  const [expandedAll, setExpandedAll] = useState(false);
  const crumbRefs = useRef<Record<string, unknown>>({});

  useEffect(() => {
    setExpandedAll(false);
  }, [items, maxItems]);

  const collapsed = collapseBreadcrumbs(
    items,
    expandedAll ? undefined : maxItems,
  );

  const renderSeparator = () =>
    separator === 'chevron' ? (
      <SvgIcon name="chevron-right" size={14} color={t.textMuted} />
    ) : (
      <Text
        style={{
          fontSize: t.textXs,
          color: t.textMuted,
          fontFamily: fontFamily(t),
        }}
      >
        {separator}
      </Text>
    );

  const textSize = size === 'sm' ? t.textXs : t.textSm;

  const renderCrumb = (item: EmrBreadcrumbItem, isCurrent: boolean) => {
    if (isCurrent) {
      return (
        <View key={item.id} style={styles.crumbCurrentWrap}>
          {renderOptionalSvgIcon(item.icon, 14, t.text)}
          <Text
            accessibilityRole="text"
            {...webProps({ 'aria-current': 'page' })}
            style={{
              fontSize: textSize,
              fontWeight: fontWeight(t.weightBold),
              color: t.text,
              fontFamily: fontFamily(t),
            }}
          >
            {item.label}
          </Text>
        </View>
      );
    }

    const canSelect = canSelectEmrBreadcrumb(item, isCurrent);
    return (
      <Pressable
        key={item.id}
        ref={(el: unknown) => {
          crumbRefs.current[item.id] = el;
        }}
        accessibilityRole="link"
        accessibilityState={{ disabled: Boolean(item.disabled) }}
        disabled={item.disabled}
        onPress={() => {
          if (!canSelect) return;
          onItemSelected?.(item);
          onNavigate?.(item.id, item);
        }}
        {...webProps({
          'aria-disabled': item.disabled || undefined,
          ...(item.href && !item.disabled
            ? {
                href: item.href,
                onClick: (ev: {
                  metaKey?: boolean;
                  ctrlKey?: boolean;
                  shiftKey?: boolean;
                  altKey?: boolean;
                  preventDefault?: () => void;
                }) => {
                  if (!ev.metaKey && !ev.ctrlKey && !ev.shiftKey && !ev.altKey) {
                    ev.preventDefault?.();
                  }
                },
              }
            : null),
        })}
        style={({ hovered, focused }: PressState) => [
          styles.crumbHit,
          focusRing(t, focused),
          {
            backgroundColor: hovered && canSelect ? t.surfaceSoft : 'transparent',
            borderRadius: 6,
            opacity: item.disabled ? 0.5 : 1,
          },
        ]}
      >
        <View style={styles.crumbInner}>
          {renderOptionalSvgIcon(item.icon, 14, t.primaryContrast)}
          <Text
            style={{
              fontSize: textSize,
              fontWeight: fontWeight(t.weightMedium),
              color: t.primaryContrast,
              fontFamily: fontFamily(t),
            }}
          >
            {item.label}
          </Text>
        </View>
      </Pressable>
    );
  };

  const lastId = items[items.length - 1]?.id;

  const handleExpandOverflow = () => {
    const hidden = collapsed.hidden;
    const firstHidden = hidden.find((c) => !c.disabled);
    setExpandedAll(true);
    onOverflowExpanded?.(hidden);
    if (firstHidden && Platform.OS === 'web') {
      setTimeout(() => focusNodeRef(crumbRefs.current[firstHidden.id]), 0);
    }
  };

  return (
    <View
      style={styles.breadcrumbsBar}
      {...webProps({
        id,
        role: 'navigation',
        'aria-label': ariaLabel || 'Breadcrumb',
      })}
    >
      {collapsed.leading.map((item, idx) => (
        <View key={item.id} style={styles.crumbSegment}>
          {idx > 0 ? renderSeparator() : null}
          {renderCrumb(item, item.id === lastId)}
        </View>
      ))}

      {collapsed.hidden.length > 0 ? (
        <View style={styles.crumbSegment}>
          {renderSeparator()}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Show ${collapsed.hidden.length} hidden levels`}
            onPress={handleExpandOverflow}
            style={({ hovered, focused }: PressState) => [
              styles.ellipsisBtn,
              focusRing(t, focused),
              {
                backgroundColor: hovered ? t.surfaceRaised : 'transparent',
                borderRadius: 6,
              },
            ]}
          >
            <SvgIcon name="more-horizontal" size={16} color={t.text} />
          </Pressable>
        </View>
      ) : null}

      {collapsed.trailing.map((item) => (
        <View key={item.id} style={styles.crumbSegment}>
          {renderSeparator()}
          {renderCrumb(item, item.id === lastId)}
        </View>
      ))}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// 5. EmrColorPicker
// ─────────────────────────────────────────────────────────────

export interface EmrColorPickerProps {
  readonly value?: string | null;
  readonly onValueChange?: (value: string | null) => void;
  readonly swatches?: readonly EmrColorSwatch[];
  readonly allowCustomHex?: boolean;
  readonly clearable?: boolean;
  readonly size?: 'sm' | 'md';
  readonly onCleared?: () => void;
  readonly onFocused?: () => void;
  readonly onBlurred?: () => void;
  readonly label?: string;
  readonly labelHidden?: boolean;
  readonly hint?: string;
  readonly error?: string;
  readonly warning?: string;
  readonly info?: string;
  readonly messages?: readonly FieldValidationLine[];
  readonly required?: boolean;
  readonly invalid?: boolean;
  readonly disabled?: boolean;
  readonly readOnly?: boolean;
  readonly controlId?: string;
}

export function EmrColorPicker({
  value = null,
  onValueChange,
  swatches = DEFAULT_CLINICAL_COLOR_SWATCHES,
  allowCustomHex = true,
  clearable = true,
  size = 'md',
  onCleared,
  onFocused,
  onBlurred,
  label = 'Color',
  labelHidden = false,
  hint,
  error,
  warning,
  info,
  messages,
  required,
  invalid = false,
  disabled = false,
  readOnly = false,
  controlId,
}: EmrColorPickerProps) {
  const t = useEmrTheme();
  const reactId = useId().replace(/:/g, '');
  const id = controlId ?? `emr-color-picker-${reactId}`;

  const [hexDraft, setHexDraft] = useState(value ?? '');
  const [draftInvalid, setDraftInvalid] = useState(false);

  const containerRef = useRef<ComponentRef<typeof View> | null>(null);
  const swatchRefs = useRef<Array<unknown>>([]);
  const focusWithinRef = useRef(false);

  const interactive = !disabled && !readOnly;
  const activeHex = normalizeHexColor(value);
  const isInvalid = Boolean(invalid || error);
  const showWarning = isInvalid ? undefined : warning;
  const tabStopIndex = resolveColorSwatchTabStopIndex(swatches, value, disabled);
  const showClear = canClearEmrColorPicker({ clearable, value, disabled, readOnly });
  const monoFont = Platform.OS === 'web' ? t.fontMono : undefined;

  useEffect(() => {
    const normalized = normalizeHexColor(value) ?? value ?? '';
    if (!interactive || !draftInvalid) {
      setHexDraft(normalized);
      setDraftInvalid(false);
    }
  }, [value, interactive]);

  const handleSelectSwatch = (hex: string) => {
    if (!interactive) return;
    const normalized = normalizeHexColor(hex) ?? hex;
    setHexDraft(normalized);
    setDraftInvalid(false);
    onValueChange?.(normalized);
  };

  const handleHexInputChange = (raw: string) => {
    if (!interactive) return;
    setHexDraft(raw);
    if (!raw.trim()) {
      setDraftInvalid(false);
      if (clearable) {
        onValueChange?.(null);
        onCleared?.();
      }
      return;
    }
    const normalized = normalizeHexColor(raw);
    if (normalized) {
      setDraftInvalid(false);
      onValueChange?.(normalized);
    } else {
      setDraftInvalid(true);
    }
  };

  const handleHexBlur = () => {
    const expected = activeHex ?? value ?? '';
    setHexDraft(expected);
    setDraftInvalid(false);
  };

  const handleClear = () => {
    if (!interactive) return;
    setHexDraft('');
    setDraftInvalid(false);
    onValueChange?.(null);
    onCleared?.();
  };

  const handleFocusIn = () => {
    if (!focusWithinRef.current) {
      focusWithinRef.current = true;
      onFocused?.();
    }
  };

  const handleFocusOut = (ev: { relatedTarget?: unknown }) => {
    if (ev.relatedTarget && containsDomNode(containerRef.current, ev.relatedTarget)) return;
    if (focusWithinRef.current) {
      focusWithinRef.current = false;
      onBlurred?.();
    }
  };

  return (
    <FieldChrome
      controlId={id}
      label={label}
      labelHidden={labelHidden}
      hint={hint}
      error={error}
      warning={showWarning}
      info={info}
      messages={messages}
      required={required}
    >
      <View
        ref={containerRef}
        style={[styles.colorWrap, { opacity: disabled ? 0.55 : 1 }]}
        {...webProps({
          onFocus: handleFocusIn,
          onBlur: handleFocusOut,
        })}
      >
        <View
          style={styles.swatchGrid}
          {...webProps({
            id,
            role: 'radiogroup',
            'aria-label': label || 'Color',
            'aria-required': required || undefined,
            'aria-readonly': readOnly || undefined,
            'aria-invalid': isInvalid || undefined,
          })}
        >
          {swatches.map((swatch, idx) => {
            const normalizedSwatch = normalizeHexColor(swatch.value) ?? swatch.value;
            const isSelected = Boolean(activeHex && activeHex === normalizedSwatch);
            const checkTone = getContrastCheckTone(swatch.value);
            const checkColor = checkTone === 'dark' ? '#0f172a' : '#ffffff';
            return (
              <Pressable
                key={swatch.value}
                ref={(el: unknown) => {
                  swatchRefs.current[idx] = el;
                }}
                accessibilityRole="radio"
                accessibilityLabel={`${swatch.label} (${swatch.value})`}
                accessibilityState={{
                  selected: isSelected,
                  checked: isSelected,
                  disabled,
                }}
                disabled={disabled}
                onPress={() => handleSelectSwatch(swatch.value)}
                {...webProps({
                  'aria-checked': isSelected,
                  tabIndex: disabled ? -1 : idx === tabStopIndex ? 0 : -1,
                  'aria-readonly': readOnly || undefined,
                  onKeyDown: (e: WebKeyEvent) => {
                    if (
                      e.key !== 'ArrowLeft' &&
                      e.key !== 'ArrowRight' &&
                      e.key !== 'ArrowUp' &&
                      e.key !== 'ArrowDown' &&
                      e.key !== 'Home' &&
                      e.key !== 'End'
                    ) {
                      return;
                    }
                    const nextIdx = moveColorSwatchFocusIndex(swatches, idx, e.key, disabled);
                    if (nextIdx < 0) return;
                    e.preventDefault();
                    focusNodeRef(swatchRefs.current[nextIdx]);
                    const nextSwatch = swatches[nextIdx];
                    if (nextSwatch && interactive) {
                      handleSelectSwatch(nextSwatch.value);
                    }
                  },
                })}
                style={({ focused }: PressState) => [
                  styles.swatchTile,
                  focusRing(t, focused),
                  {
                    backgroundColor: swatch.value,
                    borderColor: isSelected ? t.text : t.border,
                    borderWidth: isSelected ? 2.5 : 1.5,
                  },
                ]}
              >
                {isSelected ? <SvgIcon name="check" size={16} color={checkColor} /> : null}
              </Pressable>
            );
          })}
        </View>

        {allowCustomHex || showClear ? (
          <View style={styles.hexRow}>
            {allowCustomHex ? (
              <>
                <View
                  style={[
                    styles.colorPreviewChip,
                    {
                      backgroundColor: activeHex ?? t.surfaceSoft,
                      borderColor: t.border,
                      borderRadius: 8,
                    },
                  ]}
                />
                <TextInput
                  value={hexDraft}
                  editable={interactive}
                  maxLength={7}
                  placeholder="#RRGGBB"
                  placeholderTextColor={t.textMuted}
                  accessibilityLabel={`${label || 'Color'} hex code`}
                  onChangeText={handleHexInputChange}
                  onBlur={handleHexBlur}
                  {...webProps({
                    readOnly,
                    'aria-invalid': isInvalid || draftInvalid || undefined,
                  })}
                  style={[
                    styles.hexInput,
                    {
                      minHeight: size === 'sm' ? 44 : Math.max(44, t.controlHeight),
                      fontSize: size === 'sm' ? t.textXs : t.textSm,
                      color: t.text,
                      backgroundColor: readOnly ? t.surfaceSoft : t.surface,
                      borderColor: isInvalid || draftInvalid ? t.danger : t.border,
                      borderRadius: 8,
                      fontFamily: monoFont,
                    },
                  ]}
                />
              </>
            ) : null}
            {showClear ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Clear ${label || 'color'}`}
                onPress={handleClear}
                style={({ hovered, focused }: PressState) => [
                  styles.colorClearBtn,
                  focusRing(t, focused),
                  {
                    backgroundColor: hovered ? t.surfaceRaised : t.surfaceSoft,
                    borderColor: t.border,
                    borderRadius: 8,
                  },
                ]}
              >
                <SvgIcon name="close" size={14} color={t.text} />
                <Text
                  style={{
                    fontSize: t.textXs,
                    fontWeight: fontWeight(t.weightMedium),
                    color: t.text,
                    fontFamily: fontFamily(t),
                  }}
                >
                  Clear
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    </FieldChrome>
  );
}

// ─────────────────────────────────────────────────────────────
// 6. EmrCopyButton
// ─────────────────────────────────────────────────────────────

export interface EmrCopyButtonProps {
  readonly value: string;
  readonly label?: string;
  readonly copiedLabel?: string;
  /** Shown and announced after a failed copy. */
  readonly failedLabel?: string;
  readonly iconOnly?: boolean;
  readonly ariaLabel?: string;
  readonly variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
  readonly size?: 'sm' | 'md' | 'lg';
  /** Feedback reset delay; `0` keeps the feedback until the next copy or `value` change. */
  readonly feedbackDurationMs?: number;
  readonly disabled?: boolean;
  /**
   * Clipboard write. Defaults to the browser clipboard on web. Expo has no default:
   * supply the platform provider (for example `expo-clipboard`) or copy reports `unavailable`.
   */
  readonly clipboardWriter?: EmrClipboardWriter;
  /** Fires once per effective copy, only after the clipboard write succeeded. */
  readonly onCopied?: (value: string) => void;
  /** Fires once per effective copy attempt that did not reach the clipboard. */
  readonly onCopyFailed?: (failure: EmrCopyFailure) => void;
  readonly onFocused?: () => void;
  readonly onBlurred?: () => void;
  readonly controlId?: string;
}

type CopyFeedback = 'idle' | 'copied' | 'failed';

export function EmrCopyButton({
  value,
  label = 'Copy',
  copiedLabel = 'Copied',
  failedLabel = 'Copy failed',
  iconOnly = false,
  ariaLabel,
  variant = 'outline',
  size = 'sm',
  feedbackDurationMs = 2000,
  disabled = false,
  clipboardWriter,
  onCopied,
  onCopyFailed,
  onFocused,
  onBlurred,
  controlId,
}: EmrCopyButtonProps) {
  const t = useEmrTheme();
  const reactId = useId().replace(/:/g, '');
  const id = controlId ?? `emr-copy-button-${reactId}`;

  const [feedback, setFeedback] = useState<CopyFeedback>('idle');
  // Every outcome renders a new status node so a repeat of the same text is announced again.
  const [outcomeSeq, setOutcomeSeq] = useState(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Bumped on every activation, value/disabled change and unmount: a late write result is ignored.
  const requestRef = useRef(0);
  const callbacksRef = useRef({ onCopied, onCopyFailed });
  callbacksRef.current = { onCopied, onCopyFailed };

  const clearTimer = () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const canCopy = canCopyEmrValue(value, disabled);

  useEffect(() => {
    requestRef.current += 1;
    clearTimer();
    setFeedback('idle');
  }, [value, canCopy]);

  useEffect(
    () => () => {
      requestRef.current += 1;
      clearTimer();
    },
    [],
  );

  const copied = feedback === 'copied';
  const failed = feedback === 'failed';
  const displayLabel = formatCopyButtonLabel(copied, label, copiedLabel, failed, failedLabel);
  const resolvedAriaLabel = ariaLabel || displayLabel;
  const statusText = copied ? copiedLabel : failed ? failedLabel : '';

  useEffect(() => {
    if (statusText && Platform.OS !== 'web') AccessibilityInfo.announceForAccessibility(statusText);
  }, [statusText]);

  const handleCopy = () => {
    if (!canCopy) return;
    const request = ++requestRef.current;
    clearTimer();
    const writer = clipboardWriter ?? (Platform.OS === 'web' ? writeEmrWebClipboard : undefined);
    void runEmrClipboardCopy(value, writer).then(result => {
      if (request !== requestRef.current) return;
      setFeedback(result.ok ? 'copied' : 'failed');
      setOutcomeSeq(seq => seq + 1);
      if (!('reason' in result)) callbacksRef.current.onCopied?.(value);
      else callbacksRef.current.onCopyFailed?.({ value, reason: result.reason });
      const ms = resolveCopyFeedbackDurationMs(feedbackDurationMs);
      if (ms > 0) {
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          setFeedback('idle');
        }, ms);
      }
    });
  };

  const height = Math.max(44, size === 'lg' ? 48 : t.controlHeight);
  const padX = iconOnly ? 0 : size === 'sm' ? 12 : size === 'lg' ? 20 : 16;
  const textSize = size === 'sm' ? t.textSm : size === 'lg' ? t.textLg : t.textMd;

  return (
    <View style={styles.copyWrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={resolvedAriaLabel}
        accessibilityState={{ disabled: !canCopy }}
        disabled={!canCopy}
        onPress={handleCopy}
        onFocus={onFocused}
        onBlur={onBlurred}
        {...webProps({
          id,
          type: 'button',
          dataSet: { copied: copied ? 'true' : 'false', copyState: feedback },
        })}
        style={({ pressed, hovered, focused }: PressState) => {
          const pal = resolveButtonPalette(
            t,
            variant,
            Boolean((pressed || hovered) && canCopy),
          );
          return [
            styles.copyButton,
            focusRing(t, focused),
            {
              minHeight: height,
              minWidth: 44,
              width: iconOnly ? height : undefined,
              paddingHorizontal: padX,
              backgroundColor: pal.backgroundColor,
              borderColor: copied ? t.success : failed ? t.danger : pal.borderColor,
              opacity: canCopy ? 1 : 0.55,
            },
          ];
        }}
      >
        {({ pressed, hovered }: PressState) => {
          const pal = resolveButtonPalette(
            t,
            variant,
            Boolean((pressed || hovered) && canCopy),
          );
          const fg = copied ? t.success : failed ? t.danger : pal.textColor;
          const labelStyle = {
            color: fg,
            fontSize: textSize,
            fontWeight: fontWeight(t.weightBold),
            fontFamily: fontFamily(t),
          } as const;
          return (
            <View style={styles.copyInner}>
              <SvgIcon name={copied ? 'check' : failed ? 'close' : 'copy'} size={14} color={fg} />
              {!iconOnly ? (
                // Every feedback label is laid out at zero height so the control keeps one width.
                <View style={styles.copyLabelStack}>
                  <Text numberOfLines={1} style={labelStyle}>
                    {displayLabel}
                  </Text>
                  {[label, copiedLabel, failedLabel].map((text, index) => (
                    <Text
                      key={index}
                      numberOfLines={1}
                      aria-hidden
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants"
                      style={[labelStyle, styles.copyLabelSizer]}
                    >
                      {text}
                    </Text>
                  ))}
                </View>
              ) : null}
            </View>
          );
        }}
      </Pressable>
      {Platform.OS === 'web' ? (
        <View
          role="status"
          aria-live="polite"
          style={styles.srOnly}
        >
          <Text key={outcomeSeq}>{statusText}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  menuContainer: {
    position: 'relative',
    alignSelf: 'flex-start',
    gap: 4,
  },
  menuTriggerBtn: {
    borderWidth: 1,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  menuTriggerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  menuSurface: {
    minWidth: 210,
    gap: Platform.OS === 'web' ? 2 : undefined,
    borderWidth: 1,
    paddingVertical: 4,
    paddingHorizontal: 4,
    overflow: 'hidden',
  },
  menuDivider: {
    height: 1,
    marginVertical: 4,
  },
  menuItemRow: {
    minHeight: 44,
    minWidth: 44,
    borderRadius: 7,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 12,
  },
  menuItemLead: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  menuGroup: {
    gap: Platform.OS === 'web' ? 2 : undefined,
  },
  menuGroupLabel: {
    paddingTop: 6,
    paddingHorizontal: 12,
    paddingBottom: 4,
    fontWeight: '650' as never,
    letterSpacing: 0.48,
    textTransform: 'uppercase',
  },
  menuIndicator: {
    width: 16,
    height: 16,
    marginTop: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuRadioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  menuMirrored: {
    transform: [{ scaleX: -1 }],
  },
  splitWrap: {
    position: 'relative',
    alignSelf: 'flex-start',
    gap: 4,
  },
  splitButtonBar: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'stretch',
    borderWidth: 1,
    overflow: 'hidden',
  },
  splitPrimaryHit: {
    position: 'relative',
    flexShrink: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splitPrimaryInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  splitChevronHit: {
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accordionBox: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  accordionHeader: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 12,
  },
  accordionTitleLead: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  accordionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  accordionActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  accordionPanel: {
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  breadcrumbsBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
  },
  crumbSegment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  crumbHit: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  crumbInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  crumbCurrentWrap: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  ellipsisBtn: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 6,
    borderWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorWrap: {
    gap: 8,
  },
  swatchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  swatchTile: {
    width: 44,
    height: 44,
    minWidth: 44,
    minHeight: 44,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hexRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  colorPreviewChip: {
    width: 44,
    height: 44,
    borderWidth: 1,
  },
  hexInput: {
    width: 140,
    minHeight: 44,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  colorClearBtn: {
    minWidth: 44,
    minHeight: 44,
    borderWidth: 1,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  copyWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  copyButton: {
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  copyLabelStack: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyLabelSizer: {
    height: 0,
    opacity: 0,
    overflow: 'hidden',
  },
  srOnly: {
    position: 'absolute',
    width: 1,
    height: 1,
    overflow: 'hidden',
    opacity: 0,
  },
});
