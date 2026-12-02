import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { proxyAngularPreview } from './angular-preview-proxy.mjs';

// Copy Button audit: real clipboard success/failure, event ordering, feedback timing and stable geometry
// in React Web, Lit and Angular at 1440 and 390 in both themes. Needs `pnpm site` (:3300) and `pnpm preview:angular` (:4200).
const baseURL = process.env.EMR_GALLERY_URL ?? 'http://localhost:3300';
const evidenceDir = process.env.EMR_AUDIT_EVIDENCE_DIR;
const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const frameworks = ['React', 'Lit', 'Angular'];
const previewSelector = '[data-emr-preview="emr-copy-button"]';
const MRN = 'MRN-2026-0419';
const tolerance = 1;
const failures = [];
const browser = await chromium.launch();
if (evidenceDir) await mkdir(evidenceDir, { recursive: true });

async function readBounds(locator) {
  return locator.evaluate(element => {
    const { x, y, width, height } = element.getBoundingClientRect();
    const { scrollingElement, defaultView } = element.ownerDocument;
    let scrollX = defaultView.scrollX;
    let scrollY = defaultView.scrollY;
    let node = element;
    // The gallery ScrollView and the shadow host can be ancestors of the visible control.
    while ((node = node.parentElement ?? node.getRootNode().host)) {
      if (node !== scrollingElement) {
        scrollX += node.scrollLeft;
        scrollY += node.scrollTop;
      }
    }
    return { x: x + scrollX, y: y + scrollY, width, height };
  });
}

function readAppearance(button) {
  return button.evaluate(el => {
    const style = getComputedStyle(el);
    const label = [...el.querySelectorAll('span, div')].find(node => node.textContent?.trim() && getComputedStyle(node).visibility !== 'hidden' && !node.children.length);
    const textStyle = getComputedStyle(label ?? el);
    const { width, height } = el.getBoundingClientRect();
    return {
      width, height, type: el.getAttribute('type'), disabled: el.disabled, opacity: style.opacity,
      name: el.getAttribute('aria-label'), state: el.getAttribute('data-copy-state'), copied: el.getAttribute('data-copied'),
      fill: style.backgroundColor, color: textStyle.color, border: style.borderColor, radius: style.borderTopLeftRadius,
      font: textStyle.fontFamily, fontSize: textStyle.fontSize, weight: textStyle.fontWeight, lineHeight: textStyle.lineHeight,
      focus: [style.outlineStyle, style.outlineWidth, style.outlineOffset],
      icon: el.querySelector('svg')?.getBoundingClientRect().width,
    };
  });
}

async function auditAt(width, theme, { timing }) {
  const context = await browser.newContext({
    viewport: { width, height: 1000 },
    reducedMotion: 'reduce',
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await context.newPage();
  await proxyAngularPreview(page);
  await page.addInitScript(config => localStorage.setItem('emr-gallery-theme:v1', JSON.stringify(config)), { scheme: theme });
  const caseName = width + '-' + theme;
  const results = {};
  const fail = (target, measure, detail) => failures.push({ case: caseName, target, measure, detail });
  try {
    await page.goto(baseURL + '/#emr-copy-button');
    await expect(page.getByRole('heading', { level: 1, name: 'Copy Button', exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveClass(new RegExp('emr-theme-' + theme));
    await page.waitForFunction(() => !!customElements.get('emr-copy-button'));
    await page.evaluate(() => document.fonts.ready);
    const stack = page.getByRole('button', { name: 'Stacked', exact: true });
    if (await stack.getAttribute('aria-pressed') !== 'true') await stack.click();

    const frame = page.frameLocator('iframe[title$="Angular preview"]');
    const stages = [page.locator(previewSelector).nth(0), page.locator(previewSelector).nth(1), frame.locator(previewSelector)];
    const buttons = stages.map(stage => stage.getByRole('button'));
    const statuses = stages.map(stage => stage.getByRole('status'));
    for (const button of buttons) await expect(button).toBeVisible();
    await buttons[2].evaluate(() => document.fonts.ready);
    const angularFrame = page.frames().find(candidate => candidate.url().includes(':4200'));
    assert.ok(angularFrame, 'Angular preview frame');
    const feedback = page.getByRole('status', { name: 'Latest event' });
    await expect(feedback).toHaveAttribute('aria-live', 'polite');
    assert.equal(await feedback.evaluate(el => getComputedStyle(el).position), 'absolute', 'empty feedback is out of flow');

    const layoutTargets = [
      ...buttons.map((button, index) => [frameworks[index] + ' Copy Button', button]),
      ...stages.map((stage, index) => [frameworks[index] + ' preview', stage]),
      ['Angular iframe', page.locator('iframe[title$="Angular preview"]')],
      ['Usage section', page.locator('#emr-component-usage')],
    ];
    const captureLayout = async () => Object.fromEntries(await Promise.all(layoutTargets.map(async ([name, target]) => [name, await readBounds(target)])));
    async function compareLayout(action, before) {
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const after = await captureLayout();
      for (const [target, bounds] of Object.entries(before)) {
        for (const measure of Object.keys(bounds)) {
          const delta = after[target][measure] - bounds[measure];
          if (Math.abs(delta) > tolerance) fail(target, action + ' ' + measure, delta);
        }
      }
    }

    async function setProp(name, value) {
      const prop = page.getByRole('button', { name: new RegExp('^' + name + '=') });
      for (let attempt = 0; attempt < 6; attempt++) {
        const text = (await prop.textContent()).slice(name.length + 1).trim();
        if (text === JSON.stringify(value)) return;
        await prop.click();
      }
      throw new Error('Unable to set ' + name + ' to ' + value);
    }

    const clipboardText = () => page.evaluate(() => navigator.clipboard.readText());
    const clearClipboard = () => page.evaluate(() => (window.__realWriteText ?? navigator.clipboard.writeText.bind(navigator.clipboard))('stale'));
    const feedbackText = async () => (await feedback.textContent()) ?? '';
    const baseline = await Promise.all(buttons.map(readAppearance));
    results.default = baseline;
    for (const value of baseline) {
      assert.equal(value.type, 'button');
      assert.ok(value.height >= 44 && value.width >= 44, 'target size');
      assert.equal(value.name, 'Copy MRN');
    }
    for (const key of ['fontSize', 'weight', 'radius', 'icon']) {
      assert.equal(new Set(baseline.map(value => value[key])).size, 1, 'default ' + key);
    }
    assert.ok(baseline.every(value => value.font.startsWith('"Inter Variable"')), 'Inter Variable');
    const widths = baseline.map(value => value.width);
    if (Math.max(...widths) - Math.min(...widths) > tolerance) fail('Copy Button', 'default width parity', widths);
    for (const status of statuses) {
      await expect(status).toHaveAttribute('aria-live', 'polite');
      await expect(status).toHaveText('');
    }
    await clearClipboard();

    async function expectState(name, state, status) {
      for (const [index, button] of buttons.entries()) {
        await expect(button, frameworks[index] + ' ' + name).toHaveAccessibleName(name);
        if (state) await expect(button).toHaveAttribute('data-copy-state', state);
        await expect(statuses[index]).toHaveText(status);
        await expect(buttons[index].locator('svg').first()).toHaveAttribute('aria-hidden', 'true');
      }
    }

    // Success: pointer, Enter and Space each write the real clipboard and announce once.
    results.success = [];
    const events = async () => (await feedbackText()).replace(/\s+/g, ' ');
    for (const [index, button] of buttons.entries()) {
      for (const action of ['pointer', 'Enter', 'Space']) {
        await clearClipboard();
        const before = await captureLayout();
        if (action === 'pointer') await button.click();
        else {
          await button.focus();
          await button.press(action);
        }
        await expect(button).toHaveAccessibleName('Copied');
        await expect(button).toHaveAttribute('data-copy-state', 'copied');
        await expect(statuses[index]).toHaveText('Copied');
        assert.equal(await clipboardText(), MRN, frameworks[index] + ' ' + action + ' wrote the clipboard');
        const log = await events();
        assert.ok(log.toUpperCase().includes(frameworks[index].toUpperCase()), 'event source ' + log);
        // Angular reports through its synced state counter; React and Lit log the event and payload.
        const copiedLog = frameworks[index] === 'Angular' ? /"copiedCount":\s*\d+/ : new RegExp('copied.*' + MRN, 'i');
        assert.ok(copiedLog.test(log) && !/copyFailed/i.test(log), 'copied event ' + log);
        const appearance = await readAppearance(button);
        assert.notEqual(appearance.border, baseline[index].border, 'copied border differs');
        results.success.push({ framework: frameworks[index], action, ...appearance });
        await compareLayout(frameworks[index] + ' ' + action + ' copied', before);
        // Restart each case from idle without waiting for the 2s timer.
        await page.keyboard.press('Tab');
        await setProp('size', 'sm');
        await button.evaluate(el => el.blur());
        await expect(button).toHaveAccessibleName('Copy MRN', { timeout: 5000 });
      }
    }

    // Failure: a rejected write (React, Lit) or a refused legacy copy (Angular) must not announce success.
    await page.evaluate(() => {
      window.__realWriteText = navigator.clipboard.writeText.bind(navigator.clipboard);
      Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: () => Promise.reject(new DOMException('denied', 'NotAllowedError')) });
    });
    await angularFrame.evaluate(() => {
      window.__realExec = document.execCommand.bind(document);
      document.execCommand = () => false;
    });
    results.failure = [];
    for (const [index, button] of buttons.entries()) {
      await clearClipboard();
      const before = await captureLayout();
      await button.click();
      await expect(button).toHaveAccessibleName('Copy failed');
      await expect(button).toHaveAttribute('data-copy-state', 'failed');
      await expect(button).toHaveAttribute('data-copied', 'false');
      await expect(statuses[index]).toHaveText('Copy failed');
      assert.equal(await clipboardText(), 'stale', frameworks[index] + ' failed copy left the clipboard alone');
      const log = await events();
      assert.ok(log.toUpperCase().includes(frameworks[index].toUpperCase()), 'failure source ' + log);
      assert.ok(frameworks[index] === 'Angular' ? /"copyFailedCount":\s*\d+/.test(log) : /copyFailed/i.test(log) && log.includes('"rejected"'), 'copyFailed event ' + log);
      const appearance = await readAppearance(button);
      assert.notEqual(appearance.border, baseline[index].border, 'failed border differs');
      assert.equal(appearance.icon, 14, 'failure keeps a 14px icon (non-colour cue)');
      results.failure.push({ framework: frameworks[index], ...appearance });
      await compareLayout(frameworks[index] + ' copy failed', before);
      await expect(button).toHaveAccessibleName('Copy MRN', { timeout: 5000 });
      await expect(statuses[index]).toHaveText('');
    }
    // An unrelated later success after failures still reports normally (no stuck failed state).
    await page.evaluate(() => Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: window.__realWriteText }));
    await angularFrame.evaluate(() => { document.execCommand = window.__realExec; });
    for (const button of buttons) {
      await button.click();
      await expect(button).toHaveAttribute('data-copy-state', 'copied');
    }
    for (const button of buttons) await expect(button).toHaveAccessibleName('Copy MRN', { timeout: 5000 });

    // Repeated activation while a write is pending: the latest request wins, so one outcome event and one clipboard write.
    // Lit emits a DOM event and Angular posts its state to the gallery; React's counts are asserted in the unit spec.
    // Angular's CDK writer is synchronous (and zone.js flushes per event), so a slow write cannot be staged there.
    await page.evaluate(() => {
      window.__copiedEvents = { Lit: 0, Angular: 0 };
      document.addEventListener('copied', () => { window.__copiedEvents.Lit += 1; });
      window.addEventListener('message', event => {
        const state = event.data?.state;
        if (event.data?.type === 'emr-preview-state' && typeof state?.copiedCount === 'number') window.__copiedEvents.Angular += 1;
      });
      window.__writes = [];
      Object.defineProperty(navigator.clipboard, 'writeText', {
        configurable: true,
        value: text => new Promise(resolve => setTimeout(() => { window.__writes.push(text); resolve(window.__realWriteText(text)); }, 250)),
      });
    });
    results.repeat = [];
    for (const [index, button] of buttons.entries()) {
      await clearClipboard();
      const start = await page.evaluate(() => ({ ...window.__copiedEvents, writes: window.__writes.length }));
      for (let click = 0; click < 3; click++) {
        await button.click();
        await page.waitForTimeout(30);
      }
      await expect(button).toHaveAttribute('data-copy-state', 'copied');
      assert.equal(await clipboardText(), MRN);
      await page.waitForTimeout(400);
      const end = await page.evaluate(() => ({ ...window.__copiedEvents, writes: window.__writes.length }));
      const counts = { Lit: end.Lit - start.Lit, Angular: end.Angular - start.Angular, writes: end.writes - start.writes };
      if (frameworks[index] === 'Lit') assert.equal(counts.Lit, 1, 'Lit emitted one copied event for three clicks during one pending write');
      if (frameworks[index] !== 'Angular') assert.equal(counts.writes, 3, frameworks[index] + ' attempted each write');
      if (frameworks[index] === 'Angular') assert.ok(counts.Angular >= 1 && counts.Angular <= 3, 'Angular outcome per effective click');
      results.repeat.push({ framework: frameworks[index], counts });
      await expect(button).toHaveAccessibleName('Copy MRN', { timeout: 5000 });
    }
    await page.evaluate(() => Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: window.__realWriteText }));

    if (timing) {
      // A second copy inside the window restarts the 2000ms timer; feedback outlives the first deadline.
      results.timing = [];
      for (const [index, button] of buttons.entries()) {
        const started = Date.now();
        await button.click();
        await expect(button).toHaveAttribute('data-copy-state', 'copied');
        await page.waitForTimeout(1400);
        // A second success during feedback must add a status node so assistive tech announces it again.
        await statuses[index].evaluate(el => {
          window.__statusAdds = 0;
          new MutationObserver(records => records.forEach(record => { window.__statusAdds += record.addedNodes.length; })).observe(el, { childList: true, subtree: true });
        });
        await button.click();
        await expect.poll(() => statuses[index].evaluate(() => window.__statusAdds)).toBeGreaterThan(0);
        const restarted = Date.now();
        await page.waitForTimeout(1200);
        await expect(button).toHaveAttribute('data-copy-state', 'copied');
        assert.ok(Date.now() - started > 2000, 'past the first deadline');
        await expect(button).toHaveAttribute('data-copy-state', 'idle', { timeout: 4000 });
        const elapsed = Date.now() - restarted;
        assert.ok(elapsed >= 1900 && elapsed <= 3600, frameworks[index] + ' reset delay ' + elapsed);
        results.timing.push({ framework: frameworks[index], resetAfterSecondClickMs: elapsed });
      }
    }

    // Props: variant, size, iconOnly keep names, targets and cross-renderer palettes.
    results.variants = {};
    for (const variant of ['primary', 'secondary', 'outline', 'ghost']) {
      await setProp('variant', variant);
      await expect.poll(async () => new Set((await Promise.all(buttons.map(readAppearance))).map(value => value.fill)).size).toBe(1);
      const idle = await Promise.all(buttons.map(readAppearance));
      const hovered = [];
      for (const button of buttons) {
        await button.hover();
        await button.evaluate(el => Promise.allSettled(el.getAnimations().map(animation => animation.finished)));
        const value = await readAppearance(button);
        hovered.push([value.fill, value.color, value.border]);
        await page.mouse.move(0, 0);
      }
      assert.deepEqual(hovered.slice(1), [hovered[0], hovered[0]], 'hover palette ' + variant);
      results.variants[variant] = { idle: idle.map(value => value.fill), hover: hovered[0] };
    }
    await setProp('variant', 'outline');
    for (const size of ['sm', 'md', 'lg']) {
      await setProp('size', size);
      await expect.poll(async () => (await Promise.all(buttons.map(readAppearance))).every(value => size === 'lg' ? value.height >= 48 : value.height === 44)).toBe(true);
      const sized = await Promise.all(buttons.map(readAppearance));
      assert.equal(new Set(sized.map(value => value.fontSize)).size, 1, 'font ' + size);
      const sizedWidths = sized.map(value => value.width);
      if (Math.max(...sizedWidths) - Math.min(...sizedWidths) > tolerance) fail('Copy Button', size + ' width parity', sizedWidths);
    }
    await setProp('size', 'sm');
    await setProp('iconOnly', true);
    await expect.poll(async () => (await Promise.all(buttons.map(readAppearance))).every(value => value.width === 44 && value.height === 44)).toBe(true);
    for (const button of buttons) {
      await expect(button).toHaveAccessibleName('Copy MRN');
      const before = await captureLayout();
      await button.click();
      await expect(button).toHaveAccessibleName('Copied');
      await expect(button).toHaveAttribute('data-copy-state', 'copied');
      await compareLayout('icon-only copied', before);
      await button.evaluate(el => el.blur());
      await expect(button).toHaveAccessibleName('Copy MRN', { timeout: 5000 });
    }
    await setProp('iconOnly', false);

    // Keyboard focus ring and focused/blurred are the same 2px inset in every renderer.
    results.focus = [];
    for (const [index, button] of buttons.entries()) {
      await button.focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      await expect(button).toBeFocused();
      const value = await readAppearance(button);
      assert.equal(value.focus[0], 'solid', frameworks[index] + ' focus ring');
      results.focus.push(value.focus);
    }
    if (new Set(results.focus.map(String)).size !== 1) fail('Copy Button', 'focus ring parity', results.focus);

    // Disabled: native disabled state, dimmed, no clipboard write, no event.
    await setProp('disabled', true);
    await expect.poll(async () => (await Promise.all(buttons.map(readAppearance))).every(value => value.disabled && Number(value.opacity) < 1)).toBe(true);
    await clearClipboard();
    const logBefore = await feedbackText();
    for (const button of buttons) await button.evaluate(el => el.click());
    await page.waitForTimeout(300);
    assert.equal(await clipboardText(), 'stale', 'disabled does not write the clipboard');
    assert.equal(await feedbackText(), logBefore, 'disabled emits no event');
    for (const button of buttons) await expect(button).toHaveAccessibleName('Copy MRN');
    await setProp('disabled', false);
    await expect.poll(async () => (await Promise.all(buttons.map(readAppearance))).every(value => !value.disabled)).toBe(true);

    if (evidenceDir) {
      for (const [index, button] of buttons.entries()) {
        await button.screenshot({ path: join(evidenceDir, [width, theme, frameworks[index]].join('-') + '.png'), animations: 'disabled' });
      }
    }

    // Axe on the three previews: zero violations (names, contrast, hidden-focus, live region).
    await page.addScriptTag({ path: axePath });
    const hostAxe = await page.evaluate(async selector => {
      const { violations } = await window.axe.run(document.querySelectorAll(selector)[0].closest('[data-emr-preview]').parentElement.parentElement, { runOnly: ['button-name', 'aria-hidden-focus', 'aria-valid-attr-value', 'color-contrast', 'aria-allowed-attr'] });
      return violations.map(rule => ({ id: rule.id, nodes: rule.nodes.map(node => node.target) }));
    }, previewSelector);
    results.axe = hostAxe;
    assert.deepEqual(hostAxe, [], 'axe React and Lit');
    await angularFrame.addScriptTag({ path: axePath });
    const angularAxe = await angularFrame.evaluate(async () => {
      const { violations } = await window.axe.run(document.body, { runOnly: ['button-name', 'aria-hidden-focus', 'aria-valid-attr-value', 'color-contrast', 'aria-allowed-attr'] });
      return violations.map(rule => ({ id: rule.id, nodes: rule.nodes.map(node => node.target) }));
    });
    assert.deepEqual(angularAxe, [], 'axe Angular');
    console.log(JSON.stringify({ case: caseName, results }));
  } finally {
    await context.close();
  }
}

try {
  await auditAt(1440, 'light', { timing: true });
  await auditAt(1440, 'dark', { timing: false });
  await auditAt(390, 'light', { timing: false });
  await auditAt(390, 'dark', { timing: false });
  if (failures.length) {
    console.error(JSON.stringify({ tolerance, failures }, null, 2));
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
