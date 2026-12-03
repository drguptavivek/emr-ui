import { chromium, expect } from '@playwright/test';
import { proxyAngularPreview } from './angular-preview-proxy.mjs';
import { resolveDateInputMaxWidth } from '../packages/emr-controller/dist/index.js';

// Date Input audit: the same user action must leave the same accepted value, events and accessible names in React Web,
// Lit and Angular. Covers default display (unset displayFormat, precision narrowing), typed / cleared / out-of-range
// (min/max) text and calendar picks, Clear, locked state, input/commit/focus events, accessible names, and the width
// of the bare control at 1440 and 390 (see the width section for how "bare" is measured per renderer).
// Each scenario runs once per renderer against a fresh gallery state, reads the accepted `value=` and counter readouts
// from the Active Props strip, and fails when the renderers differ or differ from the expected sequence.
// Needs `pnpm site` (:3300) and `pnpm preview:angular` (:4200).
const baseURL = process.env.EMR_GALLERY_URL ?? 'http://localhost:3300';
const angularURL = process.env.EMR_ANGULAR_PREVIEW_URL ?? 'http://localhost:4200';
const frameworks = ['React', 'Lit', 'Angular'];
const previewSelector = '[data-emr-preview="emr-date-input"]';
const label = 'Next glaucoma review date';
const failures = [];
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
const page = await context.newPage();
await proxyAngularPreview(page);
page.setDefaultTimeout(10000);
await page.addInitScript(config => localStorage.setItem('emr-gallery-theme:v1', JSON.stringify(config)), { scheme: 'light' });

try {
  await page.goto(baseURL + '/#emr-date-input');
  await expect(page.getByRole('heading', { level: 1, name: 'Date Input', exact: true })).toBeVisible();
  await page.waitForFunction(() => !!customElements.get('emr-date-input'));
  const stack = page.getByRole('button', { name: 'Stacked', exact: true });
  if (await stack.getAttribute('aria-pressed') !== 'true') await stack.click();

  const frame = page.frameLocator('iframe[title$="Angular preview"]');
  const stages = [page.locator(previewSelector).nth(0), page.locator(previewSelector).nth(1), frame.locator(previewSelector)];
  const inputs = stages.map(stage => stage.getByRole('textbox'));
  for (const input of inputs) await expect(input).toBeVisible();
  // Lit keeps the calendar in a shadow-DOM popover, Angular inside its frame.
  const calendarScope = index => (index === 2 ? frame.locator('body') : page);

  const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 260)))));
  const propButton = name => page.getByRole('button', { name: new RegExp('^' + name + '=') });
  // The Active Props strip renders `key=` and its JSON value as sibling nodes.
  const readState = async key => JSON.parse((await page.getByText(new RegExp('^' + key + '=$')).first().locator('xpath=..').textContent()).trim().slice(key.length + 1));
  async function setProp(name, value) {
    const prop = propButton(name);
    for (let attempt = 0; attempt < 8; attempt++) {
      if (JSON.stringify(await readState(name)) === JSON.stringify(value)) return;
      await prop.click();
    }
    throw new Error('Unable to set ' + name + ' to ' + value);
  }
  const reset = async props => {
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await settle();
    for (const [name, value] of Object.entries(props)) await setProp(name, value);
    await settle();
  };
  const typeSlow = async text => {
    for (const char of text) {
      await page.keyboard.type(char);
      await settle();
    }
  };
  const press = async key => { await page.keyboard.press(key); await settle(); };
  const typeFresh = async (index, text) => {
    await inputs[index].click();
    await press('ControlOrMeta+a');
    if (text === '') await press('Backspace');
    else await typeSlow(text);
  };
  const accessibleName = async locator => /^- \w+ "([^"]*)"/.exec(await locator.ariaSnapshot())?.[1] ?? null;
  const pickerButton = index => stages[index].getByRole('button', { name: 'Choose date', exact: true });
  const clearButton = index => stages[index].getByRole('button', { name: 'Clear ' + label, exact: true });
  const isDisabled = async locator => (await locator.isDisabled()) || (await locator.getAttribute('aria-disabled')) === 'true';

  const scenarios = [
    {
      name: 'default display: unset displayFormat, precision narrowing, explicit orders',
      props: {},
      run: async (index, record) => {
        const shown = async () => record((await inputs[index].inputValue()) + ' | ' + (await inputs[index].getAttribute('placeholder')));
        await shown();
        await setProp('precision', 'month'); await settle(); await shown();
        await setProp('precision', 'year'); await settle(); await shown();
        await setProp('precision', 'day');
        await setProp('displayFormat', 'yyyy-mm-dd'); await settle(); await shown();
        await setProp('displayFormat', 'mm/dd/yyyy'); await settle(); await shown();
        await setProp('displayFormat', 'default'); await settle(); await shown();
      },
      expected: [
        '14-10-2026 | dd-mm-yyyy', '10-2026 | mm-yyyy', '2026 | yyyy',
        '2026-10-14 | yyyy-mm-dd', '10/14/2026 | mm/dd/yyyy', '14-10-2026 | dd-mm-yyyy',
      ],
    },
    {
      name: 'typed and cleared: only complete real dates emit, blur restores',
      props: {},
      run: async (index, record) => {
        const value = async () => record(await readState('value'));
        await typeFresh(index, '05-11-2026'); await value();
        await typeFresh(index, '31-02-2026'); await value();
        await inputs[index].blur(); await settle();
        record('shown ' + await inputs[index].inputValue());
        await typeFresh(index, '01122026'); await value();
        await typeFresh(index, '2026-12-25'); await value();
        await typeFresh(index, ''); await value();
        await typeFresh(index, '12-1'); await value();
      },
      expected: ['2026-11-05', '2026-11-05', 'shown 05-11-2026', '2026-12-01', '2026-12-25', null, null],
    },
    {
      name: 'out of range: typed and calendar picks inside min/max only',
      props: { range: '2026-10-01 to 2026-10-31' },
      run: async (index, record) => {
        const value = async () => record(await readState('value'));
        await typeFresh(index, '15-10-2026'); await value();
        await typeFresh(index, '15-11-2026'); await value();
        await inputs[index].blur(); await settle();
        record('shown ' + await inputs[index].inputValue());
        await typeFresh(index, '30-09-2026'); await value();
        await typeFresh(index, '01-10-2026'); await value();
        await typeFresh(index, '31-10-2026'); await value();
      },
      expected: ['2026-10-15', '2026-10-15', 'shown 15-10-2026', '2026-10-15', '2026-10-01', '2026-10-31'],
    },
    {
      // The React Web calendar popover (an RN-web Modal) never mounts under headless Chromium, with or without these changes
      // (checked against HEAD), so only Lit and Angular are compared here. See docs/audits/emr-date-input.md.
      name: 'calendar picks: out-of-range days are disabled and ignored',
      renderers: [1, 2],
      props: { range: '2026-10-01 to 2026-10-31' },
      run: async (index, record) => {
        await pickerButton(index).click(); await settle();
        const scope = calendarScope(index);
        const day = name => scope.getByRole('button', { name, exact: true });
        record('disabled ' + [await isDisabled(day('30 September 2026')), await isDisabled(day('1 November 2026')), await isDisabled(day('15 October 2026'))].join(','));
        await day('1 November 2026').click({ force: true }); await settle();
        record(await readState('value'));
        await day('20 October 2026').click(); await settle();
        record(await readState('value'));
      },
      expected: ['disabled true,true,false', '2026-10-14', '2026-10-20'],
    },
    {
      name: 'clear: button emits null then cleared, hides when empty or locked',
      props: { clearable: true },
      run: async (index, record) => {
        record('clear buttons ' + await clearButton(index).count());
        await clearButton(index).click(); await settle();
        record(await readState('value'));
        record('cleared ' + await readState('clearedCount'));
        record('clear buttons ' + await clearButton(index).count());
        await typeFresh(index, '05-11-2026');
        record(await readState('value'));
        await setProp('readOnly', true); await settle();
        record('locked clear buttons ' + await clearButton(index).count());
      },
      expected: ['clear buttons 1', null, 'cleared 1', 'clear buttons 0', '2026-11-05', 'locked clear buttons 0'],
    },
    {
      name: 'locked: no typing, no picker, no events',
      props: { readOnly: true },
      run: async (index, record) => {
        await inputs[index].click();
        await page.keyboard.type('01-01-2026'); await settle();
        record(await readState('value'));
        await press('Enter');
        record('submitted ' + await readState('submittedCount'));
        record('picker disabled ' + await isDisabled(pickerButton(index)));
        await inputs[index].blur(); await settle();
        record('shown ' + await inputs[index].inputValue());
      },
      expected: ['2026-10-14', 'submitted 0', 'picker disabled true', 'shown 14-10-2026'],
    },
    {
      name: 'events: focus, input, Enter and blur',
      props: {},
      run: async (index, record) => {
        const read = async () => (await Promise.all(['focusedCount', 'submittedCount', 'blurredCount', 'clearedCount'].map(readState))).join(',');
        await inputs[index].click(); await settle();
        record('focus ' + await read());
        await typeFresh(index, '05-11-2026');
        record('input ' + await readState('value') + ' ' + await read());
        await press('Enter');
        record('enter ' + await read());
        await inputs[index].blur(); await settle();
        record('blur ' + await read());
      },
      expected: ['focus 1,0,0,0', 'input 2026-11-05 1,0,0,0', 'enter 1,1,0,0', 'blur 1,1,1,0'],
    },
    {
      name: 'accessible names: field, picker and clear',
      props: { clearable: true, required: true },
      run: async (index, record) => {
        record('textbox ' + await accessibleName(inputs[index]));
        record('picker ' + await pickerButton(index).count());
        record('clear ' + await clearButton(index).count());
        record('required ' + (await inputs[index].evaluate(el => el.required || el.getAttribute('aria-required') === 'true')));
        await setProp('required', false); await setProp('clearable', false); await settle();
        record('textbox ' + await accessibleName(inputs[index]));
      },
      expected: [`textbox ${label}`, 'picker 1', 'clear 1', 'required true', `textbox ${label}`],
    },
  ];

  const only = process.env.EMR_AUDIT_SCENARIOS?.split(',');
  for (const scenario of scenarios) {
    if (only && !only.some(fragment => scenario.name.includes(fragment))) continue;
    const results = [];
    for (const [index, name] of frameworks.entries()) {
      if (scenario.renderers && !scenario.renderers.includes(index)) continue;
      await reset(scenario.props);
      const seen = [];
      await scenario.run(index, async entry => { seen.push(entry); });
      results.push(seen);
      if (JSON.stringify(seen) !== JSON.stringify(scenario.expected)) {
        failures.push({ scenario: scenario.name, renderer: name, expected: scenario.expected, actual: seen });
      }
    }
    console.log(JSON.stringify({ scenario: scenario.name, results }));
  }

  // Width. A date control that fills its container (`fullWidth`, the default) or stops at its precision's natural width
  // (`fullWidth=false`; +Clear when `clearable`), measured with no gallery width rule in play:
  //  - Angular: its own standalone preview page (:4200), no gallery around it, with the gallery stylesheet's width cap
  //    (component-preview.css, which that page imports) removed.
  //  - Lit: a bare element appended to a fixed-width div that carries no gallery selector.
  //  - React Web: no standalone page exists, so the gallery's `[data-emr-preview]` width cap is removed and the control
  //    is measured against its card's content width.
  // Run at 1440 and 390; the control must also stay inside the viewport.
  const widthCases = [
    { props: {}, cap: null },
    { props: { fullWidth: false }, cap: resolveDateInputMaxWidth('day', false) },
    { props: { fullWidth: false, precision: 'month' }, cap: resolveDateInputMaxWidth('month', false) },
    { props: { fullWidth: false, precision: 'year' }, cap: resolveDateInputMaxWidth('year', false) },
    { props: { fullWidth: false, clearable: true }, cap: resolveDateInputMaxWidth('day', true) },
  ];
  const innerWidth = el => {
    const style = getComputedStyle(el);
    return el.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth);
  };
  const widthRows = [];
  await page.addStyleTag({ content: `${previewSelector} { max-width: none !important; }` });
  const angularPage = await context.newPage();
  await proxyAngularPreview(angularPage);
  for (const viewport of [1440, 390]) {
    await page.setViewportSize({ width: viewport, height: 1000 });
    await angularPage.setViewportSize({ width: viewport, height: 1000 });
    await settle();
    for (const { props, cap } of widthCases) {
      await reset(props);
      await page.waitForTimeout(400);
      const measured = [];
      // React: control wrapper = the bordered row around the text input.
      measured.push({
        wrap: (await inputs[0].locator('xpath=..').boundingBox()).width,
        container: await stages[0].evaluate(innerWidth),
      });
      // Lit: bare element in a fixed-width sandbox.
      measured.push(await page.evaluate(({ props, viewport }) => {
        const box = document.createElement('div');
        box.style.cssText = `position:fixed;top:0;left:0;z-index:-1;width:${viewport - 32}px`;
        const el = document.createElement('emr-date-input');
        Object.assign(el, { label: 'Review date', value: '2026-10-14', ...props });
        box.append(el);
        document.body.append(box);
        return el.updateComplete.then(() => {
          const wrap = el.shadowRoot.querySelector('.date-wrap').getBoundingClientRect();
          const result = { wrap: wrap.width, container: viewport - 32 };
          box.remove();
          return result;
        });
      }, { props: { fullWidth: props.fullWidth ?? true, precision: props.precision ?? 'day', clearable: props.clearable ?? false }, viewport }));
      // Angular: standalone preview page, state through the query string.
      const query = new URLSearchParams({ selector: 'emr-date-input', value: '2026-10-14', ...Object.fromEntries(Object.entries(props).map(([k, v]) => [k, String(v)])) });
      await angularPage.goto(`${angularURL}/?${query}`);
      // The preview app imports the gallery's component-preview.css, so drop its width cap here too.
      await angularPage.addStyleTag({ content: `${previewSelector} { max-width: none !important; }` });
      const angularWrap = angularPage.locator('.emr-time-input__wrap');
      await expect(angularWrap).toBeVisible();
      await angularPage.waitForTimeout(300);
      measured.push({
        wrap: (await angularWrap.boundingBox()).width,
        container: await angularPage.locator('emr-date-input').evaluate(el => {
          const parent = el.parentElement;
          const style = getComputedStyle(parent);
          return parent.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        }),
      });
      for (const [index, { wrap, container }] of measured.entries()) {
        const expected = cap === null ? container : Math.min(container, cap);
        widthRows.push({ viewport, renderer: frameworks[index], props: JSON.stringify(props), wrap: Math.round(wrap * 10) / 10, container: Math.round(container * 10) / 10, expected });
        if (Math.abs(wrap - expected) > 1.5) {
          failures.push({ scenario: 'width', renderer: frameworks[index], viewport, props, expected, actual: wrap, container });
        }
        if (wrap > viewport) failures.push({ scenario: 'width overflow', renderer: frameworks[index], viewport, props, actual: wrap });
      }
    }
  }
  console.log(JSON.stringify({ scenario: 'width (bare control)', rows: widthRows }));

  if (failures.length) {
    console.error(JSON.stringify({ failures }, null, 2));
    process.exitCode = 1;
  } else {
    console.log('date-input audit: all scenarios matched across React, Lit and Angular');
  }
} finally {
  await browser.close();
}
