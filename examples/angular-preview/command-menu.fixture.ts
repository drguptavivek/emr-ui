import type { EmrMenuEntry } from '@drguptavivek/emr-controller';

export type CommandMenuSortBy = 'sort-date' | 'sort-name' | 'sort-status';

export interface CommandMenuState {
  readonly showInactive: boolean;
  readonly sortBy: CommandMenuSortBy;
}

export const COMMAND_MENU_SORT_OPTIONS: readonly CommandMenuSortBy[] = ['sort-date', 'sort-name', 'sort-status'];

/**
 * Shared structured Menu / Split Button fixture (spec §10.1). Copy of
 * `packages/emr-react/harness/fixtures/command-menu.ts`; `fixtures-command-menu.spec.ts` checks both builders deep-equal.
 */
export function buildStructuredCommandMenu(state: CommandMenuState): readonly EmrMenuEntry[] {
  return [
    { kind: 'group', id: 'grp-document', label: 'Document', items: [
      { id: 'print-rx', label: 'Print prescription', description: 'Print the current prescription', shortcut: '⌘P', icon: 'copy' },
      { kind: 'submenu', id: 'export', label: 'Export', icon: 'download', items: [
        { id: 'export-fhir', label: 'FHIR Bundle' },
        { id: 'export-pdf', label: 'PDF summary', description: 'Clinician-readable summary' },
        { id: 'export-ccda', label: 'C-CDA document', disabled: true },
      ] },
    ] },
    { kind: 'group', id: 'grp-view', label: 'View', dividerBefore: true, items: [
      { kind: 'checkbox', id: 'show-inactive', label: 'Show inactive medications', checked: state.showInactive },
    ] },
    { kind: 'radio-group', id: 'sort', label: 'Sort by', value: state.sortBy, options: [
      { id: 'sort-date', label: 'Date recorded' },
      { id: 'sort-name', label: 'Name' },
      { id: 'sort-status', label: 'Status' },
    ] },
    { id: 'strike-out', label: 'Mark entered-in-error', dividerBefore: true, tone: 'danger', icon: 'warning' },
    { id: 'share', label: 'Send to patient portal', disabled: true },
  ];
}
