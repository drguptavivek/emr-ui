import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';

const hostURL = new URL('/command-menu-controlled-fixture', process.env.EMR_GALLERY_URL ?? 'http://localhost:3300');
const previewURL = new URL('/', process.env.EMR_ANGULAR_PREVIEW_URL ?? 'http://localhost:4200');
previewURL.searchParams.set('selector', 'emr-button');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 840 } });
try {
  await page.route(hostURL.href, route => route.fulfill({
    contentType: 'text/html',
    body: '<button id="outside">Outside</button><iframe title="Angular host fixture" width="900" height="660"></iframe>',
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
  const controlState = async (selector, state) => {
    await page.evaluate(({ selector, state, origin }) => {
      document.querySelector('iframe').contentWindow.postMessage({ type: 'emr-preview', selector, state }, origin);
    }, { selector, state, origin: previewURL.origin });
  };
  const events = () => page.evaluate(() => window.fixtureEvents);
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
  }
} finally {
  await browser.close();
}
