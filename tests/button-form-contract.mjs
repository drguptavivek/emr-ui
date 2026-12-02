import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { build } from 'esbuild';
import { createCompilerHost, createProgram, readConfiguration } from '@angular/compiler-cli';

const componentPaths = [
  resolve('packages/emr-ui/src/lib/primitives/emr-button.component.ts'),
  resolve('packages/emr-ui/src/lib/primitives/emr-action-controls.component.ts'),
];
const angularConfig = readConfiguration(resolve('examples/angular-preview/tsconfig.json'), {
  rootDir: process.cwd(),
  noEmit: false,
  strictTemplates: true,
});
const compilerHost = createCompilerHost({ options: angularConfig.options });
const angularModules = new Map();
compilerHost.writeFile = (file, content) => {
  for (const path of componentPaths) {
    if (file.endsWith('/' + path.split('/').at(-1).replace(/\.ts$/, '.js'))) angularModules.set(path, content);
  }
};
const angularProgram = createProgram({ rootNames: componentPaths, options: angularConfig.options, host: compilerHost });
assert.equal(angularProgram.emit().emitSkipped, false, 'Angular buttons must compile');
assert.equal(angularModules.size, componentPaths.length, 'Angular button modules must be emitted');

const label = 'Entlassungsdokumentation für die ambulante Nachsorge bestätigen';
const angularStyle = await readFile('packages/emr-ui/src/lib/foundations/emr.css', 'utf8');
const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const composedCases = [
  { lang: 'de', dir: 'ltr', short: 'Entlassung', long: label },
  { lang: 'ar', dir: 'rtl', short: 'تأكيد الخروج', long: 'تأكيد مستندات الخروج والمتابعة في العيادة الخارجية' },
].flatMap(locale => ['start', 'end'].flatMap(side => [
  { ...locale, side, width: 160, wraps: false, label: locale.short, id: locale.lang + '-' + side + '-short' },
  ...[160, 250].map(width => ({ ...locale, side, width, wraps: true, label: locale.long, id: locale.lang + '-' + side + '-' + width })),
]));
const iconCases = [
  { id: 'named-icon-preset', name: 'Edit' },
  { id: 'named-icon-explicit', name: 'Befund bearbeiten', custom: true },
];

const source = `
import '@angular/compiler';
import { createComponent } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { EmrButton as AngularButton } from './packages/emr-ui/src/lib/primitives/emr-button.component.ts';
import { EmrIconButton as AngularIconButton } from './packages/emr-ui/src/lib/primitives/emr-action-controls.component.ts';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { EmrButton } from './packages/emr-react/src/primitives';
import { EmrThemeProvider } from './packages/emr-react/src/theme';
import { EmrIconButton } from './packages/emr-react/src/l1-new-inputs';
import { EmrButton as LitButton } from './packages/emr-elements/src/l1-primitives';
import { EmrIconButton as LitIconButton } from './packages/emr-elements/src/l1-primitives-extra';

window.events = [];
const record = (event, detail) => window.events.push(detail === undefined ? { event } : { event, detail });

function ReactForm() {
  const [patch, update] = useState({});
  window.configureReact = update;
  return (
    <form id="react-form">
      <input aria-label="Required entry" required />
      <fieldset>
        <EmrButton controlId="react-submit" ariaLabel="Submit entry" accessibilityLabel="Legacy override"
          label="Submit entry" type="submit" onPress={() => record('activate-submit')}
          onFocus={() => record('focus-submit')} onBlur={() => record('blur-submit')} {...patch} />
        <EmrButton controlId="react-reset" label="Reset entry" type="reset" onPress={() => record('activate-reset')} />
        <EmrButton label="${label}" onPress={() => record('activate-secondary')} />
      </fieldset>
    </form>
  );
}

const composedCases = ${JSON.stringify(composedCases)};
const iconCases = ${JSON.stringify(iconCases)};

function Decoration() {
  return <svg data-decoration="" width="16" height="16" viewBox="0 0 16 16" fill="none"
    stroke="currentColor" aria-hidden="true" focusable="false" style={{ flexShrink: 0 }}>
    <title>Decorative illustration</title>
    <path d="M3 8h10M8 3v10" />
  </svg>;
}

window.mountCompositions = async (framework, theme) => {
  const root = document.querySelector('#root');
  if (framework === 'React') {
    createRoot(root).render(<EmrThemeProvider scheme={theme}>
      {composedCases.map(spec => (
        <div key={spec.id} lang={spec.lang} dir={spec.dir} style={{ width: spec.width }} data-case={spec.id}>
          <EmrButton onPress={() => record(spec.id)}>
            {spec.side === 'start' ? <Decoration /> : null}
            <span data-visible-label="">{spec.label}</span>
            {spec.side === 'end' ? <Decoration /> : null}
          </EmrButton>
        </div>
      ))}
      {iconCases.map(spec => (
        <div key={spec.id} data-case={spec.id}>
          <EmrIconButton action="edit" ariaLabel={spec.custom ? spec.name : undefined}
            onActionRequested={action => record(spec.id, action)}>
            {spec.custom ? <Decoration /> : undefined}
          </EmrIconButton>
        </div>
      ))}
    </EmrThemeProvider>);
    return;
  }
  const app = framework === 'Angular' ? await createApplication() : null;
  if (!app) {
    customElements.define('emr-button', LitButton);
    customElements.define('emr-icon-button', LitIconButton);
  }
  const svg = () => {
    const template = document.createElement('template');
    template.innerHTML = '<svg data-decoration width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true" focusable="false" style="flex-shrink:0"><title>Decorative illustration</title><path d="M3 8h10M8 3v10" /></svg>';
    return template.content.firstElementChild;
  };
  for (const { lang, dir, width, id, label, side, custom, name } of [...composedCases, ...iconCases]) {
    const wrap = document.createElement('div');
    wrap.dataset.case = id;
    if (lang) Object.assign(wrap, { lang, dir });
    if (width) wrap.style.width = width + 'px';
    const host = document.createElement(name ? 'emr-icon-button' : 'emr-button');
    const text = document.createElement('span');
    text.dataset.visibleLabel = '';
    if (!name) text.textContent = label;
    const content = name ? (custom ? [svg()] : [])
      : side === 'start' ? [svg(), text] : [text, svg()];
    wrap.append(host);
    root.append(wrap);
    if (app) {
      const ref = createComponent(name ? AngularIconButton : AngularButton, {
        hostElement: host,
        environmentInjector: app.injector,
        projectableNodes: [content],
      });
      app.attachView(ref.hostView);
      if (name) {
        ref.setInput('action', 'edit');
        if (custom) ref.setInput('ariaLabel', name);
        ref.instance.actionRequested.subscribe(action => record(id, action));
      } else {
        ref.instance.clicked.subscribe(() => record(id));
      }
      ref.changeDetectorRef.detectChanges();
    } else {
      host.append(...content);
      if (name) {
        host.action = 'edit';
        if (custom) host.ariaLabel = name;
        host.addEventListener('actionRequested', event => record(id, event.detail));
      } else {
        host.addEventListener('clicked', () => record(id));
      }
    }
  }
};

window.mount = async (framework) => {
  if (framework === 'React') {
    createRoot(document.querySelector('#root')).render(<ReactForm />);
  } else if (framework === 'Angular') {
    const app = await createApplication();
    const root = document.querySelector('#root');
    root.innerHTML = '<form id="angular-form"><input aria-label="Required entry" required><fieldset></fieldset></form>';
    const fieldset = root.querySelector('fieldset');
    for (const [type, label] of [['submit', 'Submit entry'], ['reset', 'Reset entry'], ['button', '${label}']]) {
      const hostElement = document.createElement('emr-button');
      fieldset.append(hostElement);
      const text = document.createTextNode(type === 'submit' ? 'Visible Submit text' : label);
      const ref = createComponent(AngularButton, {
        hostElement, environmentInjector: app.injector, projectableNodes: [[text]],
      });
      app.attachView(ref.hostView);
      ref.setInput('type', type);
      ref.setInput('controlId', 'angular-' + type);
      ref.instance.clicked.subscribe(() => record('activate-' + (type === 'button' ? 'secondary' : type)));
      if (type === 'submit') {
        ref.setInput('ariaLabel', label);
        ref.instance.focused.subscribe(() => record('focus-submit'));
        ref.instance.blurred.subscribe(() => record('blur-submit'));
        window.configureAngular = (patch) => {
          for (const [key, value] of Object.entries({ type: 'submit', disabled: false, loading: false, expanded: undefined, pressed: undefined, ...patch })) {
            ref.setInput(key, value);
          }
          ref.changeDetectorRef.detectChanges();
        };
      }
      ref.changeDetectorRef.detectChanges();
    }
  } else {
    customElements.define('emr-button', LitButton);
    const root = document.querySelector('#root');
    root.innerHTML = '<form id="lit-form"><input aria-label="Required entry" required><fieldset></fieldset></form>';
    const fieldset = root.querySelector('fieldset');
    for (const [type, label] of [['submit', 'Submit entry'], ['reset', 'Reset entry'], ['button', '${label}']]) {
      const element = document.createElement('emr-button');
      element.label = label;
      element.type = type;
      element.controlId = 'lit-' + type;
      if (type === 'submit') {
        element.setAttribute('aria-label', label);
        element.label = 'Visible Submit text';
        element.addEventListener('focused', () => record('focus-submit'));
        element.addEventListener('blurred', () => record('blur-submit'));
      }
      element.addEventListener('clicked', () => record('activate-' + (type === 'button' ? 'secondary' : type)));
      fieldset.append(element);
    }
  }
  const root = document.querySelector('#root');
  root.addEventListener('submit', event => {
    event.preventDefault();
    const submitter = event.submitter;
    record('submit', {
      native: submitter instanceof HTMLButtonElement,
      type: submitter?.type,
      owner: submitter?.form?.id,
      shadowId: submitter?.parentElement?.shadowRoot?.querySelector('[part=button]')?.id,
      id: submitter?.id,
    });
  });
  root.addEventListener('reset', () => record('reset'));
  root.addEventListener('invalid', () => record('invalid'), true);
};
`;

const reactNativeWeb = resolve('packages/emr-react/node_modules/react-native-web/dist/index.js');
const bundle = await build({
  stdin: { contents: source, loader: 'tsx', resolveDir: process.cwd() },
  bundle: true,
  platform: 'browser',
  jsx: 'automatic',
  alias: { 'react-native': reactNativeWeb, react: resolve('packages/emr-react/node_modules/react'), 'react-dom': resolve('packages/emr-react/node_modules/react-dom') },
  define: { 'process.env.NODE_ENV': '"production"' },
  resolveExtensions: ['.web.tsx', '.web.ts', '.tsx', '.ts', '.js'],
  tsconfigRaw: { compilerOptions: { experimentalDecorators: true, useDefineForClassFields: false } },
  write: false,
  plugins: [{
    name: 'compiled-angular-button',
    setup(builder) {
      builder.onLoad({ filter: /emr-(?:button|action-controls)[.]component[.]ts$/ }, ({ path }) => ({
        contents: angularModules.get(path),
        loader: 'js',
      }));
    },
  }],
});
const browser = await chromium.launch();
const referenceLabelSizes = new Map();

async function audit(framework) {
  const page = await browser.newPage();
  try {
    await page.setContent('<main id="root" lang="de"></main>');
    await page.addStyleTag({ content: angularStyle + '\nbody { font-family: var(--emr-font-family); }' });
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.evaluate(name => window.mount(name), framework);
    const prefix = framework.toLowerCase();
    const input = page.getByRole('textbox', { name: 'Required entry' });
    const submit = page.getByRole('button', { name: 'Submit entry', exact: true });
    const reset = page.getByRole('button', { name: 'Reset entry', exact: true });
    const secondary = page.getByRole('button', { name: label, exact: true });
    await expect(page.getByRole('button')).toHaveCount(3);
    await expect(submit).toHaveAttribute('id', prefix + '-submit');
    await expect(reset).toHaveAttribute('id', prefix + '-reset');
    await expect(secondary).toHaveAttribute('type', 'button');
    await expect(submit).toHaveAttribute('type', 'submit');
    await expect(reset).toHaveAttribute('type', 'reset');

    const clearEvents = () => page.evaluate(() => { window.events = []; });
    const events = () => page.evaluate(() => window.events);
    const actions = async () => (await events()).map(entry => entry.event).filter(event => !event.startsWith('focus-') && !event.startsWith('blur-'));
    const assertActions = expected => expect.poll(actions).toEqual(expected);
    const checkNativeSubmitter = async owner => {
      const { detail } = (await events()).find(entry => entry.event === 'submit');
      assert.equal(detail.native, true, framework);
      assert.equal(detail.type, 'submit', framework);
      assert.equal(detail.owner, owner, framework);
      assert.equal(framework === 'Lit' ? detail.shadowId : detail.id, prefix + '-submit', framework);
    };

    await input.focus();
    await clearEvents();
    await page.keyboard.press('Tab');
    await expect(submit).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(reset).toBeFocused();
    assert.deepEqual((await events()).map(entry => entry.event), ['focus-submit', 'blur-submit'], framework);

    await clearEvents();
    await submit.click();
    await assertActions(['activate-submit', 'invalid']);
    await expect(input).toBeFocused();

    await input.fill('Ready');
    for (const method of [async () => submit.click(), async () => submit.press('Enter'), async () => submit.press('Space'), async () => input.press('Enter')]) {
      await clearEvents();
      await method();
      await assertActions(['activate-submit', 'submit']);
      await checkNativeSubmitter(prefix + '-form');
    }

    await clearEvents();
    await secondary.click();
    await assertActions(['activate-secondary']);
    await expect(input).toHaveValue('Ready');

    await clearEvents();
    await reset.press('Space');
    await assertActions(['activate-reset', 'reset']);
    await expect(input).toHaveValue('');

    const configure = patch => page.evaluate(({ framework, patch }) => {
      if (framework === 'React') window.configureReact(patch);
      else if (framework === 'Angular') window.configureAngular(patch);
      else Object.assign(document.querySelector('emr-button'), { type: 'submit', loading: false, disabled: false, expanded: undefined, pressed: undefined, ...patch });
    }, { framework, patch });
    await configure({ expanded: true });
    await expect(submit).toHaveAttribute('aria-expanded', 'true');
    await configure({ expanded: false });
    await expect(submit).toHaveAttribute('aria-expanded', 'false');
    await configure({});
    await input.fill('Ready');
    for (const condition of ['disabled', 'loading']) {
      await configure({ [condition]: true });
      await expect(submit).toBeDisabled();
      if (condition === 'loading') await expect(submit).toHaveAttribute('aria-busy', 'true');
      await clearEvents();
      await submit.evaluate(button => button.click());
      await input.press('Enter');
      assert.deepEqual(await actions(), [], framework + ' ' + condition);
      await configure({});
      await expect(submit).toBeEnabled();
    }

    await page.locator('fieldset').evaluate(set => { set.disabled = true; });
    await expect(submit).toBeDisabled();
    await clearEvents();
    await input.press('Enter');
    assert.deepEqual(await actions(), [], framework + ' disabled fieldset');
    await page.locator('fieldset').evaluate(set => { set.disabled = false; });
    await expect(submit).toBeEnabled();

    await configure({ type: 'button', pressed: false });
    await expect(submit).toHaveAttribute('aria-pressed', 'false');
    await clearEvents();
    await submit.click();
    await assertActions(['activate-submit']);
    await expect(submit).toHaveAttribute('aria-pressed', 'false');
    await configure({ type: 'button', pressed: true });
    await expect(submit).toHaveAttribute('aria-pressed', 'true');
    await configure({ type: 'button' });
    await expect(submit).toHaveAttribute('type', 'button');
    await clearEvents();
    await submit.click();
    await assertActions(['activate-submit']);
    await configure({});
    await expect(submit).toHaveAttribute('type', 'submit');

    if (framework === 'React') {
      for (const [props, expected] of [
        [{ small: true }, '13px'],
        [{ small: false, size: 'sm' }, '13px'],
        [{ small: true, size: 'md' }, '14px'],
        [{ small: true, size: 'lg' }, '16px'],
      ]) {
        await configure(props);
        await expect(submit.getByText('Submit entry', { exact: true })).toHaveCSS('font-size', expected);
      }
      await configure({});
    }

    if (framework === 'Lit') {
      const checkProxy = expected => expect.poll(() => page.locator('emr-button').first().evaluate(
        host => host.querySelectorAll(':scope > button[hidden][aria-hidden="true"]').length,
      )).toBe(expected);
      await checkProxy(1);
      await page.evaluate(() => {
        const submit = document.querySelector('emr-button');
        const position = submit.parentElement;
        submit.remove();
        if (submit.querySelector('button[hidden]')) throw Error('Disconnected proxy remained in the host');
        position.prepend(submit);
      });
      await checkProxy(1);
      await clearEvents();
      await input.press('Enter');
      await assertActions(['activate-submit', 'submit']);
      await checkNativeSubmitter('lit-form');

      await page.evaluate(() => {
        const submit = document.querySelector('emr-button');
        const other = document.createElement('form');
        other.id = 'external-form';
        other.innerHTML = '<input aria-label="External entry" value="Ready">';
        document.querySelector('#root').append(other);
        submit.setAttribute('form', other.id);
      });
      await expect.poll(() => page.locator('emr-button').first().evaluate(host => host.form?.id)).toBe('external-form');
      await clearEvents();
      await page.getByRole('textbox', { name: 'External entry' }).press('Enter');
      await assertActions(['activate-submit', 'submit']);
      await checkNativeSubmitter('external-form');
    }
    for (const width of [160, 250]) {
      await page.locator('fieldset').first().evaluate((fieldset, width) => {
        Object.assign(fieldset.style, { width: width + 'px', minWidth: '0', boxSizing: 'content-box' });
      }, width);
      const bounds = await secondary.boundingBox();
      assert.ok(bounds.width <= width && bounds.height > 44, framework + ' wrapped label at ' + width + 'px');
      assert.equal(await secondary.evaluate(button => button.scrollWidth <= button.clientWidth), true, framework);
      await expect(secondary).toHaveAccessibleName(label);
      const size = [bounds.width, bounds.height];
      if (framework === 'React') referenceLabelSizes.set(width, size);
      else assert.deepEqual(size, referenceLabelSizes.get(width), framework + ' wrapped label at ' + width + 'px');
      console.log(framework + ' Button long label at ' + width + 'px:', ...size);
    }
    console.log(framework + ' Button form, focus, activation, controlled state, ID, and accessible name checks passed.');
  } finally {
    await page.close();
  }
}


const compositionReference = new Map();
const compositionIssues = [];

async function auditCompositions(framework, theme) {
  const page = await browser.newPage({ viewport: { width: 600, height: 800 }, colorScheme: theme });
  try {
    await page.setContent('<html lang="en" class="emr-theme-' + theme + '"><body><main id="root"></main></body></html>');
    await page.addStyleTag({ content: angularStyle + '\nbody { font-family: var(--emr-font-family); }' });
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.evaluate(({ framework, theme }) => window.mountCompositions(framework, theme), { framework, theme });
    for (const spec of composedCases) {
      const fixture = page.locator('[data-case="' + spec.id + '"]');
      const button = fixture.getByRole('button', { name: spec.label, exact: true });
      const svg = fixture.locator('[data-decoration]');
      await expect(button).toHaveAccessibleName(spec.label);
      await expect(button).toHaveAttribute('type', 'button');
      await expect(svg).toHaveAttribute('aria-hidden', 'true');
      await expect(svg).toHaveAttribute('focusable', 'false');
      const layout = await button.evaluate((el, { side, dir }) => {
        const root = el.getRootNode();
        const content = root instanceof ShadowRoot ? root.host : el;
        const glyph = content.querySelector('[data-decoration]');
        const label = content.querySelector('[data-visible-label]');
        const b = el.getBoundingClientRect();
        const g = glyph.getBoundingClientRect();
        const l = label.getBoundingClientRect();
        const style = getComputedStyle(label);
        const range = document.createRange();
        range.selectNodeContents(label);
        const round = n => Math.round(n * 100) / 100;
        const iconOnLeft = (side === 'start') === (dir === 'ltr');
        return {
          width: round(b.width), height: round(b.height),
          iconWidth: round(g.width), iconHeight: round(g.height),
          labelWidth: round(l.width), labelHeight: round(l.height),
          gap: round(iconOnLeft ? l.left - g.right : g.left - l.right),
          lines: [...range.getClientRects()].filter(line => line.width > 0).length,
          direction: style.direction, color: style.color,
          font: [style.fontFamily, style.fontSize, style.fontWeight, style.lineHeight, style.fontFeatureSettings],
          containsContent: Math.min(g.left, l.left) >= b.left - 0.1 && Math.max(g.right, l.right) <= b.right + 0.1 &&
            Math.min(g.top, l.top) >= b.top - 0.1 && Math.max(g.bottom, l.bottom) <= b.bottom + 0.1,
          overflow: el.scrollWidth > el.clientWidth,
        };
      }, { side: spec.side, dir: spec.dir });
      const caseName = framework + '/' + theme + '/' + spec.id;
      const expectedLines = spec.wraps ? layout.lines > 1 : layout.lines === 1;
      if (layout.iconWidth !== 16 || layout.iconHeight !== 16 || layout.width > spec.width ||
        layout.height < 44 || !(layout.gap > 0) || !layout.containsContent || layout.overflow ||
        layout.direction !== spec.dir || !expectedLines) {
        compositionIssues.push([caseName, 'layout', layout]);
      }
      const key = theme + '/' + spec.id;
      const reference = compositionReference.get(key);
      if (reference && JSON.stringify(reference) !== JSON.stringify(layout)) {
        compositionIssues.push([caseName, 'parity', { reference, layout }]);
      }
      if (!reference) compositionReference.set(key, layout);
    }

    const activationFixtures = [
      ...composedCases.filter(spec => spec.id === 'de-start-short' || spec.id === 'ar-end-160'),
      ...iconCases,
    ];
    for (const spec of activationFixtures) {
      const fixture = page.locator('[data-case="' + spec.id + '"]');
      const button = fixture.getByRole('button', { name: spec.label ?? spec.name, exact: true });
      await expect(button).toHaveAccessibleName(spec.label ?? spec.name);
      if (spec.name) {
        const decoration = spec.custom ? fixture.locator('[data-decoration]:visible') : button.locator('svg:visible');
        await expect(decoration).toHaveCount(1);
        await expect(decoration).toHaveAttribute('aria-hidden', 'true');
      }
      await page.evaluate(() => { window.events = []; });
      await button.focus();
      await expect(button).toBeFocused();
      await button.press('Enter');
      await button.press('Space');
      const event = spec.name ? { event: spec.id, detail: 'edit' } : { event: spec.id };
      await expect.poll(() => page.evaluate(() => window.events)).toEqual([event, event]);
    }

    await page.addScriptTag({ path: axePath });
    const axe = await page.evaluate(async () => {
      const { violations, incomplete } = await window.axe.run(document.querySelector('#root'), {
        runOnly: ['button-name', 'aria-hidden-focus', 'aria-valid-attr-value', 'color-contrast'],
      });
      return {
        violations: violations.map(rule => ({ id: rule.id, targets: rule.nodes.map(node => node.target) })),
        incomplete: incomplete.map(rule => rule.id),
      };
    });
    if (axe.violations.length || axe.incomplete.length) compositionIssues.push([framework + '/' + theme, 'axe', axe]);
    console.log(framework + ' Button/Icon Button composition at ' + theme + ': ' +
      composedCases.length + ' localized layouts, keyboard and names, axe ' + JSON.stringify(axe));
  } finally {
    await page.close();
  }
}

try {
  await audit('React');
  await audit('Angular');
  await audit('Lit');
  for (const theme of ['light', 'dark']) {
    for (const framework of ['React', 'Angular', 'Lit']) {
      await auditCompositions(framework, theme);
    }
  }
  assert.deepEqual(compositionIssues, [], 'Button composition parity');
} finally {
  await browser.close();
}
