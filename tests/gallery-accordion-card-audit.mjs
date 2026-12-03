import { chromium, expect } from '@playwright/test';
import { proxyAngularPreview } from './angular-preview-proxy.mjs';

// Accordion and Card audit. The same user action must leave the same observable state in React Web, Lit and Angular.
// Accordion (controlled): an explicitly empty `expandedIds` stays collapsed even with `defaultExpandedIds` (also after a
// remount); a rejected change (host keeps the old ids) leaves the UI untouched while the intent is still emitted; multiple and
// single mode, pointer and keyboard (Enter, Space) toggling; rich panel content is visible only while its panel is open.
// Card: header-only and footer projection render without a title; a click, Enter or Space that starts in a nested button or
// link never activates the card, while plain content and the card itself (pointer, Enter, Space) still do.
// `open=` is the ids the host accepted, `emitted=` the last ids the control asked for, `activations=` the card activations.
// Needs `pnpm site` (:3300) and `pnpm preview:angular` (:4200).
const baseURL = process.env.EMR_GALLERY_URL ?? 'http://localhost:3300';
const frameworks = ['React', 'Lit', 'Angular'];
const failures = [];
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
const page = await context.newPage();
await proxyAngularPreview(page);
page.setDefaultTimeout(10000);
await page.addInitScript(config => localStorage.setItem('emr-gallery-theme:v1', JSON.stringify(config)), { scheme: 'light' });
// A nested link must not navigate away from the gallery route while we press it.
await page.addInitScript(() => document.addEventListener('click', e => { if (e.target?.closest?.('a[href="#nested"]')) e.preventDefault(); }, true));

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
const key = async name => { await page.keyboard.press(name); await settle(); };

async function audit(selector, scenarios) {
  await page.goto(baseURL + '/#' + selector);
  await page.waitForFunction(tag => !!customElements.get(tag), selector);
  const frame = page.frameLocator('iframe[title$="Angular preview"]');
  const previewSelector = `[data-emr-preview="${selector}"]`;
  const stages = [page.locator(previewSelector), page.locator(previewSelector), frame.locator(previewSelector)];
  // One renderer on screen at a time: the gallery shares state across renderers.
  const showOnly = async index => {
    await page.getByRole('button', { name: frameworks[index], exact: true }).first().click();
    await expect(stages[index]).toBeVisible();
    await settle();
  };
  const only = process.env.EMR_AUDIT_SCENARIOS?.split(',');
  for (const scenario of scenarios) {
    if (only && !only.some(fragment => scenario.name.includes(fragment))) continue;
    const results = [];
    for (const [index, name] of frameworks.entries()) {
      await showOnly(index);
      await reset(scenario.props ?? {});
      const stage = stages[index];
      const seen = [];
      const ctx = {
        index, stage, showOnly,
        flag: detail => failures.push({ scenario: scenario.name, renderer: name, detail }),
        record: async extra => { await settle(); seen.push({ ...(await scenario.state(stage)), ...(extra ?? {}) }); },
      };
      await scenario.run(ctx);
      results.push(seen);
      if (JSON.stringify(seen) !== JSON.stringify(scenario.expected)) {
        failures.push({ scenario: scenario.name, renderer: name, expected: scenario.expected, actual: seen });
      }
    }
    console.log(JSON.stringify({ scenario: scenario.name, results }));
  }
}

try {
  // ---- Accordion ----
  const header = (stage, title) => stage.getByRole('button', { name: new RegExp(title) });
  const drops = s => header(s, 'Post-operative cataract');
  const rsvp = s => header(s, 'Emergency return');
  const plan = s => header(s, 'Follow-up plan');
  const accState = async stage => ({
    open: await readout('open'),
    emitted: await readout('emitted'),
    expanded: await Promise.all([drops(stage), rsvp(stage), plan(stage)].map(async h => await h.getAttribute('aria-expanded'))),
  });
  const T = 'true', F = 'false';
  const click = async locator => { await locator.click(); await settle(); };
  const focusThen = async (locator, ...keys) => { await locator.focus(); for (const k of keys) await key(k); };

  await audit('emr-accordion', [
    {
      name: 'explicitly empty expandedIds beats defaultExpandedIds, including after a remount',
      props: { withDefaults: true },
      state: accState,
      run: async ({ stage, index, showOnly, record }) => {
        await record(); // host accepted ['drops']
        await click(drops(stage)); await record(); // collapses to []
        await showOnly((index + 1) % 3); await showOnly(index); // remount with expandedIds=[] and defaults=['drops']
        await record();
      },
      expected: [
        { open: 'drops', emitted: '', expanded: [T, F, F] },
        { open: '', emitted: '', expanded: [F, F, F] },
        { open: '', emitted: '', expanded: [F, F, F] },
      ],
    },
    {
      name: 'rejected change: intent is emitted, host keeps the old ids, UI does not change (pointer and keyboard)',
      props: { rejectChanges: true },
      state: accState,
      run: async ({ stage, record }) => {
        await record();
        await click(rsvp(stage)); await record();
        await focusThen(rsvp(stage), 'Enter'); await record();
        await focusThen(rsvp(stage), 'Space'); await record();
        await click(drops(stage)); await record(); // would collapse 'drops'
      },
      expected: [
        { open: 'drops', emitted: '', expanded: [T, F, F] },
        { open: 'drops', emitted: 'drops,rsvp', expanded: [T, F, F] },
        { open: 'drops', emitted: 'drops,rsvp', expanded: [T, F, F] },
        { open: 'drops', emitted: 'drops,rsvp', expanded: [T, F, F] },
        { open: 'drops', emitted: '', expanded: [T, F, F] },
      ],
    },
    {
      name: 'multiple: independent panels open and close, by pointer',
      state: accState,
      run: async ({ stage, record }) => {
        await click(rsvp(stage)); await record();
        await click(plan(stage)); await record();
        await click(drops(stage)); await record();
        await click(plan(stage)); await record();
      },
      expected: [
        { open: 'drops,rsvp', emitted: 'drops,rsvp', expanded: [T, T, F] },
        { open: 'drops,rsvp,plan', emitted: 'drops,rsvp,plan', expanded: [T, T, T] },
        { open: 'rsvp,plan', emitted: 'rsvp,plan', expanded: [F, T, T] },
        { open: 'rsvp', emitted: 'rsvp', expanded: [F, T, F] },
      ],
    },
    {
      name: 'single mode: opening one panel closes the other',
      props: { multiple: false },
      state: accState,
      run: async ({ stage, record }) => {
        await click(rsvp(stage)); await record();
        await click(rsvp(stage)); await record(); // closing the open one leaves nothing expanded
      },
      expected: [
        { open: 'rsvp', emitted: 'rsvp', expanded: [F, T, F] },
        { open: '', emitted: '', expanded: [F, F, F] },
      ],
    },
    {
      name: 'keyboard: Enter and Space toggle the focused header, arrows move between headers',
      state: accState,
      run: async ({ stage, record }) => {
        await focusThen(rsvp(stage), 'Enter'); await record();
        await key('Space'); await record();
        await key('ArrowDown'); await key('Space'); await record(); // focus moved to 'plan'
        await key('Home'); await key('Enter'); await record(); // first header: collapses 'drops'
      },
      expected: [
        { open: 'drops,rsvp', emitted: 'drops,rsvp', expanded: [T, T, F] },
        { open: 'drops', emitted: 'drops', expanded: [T, F, F] },
        { open: 'drops,plan', emitted: 'drops,plan', expanded: [T, F, T] },
        { open: 'plan', emitted: 'plan', expanded: [F, F, T] },
      ],
    },
    {
      name: 'rich panel content shows only while its panel is open and does not toggle the panel',
      state: async stage => ({ planExpanded: await plan(stage).getAttribute('aria-expanded'), richVisible: await stage.getByTestId('rich-plan-action').isVisible() }),
      run: async ({ stage, record }) => {
        await record();
        await click(plan(stage)); await record();
        await click(stage.getByTestId('rich-plan-action')); await record(); // pressing rich content leaves the panel open
        await click(plan(stage)); await record();
      },
      expected: [
        { planExpanded: F, richVisible: false },
        { planExpanded: T, richVisible: true },
        { planExpanded: T, richVisible: true },
        { planExpanded: F, richVisible: false },
      ],
    },
  ]);

  // ---- Card ----
  const cardEl = stage => stage.locator('[aria-pressed]').first();
  const cardState = async stage => ({
    activations: await readout('activations'),
    title: await stage.getByText('Baseline refraction summary').count(),
    headerAction: await stage.getByRole('button', { name: 'Header action', exact: true }).count(),
    footer: await stage.getByText('Footer note').count(),
  });
  const withoutSlots = { activations: 0, title: 1, headerAction: 0, footer: 0 };
  const nested = (stage, name) => stage.getByTestId(name);

  await audit('emr-card', [
    {
      name: 'nested button and link never activate the card; plain content and the card itself do',
      state: cardState,
      run: async ({ stage, record }) => {
        await record();
        await click(nested(stage, 'card-nested-button')); await record();
        await focusThen(nested(stage, 'card-nested-button'), 'Enter'); await record();
        await key('Space'); await record();
        await click(nested(stage, 'card-nested-link')); await record();
        await focusThen(nested(stage, 'card-nested-link'), 'Enter'); await record();
        await click(nested(stage, 'card-plain')); await record(); // plain content bubbles to the card
        await focusThen(cardEl(stage), 'Enter'); await record();
        await key('Space'); await record();
      },
      expected: [
        withoutSlots, withoutSlots, withoutSlots, withoutSlots, withoutSlots, withoutSlots,
        { ...withoutSlots, activations: 1 }, { ...withoutSlots, activations: 2 }, { ...withoutSlots, activations: 3 },
      ],
    },
    {
      name: 'header-only projection renders without a title and its control does not activate the card',
      props: { slots: 'header-only' },
      state: cardState,
      run: async ({ stage, record }) => {
        await record();
        await click(stage.getByRole('button', { name: 'Header action', exact: true })); await record();
        await focusThen(stage.getByRole('button', { name: 'Header action', exact: true }), 'Enter'); await record();
        await key('Space'); await record();
      },
      expected: Array(4).fill({ activations: 0, title: 0, headerAction: 1, footer: 0 }),
    },
    {
      name: 'footer projection renders alongside the title, and only when provided',
      props: { slots: 'footer' },
      state: cardState,
      run: async ({ record }) => { await record(); },
      expected: [{ activations: 0, title: 1, headerAction: 0, footer: 1 }],
    },
  ]);

  if (failures.length) {
    console.error(JSON.stringify({ failures }, null, 2));
    process.exitCode = 1;
  } else {
    console.log('accordion-card audit: all scenarios matched across React, Lit and Angular');
  }
} finally {
  await browser.close();
}
