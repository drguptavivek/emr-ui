import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';

const baseURL = process.env.EMR_GALLERY_URL ?? 'http://localhost:3300';
const browser = await chromium.launch();

async function checkGallery(width, scheme) {
  const page = await browser.newPage({ viewport: { width, height: 1000 }, colorScheme: scheme, permissions: ['clipboard-read', 'clipboard-write'] });
  await page.addInitScript(theme => localStorage.setItem('emr-gallery-theme:v1', JSON.stringify({ scheme: theme })), scheme);
  const frame = page.frameLocator('iframe[title$="Angular preview"]');

  async function openComponent(selector) {
    await page.evaluate(id => { location.hash = id; }, selector);
    const query = `[data-emr-preview="${selector}"]`;
    const views = [page.locator(query).nth(0), page.locator(query).nth(1), frame.locator(query)];
    await expect(views[2]).toBeAttached();
    const iframe = page.locator('iframe[title$="Angular preview"]');
    // Chromium delays animation frames in an offscreen iframe.
    await iframe.evaluate(el => el.scrollIntoView({ block: 'center' }));
    await expect(iframe).toHaveAttribute('data-emr-measured-preview', selector);
    return views;
  }

  // Document coordinates distinguish real movement from focus-driven scrolling.
  async function geometry(views) {
    const iframe = page.locator('iframe[title$="Angular preview"]');
    return Promise.all([...views, iframe].map(view => view.evaluate(el => {
      const box = el.getBoundingClientRect();
      return [box.y + window.scrollY, box.width, box.height];
    })));
  }

  function assertStable(before, after) {
    for (const [i, box] of before.entries()) {
      assert.ok(box.every((coordinate, j) => Math.abs(coordinate - after[i][j]) <= 1),
        'Preview moved: ' + JSON.stringify({ before, after }));
    }
  }

  try {
    await page.goto(baseURL);
    await page.waitForFunction(() => !!customElements.get('emr-button'));
    await page.evaluate(() => document.fonts.ready);
    const stacked = page.getByRole('button', { name: 'Stacked', exact: true });
    if (await stacked.getAttribute('aria-pressed') !== 'true') await stacked.click();
    await expect(stacked).toHaveAttribute('aria-pressed', 'true');

    for (const [selector, name] of [['emr-menu', 'Encounter actions'], ['emr-split-button', 'Sign encounter options']]) {
      const views = await openComponent(selector);
      for (const [index, view] of views.entries()) {
        const trigger = view.getByRole('button', { name, exact: true });
        if (index === 2) await trigger.focus();
        else await trigger.scrollIntoViewIfNeeded();
        const before = await geometry(views);
        const triggerWidth = (await trigger.boundingBox()).width;
        if (index === 2) await trigger.press('Enter');
        else await trigger.click();
        const menu = view.getByRole('menu');
        await expect(menu).toBeVisible();
        assertStable(before, await geometry(views));
        assert.ok(Math.abs((await trigger.boundingBox()).width - triggerWidth) <= 1);
        await page.keyboard.press('Escape');
        await expect(menu).toHaveCount(0);
        assertStable(before, await geometry(views));
      }
    }

    const selects = await openComponent('emr-select');
    const litTrigger = selects[1].getByRole('combobox');
    await litTrigger.evaluate(el => el.scrollIntoView({ block: 'center' }));
    const beforeSelect = await geometry(selects);
    await litTrigger.click();
    const listbox = selects[1].getByRole('listbox');
    await expect(listbox).toBeVisible();
    assertStable(beforeSelect, await geometry(selects));
    const [trigger, list] = await Promise.all([litTrigger.boundingBox(), listbox.boundingBox()]);
    assert.ok(Math.abs(list.x - trigger.x) <= 2, JSON.stringify({ trigger, list }));
    assert.ok(Math.min(Math.abs(list.y - trigger.y - trigger.height), Math.abs(trigger.y - list.y - list.height)) <= 8, JSON.stringify({ trigger, list }));
    await page.keyboard.press('Escape');
    await expect(listbox).toHaveCount(0);

    for (const [selector, selectAll] of [['emr-toggle-group', 'Enable all'], ['emr-checkbox-group', 'Select all']]) {
      const views = await openComponent(selector);
      for (const view of views) {
        const clear = view.getByRole('button', { name: /^Clear / });
        if (await clear.isEnabled()) await clear.click();
        for (const item of views) await expect(item.getByRole('button', { name: /^Clear / })).toBeDisabled();
        const before = await geometry(views);
        await view.getByText(selectAll, { exact: true }).click();
        for (const item of views) await expect(item.getByRole('button', { name: /^Clear / })).toBeEnabled();
        assertStable(before, await geometry(views));
        await clear.click();
        for (const item of views) await expect(item.getByRole('button', { name: /^Clear / })).toBeDisabled();
        assertStable(before, await geometry(views));
      }
    }

    const usage = page.locator('#emr-component-usage');
    const example = usage.getByRole('region', { name: 'Usage code' });
    const code = example.locator('pre').first();

    async function verifyCopy(block, label) {
      const snippet = block.locator('pre code');
      await expect(snippet.locator('span[class^="hljs-"]').first()).toBeAttached();
      const original = await snippet.textContent();
      const button = block.getByRole('button', { name: label });
      await expect(button.locator('svg')).toBeVisible();
      await button.focus();
      await button.press('Enter');
      await expect(block.getByRole('status')).toHaveText('Copied');
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), original);
    }
    for (const [framework, event] of [['React', 'onValueChange'], ['Lit', 'addEventListener'], ['Angular', '(valueChange)'], ['Expo', 'onValueChange']]) {
      await usage.getByRole('button', { name: framework, exact: true }).click();
      for (const text of ['Mandatory Safety', 'exclusiveValues', 'disabled: true', 'readOnly: true', event]) {
        await expect(code).toContainText(text);
      }
    }
    await verifyCopy(example, 'Copy Controlled example');
    await verifyCopy(usage.locator('.emr-gallery-code--compact').nth(0), 'Copy import statement');
    await verifyCopy(usage.locator('.emr-gallery-code--compact').nth(1), 'Copy install command');
    const toggles = await openComponent('emr-toggle-group');
    async function setProp(name, value) {
      const chip = page.getByRole('button', { name: new RegExp('^' + name + '=') });
      for (let step = 0; step < 4; step++) {
        if ((await chip.textContent()).slice(name.length + 1).trim() === JSON.stringify(value)) return;
        await chip.click();
      }
      throw new Error('Unable to set ' + name + ' to ' + value);
    }
    await setProp('variant', 'inline');
    await setProp('showStateLabels', true);
    for (const [driver, placement] of ['start', 'end', 'space-between'].entries()) {
      await setProp('labelPlacement', placement);
      for (const orientation of ['horizontal', 'grid']) {
        await setProp('orientation', orientation);
        const options = toggles.map(view => view.getByRole('switch', { name: /WhatsApp/ }));
        const check = () => Promise.all(options.map(option => option.evaluate(el => {
          const row = el instanceof HTMLInputElement ? el.parentElement : el;
          const [track, copy] = [...row.children].filter(child => !(child instanceof HTMLInputElement));
          const [cell, control, label] = [row, track, copy].map(child => child.getBoundingClientRect());
          return {
            width: label.width,
            contained: [control, label].every(box => box.left >= cell.left - 1 && box.right <= cell.right + 1),
            separate: label.left >= control.right - 1 || control.left >= label.right - 1,
            copyFits: copy.scrollWidth <= copy.clientWidth + 1,
            boxes: [cell, control, label].map(box => [box.left - cell.left, box.top - cell.top, box.width, box.height]),
          };
        })));
        await expect.poll(async () => (await check()).every(box => box.width >= 12 && box.contained && box.separate && box.copyFits)).toBe(true);
        const before = await check();
        const checked = await options[driver].getAttribute('aria-checked');
        await toggles[driver].getByText('WhatsApp Rx & instructions', { exact: true }).click();
        for (const option of options) await expect(option).toHaveAttribute('aria-checked', checked === 'true' ? 'false' : 'true');
        assert.deepEqual((await check()).map(item => item.boxes), before.map(item => item.boxes));
      }
    }
    await usage.getByRole('button', { name: 'Lit', exact: true }).click();
    for (const text of ['Verified', 'Preferred', "icon: 'phone'", 'Opt out of non-urgent alerts', 'exclusiveValues', 'valuesChange']) {
      await expect(code).toContainText(text);
    }
    await openComponent('emr-tree-select');
    await usage.getByRole('button', { name: 'Angular', exact: true }).click();
    for (const text of ['EmrTreeNode', 'children:', 'Anterior chamber', 'readOnly: true', 'disabled: true', '(valueChange)']) {
      await expect(code).toContainText(text);
    }
    await verifyCopy(example, 'Copy Controlled example');
    await openComponent('emr-number-input');
    await usage.getByRole('button', { name: 'React', exact: true }).click();
    await expect(code).toContainText('showSteppers');
    await usage.getByRole('button', { name: 'Angular', exact: true }).click();
    const angularHost = example.locator('details');
    await angularHost.locator('summary').click();
    await verifyCopy(angularHost, 'Copy Angular host code');
    await openComponent('emr-inpatient-mar');
    await usage.getByRole('button', { name: 'Angular', exact: true }).click();
    await expect(usage.getByText('Angular binding example', { exact: true })).toBeVisible();
    await expect(code).toContainText('[model]');
    console.log(`Gallery parity checks passed at ${width}px in ${scheme}.`);
  } finally {
    await page.close();
  }
}

try {
  await checkGallery(1440, 'light');
  await checkGallery(390, 'dark');
} finally {
  await browser.close();
}
