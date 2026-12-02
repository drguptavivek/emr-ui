import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import axe from 'axe-core';
import { chromium, expect } from '@playwright/test';
import { proxyAngularPreview } from './angular-preview-proxy.mjs';

const baseURL = process.env.EMR_GALLERY_URL ?? 'http://localhost:3300';
const angularURL = process.env.EMR_ANGULAR_URL ?? 'http://localhost:4200';
const evidenceDir = process.env.EMR_AUDIT_EVIDENCE_DIR;
const frameworks = ['React', 'Lit', 'Angular'];
const rootSelector = '[data-emr-preview="emr-tooltip"]';
const triggerLabel = 'GAT abbreviation';
const tooltipText = 'Goldmann applanation tonometry';
const tolerance = 1;

if (evidenceDir) await mkdir(evidenceDir, { recursive: true });

const browser = await chromium.launch();
const failures = [];

function readDocumentBounds(locator) {
  return locator.evaluate((element) => {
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

function readViewportRect(locator) {
  return locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
  });
}

async function runAxeOnTarget(target, label) {
  await target.evaluate((source) => {
    if (!window.axe) {
      const s = document.createElement('script');
      s.textContent = source;
      document.head.appendChild(s);
    }
  }, axe.source);
  const res = await target.evaluate(() =>
    window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
    }),
  );
  if (res.violations.length > 0) {
    failures.push({
      check: 'axe',
      label,
      violations: res.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })),
      })),
    });
  }
  return res.violations.length;
}

async function readFocusedButtonAx(page) {
  const cdp = await page.context().newCDPSession(page);
  try {
    const tree = await cdp.send('Accessibility.getFullAXTree');
    return (tree.nodes ?? [])
      .filter((n) => n.role?.value === 'button' && n.name?.value === triggerLabel)
      .map((n) => ({
        role: n.role?.value,
        name: n.name?.value,
        description: n.description?.value ?? '',
        focused: Boolean(n.properties?.find((p) => p.name === 'focused')?.value?.value),
        describedby: n.properties?.find((p) => p.name === 'describedby')?.value ?? null,
      }));
  } finally {
    await cdp.detach();
  }
}

async function auditCase(width, theme) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
  await proxyAngularPreview(page);
  await page.addInitScript(
    (config) => localStorage.setItem('emr-gallery-theme:v1', JSON.stringify(config)),
    { scheme: theme },
  );
  if (angularURL !== 'http://localhost:4200') {
    await page.route('http://localhost:4200/**', async (route) => {
      try {
        const mapped = route.request().url().replace('http://localhost:4200', angularURL);
        const response = await route.fetch({ url: mapped });
        await route.fulfill({ response });
      } catch {
        // Ignore in-flight requests aborted on page close.
      }
    });
  }

  const caseResult = { width, theme, frameworks: [], axeViolations: {} };
  try {
    await page.goto(`${baseURL}/#emr-tooltip`);
    await expect(page.getByRole('heading', { level: 1, name: 'Tooltip', exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveClass(new RegExp(`emr-theme-${theme}`));
    await page.waitForFunction(() => !!customElements.get('emr-tooltip'));
    await page.evaluate(() => document.fonts.ready);

    const iframeEl = page.locator('iframe[title$="Angular preview"]');
    const angularFrameLocator = page.frameLocator('iframe[title$="Angular preview"]');
    const stages = [
      page.locator(rootSelector).nth(0),
      page.locator(rootSelector).nth(1),
      angularFrameLocator.locator(rootSelector),
    ];
    const triggers = stages.map((stage) => stage.getByRole('button', { name: triggerLabel }));
    const usage = page.locator('#emr-component-usage');

    for (const trigger of triggers) {
      await expect(trigger).toBeVisible({ timeout: 15000 });
    }
    await iframeEl.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await expect(iframeEl).toHaveAttribute('data-emr-measured-preview', 'emr-tooltip');

    const iframeHandle = await iframeEl.elementHandle();
    const angularFrame = await iframeHandle?.contentFrame();
    assert.ok(angularFrame, 'Angular preview iframe contentFrame must be available');

    // Baseline axe-core check (closed state) on both gallery page and Angular iframe
    caseResult.axeViolations.galleryClosed = await runAxeOnTarget(page, `${width}px/${theme}/gallery-closed`);
    caseResult.axeViolations.angularClosed = await runAxeOnTarget(angularFrame, `${width}px/${theme}/angular-closed`);

    for (let index = 0; index < frameworks.length; index += 1) {
      const fw = frameworks[index];
      const stage = stages[index];
      const trigger = triggers[index];
      const tooltip = stage.getByRole('tooltip');

      if (index === 2) {
        await iframeEl.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      } else {
        await trigger.scrollIntoViewIfNeeded();
      }
      await page.mouse.move(2, 2);
      await page.evaluate(() => {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      });
      await expect(tooltip).toBeHidden();

      // Snapshot bounds BEFORE opening
      const triggerBefore = await readDocumentBounds(trigger);
      const stageBefore = await readDocumentBounds(stage);
      const usageBefore = await readDocumentBounds(usage);

      // 1. Focus trigger via keyboard and verify computed accessible name & description
      await trigger.focus();
      await expect(trigger).toBeFocused();
      await expect(tooltip).toBeVisible();
      await expect(tooltip).toHaveText(tooltipText);
      await expect(trigger).toHaveAccessibleName(triggerLabel);
      await expect(trigger).toHaveAccessibleDescription(tooltipText);

      // Verify aria-describedby is on the focused <button>, NOT on any wrapper ancestor
      const domAudit = await trigger.evaluate((el) => {
        const root = el.getRootNode();
        const describedBy = el.getAttribute('aria-describedby');
        const resolvedNodes = (describedBy ?? '')
          .split(/\s+/)
          .filter(Boolean)
          .map((id) => root.getElementById?.(id)?.textContent?.trim() ?? null);
        const parentWithDescribedBy = el.parentElement?.closest('[aria-describedby]');
        const shadowTooltipWrap = root instanceof ShadowRoot
          ? root.host?.closest?.('emr-tooltip')?.shadowRoot?.querySelector('[aria-describedby]')
          : null;
        return {
          tagName: el.tagName,
          describedBy,
          resolvedText: resolvedNodes.join(' '),
          wrapperHasDescribedBy: Boolean(parentWithDescribedBy || shadowTooltipWrap),
        };
      });
      assert.equal(domAudit.tagName, 'BUTTON', `${fw} focused control must be BUTTON`);
      assert.ok(domAudit.describedBy, `${fw} focused button must have aria-describedby`);
      assert.equal(domAudit.resolvedText, tooltipText, `${fw} aria-describedby must resolve to tooltip text`);
      assert.equal(domAudit.wrapperHasDescribedBy, false, `${fw} wrapper must NOT hold aria-describedby`);

      // Check CDP Accessibility Tree for React & Lit directly on main page
      let axFocused = null;
      if (index < 2) {
        const axNodes = await readFocusedButtonAx(page);
        axFocused = axNodes.find((n) => n.focused) ?? null;
        assert.ok(axFocused, `${fw} focused button must appear in CDP AXTree`);
        assert.equal(axFocused.description, tooltipText, `${fw} CDP AXTree description must match tooltip text`);
        assert.ok(axFocused.describedby, `${fw} CDP AXTree must expose describedby relation`);
      }

      // Check axe-core while tooltip is OPEN
      if (index === 0) {
        caseResult.axeViolations.reactOpen = await runAxeOnTarget(page, `${width}px/${theme}/react-open`);
      } else if (index === 1) {
        caseResult.axeViolations.litOpen = await runAxeOnTarget(page, `${width}px/${theme}/lit-open`);
      } else {
        caseResult.axeViolations.angularOpen = await runAxeOnTarget(angularFrame, `${width}px/${theme}/angular-open`);
      }

      // 2. Verify geometry stability WHILE OPEN
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const triggerOpen = await readDocumentBounds(trigger);
      const stageOpen = await readDocumentBounds(stage);
      const usageOpen = await readDocumentBounds(usage);

      const openBubbleRect = await readViewportRect(tooltip);
      const viewport = await trigger.evaluate((el) => ({
        width: el.ownerDocument.defaultView.innerWidth,
        height: el.ownerDocument.defaultView.innerHeight,
      }));
      assert.ok(
        openBubbleRect.left >= -tolerance && openBubbleRect.right <= viewport.width + tolerance,
        `${fw} tooltip clips horizontally at ${width}px (${theme}): ${JSON.stringify({ openBubbleRect, viewport })}`,
      );

      // 3. Escape dismisses tooltip while keeping focus on the trigger
      await trigger.press('Escape');
      await expect(tooltip).toBeHidden();
      await expect(trigger).toBeFocused();

      // Verify geometry stability AFTER CLOSING
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const triggerClosed = await readDocumentBounds(trigger);
      const stageClosed = await readDocumentBounds(stage);
      const usageClosed = await readDocumentBounds(usage);

      const checkDeltas = (phase, before, after, targetName) => {
        for (const key of ['x', 'y', 'width', 'height']) {
          const delta = after[key] - before[key];
          if (Math.abs(delta) > tolerance) {
            failures.push({ width, theme, framework: fw, phase, target: targetName, measure: key, delta });
          }
        }
      };
      checkDeltas('open', triggerBefore, triggerOpen, 'trigger');
      checkDeltas('open', stageBefore, stageOpen, 'preview');
      checkDeltas('close', triggerBefore, triggerClosed, 'trigger');
      checkDeltas('close', stageBefore, stageClosed, 'preview');
      if (Math.abs(usageOpen.y - usageBefore.y) > tolerance) {
        failures.push({ width, theme, framework: fw, phase: 'open', target: 'Usage', measure: 'y', delta: usageOpen.y - usageBefore.y });
      }
      if (Math.abs(usageClosed.y - usageBefore.y) > tolerance) {
        failures.push({ width, theme, framework: fw, phase: 'close', target: 'Usage', measure: 'y', delta: usageClosed.y - usageBefore.y });
      }

      // 4. Blur and hover persistence test (WCAG 1.4.13 Hoverable)
      await trigger.evaluate((el) => el.blur());
      await trigger.hover();
      await expect(tooltip).toBeVisible();
      const bubbleBox = await tooltip.boundingBox();
      assert.ok(bubbleBox && bubbleBox.width > 0 && bubbleBox.height > 0, `${fw} tooltip bubble must have box`);
      // Move pointer onto the tooltip bubble itself — tooltip must persist!
      await page.mouse.move(bubbleBox.x + bubbleBox.width / 2, bubbleBox.y + bubbleBox.height / 2, { steps: 6 });
      await expect(tooltip).toBeVisible();
      // Move pointer completely away -> tooltip closes
      await page.mouse.move(2, 2);
      await expect(tooltip).toBeHidden();

      caseResult.frameworks.push({
        framework: fw,
        domAudit,
        axFocused,
        openBubbleRect,
        usageDeltaOpenY: usageOpen.y - usageBefore.y,
        usageDeltaCloseY: usageClosed.y - usageBefore.y,
      });
    }

    // 5. Verify Angular standalone page CDP AXTree directly & top viewport-edge auto-flip across all 3 renderers
    if (evidenceDir) {
      await triggers[0].focus();
      await page.screenshot({ path: join(evidenceDir, `tooltip-${width}-${theme}.png`), fullPage: true });
    }
    return caseResult;
  } finally {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.close();
  }
}

async function auditAngularStandaloneAndTopFlip() {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  try {
    await page.goto(`${angularURL}/?selector=emr-tooltip&theme=light`);
    const trigger = page.getByRole('button', { name: triggerLabel });
    await expect(trigger).toBeVisible({ timeout: 15000 });
    await trigger.focus();
    const tooltip = page.getByRole('tooltip');
    await expect(tooltip).toBeVisible();
    await expect(trigger).toHaveAccessibleDescription(tooltipText);

    const axNodes = await readFocusedButtonAx(page);
    const focused = axNodes.find((n) => n.focused);
    assert.ok(focused, 'Angular standalone focused button must appear in CDP AXTree');
    assert.equal(focused.description, tooltipText, 'Angular standalone CDP AXTree description must match');
    assert.ok(focused.describedby, 'Angular standalone CDP AXTree must expose describedby relation');

    // Move trigger to top viewport edge (remove top padding) to verify auto-flip to bottom
    await page.evaluate(() => {
      const stage = document.querySelector('[data-emr-preview="emr-tooltip"]');
      if (stage instanceof HTMLElement) stage.style.paddingTop = '4px';
    });
    await trigger.blur();
    await trigger.focus();
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toHaveAttribute('data-placement', 'bottom');
    const triggerRect = await readViewportRect(trigger);
    const bubbleRect = await readViewportRect(tooltip);
    assert.ok(
      bubbleRect.top >= triggerRect.bottom - tolerance,
      `Angular top-edge tooltip must flip below trigger: ${JSON.stringify({ triggerRect, bubbleRect })}`,
    );

    return { angularStandaloneAx: focused, topEdgeFlip: { placement: 'bottom', triggerBottom: triggerRect.bottom, bubbleTop: bubbleRect.top } };
  } finally {
    await page.close();
  }
}

async function auditReactAndLitTopFlip() {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  if (angularURL !== 'http://localhost:4200') {
    await page.route('http://localhost:4200/**', async (route) => {
      try {
        const mapped = route.request().url().replace('http://localhost:4200', angularURL);
        const response = await route.fetch({ url: mapped });
        await route.fulfill({ response });
      } catch {
        // Ignore aborted route fetches.
      }
    });
  }
  try {
    await page.goto(`${baseURL}/#emr-tooltip`);
    await page.waitForFunction(() => !!customElements.get('emr-tooltip'));
    const stages = [page.locator(rootSelector).nth(0), page.locator(rootSelector).nth(1)];
    const flips = [];
    for (const [idx, stage] of stages.entries()) {
      const fw = frameworks[idx];
      const trigger = stage.getByRole('button', { name: triggerLabel });
      await expect(trigger).toBeVisible();
      // Scroll trigger right to the top edge of the viewport so spaceAbove < 46px
      await trigger.evaluate((el) => {
        el.scrollIntoView({ block: 'start' });
      });
      // Offset slightly so top is ~12px from viewport top
      const rectBefore = await readViewportRect(trigger);
      if (rectBefore.top > 24) {
        await page.evaluate((delta) => window.scrollBy(0, delta), rectBefore.top - 12);
      }
      await trigger.focus();
      const tooltip = stage.getByRole('tooltip');
      await expect(tooltip).toBeVisible();
      await expect(tooltip).toHaveAttribute('data-placement', 'bottom');
      const tRect = await readViewportRect(trigger);
      const bRect = await readViewportRect(tooltip);
      assert.ok(
        bRect.top >= tRect.bottom - tolerance,
        `${fw} top-edge tooltip must flip below trigger: ${JSON.stringify({ tRect, bRect })}`,
      );
      flips.push({ framework: fw, placement: 'bottom', triggerTop: tRect.top, triggerBottom: tRect.bottom, bubbleTop: bRect.top });
      await trigger.press('Escape');
      await expect(tooltip).toBeHidden();
    }
    return flips;
  } finally {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await page.close();
  }
}

try {
  const results = [];
  for (const width of [390, 1440]) {
    for (const theme of ['light', 'dark']) {
      results.push(await auditCase(width, theme));
      console.log(`Tooltip audit passed at ${width}px (${theme}).`);
    }
  }
  const angularTopFlip = await auditAngularStandaloneAndTopFlip();
  const reactLitTopFlip = await auditReactAndLitTopFlip();

  assert.deepEqual(failures, [], `Tooltip audit failures:\n${JSON.stringify(failures, null, 2)}`);
  console.log(JSON.stringify({ pass: true, results, angularTopFlip, reactLitTopFlip }, null, 2));
} finally {
  await browser.close();
}
