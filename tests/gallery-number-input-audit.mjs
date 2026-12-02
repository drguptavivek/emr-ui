import { chromium, expect } from '@playwright/test';
import { proxyAngularPreview } from './angular-preview-proxy.mjs';

// Number Input audit: the same user action must leave the same accepted value in React Web, Lit and Angular.
// Covers pointer steps, arrow keys, raw decimal typing (half-typed, out-of-range, comma, clear), bounds, inherited
// default step, integer mode, locked state and unit rendering. Each scenario runs once per renderer against a fresh
// gallery state, reads the accepted `value=` readout after every action, and fails when the renderers differ or
// differ from the expected sequence.
// Needs `pnpm site` (:3300) and `pnpm preview:angular` (:4200).
const baseURL = process.env.EMR_GALLERY_URL ?? 'http://localhost:3300';
const frameworks = ['React', 'Lit', 'Angular'];
const previewSelector = '[data-emr-preview="emr-number-input"]';
const failures = [];
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
const page = await context.newPage();
await proxyAngularPreview(page);
page.setDefaultTimeout(10000);
await page.addInitScript(config => localStorage.setItem('emr-gallery-theme:v1', JSON.stringify(config)), { scheme: 'light' });

try {
  await page.goto(baseURL + '/#emr-number-input');
  await expect(page.getByRole('heading', { level: 1, name: 'Number Input', exact: true })).toBeVisible();
  await page.waitForFunction(() => !!customElements.get('emr-number-input'));
  const stack = page.getByRole('button', { name: 'Stacked', exact: true });
  if (await stack.getAttribute('aria-pressed') !== 'true') await stack.click();

  const frame = page.frameLocator('iframe[title$="Angular preview"]');
  const stages = [page.locator(previewSelector).nth(0), page.locator(previewSelector).nth(1), frame.locator(previewSelector)];
  const inputs = stages.map(stage => stage.getByRole('textbox'));
  for (const input of inputs) await expect(input).toBeVisible();

  const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 260)))));
  // The `value=` label and its value are sibling nodes in the Active Props strip.
  const readout = async () => (await page.getByText(/^value=$/).first().locator('xpath=..').textContent()).trim().slice('value='.length);
  const propButton = name => page.getByRole('button', { name: new RegExp('^' + name + '=') });
  async function setProp(name, value) {
    const prop = propButton(name);
    for (let attempt = 0; attempt < 6; attempt++) {
      const text = (await prop.textContent()).slice(name.length + 1).trim();
      if (text === JSON.stringify(value)) return;
      await prop.click();
    }
    throw new Error('Unable to set ' + name + ' to ' + value);
  }
  const resetState = async () => {
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await settle();
  };
  const reset = async props => {
    await resetState();
    for (const [name, value] of Object.entries(props)) await setProp(name, value);
    await settle();
  };
  // The gallery host answers asynchronously (React state, then a postMessage round trip to Angular): pace the keys.
  const typeSlow = async text => {
    for (const char of text) {
      await page.keyboard.type(char);
      await settle();
    }
  };
  const press = async key => { await page.keyboard.press(key); await settle(); };
  const stepButton = (index, direction) => stages[index].getByRole('button', { name: new RegExp('^' + direction, 'i') });

  const scenarios = [
    {
      name: 'default step: pointer',
      props: { showSteppers: true },
      run: async (index, record) => {
        await stepButton(index, 'increase').click(); await settle(); await record();
        await stepButton(index, 'decrease').click(); await settle(); await record();
        await stepButton(index, 'decrease').click(); await settle(); await record();
      },
      expected: ['-0.75', '-1.75', '-2.75'],
    },
    {
      name: 'default step: arrow keys',
      props: {},
      run: async (index, record) => {
        await inputs[index].focus();
        await press('ArrowUp'); await record();
        await press('ArrowUp'); await record();
        await press('ArrowDown'); await record();
      },
      expected: ['-0.75', '0.25', '-0.75'],
    },
    {
      name: 'step 0.01 / 0.25: pointer and arrow keys',
      props: { showSteppers: true, step: '0.01' },
      run: async (index, record) => {
        await stepButton(index, 'increase').click(); await settle(); await record();
        await inputs[index].focus();
        await press('ArrowDown'); await record();
        await press('ArrowDown'); await record();
      },
      expected: ['-1.74', '-1.75', '-1.76'],
    },
    {
      name: 'bounds: steps clamp and the button disables at the bound',
      props: { showSteppers: true, range: '-3 to 0' },
      run: async (index, record) => {
        await stepButton(index, 'decrease').click(); await settle(); await record();
        await stepButton(index, 'decrease').click(); await settle(); await record();
        if (!await stepButton(index, 'decrease').isDisabled()) failures.push({ scenario: 'bounds', renderer: frameworks[index], detail: 'decrease enabled at min' });
        await inputs[index].focus();
        await press('ArrowDown'); await record();
        for (let n = 0; n < 4; n++) {
          if (await stepButton(index, 'increase').isEnabled()) await stepButton(index, 'increase').click();
          await settle();
        }
        await record();
      },
      expected: ['-2.75', '-3', '-3', '0'],
    },
    {
      name: 'raw decimal typing: half-typed, comma and clear',
      props: {},
      run: async (index, record) => {
        await inputs[index].click();
        await press('ControlOrMeta+a');
        await typeSlow('-'); await record();
        await typeSlow('2'); await record();
        await typeSlow('.'); await record();
        await typeSlow('5'); await record();
        await press('ControlOrMeta+a');
        await typeSlow('3,5'); await record();
        await press('ControlOrMeta+a');
        await press('Backspace'); await record();
      },
      expected: ['-1.75', '-2', '-2', '-2.5', '3.5', 'null'],
    },
    {
      name: 'raw typing out of range is never emitted and snaps back on blur',
      props: { range: '-3 to 0' },
      run: async (index, record) => {
        await inputs[index].click();
        await press('ControlOrMeta+a');
        await typeSlow('5'); await record();
        await typeSlow('0'); await record();
        await press('ControlOrMeta+a');
        await typeSlow('-2.5'); await record();
        await press('ControlOrMeta+a');
        await typeSlow('-9'); await record();
        await inputs[index].blur(); await settle();
        const shown = await inputs[index].inputValue();
        if (shown !== '-2.5') failures.push({ scenario: 'out-of-range blur', renderer: frameworks[index], detail: 'input shows ' + shown });
      },
      expected: ['-1.75', '-1.75', '-2.5', '-2.5'],
    },
    {
      name: 'integer mode: default step 1, fractional value and fractional text',
      props: { mode: 'integer', showSteppers: true },
      run: async (index, record) => {
        await stepButton(index, 'increase').click(); await settle(); await record();
        await inputs[index].click();
        await press('ControlOrMeta+a');
        await typeSlow('4.5'); await record();
        await press('ArrowUp'); await record();
      },
      expected: ['-1', '4', '5'],
    },
    {
      name: 'locked: no step, no typing, no emit',
      props: { showSteppers: true, readOnly: true },
      run: async (index, record) => {
        await inputs[index].click();
        await press('ArrowUp'); await record();
        await page.keyboard.type('9'); await settle(); await record();
        for (const direction of ['increase', 'decrease']) {
          const button = stepButton(index, direction);
          if (await button.count() && await button.isEnabled()) failures.push({ scenario: 'locked', renderer: frameworks[index], detail: direction + ' enabled' });
        }
      },
      expected: ['-1.75', '-1.75'],
    },
  ];

  const only = process.env.EMR_AUDIT_SCENARIOS?.split(',');
  for (const scenario of scenarios) {
    if (only && !only.some(fragment => scenario.name.includes(fragment))) continue;
    const results = [];
    for (const [index, name] of frameworks.entries()) {
      await reset(scenario.props);
      const seen = [];
      await scenario.run(index, async () => { await settle(); seen.push(await readout()); });
      results.push(seen);
      if (JSON.stringify(seen) !== JSON.stringify(scenario.expected)) {
        failures.push({ scenario: scenario.name, renderer: name, expected: scenario.expected, actual: seen });
      }
    }
    console.log(JSON.stringify({ scenario: scenario.name, results }));
  }

  // Unit renders with and without steppers in every renderer.
  await reset({ unit: 'D' });
  for (const showSteppers of [false, true]) {
    await setProp('showSteppers', showSteppers);
    await settle();
    for (const [index, name] of frameworks.entries()) {
      const visible = await stages[index].getByText('D', { exact: true }).evaluateAll(nodes => nodes.some(node => node.getBoundingClientRect().width > 1));
      if (!visible) failures.push({ scenario: 'unit', renderer: name, detail: 'unit D not rendered (showSteppers=' + showSteppers + ')' });
    }
  }

  if (failures.length) {
    console.error(JSON.stringify({ failures }, null, 2));
    process.exitCode = 1;
  } else {
    console.log('number-input audit: all scenarios matched across React, Lit and Angular');
  }
} finally {
  await browser.close();
}
