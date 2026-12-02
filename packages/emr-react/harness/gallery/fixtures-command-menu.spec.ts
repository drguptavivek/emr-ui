import { describe, expect, it } from 'vitest';
import {
  getEmrMenuEntryKind,
  getEmrMenuLevel,
  getEmrMenuRows,
  type EmrMenuEntry,
  type EmrMenuGroup,
  type EmrMenuRadioGroup,
  type EmrMenuSubmenu,
} from '@drguptavivek/emr-controller';
import { buildStructuredCommandMenu as buildAngular } from '../../../../examples/angular-preview/command-menu.fixture';
import { buildStructuredCommandMenu as buildReact, COMMAND_MENU_SORT_OPTIONS } from '../fixtures/command-menu';

function allIds(entries: readonly EmrMenuEntry[]): string[] {
  return entries.flatMap(entry => {
    const kind = getEmrMenuEntryKind(entry);
    if (kind === 'group' || kind === 'submenu') return [entry.id, ...allIds((entry as EmrMenuGroup | EmrMenuSubmenu).items)];
    if (kind === 'radio-group') return [entry.id, ...(entry as EmrMenuRadioGroup).options.map(option => option.id)];
    return [entry.id];
  });
}

describe('structured command menu fixture', () => {
  const states = [
    { showInactive: false, sortBy: 'sort-date' },
    { showInactive: true, sortBy: 'sort-name' },
    { showInactive: false, sortBy: 'sort-status' },
  ] as const;

  it('is identical in the React/Lit gallery and the Angular preview', () => {
    for (const state of states) expect(buildAngular(state)).toEqual(buildReact(state));
    expect(COMMAND_MENU_SORT_OPTIONS).toEqual(['sort-date', 'sort-name', 'sort-status']);
  });

  it('keeps every id unique and covers groups, separators, checkable rows, a submenu and disabled rows', () => {
    const items = buildReact(states[0]);
    const ids = allIds(items);
    expect(new Set(ids).size).toBe(ids.length);
    expect(items.filter(entry => 'kind' in entry && entry.kind !== 'submenu').map(entry => entry.label)).toEqual(['Document', 'View', 'Sort by']);
    expect(items.filter(entry => entry.dividerBefore)).toHaveLength(2);
    const rows = getEmrMenuRows(items);
    expect(rows.map(row => row.id)).toEqual(['print-rx', 'export', 'show-inactive', 'sort-date', 'sort-name', 'sort-status', 'strike-out', 'share']);
    expect(rows.filter(row => !row.disabled)).toHaveLength(7);
    expect(getEmrMenuRows(getEmrMenuLevel(items, 'export')!).map(row => [row.id, row.disabled]))
      .toEqual([['export-fhir', false], ['export-pdf', false], ['export-ccda', true]]);
  });
});
