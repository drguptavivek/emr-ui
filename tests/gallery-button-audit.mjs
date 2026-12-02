import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';

const baseURL = process.env.EMR_GALLERY_URL ?? 'http://localhost:3300';
const evidenceDir = process.env.EMR_AUDIT_EVIDENCE_DIR;
const frameworks = ['React', 'Lit', 'Angular'];
const buttonSelector = '[data-emr-preview="emr-button"]';
const palettes = ['primary', 'secondary', 'outline', 'ghost', 'danger'];
const variants = ['sm', 'md', 'lg'];
const layoutTolerance = 1;
const layoutFailures = [];
const browser = await chromium.launch();
if (evidenceDir) await mkdir(evidenceDir, { recursive: true });

function readAppearance(button) {
  return button.evaluate(el => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let text;
    while (walker.nextNode()) {
      if (walker.currentNode.textContent.includes('Confirm action')) {
        text = walker.currentNode.parentElement;
        break;
      }
    }
    const buttonStyle = getComputedStyle(el);
    const textStyle = getComputedStyle(text ?? el);
    const { height, width } = el.getBoundingClientRect();
    const spinner = el.querySelector('[part~="spinner"], .emr-button__spinner, [role="progressbar"] > div');
    const spinnerBounds = spinner?.getBoundingClientRect();
    const spinnerStyle = spinner ? getComputedStyle(spinner) : null;
    return {
      height, width, tag: el.tagName, type: el.getAttribute('type'), id: el.id,
      active: el.matches(':active'),
      pressed: el.getAttribute('aria-pressed'), busy: el.getAttribute('aria-busy'),
      disabled: el.disabled || el.getAttribute('aria-disabled') === 'true',
      font: textStyle.fontFamily, fontSize: textStyle.fontSize, weight: textStyle.fontWeight,
      features: textStyle.fontFeatureSettings, numeric: textStyle.fontVariantNumeric, lineHeight: textStyle.lineHeight,
      color: textStyle.color, fill: buttonStyle.backgroundColor, border: buttonStyle.borderColor,
      radius: buttonStyle.borderTopLeftRadius, opacity: buttonStyle.opacity,
      focus: [buttonStyle.outlineStyle, buttonStyle.outlineWidth, buttonStyle.outlineOffset],
      spinner: spinnerBounds && {
        width: spinnerBounds.width,
        height: spinnerBounds.height,
        static: spinnerStyle.animationName === 'none' || spinnerStyle.animationPlayState === 'paused',
      },
    };
  });
}

function readBounds(locator) {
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

function readPalette(appearance) {
  return [appearance.fill, appearance.color, appearance.border];
}

async function auditAt(width, theme, customTheme) {
  const page = await browser.newPage({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' });
  await page.addInitScript(config => localStorage.setItem('emr-gallery-theme:v1', JSON.stringify(config)), { scheme: theme, customTheme });
  const caseName = customTheme ? theme + '-custom-brand' : theme;
  const results = { layout: [] };
  try {
    await page.goto(baseURL + '/#emr-button');
    await expect(page.getByRole('heading', { level: 1, name: 'Button', exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveClass(new RegExp('emr-theme-' + theme));
    await page.waitForFunction(() => !!customElements.get('emr-button'));
    await page.evaluate(() => document.fonts.ready);
    const stack = page.getByRole('button', { name: 'Stacked', exact: true });
    if (await stack.getAttribute('aria-pressed') !== 'true') await stack.click();

    const frame = page.frameLocator('iframe[title$="Angular preview"]');
    const stages = [page.locator(buttonSelector).nth(0), page.locator(buttonSelector).nth(1), frame.locator(buttonSelector)];
    const buttons = stages.map(stage => stage.getByRole('button', { name: /^Confirm action/ }));
    for (const button of buttons) await expect(button).toBeVisible();
    await buttons[2].evaluate(() => document.fonts.ready);
    const feedback = page.getByRole('status', { name: 'Latest event' });
    await expect(feedback).toHaveAttribute('aria-live', 'polite');
    await expect(feedback).toBeEmpty();
    assert.equal(await feedback.evaluate(el => getComputedStyle(el).position), 'absolute');

    const layoutTargets = [
      ...buttons.map((button, index) => [frameworks[index] + ' Button', button]),
      ...stages.map((stage, index) => [frameworks[index] + ' preview', stage]),
      ['Angular iframe', page.locator('iframe[title$="Angular preview"]')],
      ['Usage section', page.locator('#emr-component-usage')],
    ];

    async function captureLayout() {
      return Object.fromEntries(await Promise.all(layoutTargets.map(async ([name, target]) => [name, await readBounds(target)])));
    }

    async function compareLayout(action, before, { hostLabelChanged = false } = {}) {
      // Let postMessage and the preview's ResizeObserver settle before measuring the sibling panels.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const after = await captureLayout();
      const changes = Object.fromEntries(Object.entries(before).map(([name, bounds]) => [
        name,
        Object.fromEntries(Object.keys(bounds).map(key => [key, after[name][key] - bounds[key]])),
      ]));
      const { 'Usage section': galleryUsage, ...componentChanges } = changes;
      results.layout.push({ action, hostLabelChanged, componentChanges, galleryUsage });
      if (Math.abs(galleryUsage.y) > layoutTolerance) {
        layoutFailures.push({ width, theme: caseName, action, target: 'Usage section', measure: 'y', delta: galleryUsage.y });
      }
      for (const [target, change] of Object.entries(componentChanges)) {
        for (const [measure, delta] of Object.entries(change)) {
          // Changes to the host's label are allowed to resize an intrinsic-width Button.
          const hostLabelWidth = hostLabelChanged && target.endsWith(' Button') && measure === 'width';
          if (!hostLabelWidth && Math.abs(delta) > layoutTolerance) {
            layoutFailures.push({ width, theme: caseName, action, target, measure, delta });
          }
        }
      }
    }

    async function expectFeedback(renderer, count) {
      await expect(feedback).toContainText(renderer.toUpperCase());
      await expect(feedback).toContainText(new RegExp('"count":\\s*' + count + '\\b'));
      const bounds = await readBounds(feedback);
      const usage = await readBounds(page.locator('#emr-component-usage'));
      assert.ok(bounds.y >= usage.y + usage.height, 'feedback comes after Usage');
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

    async function record(name, expected) {
      if (expected) {
        await expect.poll(async () => (await Promise.all(buttons.map(readAppearance))).every(expected)).toBe(true);
      }
      const values = await Promise.all(buttons.map(readAppearance));
      results[name] = values;
      assert.ok(values.every(value => value.height >= 44 && value.width >= 44), name);
      if (evidenceDir) {
        for (const [index, button] of buttons.entries()) {
          await button.screenshot({ path: join(evidenceDir, [width, caseName, name, frameworks[index]].join('-') + '.png'), animations: 'disabled' });
        }
      }
      return values;
    }

    const beforeFirstAction = await captureLayout();
    await buttons[0].click();
    for (const button of buttons) await expect(button).toHaveAccessibleName('Confirm action (1)');
    await expectFeedback('React', 1);
    await compareLayout('first action after mount', beforeFirstAction, { hostLabelChanged: true });
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    for (const button of buttons) await expect(button).toHaveAccessibleName('Confirm action (0)');
    await expect(feedback).toBeEmpty();

    const baseline = await record('default');
    assert.ok(baseline.every(value => value.pressed === null && value.type === 'button' && value.weight === '700'));
    assert.ok(baseline.every(value =>
      value.font.startsWith('"Inter Variable"') &&
      value.features === '"cv05", "cv08", "ss03"' &&
      value.numeric === 'tabular-nums' && value.lineHeight === '20.3px',
    ));
    for (const key of ['font', 'fontSize', 'features', 'numeric', 'lineHeight', 'width']) {
      assert.equal(new Set(baseline.map(value => value[key])).size, 1, key);
    }
    for (const variant of palettes) {
      await setProp('variant', variant);
      // Angular consumes the gallery prop over postMessage and paints on its own frame.
      await expect.poll(async () => {
        const fills = await Promise.all(buttons.map(async button => (await readAppearance(button)).fill));
        return new Set(fills).size;
      }).toBe(1);
      const idle = await record('variant-' + variant);
      const hoverPalettes = [];
      const heldPalettes = [];
      for (const [index, button] of buttons.entries()) {
        const framework = frameworks[index];
        await button.hover();
        await button.evaluate(el => Promise.allSettled(el.getAnimations().map(animation => animation.finished)));
        const hovered = await readAppearance(button);
        assert.equal(hovered.active, false, framework + ' inactive before pointer down');
        results['hover-' + variant + '-' + framework] = hovered;
        hoverPalettes.push(readPalette(hovered));

        const beforeHeld = await captureLayout();
        await page.mouse.down();
        try {
          await expect.poll(() => button.evaluate(element => element.matches(':active'))).toBe(true);
          await button.evaluate(el => Promise.allSettled(el.getAnimations().map(animation => animation.finished)));
          const held = await readAppearance(button);
          assert.equal(held.active, true, framework + ' active while pointer is held');
          results['pointer-held-' + variant + '-' + framework] = held;
          heldPalettes.push(readPalette(held));
          await compareLayout('held ' + variant + ' ' + framework, beforeHeld);
        } finally {
          // Release outside the target so sampling the state does not activate the control.
          await page.mouse.move(0, 0);
          await page.mouse.up();
        }
      }
      assert.deepEqual(hoverPalettes.slice(1), [hoverPalettes[0], hoverPalettes[0]], 'hover ' + variant);
      assert.deepEqual(heldPalettes, hoverPalettes, 'held pointer ' + variant);
      heldPalettes.forEach((palette, index) => assert.notDeepEqual(palette, readPalette(idle[index]), 'idle ' + variant));
    }

    for (const button of buttons) await expect(button).toHaveAccessibleName('Confirm action (0)');
    await setProp('variant', 'primary');
    for (const shape of ['default', 'pill']) {
      await setProp('shape', shape);
      for (const size of variants) {
        await setProp('size', size);
        await record(shape + '-' + size, value =>
          (shape === 'pill' ? parseFloat(value.radius) >= 100 : parseFloat(value.radius) < 100) &&
          (size === 'lg' ? value.height >= 48 : value.height === 44) &&
          value.fontSize === { sm: '13px', md: '14px', lg: '16px' }[size],
        );
      }
    }

    await setProp('shape', 'default');
    await setProp('size', 'md');
    await setProp('block', true);
    const stageWidths = await Promise.all(stages.map(async stage => (await stage.boundingBox()).width));
    await expect.poll(async () => (await Promise.all(buttons.map(readAppearance)))
      .every((value, index) => Math.abs(stageWidths[index] - value.width) <= 1)).toBe(true);
    await record('block');
    await setProp('block', false);

    await setProp('pressed', false);
    const unpressed = await record('pressed-false', value => value.pressed === 'false');
    await setProp('pressed', true);
    const pressed = await record('pressed-true', value => value.pressed === 'true');
    pressed.forEach((value, index) => assert.notEqual(value.fill, unpressed[index].fill));
    assert.equal(new Set(pressed.map(value => value.fill)).size, 1);
    for (const [index, button] of buttons.entries()) {
      const before = await captureLayout();
      const key = index === 1 ? 'Space' : 'Enter';
      await button.press(key);
      const expected = index % 2 === 0 ? 'false' : 'true';
      for (const other of buttons) await expect(other).toHaveAttribute('aria-pressed', expected);
      await expectFeedback(frameworks[index], index + 1);
      await compareLayout('controlled ' + frameworks[index] + ' ' + key, before);
    }
    await setProp('pressed', null);
    let count = Number((await buttons[0].textContent()).match(/\((\d+)\)/)?.[1]);
    assert.ok(Number.isInteger(count));
    results.activation = [];
    for (const [index, button] of buttons.entries()) {
      for (const action of ['pointer', 'Enter', 'Space']) {
        const before = await captureLayout();
        if (action === 'pointer') await button.click();
        else await button.press(action);
        count++;
        for (const synced of buttons) await expect(synced).toHaveAccessibleName('Confirm action (' + count + ')');
        await expectFeedback(frameworks[index], count);
        results.activation.push({ framework: frameworks[index], action, count });
        await compareLayout(frameworks[index] + ' ' + action + ' count ' + count, before, { hostLabelChanged: true });
      }
    }

    for (const [index, button] of buttons.entries()) {
      await page.keyboard.press('Tab');
      await button.focus();
      const focused = await readAppearance(button);
      assert.deepEqual(focused.focus, ['solid', '2px', '-2px']);
      results['focus-' + frameworks[index]] = focused;
    }
    await setProp('variant', 'danger');
    await setProp('disabled', true);
    const disabled = await record('disabled', value => value.disabled && Number(value.opacity) < 1);
    const label = await buttons[0].textContent();
    for (const button of buttons) await button.evaluate(el => el.click());
    await expect(buttons[0]).toHaveText(label.trim());
    await setProp('disabled', false);
    await expect.poll(async () => (await Promise.all(buttons.map(readAppearance))).every(value => !value.disabled)).toBe(true);
    const beforeLoading = await captureLayout();
    await setProp('loading', true);
    const loading = await record('loading', value =>
      value.disabled && value.busy === 'true' && value.spinner?.width === 16 && value.spinner.height === 16 && value.spinner.static,
    );
    loading.forEach((value, index) => {
      assert.ok(Math.abs(value.width - disabled[index].width) <= 1 && value.height === disabled[index].height);
    });
    await compareLayout('start loading', beforeLoading);
    for (const button of buttons) await button.evaluate(el => el.click());
    await expect(buttons[0]).toHaveText(label.trim());
    console.log(JSON.stringify({ width, theme: caseName, results }));
    assert.equal(new Set(baseline.map(value => value.color)).size, 1, 'default foreground');
    return baseline[0].color;
  } finally {
    await page.close();
  }
}

try {
  await auditAt(1440, 'light');
  await auditAt(1440, 'dark');
  const defaultColor = await auditAt(390, 'light');
  await auditAt(390, 'dark');
  const customColor = await auditAt(390, 'light', { customBrandHex: '#365C9A' });
  assert.notEqual(customColor, defaultColor, 'custom brand changes the primary foreground');
  assert.equal(customColor, 'rgb(54, 92, 154)');
  if (layoutFailures.length) {
    console.error(JSON.stringify({ layoutTolerance, layoutFailures }, null, 2));
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
