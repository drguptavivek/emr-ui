import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { EMR_ICON_BUTTON_ACTION_PRESETS } from '../packages/emr-controller/dist/index.js';

const selector = 'emr-icon-button';
const host = process.env.EMR_GALLERY_URL ?? 'http://localhost:3300';
const evidenceDir = process.env.EMR_AUDIT_EVIDENCE_DIR;
if (evidenceDir) await mkdir(evidenceDir, { recursive: true });
const browser = await chromium.launch();

async function auditIconButton(width, theme, customTheme) {
  const page = await browser.newPage({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' });
  await page.addInitScript(settings => localStorage.setItem('emr-gallery-theme:v1', JSON.stringify(settings)), {
    scheme: theme, customTheme,
  });
  try {
    await page.goto(host + '/#' + selector);
    await expect(page.getByRole('heading', { name: 'Icon Button', exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveClass(new RegExp('emr-theme-' + theme));
    if (customTheme) {
      await expect.poll(() => page.locator('html').evaluate(el => el.style.getPropertyValue('--emr-primary'))).toBe(customTheme.customBrandHex);
    }
    const stack = page.getByRole('button', { name: 'Stacked', exact: true });
    if (await stack.getAttribute('aria-pressed') !== 'true') await stack.click();
    const root = '[data-emr-preview="emr-icon-button"]';
    const views = [page.locator(root).nth(0), page.locator(root).nth(1), page.frameLocator('iframe[title$="Angular preview"]').locator(root)];
    const buttons = views.map(view => view.getByRole('button'));
    for (const button of buttons) await expect(button).toBeVisible();
    const usage = page.locator('#emr-component-usage');
    const feedback = page.getByRole('status', { name: 'Latest event' });
    await expect(feedback).toHaveAttribute('aria-live', 'polite');
    await expect(feedback).toBeEmpty();
    assert.equal(await feedback.evaluate(el => getComputedStyle(el).position), 'absolute');

    function documentTop(locator) {
      return locator.evaluate(element => {
        let top = element.getBoundingClientRect().top + window.scrollY;
        for (let parent = element.parentElement; parent; parent = parent.parentElement) {
          if (parent !== document.scrollingElement) top += parent.scrollTop;
        }
        return top;
      });
    }

    const usageShifts = [];
    async function expectStableUsage(before, framework) {
      await expect(feedback).toContainText(framework.toUpperCase());
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const after = await documentTop(usage);
      const delta = after - before;
      usageShifts.push({ framework, delta });
      assert.ok(Math.abs(delta) <= 1, framework + ' moved Usage ' + delta + 'px');
      assert.ok(await documentTop(feedback) > after, 'feedback comes after Usage');
    }

    const beforeFirstAction = await documentTop(usage);
    await buttons[0].click();
    const initialEventStatus = views[0].locator('[data-icon-activation-count]');
    await expect(initialEventStatus).toHaveAttribute('data-icon-activation-count', '1');
    await expectStableUsage(beforeFirstAction, 'React');
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await expect(initialEventStatus).toHaveAttribute('data-icon-activation-count', '0');
    await expect(feedback).toBeEmpty();

    async function set(name, value, count = 7) {
      const prop = page.getByRole('button', { name: new RegExp('^' + name + '=') });
      for (let step = 0; step < count; step++) {
        const current = (await prop.textContent()).slice(name.length + 1).trim();
        if (current === JSON.stringify(value)) return;
        await prop.click();
      }
      throw new Error('Unable to set ' + name + ' to ' + value);
    }

    const stats = () => Promise.all(buttons.map(button => button.evaluate(el => {
      const { width, height } = el.getBoundingClientRect();
      const css = getComputedStyle(el);
      const glyph = el.querySelector('svg');
      const loader = el.querySelector('[role="progressbar"], .emr-button__spinner, [part="spinner"]');
      const bounds = el.getBoundingClientRect();
      const loaderBounds = loader?.getBoundingClientRect();
      const animatedLoader = loader?.querySelector('svg')?.parentElement ?? loader;
      return {
        width, height, fill: css.backgroundColor, border: css.borderColor, radius: css.borderTopLeftRadius,
        glyphWidth: glyph?.getBoundingClientRect().width ?? null,
        glyphStroke: glyph ? getComputedStyle(glyph).stroke : null,
        opacity: css.opacity,
        pressed: el.getAttribute('aria-pressed'),
        label: el.getAttribute('aria-label'),
        disabled: el.disabled, busy: el.getAttribute('aria-busy'),
        focus: [css.outlineStyle, css.outlineWidth, css.outlineOffset, css.outlineColor],
        loader: loaderBounds ? [loaderBounds.width, loaderBounds.height] : null,
        loaderOffset: loaderBounds ? [
          loaderBounds.x + loaderBounds.width / 2 - bounds.x - width / 2,
          loaderBounds.y + loaderBounds.height / 2 - bounds.y - height / 2,
        ] : null,
        loaderDecorative: Boolean(loader?.closest('[aria-hidden="true"]')),
        loaderAnimation: animatedLoader ? getComputedStyle(animatedLoader).animationPlayState : null,
        loaderAnimationName: animatedLoader ? getComputedStyle(animatedLoader).animationName : null,
      };
    })));

    const glyphSignatures = () => Promise.all(buttons.map(button => button.evaluate(el => {
      const svg = el.querySelector('svg');
      if (!svg) return null;
      return {
        viewBox: svg.getAttribute('viewBox'),
        strokeWidth: svg.getAttribute('stroke-width'),
        cap: svg.getAttribute('stroke-linecap'),
        join: svg.getAttribute('stroke-linejoin'),
        hidden: svg.getAttribute('aria-hidden'),
        paths: [...svg.querySelectorAll('path')].map(path => path.getAttribute('d')),
      };
    })));
    const expectMatchingGlyphs = async name => {
      await expect.poll(async () => {
        const glyphs = await glyphSignatures();
        return glyphs.every(glyph => glyph && glyph.hidden === 'true' && glyph.paths.length > 0) &&
          new Set(glyphs.map(glyph => JSON.stringify(glyph))).size === 1;
      }, { message: name + ' SVG geometry' }).toBe(true);
    };
    const presets = Object.entries(EMR_ICON_BUTTON_ACTION_PRESETS);
    for (const [action, data] of presets) {
      await set('action', action, presets.length + 1);
      for (const button of buttons) {
        await expect(button).toHaveAccessibleName(data.label);
        await expect(button.locator('svg')).toHaveCount(1);
      }
      await expectMatchingGlyphs(action);
    }
    await set('action', 'edit', presets.length + 1);
    for (const [index, button] of buttons.entries()) {
      await expect(button).toHaveAttribute('id', ['parity-iconbtn-react', 'parity-iconbtn-lit', 'parity-iconbtn-ng'][index]);
    }
    await set('ariaLabel', 'Edit encounter note');
    for (const button of buttons) await expect(button).toHaveAccessibleName('Edit encounter note');
    await set('ariaLabel', '');
    const controlTarget = customTheme?.density === 'touch' ? 48 : 44;
    for (const [size, target, glyph] of [['sm', controlTarget, 16], ['md', controlTarget, 18], ['lg', 48, 22]]) {
      await set('size', size);
      await expect.poll(async () => (await stats()).every(row =>
        row.width === target && row.height === target && row.glyphWidth === glyph && row.radius === (customTheme ? '12px' : '8px')
      )).toBe(true);
    }
    await set('size', 'md');

    const variants = ['primary', 'secondary', 'outline', 'ghost', 'danger'];
    for (const variant of variants) {
      await set('pressed', null);
      await set('variant', variant);
      await expect.poll(async () => new Set((await stats()).map(row => row.fill)).size).toBe(1);
      const resting = await stats();
      const hover = [];
      const active = [];
      for (const [index, button] of buttons.entries()) {
        await button.hover();
        const { fill, border, glyphStroke } = (await stats())[index];
        hover.push([fill, border, glyphStroke]);
        const beforePress = await button.boundingBox();
        await page.mouse.down();
        const held = (await stats())[index];
        active.push([held.fill, held.border, held.glyphStroke]);
        assert.deepEqual(await button.boundingBox(), beforePress, variant + ' pointer-press geometry');
        await page.mouse.move(0, 0);
        await page.mouse.up();
      }
      assert.equal(new Set(hover.map(row => JSON.stringify(row))).size, 1, variant + ' hover appearance');
      assert.deepEqual(active, hover, variant + ' pointer-press appearance');
      hover.forEach(([fill], index) => assert.notEqual(fill, resting[index].fill, variant + ' hover'));
      await set('pressed', false);
      for (const button of buttons) await expect(button).toHaveAttribute('aria-pressed', 'false');
      await set('pressed', true);
      for (const button of buttons) await expect(button).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(async () => {
        const pressed = await stats();
        return {
          fills: new Set(pressed.map(row => row.fill)).size,
          borders: new Set(pressed.map(row => row.border)).size,
          strokes: new Set(pressed.map(row => row.glyphStroke)).size,
          changed: pressed.every((row, i) => row.fill !== resting[i].fill),
        };
      }, { message: variant + ' controlled pressed appearance' }).toEqual({
        fills: 1,
        borders: 1,
        strokes: 1,
        changed: true,
      });
      if (customTheme && variant === 'ghost') {
        for (const row of await stats()) {
          assert.equal(row.border, 'rgb(109, 40, 217)');
          assert.equal(row.glyphStroke, 'rgb(109, 40, 217)');
          assert.equal(row.fill, 'rgb(230, 255, 250)');
        }
      }
    }

    await set('variant', 'preset');
    await set('pressed', null);
    const start = await stats();
    const counter = page.getByText('clicks=', { exact: true }).locator('..');
    const clickCount = async () => Number((await counter.textContent()).slice('clicks='.length).trim());
    const eventStatus = views[0].locator('[data-icon-activation-count]');
    async function expectEvents(activations, actionCount, action) {
      await expect(eventStatus).toHaveAttribute('data-icon-activation-count', String(activations));
      await expect.poll(clickCount).toBe(actionCount);
      await expect(eventStatus).toHaveAttribute('data-icon-action-payload', action);
    }
    const focus = [];
    const frameworks = ['React', 'Lit', 'Angular'];
    for (const [index, button] of buttons.entries()) {
      await page.keyboard.press('Tab');
      await button.focus();
      focus.push((await stats())[index].focus);
      const before = await documentTop(usage);
      await button.press(index === 1 ? 'Space' : 'Enter');
      await expectEvents(index + 1, index + 1, 'edit');
      await expectStableUsage(before, frameworks[index]);
    }
    assert.equal(new Set(focus.map(row => JSON.stringify(row))).size, 1);
    assert.deepEqual(focus[0].slice(0, 3), ['solid', '2px', '-2px']);
    if (customTheme) assert.equal(focus[0][3], 'rgb(109, 40, 217)');
    for (const [index, button] of buttons.entries()) {
      const before = await documentTop(usage);
      await button.click();
      const count = buttons.length + index + 1;
      await expectEvents(count, count, 'edit');
      await expectStableUsage(before, frameworks[index]);
    }
    for (const state of ['disabled', 'loading']) {
      await set(state, true);
      for (const button of buttons) await expect(button).toBeDisabled();
      const current = await stats();
      current.forEach((row, index) => {
        assert.equal(row.width, start[index].width);
        assert.equal(row.height, start[index].height);
        assert.equal(row.label, start[index].label);
        assert.equal(row.opacity, '0.52');
      });
      if (state === 'loading') {
        for (const button of buttons) await expect(button).toHaveAttribute('aria-busy', 'true');
        for (const row of current) {
          assert.deepEqual(row.loader, [16, 16]);
          assert.ok(row.loaderOffset?.every(offset => Math.abs(offset) < 0.25));
          assert.equal(row.loaderDecorative, true);
        }
        await expect.poll(async () => (await stats()).every(row =>
          row.loaderAnimationName === 'none' || row.loaderAnimation === 'paused'
        )).toBe(true);
      }
      for (const button of buttons) await button.evaluate(el => {
        el.click();
        el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      await expectEvents(buttons.length * 2, buttons.length * 2, 'edit');
      await set(state, false);
    }

    await set('icon', 'calendar');
    await expectMatchingGlyphs('custom calendar');
    await expect.poll(async () => (await stats()).map(row => row.glyphWidth)).toEqual([18, 18, 18]);
    await set('icon', 'edit');
    for (const button of buttons) {
      await expect(button.locator('svg')).toHaveCount(0);
      await expect(button.getByText('edit', { exact: true })).toBeVisible();
      await expect(button).toHaveAccessibleName('Edit');
    }
    await set('icon', '');
    await set('customContent', true);
    for (const [index, button] of buttons.entries()) {
      await expect(views[index].getByText('★', { exact: true })).toBeVisible();
      await expect(button.locator('svg:visible')).toHaveCount(0);
      await expect(button).toHaveAccessibleName('Edit');
    }
    await set('ariaLabel', 'Edit encounter note');
    await set('action', 'none', presets.length + 2);
    for (const [index, button] of buttons.entries()) {
      await expect(button).toHaveAccessibleName('Edit encounter note');
      await views[index].getByText('★', { exact: true }).click();
      await expectEvents(buttons.length * 2 + index + 1, buttons.length * 2, 'edit');
    }
    await set('customContent', false);
    await set('action', 'edit', presets.length + 2);
    await set('ariaLabel', '');

    const forms = views.map(view => view.locator('form[data-emr-icon-button-form]'));
    for (const form of forms) {
      await form.evaluate(el => {
        el.dataset.submits = '0';
        el.dataset.resets = '0';
        el.addEventListener('submit', event => {
          event.preventDefault();
          el.dataset.submits = String(Number(el.dataset.submits) + 1);
          el.dataset.submitterType = event.submitter?.type;
          el.dataset.ownsSubmitter = String(event.submitter?.form === el);
        });
        el.addEventListener('reset', () => {
          el.dataset.resets = String(Number(el.dataset.resets) + 1);
        });
      });
    }

    let activations = buttons.length * 3;
    let actionCount = buttons.length * 2;
    for (const type of ['button', 'submit', 'reset']) {
      await set('type', type);
      for (const [index, button] of buttons.entries()) {
        const form = forms[index];
        const input = form.locator('input[name="reference"]');
        await input.evaluate(el => { el.value = 'edited'; });
        await expect(button).toHaveAttribute('type', type);
        await button.click();
        await expectEvents(++activations, ++actionCount, 'edit');
        await expect(form).toHaveAttribute('data-submits', type === 'button' ? '0' : '1');
        await expect(form).toHaveAttribute('data-resets', type === 'reset' ? '1' : '0');
        await expect(input).toHaveValue(type === 'reset' ? 'initial' : 'edited');
        if (type === 'submit') {
          await expect(form).toHaveAttribute('data-submitter-type', 'submit');
          await expect(form).toHaveAttribute('data-owns-submitter', 'true');
        }
      }
    }

    await set('type', 'submit');
    for (const form of forms) await form.locator('fieldset').evaluate(el => { el.disabled = true; });
    for (const button of buttons) {
      await expect(button).toBeDisabled();
      await button.evaluate(el => el.click());
    }
    await expectEvents(activations, actionCount, 'edit');
    for (const form of forms) {
      await expect(form).toHaveAttribute('data-submits', '1');
      await form.locator('fieldset').evaluate(el => { el.disabled = false; });
    }
    await set('loading', true);
    for (const button of buttons) {
      await expect(button).toBeDisabled();
      await button.evaluate(el => el.click());
    }
    await expectEvents(activations, actionCount, 'edit');
    for (const form of forms) await expect(form).toHaveAttribute('data-submits', '1');
    await set('loading', false);
    if (evidenceDir) {
      const prefix = [selector, width, customTheme ? 'custom-' + customTheme.density : theme].join('-');
      const capture = async state => {
        for (const [i, button] of buttons.entries()) {
          const framework = ['react', 'lit', 'angular'][i];
          await button.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'center' }));
          const clip = await button.boundingBox();
          assert.ok(clip && clip.width >= 44 && clip.height >= 44, framework + ' screenshot target');
          await page.screenshot({
            clip,
            path: join(evidenceDir, prefix + '-' + framework + '-' + state + '.png'),
          });
        }
      };
      await set('type', 'button');
      await set('variant', 'ghost');
      await set('pressed', true);
      for (const button of buttons) await expect(button).toHaveAttribute('aria-pressed', 'true');
      await capture('pressed');
      await set('loading', true);
      for (const button of buttons) await expect(button).toHaveAttribute('aria-busy', 'true');
      await capture('loading');
    }
    console.log(JSON.stringify({ selector, width, theme, customTheme, presets: presets.length, variants: variants.length, usageShifts }));
  } finally {
    await page.close();
  }
}

try {
  for (const width of [1440, 390]) {
    for (const theme of ['light', 'dark']) await auditIconButton(width, theme);
    await auditIconButton(width, 'light', {
      palette: 'surgical-teal',
      fontStack: 'system',
      density: width === 1440 ? 'touch' : 'compact',
      radius: 'soft',
      fontScale: '1.1',
      customBrandHex: '#6d28d9',
    });
  }
} finally {
  await browser.close();
}
