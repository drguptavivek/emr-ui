import { chromium, expect } from '@playwright/test';
import { proxyAngularPreview } from './angular-preview-proxy.mjs';

// Search Select capacity audit: with `multiple`, `creatable` and `maxSelections=2`, the same user action must leave the same
// selection and query in React Web, Lit and Angular. At capacity, selecting an unselected option and creating a new value are
// both ignored by pointer and by keyboard (Enter), the typed query survives the refused attempt, and removal (chip button or
// toggling a selected option) still works, which frees one slot again. Covers flat and grouped options, local and remote
// filtering, and read-only. Each scenario runs once per renderer against a fresh gallery state, reads the `chosen=` readout
// (the value list the control emitted), and fails when the renderers differ from each other or from the expected sequence.
// Needs `pnpm site` (:3300) and `pnpm preview:angular` (:4200).
const baseURL = process.env.EMR_GALLERY_URL ?? 'http://localhost:3300';
const frameworks = ['React', 'Lit', 'Angular'];
const previewSelector = '[data-emr-preview="emr-search-select"]';
const failures = [];
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
const page = await context.newPage();
await proxyAngularPreview(page);
page.setDefaultTimeout(10000);
await page.addInitScript(config => localStorage.setItem('emr-gallery-theme:v1', JSON.stringify(config)), { scheme: 'light' });

try {
  await page.goto(baseURL + '/#emr-search-select');
  await expect(page.getByRole('heading', { level: 1, name: 'Search Select', exact: true })).toBeVisible();
  await page.waitForFunction(() => !!customElements.get('emr-search-select'));

  // One renderer on screen at a time: the gallery shares state across renderers, so an open Lit panel would otherwise close
  // the React and Angular panels on every pointer press outside it.
  const frame = page.frameLocator('iframe[title$="Angular preview"]');
  const stages = [page.locator(previewSelector), page.locator(previewSelector), frame.locator(previewSelector)];
  const combobox = index => stages[index].getByRole('combobox');
  const showOnly = async index => {
    await page.getByRole('button', { name: frameworks[index], exact: true }).first().click();
    await expect(combobox(index)).toBeVisible();
  };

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
  const option = (index, name) => stages[index].getByRole('option', { name: new RegExp(name) });
  const open = async index => { await combobox(index).click(); await settle(); };
  // A disabled row swallows the click; force skips Playwright's actionability wait so the refused attempt really happens.
  const press = async locator => { await locator.click({ force: true }); await settle(); };
  const typeQuery = async (index, text) => {
    await combobox(index).click();
    await page.keyboard.press('ControlOrMeta+a');
    if (text === '') await page.keyboard.press('Backspace');
    else for (const char of text) { await page.keyboard.type(char); await settle(); } // char by char, like the paired-input audit
    await settle();
  };
  const key = async name => { await page.keyboard.press(name); await settle(); };
  const state = async index => ({ chosen: await readout('chosen'), query: await combobox(index).inputValue() });
  const flag = (scenario, index, detail) => failures.push({ scenario, renderer: frameworks[index], detail });

  const capacityProps = { multiple: true, creatable: true, maxSelections: 2 };
  const capacity = (name, extra) => ({
    name,
    props: { ...capacityProps, ...extra },
    run: async (index, record) => {
      await open(index);
      await press(option(index, 'Beta')); await record(); // fills the two slots: alpha, beta
      await press(option(index, 'Gamma')); await record(); // select by pointer at capacity
      if (await option(index, 'Gamma').getAttribute('aria-disabled') !== 'true') flag(name, index, 'Gamma not aria-disabled at capacity');
      await key('End'); await key('Enter'); await record(); // select by keyboard at capacity
      await typeQuery(index, 'Zeta'); await record();
      const create = option(index, 'Create');
      if (await create.getAttribute('aria-disabled') !== 'true') flag(name, index, 'create row not aria-disabled at capacity');
      await press(create); await record(); // create by pointer at capacity
      await key('Enter'); await record(); // create by Enter at capacity
      await typeQuery(index, '');
      await press(stages[index].getByRole('button', { name: /^Remove Alpha/ })); await record(); // removal by chip at capacity
      await typeQuery(index, 'Zeta'); await key('Enter'); await record(); // create below capacity works again; the gallery host keeps the query
      await typeQuery(index, '');
      await press(option(index, 'Beta')); await record(); // removal by toggling a selected option at capacity
      if (extra.grouped && !(await stages[index].getByText('Group B').first().isVisible())) flag(name, index, 'no Group B header');
    },
    expected: [
      { chosen: 'alpha,beta', query: '' }, { chosen: 'alpha,beta', query: '' }, { chosen: 'alpha,beta', query: '' },
      { chosen: 'alpha,beta', query: 'Zeta' }, { chosen: 'alpha,beta', query: 'Zeta' }, { chosen: 'alpha,beta', query: 'Zeta' },
      { chosen: 'beta', query: '' }, { chosen: 'beta,Zeta', query: 'Zeta' }, { chosen: 'Zeta', query: '' },
    ],
  });

  const scenarios = [
    capacity('flat options, local filtering: select and create refused at capacity, removal still works', { filterMode: 'local' }),
    capacity('grouped options, local filtering: select and create refused at capacity, removal still works', { filterMode: 'local', grouped: true }),
    capacity('flat options, remote results: select and create refused at capacity, removal still works', { filterMode: 'remote' }),
    capacity('grouped options, remote results: select and create refused at capacity, removal still works', { filterMode: 'remote', grouped: true }),
    {
      name: 'read-only at capacity: nothing opens, nothing is created, selected, or removed',
      props: capacityProps,
      before: async index => { await open(index); await press(option(index, 'Beta')); await key('Escape'); await setProp('readOnly', true); await settle(); },
      run: async (index, record) => {
        await record();
        await combobox(index).click({ force: true }); await settle();
        for (const char of 'Zeta') { await page.keyboard.type(char); await settle(); }
        await key('Enter'); await record();
        if (await combobox(index).getAttribute('aria-readonly') !== 'true') flag('read-only', index, 'input not aria-readonly');
        if (await stages[index].getByRole('listbox').count()) flag('read-only', index, 'listbox opened');
        if (await stages[index].getByRole('button', { name: /^Remove / }).count()) flag('read-only', index, 'chip remove button offered');
      },
      expected: [{ chosen: 'alpha,beta', query: '' }, { chosen: 'alpha,beta', query: '' }],
    },
  ];

  const only = process.env.EMR_AUDIT_SCENARIOS?.split(',');
  for (const scenario of scenarios) {
    if (only && !only.some(fragment => scenario.name.includes(fragment))) continue;
    const results = [];
    for (const [index, name] of frameworks.entries()) {
      await showOnly(index);
      await reset(scenario.props);
      await scenario.before?.(index);
      const seen = [];
      await scenario.run(index, async () => { await settle(); seen.push(await state(index)); });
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
    console.log('search-select audit: all scenarios matched across React, Lit and Angular');
  }
} finally {
  await browser.close();
}
