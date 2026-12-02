// Structured Menu / Split Button audit (groups, checkbox/radio rows, one submenu level) across
// React, Lit and Angular in the Component Docs gallery. Needs `pnpm site` (:3300) and
// `pnpm preview:angular` (:4200); set EMR_ANGULAR_PREVIEW_URL to audit another Angular port.
import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import axe from 'axe-core';
import { proxyAngularPreview } from './angular-preview-proxy.mjs';

const baseURL = process.env.EMR_GALLERY_URL ?? 'http://localhost:3300';
const frameworks = ['React', 'Lit', 'Angular'];
const sources = ['react', 'lit', 'angular'];
const tolerance = 1;
const failures = [];
const browser = await chromium.launch();

const COMPONENTS = [
  { selector: 'emr-menu', heading: 'Menu', trigger: 'Encounter actions' },
  { selector: 'emr-split-button', heading: 'Split Button', trigger: 'Sign encounter options' },
];

function check(condition, message) {
  if (!condition) failures.push(message);
}

async function documentBounds(locator) {
  return locator.evaluate(element => {
    const rect = element.getBoundingClientRect();
    const view = element.ownerDocument.defaultView;
    const frameRect = view?.frameElement?.getBoundingClientRect();
    const page = view?.frameElement?.ownerDocument.defaultView ?? view;
    return [rect.x + (frameRect?.x ?? 0) + (page?.scrollX ?? 0), rect.y + (frameRect?.y ?? 0) + (page?.scrollY ?? 0), rect.width, rect.height];
  });
}

function sameBox(a, b) {
  return a.every((value, index) => Math.abs(value - b[index]) <= tolerance);
}

async function isFocused(locator) {
  return locator.evaluate(el => el.getRootNode().activeElement === el);
}

async function expectFocused(locator, message) {
  await expect.poll(() => isFocused(locator), { message, timeout: 2000 }).toBe(true);
}

/** The keyboard focus ring resolved on the element: an outline or box-shadow in var(--emr-focus). */
async function focusRing(locator) {
  return locator.evaluate(el => {
    const probe = el.ownerDocument.createElement('span');
    probe.style.color = 'var(--emr-focus)';
    el.appendChild(probe);
    const focus = getComputedStyle(probe).color;
    probe.remove();
    const style = getComputedStyle(el);
    const outline = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0 && style.outlineColor === focus;
    const shadow = style.boxShadow !== 'none' && style.boxShadow.includes(focus);
    return { ok: outline || shadow, focus, outline: `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`, boxShadow: style.boxShadow };
  });
}

async function axeViolations(stage) {
  return stage.evaluate(async el => {
    // A menu that scrolls holds tabindex=-1 rows reached by roving Arrow-key focus (APG), which axe's
    // scrollable-region-focusable rule does not model; every other WCAG A/AA rule must pass.
    const result = await window.axe.run(el, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
      rules: { 'scrollable-region-focusable': { enabled: false } },
    });
    return result.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.html.slice(0, 120)) }));
  });
}

function normalizeEvent(entry) {
  const raw = String(entry.event);
  const event = raw.startsWith('on') ? raw[2].toLowerCase() + raw.slice(3) : raw;
  return { source: entry.source, event, payload: entry.payload };
}

async function runComponent(component, width, scheme) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: scheme, reducedMotion: 'reduce' });
  await page.addInitScript(theme => {
    localStorage.setItem('emr-gallery-theme:v1', JSON.stringify({ scheme: theme }));
    window.__emrAngularEvents = [];
    window.addEventListener('message', event => {
      if (event.data?.type === 'emr-preview-event') {
        window.__emrAngularEvents.push({ source: 'angular', event: event.data.event, payload: event.data.payload });
      }
    });
  }, scheme);
  await proxyAngularPreview(page);
  const context = `${component.selector} ${width}px ${scheme}`;
  const events = async source => {
    const all = await page.evaluate(() => [...(window.__emrParityEvents ?? []), ...(window.__emrAngularEvents ?? [])]);
    return all.map(normalizeEvent).filter(entry => entry.source === source && entry.event !== 'focused' && entry.event !== 'blurred' && entry.event !== 'angularSync');
  };
  const clearEvents = () => page.evaluate(() => {
    if (window.__emrParityEvents) window.__emrParityEvents.length = 0;
    window.__emrAngularEvents.length = 0;
  });

  try {
    await page.goto(baseURL);
    await page.waitForFunction(() => !!customElements.get('emr-menu'));
    await page.evaluate(selector => { location.hash = selector; }, component.selector);
    await expect(page.getByRole('heading', { level: 1, name: component.heading, exact: true })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const iframe = page.locator('iframe[title$="Angular preview"]');
    await expect(iframe).toBeAttached();
    await iframe.evaluate(el => el.scrollIntoView({ block: 'center' }));
    await expect(iframe).toHaveAttribute('data-emr-measured-preview', component.selector, { timeout: 30000 });
    const rootSelector = `[data-emr-preview="${component.selector}"]`;
    const stages = [page.locator(rootSelector).nth(0), page.locator(rootSelector).nth(1), page.frameLocator('iframe[title$="Angular preview"]').locator(rootSelector)];
    const usage = page.locator('#emr-component-usage');

    const setChip = async (name, value) => {
      const chip = page.getByRole('button', { name: new RegExp(`^${name}=`) });
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const text = await chip.textContent();
        if (text.includes(`=${value}`) || text.includes(`"${value}"`)) return;
        await chip.click();
      }
      throw new Error(`Could not set ${name}=${value}`);
    };
    const reset = async () => {
      await setChip('structured', 'true');
      await setChip('showInactive', 'false');
      await setChip('sortBy', 'sort-date');
    };
    await reset();
    await expect(stages[2].getByRole('button', { name: component.trigger, exact: true })).toBeVisible();

    for (const [index, stage] of stages.entries()) {
      const name = `${context} ${frameworks[index]}`;
      const frame = index === 2 ? page.frames().find(f => f.url().includes('selector=')) : page.mainFrame();
      const checkAxe = async phase => {
        if (frame && !(await frame.evaluate(() => Boolean(window.axe)))) await frame.addScriptTag({ content: axe.source });
        const violations = await axeViolations(stage);
        check(violations.length === 0, `${name} ${phase}: axe violations ${JSON.stringify(violations)}`);
      };
      const checkFocusRing = async (locator, what) => {
        const ring = await focusRing(locator);
        check(ring.ok, `${name}: ${what} has no var(--emr-focus) ring when keyboard-focused ${JSON.stringify(ring)}`);
      };
      await reset();
      const trigger = stage.getByRole('button', { name: component.trigger, exact: true });
      if (index === 2) await iframe.evaluate(el => el.scrollIntoView({ block: 'start' }));
      else await trigger.scrollIntoViewIfNeeded();
      const rootMenu = stage.getByRole('menu').first();
      const row = (role, label) => stage.getByRole(role, { name: label });
      const printRx = row('menuitem', /^Print prescription/);
      const exportRow = row('menuitem', /^Export$/);
      const showInactive = row('menuitemcheckbox', /^Show inactive medications/);
      const radios = stage.getByRole('menuitemradio');
      const sortName = row('menuitemradio', /^Name$/);
      const strikeOut = row('menuitem', /^Mark entered-in-error/);
      const share = row('menuitem', /^Send to patient portal/);

      const neighbours = async () => Promise.all([trigger, ...stages.filter((_, i) => i !== index), usage].map(documentBounds));
      const documentHeight = await page.evaluate(() => document.documentElement.scrollHeight);
      const geometryBefore = await neighbours();
      const assertGeometry = async phase => {
        const after = await neighbours();
        after.forEach((box, i) => check(sameBox(box, geometryBefore[i]), `${name} ${phase}: element ${i} moved ${JSON.stringify([geometryBefore[i], box])}`));
        check(await page.evaluate(() => document.documentElement.scrollHeight) === documentHeight, `${name} ${phase}: document height changed`);
      };

      await clearEvents();
      await trigger.focus();
      await trigger.press('ArrowDown');
      await expect(rootMenu).toBeVisible();
      await expectFocused(printRx, `${name}: ArrowDown should focus print-rx`);
      await assertGeometry('open');

      // 1. Roles and accessible structure.
      const groupNames = await rootMenu.getByRole('group').evaluateAll(groups => groups.map(group => {
        const label = group.getRootNode().getElementById(group.getAttribute('aria-labelledby'));
        return label?.textContent?.trim();
      }));
      check(JSON.stringify(groupNames) === JSON.stringify(['Document', 'View', 'Sort by']), `${name}: group names ${JSON.stringify(groupNames)}`);
      await expect(rootMenu.getByRole('separator')).toHaveCount(2);
      await expect(showInactive).toHaveAttribute('aria-checked', 'false');
      check(JSON.stringify(await radios.evaluateAll(els => els.map(el => el.getAttribute('aria-checked')))) === '["true","false","false"]', `${name}: radio aria-checked`);
      await expect(exportRow).toHaveAttribute('aria-haspopup', 'menu');
      await expect(exportRow).toHaveAttribute('aria-expanded', 'false');
      await expect(share).toBeDisabled();

      // 12. Visual: group label typography, 44px rows, indicator column, label alignment of indicator slot.
      const visual = await rootMenu.evaluate(menu => {
        const label = menu.querySelector('[role="group"] > :first-child');
        const style = getComputedStyle(label);
        const rows = [...menu.querySelectorAll('[role^="menuitem"]')];
        // The indicator slot is the first child of each row's leading cell in every renderer.
        const indicators = rows.map(r => r.firstElementChild?.firstElementChild?.getBoundingClientRect().x ?? null);
        return {
          label: [style.fontSize, style.fontWeight, style.textTransform, style.letterSpacing, style.color, style.paddingTop, style.paddingLeft],
          minRowHeight: Math.min(...rows.map(r => r.getBoundingClientRect().height)),
          indicators,
        };
      });
      check(visual.minRowHeight >= 44 - tolerance, `${name}: a row is shorter than 44px (${visual.minRowHeight})`);
      {
        check(visual.indicators.every(x => x !== null && Math.abs(x - visual.indicators[0]) <= tolerance), `${name}: indicator column not reserved on every row ${JSON.stringify(visual.indicators)}`);
      }
      if (!runComponent.labelStyles) runComponent.labelStyles = {};
      const styleKey = `${component.selector}-${width}-${scheme}`;
      runComponent.labelStyles[styleKey] ??= visual.label;
      check(JSON.stringify(visual.label) === JSON.stringify(runComponent.labelStyles[styleKey]), `${name}: group label style ${JSON.stringify(visual.label)} differs from React ${JSON.stringify(runComponent.labelStyles[styleKey])}`);

      // 2. Keyboard traversal across groups, skipping labels, separators and disabled rows.
      const order = [exportRow, showInactive, row('menuitemradio', /^Date recorded$/), sortName, row('menuitemradio', /^Status$/), strikeOut, printRx];
      let current = printRx;
      for (const next of order) {
        await current.press('ArrowDown');
        await expectFocused(next, `${name}: ArrowDown order`);
        if (next === exportRow) await checkFocusRing(next, 'submenu trigger');
        if (next === showInactive) await checkFocusRing(next, 'checkbox row');
        if (next === sortName) await checkFocusRing(next, 'radio row');
        current = next;
      }
      await printRx.press('End');
      await expectFocused(strikeOut, `${name}: End`);
      await strikeOut.press('Home');
      await expectFocused(printRx, `${name}: Home`);
      await printRx.press('s');
      await expectFocused(showInactive, `${name}: typeahead s`);
      await showInactive.press('s');
      await expectFocused(row('menuitemradio', /^Status$/), `${name}: typeahead s again`);

      // 3. Checkbox: one request, menu stays open, focus kept, host acceptance shown.
      await clearEvents();
      await showInactive.focus();
      await showInactive.press('Enter');
      await expect.poll(async () => JSON.stringify(await events(sources[index])), { message: `${name}: checkbox events` })
        .toBe(JSON.stringify([{ source: sources[index], event: 'checkedChange', payload: { kind: 'checkbox', id: 'show-inactive', checked: true } }]));
      await expect(rootMenu).toBeVisible();
      await expect(showInactive).toHaveAttribute('aria-checked', 'true');
      await expectFocused(showInactive, `${name}: focus after checkbox`);
      await assertGeometry('checkbox toggled');

      // 4. Radio: one request for an unchecked option, none for the checked one.
      await clearEvents();
      await sortName.focus();
      await sortName.press(' ');
      await expect(sortName).toHaveAttribute('aria-checked', 'true');
      await sortName.press(' ');
      await page.waitForTimeout(150);
      check(JSON.stringify(await events(sources[index])) === JSON.stringify([{ source: sources[index], event: 'checkedChange', payload: { kind: 'radio', groupId: 'sort', value: 'sort-name' } }]),
        `${name}: radio events ${JSON.stringify(await events(sources[index]))}`);
      await expect(rootMenu).toBeVisible();
      await assertGeometry('radio changed');

      // 3b. Indicator slot and checked glyph geometry relative to the row, identical across renderers.
      const indicatorGeometry = await Promise.all([printRx, showInactive, sortName].map(locator => locator.evaluate(row => {
        const rowRect = row.getBoundingClientRect();
        const slot = row.firstElementChild?.firstElementChild;
        const rel = el => {
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return [r.left - rowRect.left, r.top - rowRect.top, r.width, r.height].map(v => Math.round(v * 2) / 2);
        };
        const glyph = slot?.querySelector('circle') ?? slot?.querySelector('svg') ?? slot?.firstElementChild ?? null;
        return { slot: rel(slot), glyph: rel(glyph) };
      })));
      check(indicatorGeometry[0].glyph === null && indicatorGeometry.every(g => g.slot && g.slot[2] === 16 && g.slot[3] === 16),
        `${name}: indicator slots ${JSON.stringify(indicatorGeometry)}`);
      runComponent.indicatorGeometry ??= {};
      runComponent.indicatorGeometry[styleKey] ??= indicatorGeometry;
      const reference = runComponent.indicatorGeometry[styleKey];
      check(indicatorGeometry.every((g, i) => ['slot', 'glyph'].every(part =>
        JSON.stringify(g[part]) === JSON.stringify(reference[i][part]) ||
        (g[part] && reference[i][part] && g[part].every((v, k) => Math.abs(v - reference[i][part][k]) <= tolerance)))),
        `${name}: indicator/glyph geometry ${JSON.stringify(indicatorGeometry)} differs from React ${JSON.stringify(reference)}`);

      // 5. Submenu by keyboard; 10. placement; 11. stable geometry.
      await clearEvents();
      const rootBox = await documentBounds(rootMenu);
      const [vw, rootRect, exportRect] = await Promise.all([
        exportRow.evaluate(el => el.ownerDocument.defaultView.innerWidth),
        rootMenu.evaluate(el => el.getBoundingClientRect().toJSON()),
        exportRow.evaluate(el => el.getBoundingClientRect().toJSON()),
      ]);
      const fitsAtLeast = space => Math.max(vw - 8 - (rootRect.right + 2), rootRect.left - 2 - 8) >= space;
      await exportRow.focus();
      await exportRow.press('ArrowRight');
      await expect.poll(async () => JSON.stringify((await events(sources[index])).map(e => [e.event, e.payload])), { message: `${name}: open submenu event` })
        .toBe(JSON.stringify([['openSubmenuIdChange', 'export']]));
      const back = stage.getByRole('menuitem', { name: 'Back, Export' });
      const drill = await back.count() > 0;
      check(drill ? !fitsAtLeast(320) : fitsAtLeast(210), `${name}: placement mode ${drill ? 'drill' : 'flyout'} does not match the viewport (${vw}px, root ${rootRect.left}-${rootRect.right})`);
      const fhir = row('menuitem', /^FHIR Bundle/);
      const pdf = row('menuitem', /^PDF summary/);
      if (drill) {
        await expectFocused(back, `${name}: drill focuses the back row`);
        await expect(stage.getByRole('menu', { name: 'Export' })).toBeVisible();
        await checkFocusRing(back, 'back row');
        await checkAxe('drill-in panel');
        await back.press('Enter');
        await expectFocused(exportRow, `${name}: back row returns focus to export`);
        await expect.poll(async () => JSON.stringify((await events(sources[index])).map(e => e.payload)), { message: `${name}: drill back events` })
          .toBe('["export",null]');
      } else {
        const submenu = stage.getByRole('menu', { name: 'Export' });
        await expect(submenu).toBeVisible();
        await expectFocused(fhir, `${name}: ArrowRight focuses FHIR Bundle`);
        await checkFocusRing(fhir, 'submenu row');
        await checkAxe('open flyout');
        await expect(exportRow).toHaveAttribute('aria-expanded', 'true');
        check(sameBox(await documentBounds(rootMenu), rootBox), `${name}: root panel moved when the flyout opened`);
        const subRect = await submenu.evaluate(el => el.getBoundingClientRect().toJSON());
        const firstRowTop = await fhir.evaluate(el => el.getBoundingClientRect().top);
        const opensEnd = Math.abs(subRect.left - (rootRect.right + 2)) <= tolerance;
        const opensStart = Math.abs(subRect.right - (rootRect.left - 2)) <= tolerance;
        check(opensEnd || opensStart, `${name}: flyout is not beside the root panel ${JSON.stringify({ subRect, rootRect })}`);
        check(Math.abs(firstRowTop - exportRect.top) <= tolerance || subRect.top <= 8 + tolerance, `${name}: first submenu row (${firstRowTop}) not aligned with export (${exportRect.top})`);
        const [rootStyle, subStyle] = await Promise.all([rootMenu, submenu].map(m => m.evaluate(el => {
          const s = getComputedStyle(el);
          return [s.backgroundColor, s.borderTopColor, s.borderTopWidth, s.borderTopLeftRadius, s.boxShadow, s.paddingTop];
        })));
        check(JSON.stringify(rootStyle) === JSON.stringify(subStyle), `${name}: submenu surface differs ${JSON.stringify({ rootStyle, subStyle })}`);
        await assertGeometry('submenu open');
        await fhir.press('ArrowDown');
        await expectFocused(pdf, `${name}: ArrowDown in submenu`);
        await pdf.press('ArrowDown');
        await expectFocused(fhir, `${name}: wraps past disabled C-CDA`);
        await fhir.press('p');
        await expectFocused(pdf, `${name}: typeahead p in submenu`);
        await pdf.press('m');
        await expectFocused(pdf, `${name}: typeahead m has no submenu match`);
        await pdf.press('ArrowLeft');
        await expect(submenu).toHaveCount(0);
        await expectFocused(exportRow, `${name}: ArrowLeft returns to export`);
        await exportRow.press('ArrowRight');
        await expectFocused(fhir, `${name}: reopen`);
        await fhir.press('Escape');
        await expect(submenu).toHaveCount(0);
        await expect(rootMenu).toBeVisible();
        await expectFocused(exportRow, `${name}: Escape closes only the submenu`);
        check(JSON.stringify((await events(sources[index])).map(e => e.payload)) === '["export",null,"export",null]', `${name}: keyboard submenu events ${JSON.stringify(await events(sources[index]))}`);

        // 6. Pointer hover (mouse) opens and closes on the 150ms timer without moving focus.
        await clearEvents();
        await exportRow.hover();
        await expect(submenu).toBeVisible();
        await expectFocused(exportRow, `${name}: hover does not move focus`);
        await fhir.hover();
        await page.waitForTimeout(250);
        await expect(submenu).toBeVisible();
        await printRx.hover();
        await expect(submenu).toHaveCount(0);
        check(JSON.stringify((await events(sources[index])).map(e => e.payload)) === '["export",null]', `${name}: hover events ${JSON.stringify(await events(sources[index]))}`);

        // 7. Selection from the submenu: openChange(false), itemSelected, then openSubmenuIdChange(null).
        await clearEvents();
        await exportRow.focus();
        await exportRow.press('ArrowRight');
        await expectFocused(fhir, `${name}: reopen for selection`);
        await clearEvents();
        await pdf.click();
        await expect(rootMenu).toHaveCount(0);
        await expectFocused(trigger, `${name}: focus returns to the trigger after selection`);
        await expect.poll(async () => JSON.stringify((await events(sources[index])).map(e => [e.event, typeof e.payload === 'object' && e.payload ? e.payload.id : e.payload])), { message: `${name}: selection events` })
          .toBe(JSON.stringify([['openChange', false], ['itemSelected', 'export-pdf'], ['openSubmenuIdChange', null]]));
        await assertGeometry('closed after selection');

        // 8. Tab with the submenu open closes everything once.
        await trigger.press('ArrowDown');
        await expectFocused(printRx, `${name}: reopen for Tab`);
        await printRx.press('ArrowDown');
        await exportRow.press('ArrowRight');
        await expectFocused(fhir, `${name}: submenu before Tab`);
        await clearEvents();
        await fhir.press('Tab');
        await expect(rootMenu).toHaveCount(0);
        await expect.poll(async () => JSON.stringify((await events(sources[index])).map(e => [e.event, e.payload])), { message: `${name}: Tab events` })
          .toBe(JSON.stringify([['openChange', false], ['openSubmenuIdChange', null]]));
      }

      // Accessibility: axe on the open structured menu.
      if (await rootMenu.count() === 0) {
        await trigger.focus();
        await trigger.press('ArrowDown');
        await expect(rootMenu).toBeVisible();
      }
      await checkAxe('root menu');
      await page.keyboard.press('Escape');
      await expect(rootMenu).toHaveCount(0);
      await assertGeometry('closed');
    }

    if (component.selector === 'emr-split-button' && width === 1440 && scheme === 'light') {
      await reset();
      await clearEvents();
      for (const [index, stage] of stages.entries()) {
        await stage.getByRole('button', { name: 'Sign encounter', exact: true }).click();
        await page.waitForTimeout(100);
        const menuEvents = (await events(sources[index])).filter(e => e.event !== 'clicked' && e.event !== 'onClicked');
        check(menuEvents.length === 0, `${context} ${frameworks[index]}: primary click emitted menu events ${JSON.stringify(menuEvents)}`);
      }
      await setChip('loading', 'true');
      await clearEvents();
      for (const [index, stage] of stages.entries()) {
        const trigger = stage.getByRole('button', { name: component.trigger, exact: true });
        await trigger.evaluate(el => el.click());
        await expect(stage.getByRole('menu')).toHaveCount(0);
        check((await events(sources[index])).length === 0, `${context} ${frameworks[index]}: loading still emitted menu requests`);
      }
      await setChip('loading', 'false');
    }
    console.log(`Structured ${component.selector} passed checks at ${width}px ${scheme} (${failures.length} failures so far).`);
  } finally {
    await page.close();
  }
}

try {
  for (const component of COMPONENTS) {
    for (const [width, scheme] of [[1440, 'light'], [1440, 'dark'], [390, 'light'], [390, 'dark']]) {
      await runComponent(component, width, scheme);
    }
  }
  assert.deepEqual(failures, [], `Structured menu failures:\n${failures.join('\n')}`);
  console.log('Structured Menu and Split Button audit passed.');
} finally {
  await browser.close();
}
