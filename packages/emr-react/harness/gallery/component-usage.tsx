'use client';

import { useEffect, useState } from 'react';
import { useEmrTheme } from '../../src';
import { GalleryCodeBlock } from './gallery-code-block';
import { resolveSitePublicUrl } from './parity/lit-element-host';

export type SnippetFramework = 'react' | 'angular' | 'lit' | 'expo';

interface UsageEntry {
  readonly react: string;
  readonly lit: string;
  readonly angular: string;
  readonly angularKind: 'preview' | 'binding';
  readonly angularSupport?: string;
}

interface ControlledExample {
  readonly component: string;
  readonly title: string;
  readonly dataKind: 'options' | 'nodes';
  readonly data: string;
  readonly selection: 'value' | 'values';
  readonly initial: string;
  readonly presentation: Readonly<Record<string, string | boolean | readonly string[]>>;
  readonly note: string;
}

const groupPresentation = { variant: 'tile', showSelectAll: true, showSelectionCount: true, clearable: true, exclusiveValues: ['none'] } as const;
const controlledExamples: Readonly<Record<string, ControlledExample>> = {
  'emr-checkbox-group': {
    component: 'EmrCheckboxGroup',
    title: 'Pre-operative preparation checks',
    dataKind: 'options',
    data: `[
  { value: 'consent', label: 'Informed consent signed', group: 'Mandatory Safety', readOnly: true },
  { value: 'site', label: 'Operative eye marked', group: 'Mandatory Safety' },
  { value: 'dilation', label: 'Mydriatic drops instilled', group: 'Clinical Prep' },
  { value: 'biometry', label: 'IOL biometry verified', group: 'Clinical Prep', disabled: true },
  { value: 'none', label: 'No prep required (defer)' },
]`,
    selection: 'value',
    initial: "['consent', 'site']",
    presentation: groupPresentation,
    note: 'Use group to create section headings. disabled prevents selection and readOnly preserves a locked option. Selecting an exclusive option replaces the editable selections. The host accepts and stores the array from the change event.',
  },
  'emr-toggle-group': {
    component: 'EmrToggleGroup',
    title: 'Communication preferences',
    dataKind: 'options',
    data: `[
  { value: 'sms', label: 'SMS appointment reminders', group: 'Patient Channels', icon: 'phone', badge: { label: 'Verified', tone: 'success' }, tone: 'success', readOnly: true },
  { value: 'whatsapp', label: 'WhatsApp Rx & instructions', group: 'Patient Channels', description: 'Encrypted clinic dispatch', badge: { label: 'Preferred', tone: 'info' } },
  { value: 'portal', label: 'Portal lab & OCT release', group: 'Clinical Sync', description: 'Auto-publish signed diagnostic reports' },
  { value: 'legacy', label: 'Fax summary', group: 'Clinical Sync', disabled: true, description: 'Legacy gateway offline' },
  { value: 'none', label: 'Opt out of non-urgent alerts', tone: 'warning' },
]`,
    selection: 'values',
    initial: "['sms', 'portal']",
    presentation: { ...groupPresentation, multiple: true, allowEmpty: true, labelPlacement: 'space-between' },
    note: 'An option can supply an icon, a badge with a label and tone, and a group heading. readOnly displays the lock on SMS. The opt-out value appears in exclusiveValues, so it clears other editable selections while keeping locked selections. The host accepts valuesChange and decides how to apply the preferences.',
  },
  'emr-tree-select': {
    component: 'EmrTreeSelect',
    title: 'Primary anatomical site',
    dataKind: 'nodes',
    data: `[
  {
    id: 'ant-seg',
    label: 'Anterior segment',
    description: 'Slit-lamp biomicroscopy',
    icon: 'eye',
    children: [
      { id: 'cornea', label: 'Cornea', code: 'H18', badge: { label: 'Primary', tone: 'info' }, tone: 'info', keywords: ['epithelium', 'stroma'] },
      { id: 'ac', label: 'Anterior chamber', code: 'H20', readOnly: true, badge: 'Locked', tone: 'warning' },
      { id: 'lens', label: 'Crystalline lens / IOL', code: 'H25' },
    ],
  },
  {
    id: 'post-seg',
    label: 'Posterior segment',
    icon: 'eye',
    children: [
      { id: 'disc', label: 'Optic nerve head', code: 'H40', badge: { label: 'Glaucoma', tone: 'danger' }, tone: 'danger' },
      { id: 'macula', label: 'Macula & fovea', code: 'H35', keywords: ['oct', 'retina'] },
      { id: 'vitreous', label: 'Vitreous (archived)', code: 'H43', disabled: true },
    ],
  },
]`,
    selection: 'value',
    initial: "'macula'",
    presentation: { searchable: true, clearable: true, displayMode: 'path' },
    note: 'Give each node a stable id and nest branches in children. keywords add search terms. icon, badge and tone describe the visible item. readOnly and disabled prevent changes to individual nodes. This example stores one selected id. For multiple selection, use multiple with values and the values-change handler, and set checkStrategy to control parent and child selection.',
  },
};

function controlledSnippet(selector: string, example: ControlledExample, framework: SnippetFramework): string {
  const { component, title, dataKind, selection, initial, presentation } = example;
  const host = component.slice(3) + 'Example';
  const dataType = dataKind === 'nodes' ? 'EmrTreeNode' : 'EmrOption';
  const valueType = dataKind === 'nodes' ? 'string | null' : 'readonly string[]';
  const change = selection + 'Change';
  const hostDecl = `const ${dataKind}: readonly ${dataType}[] = ${example.data};`;
  const dataImport = `import type { ${dataType} } from '@drguptavivek/emr-controller';`;
  const bindings = Object.entries(presentation);
  if (framework === 'lit') {
    return [
      "import { registerAllEmrElements } from '@drguptavivek/emr-elements';",
      dataImport, '', 'registerAllEmrElements();', '', hostDecl, '',
      `const control = document.createElement('${selector}');`,
      'Object.assign(control, {',
      `  label: ${JSON.stringify(title)},`, `  ${dataKind},`,
      ...bindings.map(([key, val]) => `  ${key}: ${JSON.stringify(val)},`),
      `  ${selection}: ${initial},`, '});', '',
      `control.addEventListener('${change}', event => {`,
      '  // Accept the proposed selection in the host.',
      `  control.${selection} = (event as CustomEvent<${valueType}>).detail;`,
      '});', 'document.body.append(control);',
    ].join('\n');
  }
  if (framework === 'angular') {
    return [
      "import { Component, signal } from '@angular/core';",
      `import { ${component}Component } from '@drguptavivek/emr-ui';`,
      dataImport, '', hostDecl, '',
      '@Component({', `  selector: 'app-${selector.slice(4)}-example',`,
      `  imports: [${component}Component],`, '  template: ' + String.fromCharCode(96),
      `    <${selector}`, `      label=${JSON.stringify(title)}`, `      [${dataKind}]="${dataKind}"`,
      ...bindings.map(([key, val]) => typeof val === 'string' ? `      ${key}=${JSON.stringify(val)}` : `      [${key}]="${JSON.stringify(val).replaceAll('"', "'")}"`),
      `      [${selection}]="selection()"`, `      (${change})="selection.set($event)"`, '    />', '  ' + String.fromCharCode(96) + ',', '})',
      `export class ${host} {`, `  readonly ${dataKind} = ${dataKind};`,
      `  readonly selection = signal<${valueType}>(${initial});`, '}',
    ].join('\n');
  }
  const callback = 'on' + change[0].toUpperCase() + change.slice(1);
  return [
    "import { useState } from 'react';",
    `import { ${component} } from '@drguptavivek/emr-react';`, dataImport, '', hostDecl, '',
    `export function ${host}() {`, `  const [selection, setSelection] = useState<${valueType}>(${initial});`, '  return (',
    `    <${component}`, `      label=${JSON.stringify(title)}`, `      ${dataKind}={${dataKind}}`,
    ...bindings.map(([key, val]) => typeof val === 'string' ? `      ${key}=${JSON.stringify(val)}` : val === true ? `      ${key}` : `      ${key}={${JSON.stringify(val)}}`),
    `      ${selection}={selection}`, `      ${callback}={setSelection}`, '    />', '  );', '}',
  ].join('\n');
}

export function ComponentUsage({ selector, framework }: { selector: string; framework: SnippetFramework }) {
  const t = useEmrTheme();
  const [entries, setEntries] = useState<Readonly<Record<string, UsageEntry>>>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    fetch(resolveSitePublicUrl('component-usage.json'), { signal: abort.signal })
      .then(response => {
        if (!response.ok) throw new Error('Usage code unavailable');
        return response.json() as Promise<Record<string, UsageEntry>>;
      })
      .then(setEntries)
      .catch(() => { if (!abort.signal.aborted) setFailed(true); });
    return () => abort.abort();
  }, []);

  const example = controlledExamples[selector];
  const entry = entries?.[selector];
  const code = example ? controlledSnippet(selector, example, framework) : entry?.[framework === 'expo' ? 'react' : framework];
  const title = example
    ? 'Controlled example'
    : framework === 'angular' && entry?.angularKind === 'binding'
      ? 'Angular binding example'
      : 'Gallery source excerpt';
  const note = example
    ? example.note
    : framework === 'angular' && entry?.angularKind === 'binding'
      ? 'Supply these bindings and handlers from your Angular host.'
      : framework === 'expo'
        ? 'The React fixture shows the shared component API. Use Expo equivalents for any web-specific fixture helpers.'
        : 'The excerpt includes the preview wiring and supporting definitions from the fixture. Supply imported helpers and the state adapter from your host.';
  const angularSupport = !example && framework === 'angular' ? entry?.angularSupport : undefined;
  const language = !example && framework === 'angular' ? 'xml' : 'typescript';
  return (
    <section aria-label="Usage code" style={{ padding: 14, borderTop: `1px solid ${t.border}`, minWidth: 0 }}>
      {code ? (
        <>
          <div style={{ fontSize: t.textSm, fontWeight: t.weightBold }}>{title}</div>
          <p style={{ fontSize: t.textXs, color: t.textMuted, margin: '4px 0 8px' }}>{note}</p>
          <GalleryCodeBlock code={code} label={title} language={language} />
          {angularSupport ? (
            <details style={{ marginTop: 12 }}>
              <summary>Angular host code</summary>
              <GalleryCodeBlock code={angularSupport} label="Angular host code" language="typescript" />
            </details>
          ) : null}
        </>
      ) : (
        <div role="status" style={{ fontSize: t.textXs, color: t.textMuted }}>
          {failed || entries ? 'Usage code is unavailable for this component.' : 'Loading usage code…'}
        </div>
      )}
    </section>
  );
}
