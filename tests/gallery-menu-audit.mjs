import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { proxyAngularPreview } from './angular-preview-proxy.mjs';

const baseURL = process.env.EMR_GALLERY_URL ?? 'http://localhost:3300';
const evidenceDir = process.env.EMR_AUDIT_EVIDENCE_DIR;
const frameworkNames = ['React', 'Lit', 'Angular'];
const rootSelector = '[data-emr-preview="emr-menu"]';
const tolerance = 1;
const layoutFailures = [];
const browser = await chromium.launch();
if (evidenceDir) await mkdir(evidenceDir, { recursive: true });

function bounds(element) {
  const rect = element.getBoundingClientRect();
  return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
}

async function snapshot(locator) {
  return locator.evaluate(bounds);
}

async function documentBounds(locator) {
  return locator.evaluate(element => {
    const rect = element.getBoundingClientRect();
    const view = element.ownerDocument.defaultView;
    const frame = view?.frameElement;
    const frameRect = frame?.getBoundingClientRect();
    const page = frame?.ownerDocument.defaultView ?? view;
    return {
      x: rect.x + (frameRect?.x ?? 0) + (page?.scrollX ?? 0),
      y: rect.y + (frameRect?.y ?? 0) + (page?.scrollY ?? 0),
      width: rect.width,
      height: rect.height,
    };
  });
}

async function auditViewport(width) {
  const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
  await proxyAngularPreview(page);
  const results = { width, frameworks: [], layout: [] };
  try {
    await page.goto(baseURL);
    await page.waitForFunction(() => !!customElements.get('emr-menu'));
    await page.evaluate(() => { location.hash = 'emr-menu'; });
    await expect(page.getByRole('heading', { level: 1, name: 'Menu', exact: true })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);

    const iframe = page.locator('iframe[title$="Angular preview"]');
    const angularFrame = page.frameLocator('iframe[title$="Angular preview"]');
    const react = page.locator(rootSelector).nth(0);
    const lit = page.locator(rootSelector).nth(1);
    const angular = angularFrame.locator(rootSelector);
    const stages = [react, lit, angular];
    const triggers = stages.map(stage => stage.getByRole('button', { name: 'Encounter actions' }));
    const usage = page.locator('#emr-component-usage');
    await expect(triggers[2]).toBeVisible();
    await iframe.evaluate(el => el.scrollIntoView({ block: 'center' }));
    await expect(iframe).toHaveAttribute('data-emr-measured-preview', 'emr-menu');
    const pageScrollBefore = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      document.documentElement.scrollHeight,
    ]);

    for (const [index, trigger] of triggers.entries()) {
      await expect(trigger).toBeVisible();
      if (index === 2) await iframe.evaluate(el => el.scrollIntoView({ block: 'center' }));
      else await trigger.scrollIntoViewIfNeeded();
      const documentHeight = await page.evaluate(() => document.documentElement.scrollHeight);
      const usageBefore = await documentBounds(usage);
      const before = await snapshot(trigger);
      const triggerBeforeDocument = await documentBounds(trigger);
      const stageBefore = await documentBounds(stages[index]);
      await trigger.click();
      const menu = stages[index].getByRole('menu');
      await expect(menu).toBeVisible();
      assert.equal(await page.evaluate(() => document.documentElement.scrollHeight), documentHeight, `Menu document height changed at ${width}px ${frameworkNames[index]}`);
      await expect(trigger).toBeFocused();
      const menuBounds = await snapshot(menu);
      const after = await snapshot(trigger);
      const triggerAfterDocument = await documentBounds(trigger);
      const stageAfter = await documentBounds(stages[index]);
      const usageAfter = await documentBounds(usage);
      const viewport = await trigger.evaluate(el => ({
        width: el.ownerDocument.defaultView.innerWidth,
        height: el.ownerDocument.defaultView.innerHeight,
      }));

      const deltas = {
        trigger: Object.fromEntries(Object.keys(triggerBeforeDocument).map(key => [key, triggerAfterDocument[key] - triggerBeforeDocument[key]])),
        stage: Object.fromEntries(Object.keys(stageBefore).map(key => [key, stageAfter[key] - stageBefore[key]])),
        usageY: usageAfter.y - usageBefore.y,
      };
      results.frameworks.push({
        framework: frameworkNames[index],
        trigger: before,
        menu: menuBounds,
        viewport,
        deltas,
      });
      for (const [target, targetDeltas] of Object.entries({ trigger: deltas.trigger, preview: deltas.stage })) {
        for (const [measure, delta] of Object.entries(targetDeltas)) {
          if (Math.abs(delta) > tolerance) layoutFailures.push({ width, framework: frameworkNames[index], target, measure, delta });
        }
      }
      if (index < 2 && Math.abs(deltas.usageY) > tolerance) {
        layoutFailures.push({ width, framework: frameworkNames[index], target: 'Usage', measure: 'y', delta: deltas.usageY });
      }

      const fitsInline = menuBounds.x >= -tolerance && menuBounds.x + menuBounds.width <= viewport.width + tolerance;
      const fitsBlock = menuBounds.y >= -tolerance && menuBounds.y + menuBounds.height <= viewport.height + tolerance;
      if (!fitsInline || !fitsBlock) {
        layoutFailures.push({
          width,
          framework: frameworkNames[index],
          target: 'menu viewport bounds',
          menu: menuBounds,
          viewport,
        });
      }

      const menuItems = menu.getByRole('menuitem');
      await expect(menuItems).toHaveCount(4);
      await expect(menuItems.nth(0)).toContainText('Print prescription');
      await expect(menuItems.nth(0)).toContainText('Print the current prescription');
      await expect(menuItems.nth(0)).toContainText('⌘P');
      await expect(menuItems.nth(0).locator('svg')).toHaveCount(1);
      await expect(stages[index].getByRole('separator')).toHaveCount(1);
      await expect(menuItems.nth(2)).toContainText('Mark entered-in-error');
      await expect(menuItems.nth(3)).toBeDisabled();

      await trigger.press('Escape');
      await expect(menu).toBeHidden();
      await expect(trigger).toBeFocused();
      const triggerAfterClose = await documentBounds(trigger);
      const stageAfterClose = await documentBounds(stages[index]);
      const usageAfterClose = await documentBounds(usage);
      const closeDeltas = {
        trigger: Object.fromEntries(Object.keys(triggerBeforeDocument).map(key => [key, triggerAfterClose[key] - triggerBeforeDocument[key]])),
        stage: Object.fromEntries(Object.keys(stageBefore).map(key => [key, stageAfterClose[key] - stageBefore[key]])),
        usageY: usageAfterClose.y - usageBefore.y,
      };
      results.frameworks.at(-1).closeDeltas = closeDeltas;
      for (const [target, targetDeltas] of Object.entries({ trigger: closeDeltas.trigger, preview: closeDeltas.stage })) {
        for (const [measure, delta] of Object.entries(targetDeltas)) {
          if (Math.abs(delta) > tolerance) layoutFailures.push({ width, framework: frameworkNames[index], phase: 'close', target, measure, delta });
        }
      }
      if (index < 2 && Math.abs(closeDeltas.usageY) > tolerance) {
        layoutFailures.push({ width, framework: frameworkNames[index], phase: 'close', target: 'Usage', measure: 'y', delta: closeDeltas.usageY });
      }

      await trigger.focus();
      await trigger.press('Enter');
      await expect(menu).toBeVisible();
      await expect(stages[index].getByRole('menuitem').first()).toBeFocused();
      await stages[index].getByRole('menuitem').first().press('End');
      await expect(stages[index].getByRole('menuitem').nth(2)).toBeFocused();
      await stages[index].getByRole('menuitem').nth(2).press('ArrowDown');
      await expect(stages[index].getByRole('menuitem').first()).toBeFocused();
      const keyboardFocusIsItem = await trigger.evaluate(el => {
        const root = el.getRootNode();
        return root.activeElement?.getAttribute('role') === 'menuitem';
      });
      results.frameworks.at(-1).enterFocusesItem = keyboardFocusIsItem;
      assert.equal(keyboardFocusIsItem, true, `${frameworkNames[index]} Enter should focus the first enabled menu item`);

      await stages[index].getByRole('menuitem').first().press('Escape');
      await expect(menu).toBeHidden();
      await expect(trigger).toBeFocused();

      await trigger.click();
      await expect(menu).toBeVisible();
      await expect(trigger).toBeFocused();
      await stages[index].getByRole('menuitem').first().focus();
      await stages[index].getByRole('menuitem').first().press('Tab');
      await expect(menu).toBeHidden();
      const activeIsMenuItem = await trigger.evaluate(el => el.getRootNode().activeElement?.getAttribute('role') === 'menuitem');
      assert.equal(activeIsMenuItem, false, `${frameworkNames[index]} Tab should leave the menu system`);

      await expect(menuItems).toHaveCount(0);
    }

    if (width === 1440) {
      const setProp = async (name, value) => {
        const chip = page.getByRole('button', { name: new RegExp(`^${name}=`) });
        const renderedValue = value === 'true' || value === 'false' ? `${name}=${value}` : `"${value}"`;
        for (let attempts = 0; attempts < 5 && !(await chip.textContent()).includes(renderedValue); attempts += 1) {
          await chip.click();
        }
        await expect(chip).toContainText(renderedValue);
      };
      await setProp('variant', 'primary');
      await setProp('size', 'sm');
      await setProp('align', 'end');

      const sizedTriggers = await Promise.all(triggers.map(trigger => trigger.boundingBox()));
      assert.ok(sizedTriggers.every(box => box && Math.abs(box.height - sizedTriggers[0].height) <= 1),
        `small Menu trigger height differs by framework: ${JSON.stringify(sizedTriggers)}`);
      const variantColors = await Promise.all(triggers.map(trigger => trigger.evaluate(el => {
        const style = getComputedStyle(el);
        const label = [...el.querySelectorAll('*')].filter(node => node.textContent?.trim() === 'Encounter actions').at(-1);
        return { background: style.backgroundColor, border: style.borderColor, color: getComputedStyle(label ?? el).color };
      })));
      assert.deepEqual(variantColors[1], variantColors[0], `React/Lit primary trigger colors differ: ${JSON.stringify(variantColors)}`);
      assert.deepEqual(variantColors[2], variantColors[0], `React/Angular primary trigger colors differ: ${JSON.stringify(variantColors)}`);

      for (const [index, trigger] of triggers.entries()) {
        await trigger.scrollIntoViewIfNeeded();
        await trigger.click();
        const menu = stages[index].getByRole('menu');
        await expect(menu).toBeVisible();
        const menuBox = await snapshot(menu);
        const viewport = await trigger.evaluate(el => ({
          width: el.ownerDocument.defaultView.innerWidth,
          height: el.ownerDocument.defaultView.innerHeight,
        }));
        assert.ok(menuBox.x >= -tolerance && menuBox.x + menuBox.width <= viewport.width + tolerance,
          `${frameworkNames[index]} end-aligned small menu overflows horizontally: ${JSON.stringify({ menuBox, viewport })}`);
        assert.ok(menuBox.y >= -tolerance && menuBox.y + menuBox.height <= viewport.height + tolerance,
          `${frameworkNames[index]} end-aligned small menu overflows vertically: ${JSON.stringify({ menuBox, viewport })}`);
        await trigger.press('Escape');
        await expect(menu).toBeHidden();
      }

      await setProp('readOnly', 'true');
      for (const [index, trigger] of triggers.entries()) {
        await expect(trigger).toHaveAttribute('aria-disabled', 'true');
        assert.equal(await trigger.evaluate(el => el.disabled), false,
          `${frameworkNames[index]} read-only trigger should remain natively focusable`);
        await expect(trigger).not.toHaveAttribute('aria-readonly');
        await trigger.focus();
        await expect(trigger).toBeFocused();
        await trigger.evaluate(el => el.click());
        await expect(stages[index].getByRole('menu')).toHaveCount(0);
      }

      await setProp('readOnly', 'false');
      await setProp('disabled', 'true');
      for (const [index, trigger] of triggers.entries()) {
        await expect(trigger).toBeDisabled();
        await trigger.click({ force: true });
        await expect(stages[index].getByRole('menu')).toHaveCount(0);
      }
    }

    results.usagePositionAfterFrameworks = await snapshot(usage);
    results.pageScrollBefore = pageScrollBefore;
    if (evidenceDir) {
      await page.goto(`${baseURL}/#emr-menu`);
      await page.screenshot({ path: join(evidenceDir, `menu-${width}-closed.png`), fullPage: true });
    }
    return results;
  } finally {
    await page.close();
  }
}

const result = [];
try {
  for (const width of [320, 390, 768, 820, 1180, 1440, 1920, 2560]) {
    result.push(await auditViewport(width));
    console.log(`Menu open/close geometry passed at ${width}px.`);
  }
  assert.deepEqual(layoutFailures, [], JSON.stringify(layoutFailures, null, 2));
  console.log(JSON.stringify({ pass: true, result, layoutFailures }, null, 2));
} finally {
  await browser.close();
}
