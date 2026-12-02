import { chromium, expect } from '@playwright/test';
import { proxyAngularPreview } from './angular-preview-proxy.mjs';

// Paired Input audit: the same user action must leave the same per-side payloads, aria state and events in React Web,
// Lit and Angular. Covers mixed text / integer / decimal / select sides, rejected edits (accepted value preserved, only
// that side aria-invalid, snap back on blur), per-side errors, an explicit empty options list, intentionally empty
// sides and blur. Typing is char by char, so `21` leaves the accepted `2` and `7.5` leaves `7`. Each scenario runs once per renderer against a fresh gallery state, reads the `od=`, `os=` and
// `blurs=` readouts, and fails when the renderers differ from each other or from the expected sequence.
// Needs `pnpm site` (:3300) and `pnpm preview:angular` (:4200).
const baseURL = process.env.EMR_GALLERY_URL ?? 'http://localhost:3300';
const frameworks = ['React', 'Lit', 'Angular'];
const previewSelector = '[data-emr-preview="emr-paired-input"]';
const failures = [];
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
const page = await context.newPage();
await proxyAngularPreview(page);
page.setDefaultTimeout(10000);
await page.addInitScript(config => localStorage.setItem('emr-gallery-theme:v1', JSON.stringify(config)), { scheme: 'light' });

try {
  await page.goto(baseURL + '/#emr-paired-input');
  await expect(page.getByRole('heading', { level: 1, name: 'Paired Input', exact: true })).toBeVisible();
  await page.waitForFunction(() => !!customElements.get('emr-paired-input'));
  const stack = page.getByRole('button', { name: 'Stacked', exact: true });
  if (await stack.getAttribute('aria-pressed') !== 'true') await stack.click();

  const frame = page.frameLocator('iframe[title$="Angular preview"]');
  const stages = [page.locator(previewSelector).nth(0), page.locator(previewSelector).nth(1), frame.locator(previewSelector)];
  const sideInput = (index, side) => stages[index].getByLabel(new RegExp(', ' + side + '$')).and(stages[index].locator('input'));
  for (const index of [0, 1, 2]) await expect(sideInput(index, 'OD')).toBeVisible();

  const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 260)))));
  const readout = async name => {
    const text = (await page.getByText(new RegExp('^' + name + '=$')).first().locator('xpath=..').textContent()).trim().slice(name.length + 1);
    return JSON.parse(text);
  };
  const propButton = name => page.getByRole('button', { name: new RegExp('^' + name + '=') });
  async function setProp(name, value) {
    const prop = propButton(name);
    for (let attempt = 0; attempt < 8; attempt++) {
      const text = (await prop.textContent()).slice(name.length + 1).trim();
      if (text === JSON.stringify(value)) return;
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
  const replaceWith = async (index, side, text) => {
    await sideInput(index, side).click();
    await page.keyboard.press('ControlOrMeta+a');
    if (text === '') await page.keyboard.press('Backspace'); else await typeSlow(text);
    await settle();
  };
  const snapshot = async () => ({ od: await readout('od'), os: await readout('os') });
  const invalidOf = async (index, side) => (await sideInput(index, side).getAttribute('aria-invalid')) === 'true';

  const scenarios = [
    {
      name: 'mixed integer + decimal sides with bounds: rejected text never emits',
      props: { firstType: 'integer', secondType: 'decimal', bounds: '0 to 20' },
      run: async (index, record) => {
        await replaceWith(index, 'OD', 'abc'); await record();
        await replaceWith(index, 'OD', '21'); await record();
        await replaceWith(index, 'OD', '7.5'); await record();
        await replaceWith(index, 'OD', '12'); await record();
        await replaceWith(index, 'OS', 'x'); await record();
        await replaceWith(index, 'OS', '2,5'); await record();
        await replaceWith(index, 'OS', '-1'); await record();
      },
      expected: [
        { od: '6/6', os: '6/9' }, { od: '2', os: '6/9' }, { od: '7', os: '6/9' }, { od: '12', os: '6/9' },
        { od: '12', os: '6/9' }, { od: '12', os: '2.5' }, { od: '12', os: '2.5' },
      ],
    },
    {
      name: 'rejected edit: only that side aria-invalid, snaps back on blur, blur emitted once',
      props: { firstType: 'integer', secondType: 'text' },
      run: async (index, record) => {
        await replaceWith(index, 'OD', 'abc');
        await record();
        if (!await invalidOf(index, 'OD')) failures.push({ scenario: 'rejected edit', renderer: frameworks[index], detail: 'OD not aria-invalid while draft is rejected' });
        if (await invalidOf(index, 'OS')) failures.push({ scenario: 'rejected edit', renderer: frameworks[index], detail: 'OS aria-invalid from the OD draft' });
        const blursBefore = await readout('blurs');
        await sideInput(index, 'OD').blur(); await settle();
        await record();
        const shown = await sideInput(index, 'OD').inputValue();
        if (shown !== '6/6') failures.push({ scenario: 'rejected edit', renderer: frameworks[index], detail: 'OD shows ' + shown + ' after blur' });
        if (await invalidOf(index, 'OD')) failures.push({ scenario: 'rejected edit', renderer: frameworks[index], detail: 'OD still aria-invalid after blur' });
        const blurs = (await readout('blurs')) - blursBefore;
        if (blurs !== 1) failures.push({ scenario: 'rejected edit', renderer: frameworks[index], detail: 'blur events ' + blurs });
      },
      expected: [{ od: '6/6', os: '6/9' }, { od: '6/6', os: '6/9' }],
    },
    {
      name: 'per-side errors: aria-invalid and error text on the named side only',
      props: { firstError: 'OD is not a valid reading' },
      run: async (index, record) => {
        await record();
        if (!await invalidOf(index, 'OD')) failures.push({ scenario: 'per-side error', renderer: frameworks[index], detail: 'OD not aria-invalid' });
        if (await invalidOf(index, 'OS')) failures.push({ scenario: 'per-side error', renderer: frameworks[index], detail: 'OS aria-invalid' });
        const alerts = await stages[index].getByRole('alert').allTextContents();
        if (!alerts.some(text => text.includes('OD is not a valid reading'))) failures.push({ scenario: 'per-side error', renderer: frameworks[index], detail: 'no alert text: ' + JSON.stringify(alerts) });
        const describedBy = await sideInput(index, 'OD').getAttribute('aria-describedby');
        if (!describedBy) failures.push({ scenario: 'per-side error', renderer: frameworks[index], detail: 'OD has no aria-describedby' });
        if (await sideInput(index, 'OS').getAttribute('aria-describedby')) failures.push({ scenario: 'per-side error', renderer: frameworks[index], detail: 'OS aria-describedby set by the OD error' });
      },
      expected: [{ od: '6/6', os: '6/9' }],
    },
    {
      name: 'empty sides stay empty: clearing emits null, not an empty string or 0',
      props: { firstType: 'decimal', secondType: 'integer' },
      run: async (index, record) => {
        await replaceWith(index, 'OD', ''); await record();
        await replaceWith(index, 'OS', ''); await record();
        for (const side of ['OD', 'OS']) {
          const shown = await sideInput(index, side).inputValue();
          if (shown !== '') failures.push({ scenario: 'empty sides', renderer: frameworks[index], detail: side + ' shows ' + JSON.stringify(shown) });
        }
      },
      expected: [{ od: null, os: '6/9' }, { od: null, os: null }],
    },
    {
      name: 'explicit empty options list: first side has none, second inherits the shared list',
      props: { inputType: 'select', firstOptions: 'empty' },
      run: async (index, record) => {
        await record();
        const counts = [];
        for (const side of ['OD', 'OS']) {
          await stages[index].getByRole('combobox', { name: new RegExp(', ' + side + '(,|$)') }).click();
          await settle();
          counts.push(await (index === 2 ? frame : page).locator('[role="option"]').count());
          await page.keyboard.press('Escape');
          await settle();
        }
        if (counts[0] !== 0 || counts[1] < 12) failures.push({ scenario: 'empty options', renderer: frameworks[index], detail: 'option counts OD/OS ' + JSON.stringify(counts) });
      },
      expected: [{ od: '6/6', os: '6/9' }],
    },
  ];

  const only = process.env.EMR_AUDIT_SCENARIOS?.split(',');
  for (const scenario of scenarios) {
    if (only && !only.some(fragment => scenario.name.includes(fragment))) continue;
    const results = [];
    for (const [index, name] of frameworks.entries()) {
      await reset(scenario.props);
      const seen = [];
      await scenario.run(index, async () => { await settle(); seen.push(await snapshot()); });
      results.push(seen);
      if (JSON.stringify(seen) !== JSON.stringify(scenario.expected)) {
        failures.push({ scenario: scenario.name, renderer: name, expected: scenario.expected, actual: seen });
      }
    }
    console.log(JSON.stringify({ scenario: scenario.name, results }));
  }

  if (failures.length) {
    console.error(JSON.stringify({ failures }, null, 2));
    process.exitCode = 1;
  } else {
    console.log('paired-input audit: all scenarios matched across React, Lit and Angular');
  }
} finally {
  await browser.close();
}
