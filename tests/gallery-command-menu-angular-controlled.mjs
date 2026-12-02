import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import axe from 'axe-core';

const hostURL = new URL('/command-menu-controlled-fixture', process.env.EMR_GALLERY_URL ?? 'http://localhost:3300');
const previewURL = new URL('/', process.env.EMR_ANGULAR_PREVIEW_URL ?? 'http://localhost:4200');
previewURL.searchParams.set('selector', 'emr-button');

const browser = await chromium.launch();

/** A plain host page around the Angular preview, recording its postMessage events and state patches. */
async function openFixture(viewport, iframeSize) {
  const page = await browser.newPage({ viewport });
  await page.route(hostURL.href, route => route.fulfill({
    contentType: 'text/html',
    body: `<button id="outside">Outside</button><iframe title="Angular host fixture" width="${iframeSize.width}" height="${iframeSize.height}" style="display:block;border:0"></iframe>`,
  }));
  await page.goto(hostURL.href);
  await page.evaluate(src => {
    const iframe = document.querySelector('iframe');
    window.fixtureEvents = [];
    window.addEventListener('message', event => {
      if (event.source !== iframe.contentWindow) return;
      if (event.data?.type === 'emr-preview-event' || event.data?.type === 'emr-preview-state') {
        window.fixtureEvents.push(event.data);
      }
    });
    iframe.src = src;
  }, previewURL.href);
  const frame = page.frameLocator('iframe');
  await expect(frame.locator('[data-emr-preview="emr-button"]')).toBeVisible();
  const controlState = async (selector, state, theme) => {
    await page.evaluate(({ selector, state, theme, origin }) => {
      document.querySelector('iframe').contentWindow.postMessage({ type: 'emr-preview', selector, state, ...(theme ? { theme } : {}) }, origin);
    }, { selector, state, theme, origin: previewURL.origin });
  };
  const events = () => page.evaluate(() => window.fixtureEvents);
  const clearEvents = () => page.evaluate(() => { window.fixtureEvents.length = 0; });
  return { page, frame, controlState, events, clearEvents };
}

const { page, frame, controlState, events } = await openFixture({ width: 1000, height: 840 }, { width: 900, height: 660 });
try {
  const requests = async () => (await events()).flatMap(event =>
    event.event === 'openChange' ? [event.payload] : []);

  for (const [selector, stem, labelProp, triggerSuffix] of [
    ['emr-menu', 'menu', 'ariaLabel', 'trigger'],
    ['emr-split-button', 'split', 'menuLabel', 'toggle'],
  ]) {
    const name = 'Preview command options';
    const controlId = `audit-${stem}`;
    const options = { [labelProp]: name, controlId };
    await controlState('emr-button', {});
    await expect(frame.locator('[data-emr-preview="emr-button"]')).toBeVisible();
    await controlState(selector, { ...options, defaultOpen: true });
    const preview = frame.locator(`[data-emr-preview="${selector}"]`);
    const popup = preview.getByRole('menu');
    const trigger = preview.getByRole('button', { name, exact: true });
    await expect(trigger).toHaveAttribute('id', `${controlId}-${triggerSuffix}`);
    await expect(trigger).toHaveAttribute('aria-controls', `${controlId}-menu`);
    await expect(popup).toHaveAttribute('id', `${controlId}-menu`);
    await expect(popup).toHaveAccessibleName(name);

    await controlState(selector, { ...options, open: false, defaultOpen: true });
    await expect(popup).toHaveCount(0);
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await page.evaluate(() => { window.fixtureEvents.length = 0; });
    await trigger.press('Enter');
    await expect.poll(requests).toEqual([true]);
    await expect(trigger).toBeFocused();
    await expect(popup).toHaveCount(0);
    await controlState(selector, { ...options, open: true });
    await expect(popup.getByRole('menuitem').first()).toBeFocused();

    await page.keyboard.press('Escape');
    await expect.poll(requests).toEqual([true, false]);
    await expect(popup.getByRole('menuitem').first()).toBeFocused();
    await controlState(selector, { ...options, open: false });
    await expect(popup).toHaveCount(0);
    await expect(trigger).toBeFocused();

    await trigger.press('ArrowUp');
    await expect.poll(requests).toEqual([true, false, true]);
    await controlState(selector, { ...options, open: true });
    const available = popup.locator('[role="menuitem"]:not([aria-disabled="true"]):not(:disabled)');
    await expect(available.last()).toBeFocused();

    await page.getByRole('button', { name: 'Outside' }).click();
    await expect.poll(requests).toEqual([true, false, true, false]);
    await expect(popup).toBeVisible();
    await controlState(selector, { ...options, open: false });
    await expect(popup).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Outside' })).toBeFocused();

    await controlState(selector, { ...options, open: true, readOnly: true });
    await expect(trigger).toHaveAttribute('aria-disabled', 'true');
    await expect(popup).toHaveCount(0);
    await trigger.press('Enter');
    assert.deepEqual(await requests(), [true, false, true, false]);
    await controlState(selector, { ...options, disabled: true, readOnly: false, open: true });
    await expect(trigger).toBeDisabled();
    await expect(popup).toHaveCount(0);
    console.log(`${selector} Angular defaultOpen, custom IDs and names, controlled acceptance, refusal, and dismissal passed.`);

    // Structured items with a host-controlled submenu: refusal, delayed acceptance, unresolved ids,
    // and a refused then accepted root close from a submenu row.
    const structured = { ...options, structured: true, showInactive: false, sortBy: 'sort-date', readOnly: false, disabled: false };
    const submenuLog = async () => (await events()).flatMap(event =>
      event.type === 'emr-preview-event' && ['openChange', 'openSubmenuIdChange', 'checkedChange'].includes(event.event)
        ? [[event.event, event.payload]]
        : event.type === 'emr-preview-state' && 'lastAction' in event.state ? [['itemSelected', event.state.lastAction]]
          : event.type === 'emr-preview-state' && 'lastCommit' in event.state ? [['itemSelected', event.state.lastCommit]] : []);
    await controlState(selector, { ...structured, open: true, openSubmenuId: null });
    const rootPopup = preview.getByRole('menu', { name, exact: true });
    const exportRow = rootPopup.getByRole('menuitem', { name: /^Export$/ });
    const submenu = preview.getByRole('menu', { name: 'Export' });
    const fhir = preview.getByRole('menuitem', { name: /^FHIR Bundle/ });
    const pdf = preview.getByRole('menuitem', { name: /^PDF summary/ });
    await expect(exportRow).toHaveAttribute('aria-haspopup', 'menu');
    await page.evaluate(() => { window.fixtureEvents.length = 0; });
    await exportRow.focus();
    await exportRow.press('ArrowRight');
    await expect.poll(submenuLog).toEqual([['openSubmenuIdChange', 'export']]);
    await expect(submenu).toHaveCount(0);
    await expect(exportRow).toBeFocused();
    await controlState(selector, { ...structured, open: true, openSubmenuId: 'export' });
    await expect(submenu).toBeVisible();
    await expect(fhir).toBeFocused();
    await expect(exportRow).toHaveAttribute('aria-expanded', 'true');

    await fhir.press('ArrowLeft');
    await expect.poll(submenuLog).toEqual([['openSubmenuIdChange', 'export'], ['openSubmenuIdChange', null]]);
    await expect(submenu).toBeVisible();
    await expect(fhir).toBeFocused();
    await controlState(selector, { ...structured, open: true, openSubmenuId: null });
    await expect(submenu).toHaveCount(0);
    await expect(exportRow).toBeFocused();

    await controlState(selector, { ...structured, open: true, openSubmenuId: 'nope' });
    await expect(preview.getByRole('menu')).toHaveCount(1);
    await page.waitForTimeout(100);
    assert.equal((await submenuLog()).length, 2, 'an unresolved openSubmenuId must not emit');

    await controlState(selector, { ...structured, open: true, openSubmenuId: 'export' });
    await expect(submenu).toBeVisible();
    await page.evaluate(() => { window.fixtureEvents.length = 0; });
    await pdf.focus();
    await pdf.press('Enter');
    await expect.poll(submenuLog).toEqual([['openChange', false], ['itemSelected', 'export-pdf']]);
    await expect(rootPopup).toBeVisible();
    await expect(submenu).toBeVisible();
    await expect(pdf).toBeFocused();
    await controlState(selector, { ...structured, open: false, openSubmenuId: 'export' });
    await expect(rootPopup).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect.poll(submenuLog).toEqual([['openChange', false], ['itemSelected', 'export-pdf'], ['openSubmenuIdChange', null]]);
    console.log(`${selector} Angular structured submenu refusal, delayed acceptance and accepted root close passed.`);

    // A host that refuses checkedChange: one request per gesture, row state, glyph and focus unchanged.
    await controlState(selector, { ...structured, open: true, openSubmenuId: null, refuseCheckedChange: true });
    const checkbox = rootPopup.getByRole('menuitemcheckbox', { name: /^Show inactive medications/ });
    const sortName = rootPopup.getByRole('menuitemradio', { name: /^Name$/ });
    const sortDate = rootPopup.getByRole('menuitemradio', { name: /^Date recorded$/ });
    const slotMarkup = row => row.evaluate(el => el.firstElementChild?.firstElementChild?.innerHTML ?? null);
    const checkedLog = async () => (await events()).filter(event => event.event === 'checkedChange').map(event => event.payload);
    const checkboxSlot = await slotMarkup(checkbox);
    const radioSlot = await slotMarkup(sortName);
    await page.evaluate(() => { window.fixtureEvents.length = 0; });
    await checkbox.focus();
    await checkbox.press('Enter');
    await expect.poll(checkedLog).toEqual([{ kind: 'checkbox', id: 'show-inactive', checked: true }]);
    await page.waitForTimeout(150);
    await expect(checkbox).toHaveAttribute('aria-checked', 'false');
    assert.equal(await slotMarkup(checkbox), checkboxSlot, 'refused checkbox glyph changed');
    await expect(checkbox).toBeFocused();
    await expect(rootPopup).toBeVisible();
    await sortName.focus();
    await sortName.press(' ');
    await expect.poll(checkedLog).toEqual([
      { kind: 'checkbox', id: 'show-inactive', checked: true },
      { kind: 'radio', groupId: 'sort', value: 'sort-name' },
    ]);
    await page.waitForTimeout(150);
    await expect(sortName).toHaveAttribute('aria-checked', 'false');
    await expect(sortDate).toHaveAttribute('aria-checked', 'true');
    assert.equal(await slotMarkup(sortName), radioSlot, 'refused radio glyph changed');
    await expect(sortName).toBeFocused();
    assert.equal((await checkedLog()).length, 2, 'each refused gesture must emit exactly one request');
    await controlState(selector, { ...structured, open: false, openSubmenuId: null });
    console.log(`${selector} Angular refused checkbox and radio requests passed.`);
  }

  // Standalone Angular preview at a 1440px viewport: the submenu flies out, hover opens and
  // closes it on the delay, keys behave, and trigger/root geometry stays put.
  const wide = await openFixture({ width: 1440, height: 900 }, { width: 1440, height: 900 });
  try {
    for (const [selector, triggerName, rootName, theme] of [
      ['emr-menu', 'Encounter actions', 'Encounter actions', 'light'],
      ['emr-menu', 'Encounter actions', 'Encounter actions', 'dark'],
      ['emr-split-button', 'Sign encounter options', 'Sign encounter options', 'light'],
      ['emr-split-button', 'Sign encounter options', 'Sign encounter options', 'dark'],
    ]) {
      await wide.controlState(selector, { structured: true, showInactive: false, sortBy: 'sort-date', align: 'start' }, theme);
      await wide.clearEvents();
      const preview = wide.frame.locator(`[data-emr-preview="${selector}"]`);
      const trigger = preview.getByRole('button', { name: triggerName, exact: true });
      await expect(trigger).toBeVisible();
      const rootPopup = preview.getByRole('menu', { name: rootName, exact: true });
      const submenu = preview.getByRole('menu', { name: 'Export' });
      const exportRow = rootPopup.getByRole('menuitem', { name: /^Export$/ });
      const printRx = rootPopup.getByRole('menuitem', { name: /^Print prescription/ });
      const fhir = preview.getByRole('menuitem', { name: /^FHIR Bundle/ });
      const box = locator => locator.evaluate(el => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
      const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 1);
      const submenuEvents = async () => (await wide.events()).filter(event => event.event === 'openSubmenuIdChange').map(event => event.payload);

      const triggerBefore = await box(trigger);
      await trigger.click();
      await expect(rootPopup).toBeVisible();
      const rootBefore = await box(rootPopup);
      await wide.clearEvents();

      await exportRow.hover();
      await expect(submenu).toBeVisible();
      await expect(preview.getByRole('menuitem', { name: 'Back, Export' })).toHaveCount(0);
      const [sub, root] = await Promise.all([box(submenu), box(rootPopup)]);
      assert.ok(Math.abs(sub[0] - (root[0] + root[2] + 2)) <= 1, `${selector} flyout is not at the root panel's end edge: ${JSON.stringify({ sub, root })}`);
      assert.ok(same(root, rootBefore), `${selector} root panel moved when the flyout opened`);
      assert.equal(await fhir.evaluate(el => el.ownerDocument.activeElement === el), false, `${selector} hover moved focus`);
      await fhir.hover();
      await page.waitForTimeout(250);
      await expect(submenu).toBeVisible();
      await printRx.hover();
      await expect(submenu).toHaveCount(0);
      await expect.poll(submenuEvents).toEqual(['export', null]);

      await printRx.focus();
      await printRx.press('ArrowDown');
      await expect(exportRow).toBeFocused();
      await exportRow.press('ArrowRight');
      await expect(fhir).toBeFocused();
      await expect(exportRow).toHaveAttribute('aria-expanded', 'true');
      const previewFrame = wide.page.frames().find(f => f.url().includes('selector='));
      if (!(await previewFrame.evaluate(() => Boolean(window.axe)))) await previewFrame.addScriptTag({ content: axe.source });
      const violations = await preview.evaluate(async el => (await window.axe.run(el, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
        rules: { 'scrollable-region-focusable': { enabled: false } },
      })).violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.html.slice(0, 120)) })));
      assert.deepEqual(violations, [], `${selector} ${theme} open flyout axe violations`);
      const ring = await fhir.evaluate(el => {
        const probe = el.ownerDocument.createElement('span');
        probe.style.color = 'var(--emr-focus)';
        el.appendChild(probe);
        const focus = getComputedStyle(probe).color;
        probe.remove();
        const style = getComputedStyle(el);
        return (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0 && style.outlineColor === focus) || style.boxShadow.includes(focus);
      });
      assert.ok(ring, `${selector} ${theme} keyboard-focused submenu row has no var(--emr-focus) ring`);
      await fhir.press('ArrowLeft');
      await expect(submenu).toHaveCount(0);
      await expect(exportRow).toBeFocused();
      await exportRow.press('ArrowRight');
      await expect(fhir).toBeFocused();
      await fhir.press('Escape');
      await expect(submenu).toHaveCount(0);
      await expect(rootPopup).toBeVisible();
      await expect(exportRow).toBeFocused();
      await expect.poll(submenuEvents).toEqual(['export', null, 'export', null, 'export', null]);
      assert.ok(same(await box(rootPopup), rootBefore), `${selector} root panel moved during submenu use`);
      assert.ok(same(await box(trigger), triggerBefore), `${selector} trigger moved during submenu use`);
      await exportRow.press('Escape');
      await expect(rootPopup).toHaveCount(0);
      assert.ok(same(await box(trigger), triggerBefore), `${selector} trigger moved after dismissal`);
      console.log(`${selector} Angular 1440px ${theme} flyout, hover delay, keyboard, focus ring, axe and geometry passed.`);
    }
  } finally {
    await wide.page.close();
  }
} finally {
  await browser.close();
}
