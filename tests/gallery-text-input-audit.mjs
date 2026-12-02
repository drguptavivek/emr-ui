import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { proxyAngularPreview } from './angular-preview-proxy.mjs';

// Text Input audit: per-prop and per-event behaviour, accessibility, controlled value, locked gating and stable
// geometry in React Web, Lit and Angular at 1440 and 390 in both themes.
// Needs `pnpm site` (:3300) and `pnpm preview:angular` (:4200). Optional EMR_AUDIT_EVIDENCE_DIR for screenshots.
const baseURL = process.env.EMR_GALLERY_URL ?? 'http://localhost:3300';
const evidenceDir = process.env.EMR_AUDIT_EVIDENCE_DIR;
const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const frameworks = ['React', 'Lit', 'Angular'];
const previewSelector = '[data-emr-preview="emr-text-input"]';
const INITIAL = 'Gradual painless blurring in right eye for 3 months';
const HINT = 'Free-text presenting symptom';
const WARNING = 'Verify the complaint against the triage note';
const ERROR = 'Chief complaint is required';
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

/** Topmost ancestor of the input that is still control-sized: the bordered row (input alone without prefix, suffix or Clear). */
const controlRowHandle = input => input.evaluateHandle(el => {
  let row = el;
  while (row.parentElement && row.parentElement.getBoundingClientRect().height <= 48) row = row.parentElement;
  return row;
});

function readAppearance(input) {
  return input.evaluate(el => {
    const style = getComputedStyle(el);
    let row = el;
    while (row.parentElement && row.parentElement.getBoundingClientRect().height <= 48) row = row.parentElement;
    const rowStyle = getComputedStyle(row);
    const rect = row.getBoundingClientRect();
    return {
      height: rect.height, width: rect.width, font: style.fontFamily, fontSize: style.fontSize, weight: style.fontWeight,
      color: style.color, type: el.type, maxLength: el.maxLength, autocomplete: el.getAttribute('autocomplete'),
      readOnly: el.readOnly, disabled: el.disabled, required: el.required, invalid: el.getAttribute('aria-invalid'),
      placeholder: el.placeholder, radius: rowStyle.borderTopLeftRadius, border: rowStyle.borderTopColor === 'rgba(0, 0, 0, 0)' ? style.borderTopColor : rowStyle.borderTopColor,
      fill: rowStyle.backgroundColor === 'rgba(0, 0, 0, 0)' ? style.backgroundColor : rowStyle.backgroundColor,
      borderStyle: rowStyle.borderTopStyle, opacity: style.opacity, rowOpacity: rowStyle.opacity,
      outline: [style.outlineStyle, style.outlineWidth, style.outlineOffset], shadow: rowStyle.boxShadow !== 'none' ? rowStyle.boxShadow : style.boxShadow,
    };
  });
}

async function auditAt(width, theme, { thorough }) {
  const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await proxyAngularPreview(page);
  await page.addInitScript(config => localStorage.setItem('emr-gallery-theme:v1', JSON.stringify(config)), { scheme: theme });
  const caseName = width + '-' + theme;
  const results = {};
  const fail = (target, measure, detail) => failures.push({ case: caseName, target, measure, detail });
  const ok = (condition, target, measure, detail) => { if (!condition) fail(target, measure, detail); };
  try {
    await page.goto(baseURL + '/#emr-text-input');
    await expect(page.getByRole('heading', { level: 1, name: 'Text Input', exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveClass(new RegExp('emr-theme-' + theme));
    await page.waitForFunction(() => !!customElements.get('emr-text-input'));
    await page.evaluate(() => document.fonts.ready);
    const stack = page.getByRole('button', { name: 'Stacked', exact: true });
    if (await stack.getAttribute('aria-pressed') !== 'true') await stack.click();

    const frame = page.frameLocator('iframe[title$="Angular preview"]');
    const stages = [page.locator(previewSelector).nth(0), page.locator(previewSelector).nth(1), frame.locator(previewSelector)];
    const inputs = stages.map(stage => stage.getByRole('textbox'));
    for (const input of inputs) await expect(input).toBeVisible();
    await inputs[2].evaluate(() => document.fonts.ready);
    const angularFrame = page.frames().find(candidate => candidate.url().includes(':4200'));
    ok(Boolean(angularFrame), 'Angular preview', 'frame found', null);

    const layoutTargets = [
      ...inputs.map((input, index) => [frameworks[index] + ' control', { evaluate: fn => input.evaluate((el, source) => {
        let row = el;
        while (row.parentElement && row.parentElement.getBoundingClientRect().height <= 48) row = row.parentElement;
        return (0, eval)('(' + source + ')')(row);
      }, fn.toString()) }]),
      ...stages.map((stage, index) => [frameworks[index] + ' preview', stage]),
      ['Angular iframe', page.locator('iframe[title$="Angular preview"]')],
      ['Usage section', page.locator('#emr-component-usage')],
    ];
    const captureLayout = async () => Object.fromEntries(await Promise.all(layoutTargets.map(async ([name, target]) => [name, await readBounds(target)])));
    const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 220)))));
    async function compareLayout(action, before, { skip = [] } = {}) {
      await settle();
      const after = await captureLayout();
      for (const [target, bounds] of Object.entries(before)) {
        if (skip.includes(target)) continue;
        for (const measure of Object.keys(bounds)) {
          const delta = after[target][measure] - bounds[measure];
          if (Math.abs(delta) > tolerance) fail(target, action + ' ' + measure, delta);
        }
      }
      return after;
    }

    // Reset restores the initial value and every prop; the audit re-applies the props it changed (not the value).
    const overrides = new Map();
    const initialProps = { type: 'text', maxLength: 120, showCount: false, clearable: false, prefix: '', suffix: '', placeholder: '', autoComplete: '', hint: HINT, warning: '', error: '', required: true, readOnly: false, disabled: false, labelHidden: false, hostRefuses: false };
    async function setProp(name, value) {
      if (value === initialProps[name]) overrides.delete(name);
      else overrides.set(name, value);
      await applyProp(name, value);
      await settle();
    }
    async function applyProp(name, value) {
      const prop = page.getByRole('button', { name: new RegExp('^' + name + '=') });
      for (let attempt = 0; attempt < 6; attempt++) {
        const text = (await prop.textContent()).slice(name.length + 1).trim();
        if (text === JSON.stringify(value)) return;
        await prop.click();
      }
      throw new Error('Unable to set ' + name + ' to ' + value);
    }
    // The gallery host answers asynchronously (React state, then a postMessage round trip to Angular), so a late echo can overwrite
    // a newer keystroke typed less than ~300ms earlier. Real hosts answer in the same task; pace the keys instead.
    const typeSlow = async text => {
      for (const char of text) {
        await page.keyboard.type(char);
        await page.waitForTimeout(320);
      }
    };
    const counter = async name => Number((await page.getByText(new RegExp('^' + name + '=\\d+$')).first().textContent()).split('=')[1]);
    const resetState = async () => {
      await page.getByRole('button', { name: 'Reset', exact: true }).click();
      await settle();
      for (const [name, value] of overrides) await applyProp(name, value);
      await expect(inputs[0]).toHaveValue(INITIAL);
      await expect(inputs[1]).toHaveValue(INITIAL);
      await expect(inputs[2]).toHaveValue(INITIAL);
    };
    const setMode = locked => setProp('readOnly', locked);
    const accessibleDescription = input => input.evaluate(el => {
      // Computed description: the text of every element named by aria-describedby, in order, from the control's own tree.
      const root = el.getRootNode();
      return (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean).map(id => root.getElementById(id)?.textContent?.trim()).join(' ').replace(/\s+/g, ' ');
    });
    const visibleText = (stage, text) => stage.getByText(text).evaluateAll(nodes => nodes.some(node => {
      const rect = node.getBoundingClientRect();
      return rect.width > 1 && rect.height > 1 && getComputedStyle(node).visibility !== 'hidden';
    }));
    const clearButton = stage => stage.getByRole('button', { name: 'Clear', exact: true });

    // ---- Defaults: names, descriptions, size, fill-the-host width ---------------------------------------------------
    const baseline = await Promise.all(inputs.map(readAppearance));
    results.default = baseline;
    const stageBounds = await Promise.all(stages.map(readBounds));
    for (const [index, value] of baseline.entries()) {
      const name = frameworks[index];
      ok(value.height >= 44, name, 'control height >= 44', value.height);
      ok(value.font.startsWith('"Inter Variable"'), name, 'Inter Variable', value.font);
      ok(value.type === 'text' && !value.readOnly && !value.disabled, name, 'default type/lock state', value);
      ok(value.maxLength === 120, name, 'maxLength attribute 120', value.maxLength);
      const inset = stageBounds[index].width - value.width;
      ok(inset >= 0 && inset <= 48, name, 'control fills host width (stage minus padding)', { stage: stageBounds[index].width, control: value.width });
      await expect(inputs[index], name + ' accessible name').toHaveAccessibleName(/^Chief complaint(, required)?$/);
      await expect(inputs[index]).toHaveValue(INITIAL);
      ok((await accessibleDescription(inputs[index])).includes(HINT), name, 'description carries the hint', await accessibleDescription(inputs[index]));
      ok(await inputs[index].evaluate(el => el.required || el.getAttribute('aria-required') === 'true' || /required/i.test(el.getAttribute('aria-label') ?? '') || /required/i.test(document.getElementById((el.getAttribute('aria-labelledby') ?? '').split(' ')[0])?.getAttribute('aria-label') ?? '')), name, 'required exposed', null);
      ok(await inputs[index].evaluate(el => el.getAttribute('aria-invalid') === null), name, 'no aria-invalid without error', null);
    }
    if (Math.max(...baseline.map(value => value.width)) - Math.min(...baseline.map(value => value.width)) > tolerance) fail('Text Input', 'control width parity', baseline.map(value => value.width));
    for (const key of ['fontSize', 'weight', 'radius']) ok(new Set(baseline.map(value => value[key])).size === 1, 'Text Input', 'default ' + key + ' parity', baseline.map(value => value[key]));

    // ---- Typing: valueChange payload, shared accepted value, stable geometry -----------------------------------------
    results.typing = [];
    for (const [index, input] of inputs.entries()) {
      await resetState();
      const before = await captureLayout();
      await input.click();
      await page.keyboard.press('ControlOrMeta+ArrowRight');
      await typeSlow('!?');
      await settle();
      for (const [other, otherInput] of inputs.entries()) await expect(otherInput, frameworks[index] + ' typing reaches ' + frameworks[other]).toHaveValue(INITIAL + '!?');
      await compareLayout(frameworks[index] + ' typing', before);
      // Mid-text caret and refused-change restore against a synchronous host are covered by the Lit unit spec: this harness answers asynchronously.
      await input.press('ControlOrMeta+a');
      await input.press('Backspace');
      await settle();
      for (const otherInput of inputs) await expect(otherInput).toHaveValue('');
      results.typing.push({ framework: frameworks[index] });
    }

    // ---- Events: Enter submits once, focus stays, no stray cleared/blurred ------------------------------------------
    await resetState();
    await page.evaluate(() => {
      window.__lit = { submitted: 0, blurred: 0, focused: 0, cleared: 0, valueChange: [] };
      for (const name of ['submitted', 'blurred', 'focused', 'cleared']) document.addEventListener(name, event => { if (event.target?.tagName === 'EMR-TEXT-INPUT') window.__lit[name] += 1; });
      document.addEventListener('valueChange', event => { if (event.target?.tagName === 'EMR-TEXT-INPUT') window.__lit.valueChange.push(event.detail); });
    });
    results.submit = [];
    for (const [index, input] of inputs.entries()) {
      await input.focus();
      const submittedBefore = await counter('submittedCount');
      const litBefore = await page.evaluate(() => ({ ...window.__lit }));
      await input.press('Enter');
      await settle();
      const delta = (await counter('submittedCount')) - submittedBefore;
      ok(delta === 1, frameworks[index], 'Enter emits one submit', delta);
      if (index === 1) ok((await page.evaluate(() => window.__lit.submitted)) - litBefore.submitted === 1, 'Lit', 'submitted DOM event count', null);
      const focused = await input.evaluate(el => el === (el.getRootNode().activeElement));
      results.submit.push({ framework: frameworks[index], delta, stillFocused: focused });
      ok(focused, frameworks[index], 'focus stays in the field after Enter', focused);
      await input.press('Escape');
      await expect(input).toHaveValue(INITIAL);
    }

    // ---- Message props: hint, warning, error, labelHidden ----------------------------------------------------------
    results.messages = [];
    await resetState();
    await setProp('error', ERROR);
    await setProp('warning', WARNING);
    for (const [index, input] of inputs.entries()) {
      const name = frameworks[index];
      ok(await input.evaluate(el => el.getAttribute('aria-invalid') === 'true'), name, 'aria-invalid with error', null);
      const description = await accessibleDescription(input);
      ok([HINT, WARNING, ERROR].every(text => description.includes(text)), name, 'description names hint, warning and error', description);
      ok(description.indexOf(HINT) < description.indexOf(WARNING) && description.indexOf(WARNING) < description.indexOf(ERROR), name, 'description order hint, warning, error', description);
      await expect(input, name + ' error does not change the name').toHaveAccessibleName(/^Chief complaint(, required)?$/);
      ok(await visibleText(stages[index], ERROR) && await visibleText(stages[index], WARNING) && await visibleText(stages[index], HINT), name, 'all three lines visible', null);
      results.messages.push({ framework: name, description, invalidColor: (await readAppearance(input)).border });
    }
    const invalidBorders = results.messages.map(value => value.invalidColor);
    ok(new Set(invalidBorders).size === 1, 'Text Input', 'invalid border parity', invalidBorders);
    ok(invalidBorders[0] !== baseline[0].border, 'Text Input', 'invalid border differs from default', invalidBorders[0]);
    if (evidenceDir) for (const [index, stage] of stages.entries()) await stage.screenshot({ path: join(evidenceDir, [width, theme, frameworks[index], 'error'].join('-') + '.png'), animations: 'disabled' });
    // Showing and clearing messages only grows the field below the control: the control keeps its size and its offset inside its own preview.
    const controlInStage = async index => {
      const [control, stage] = await Promise.all([readBounds(inputs[index]), readBounds(stages[index])]);
      return { dx: control.x - stage.x, dy: control.y - stage.y, width: control.width, height: control.height };
    };
    const withMessages = await Promise.all(inputs.map((_, index) => controlInStage(index)));
    await setProp('error', '');
    await setProp('warning', '');
    await settle();
    const withoutMessages = await Promise.all(inputs.map((_, index) => controlInStage(index)));
    for (const [index] of inputs.entries()) for (const measure of Object.keys(withMessages[index])) ok(Math.abs(withMessages[index][measure] - withoutMessages[index][measure]) <= tolerance, frameworks[index] + ' control', 'error show/clear ' + measure, withMessages[index][measure] - withoutMessages[index][measure]);
    for (const input of inputs) ok(await input.evaluate(el => el.getAttribute('aria-invalid') === null), 'Text Input', 'aria-invalid cleared with the error', null);

    await setProp('hint', '');
    for (const [index, input] of inputs.entries()) ok((await accessibleDescription(input)) === '', frameworks[index], 'no description without any message', await accessibleDescription(input));
    await setProp('hint', HINT);

    // labelHidden is chromeless (the frame owns label, hint, warning, error): the control keeps its name, aria-invalid, border and counter.
    await setProp('showCount', true);
    await setProp('labelHidden', true);
    await setProp('error', ERROR);
    results.labelHidden = [];
    for (const [index, input] of inputs.entries()) {
      const name = frameworks[index];
      await expect(input, name + ' hidden label keeps the name').toHaveAccessibleName(/^Chief complaint(, required)?$/);
      const labelVisible = await stages[index].locator('label, [id$="-label"]').evaluateAll(nodes => nodes.some(node => {
        const rect = node.getBoundingClientRect();
        return rect.width > 2 && rect.height > 2 && getComputedStyle(node).visibility !== 'hidden' && getComputedStyle(node).position !== 'absolute';
      }));
      ok(!labelVisible, name, 'label hidden visually', labelVisible);
      ok(await visibleText(stages[index], INITIAL.length + ' / 120'), name, 'count visible with hidden label', null);
      ok(!(await visibleText(stages[index], HINT)) && !(await visibleText(stages[index], ERROR)), name, 'hint and error text not rendered when chromeless', null);
      ok(await input.evaluate(el => el.getAttribute('aria-invalid') === 'true' && !el.hasAttribute('aria-describedby')), name, 'aria-invalid kept, no dangling description', null);
      results.labelHidden.push({ framework: name, height: (await readBounds(stages[index])).height, border: (await readAppearance(input)).border });
    }
    ok(new Set(results.labelHidden.map(value => value.border)).size === 1, 'Text Input', 'hidden-label invalid border parity', results.labelHidden.map(value => value.border));
    await setProp('labelHidden', false);
    await setProp('error', '');
    await setProp('showCount', false);

    const forceInputText = (input, text) => input.evaluate((el, next) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, next);
      el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    }, text);
    // ---- Counter, maxLength --------------------------------------------------------------------------------------
    results.maxLength = [];
    await setProp('showCount', true);
    await setProp('maxLength', 20);
    await resetState();
    for (const [index, input] of inputs.entries()) {
      const name = frameworks[index];
      await expect.poll(async () => (await readAppearance(input)).maxLength, { message: name + ' maxlength attribute 20' }).toBe(20);
      await input.press('ControlOrMeta+a');
      await input.press('Backspace');
      await page.waitForTimeout(400);
      await page.keyboard.insertText('x'.repeat(30));
      await settle();
      const value = await input.inputValue();
      ok(value.length === 20, name, 'typing stops at maxLength', value.length);
      ok(await visibleText(stages[index], '20 / 20'), name, 'counter reads 20 / 20', null);
      // A hostile programmatic edit (no native maxlength) is clipped by the shared edit logic before the host sees it.
      await forceInputText(input, 'y'.repeat(40));
      await page.waitForTimeout(400);
      const hostile = await input.inputValue();
      ok(hostile.length <= 20, name, 'hostile 40-character edit is clipped to maxLength 20', hostile.length);
      results.maxLength.push({ framework: name, length: value.length, hostile: hostile.length });
      await resetState();
    }
    await setProp('maxLength', 0);
    for (const [index, input] of inputs.entries()) {
      ok((await readAppearance(input)).maxLength === -1, frameworks[index], 'no maxlength attribute at 0', null);
      ok(!(await visibleText(stages[index], new RegExp('^' + INITIAL.length + ' / ').source)) && (await stages[index].getByText(/ \/ \d+$/).count()) === 0, frameworks[index], 'counter hidden without maxLength', null);
    }
    await setProp('maxLength', 120);
    await setProp('showCount', false);
    for (const [index, stage] of stages.entries()) ok((await stage.getByText(/ \/ \d+$/).count()) === 0, frameworks[index], 'counter hidden when showCount is false', null);

    // ---- type / placeholder / autocomplete / required ---------------------------------------------------------------
    results.attributes = [];
    for (const type of ['email', 'tel', 'url']) {
      await setProp('type', type);
      for (const [index, input] of inputs.entries()) ok((await readAppearance(input)).type === type, frameworks[index], 'type ' + type, (await readAppearance(input)).type);
    }
    await setProp('type', 'text');
    await setProp('placeholder', 'Describe the presenting symptom');
    for (const [index, input] of inputs.entries()) ok((await readAppearance(input)).placeholder === 'Describe the presenting symptom', frameworks[index], 'placeholder', null);
    await setProp('placeholder', '');
    for (const value of ['off', 'email']) {
      await setProp('autoComplete', value);
      for (const [index, input] of inputs.entries()) ok((await readAppearance(input)).autocomplete === value, frameworks[index], 'autocomplete ' + value, (await readAppearance(input)).autocomplete);
    }
    await setProp('autoComplete', '');
    await setProp('required', false);
    for (const [index, input] of inputs.entries()) {
      ok(await input.evaluate(el => !el.required && el.getAttribute('aria-required') !== 'true'), frameworks[index], 'not required', null);
      await expect(input).toHaveAccessibleName(/^Chief complaint$/);
      ok((await stages[index].getByText('*').count()) === 0, frameworks[index], 'no required marker', null);
    }
    await setProp('required', true);
    for (const [index, stage] of stages.entries()) ok((await stage.getByText('*').count()) > 0, frameworks[index], 'required marker shown', null);

    // ---- Prefix, suffix, Clear -------------------------------------------------------------------------------------
    await resetState();
    await setProp('prefix', 'OD');
    await setProp('suffix', 'chars');
    await setProp('clearable', true);
    results.affix = [];
    for (const [index, stage] of stages.entries()) {
      ok(await visibleText(stage, 'OD') && await visibleText(stage, 'chars'), frameworks[index], 'prefix and suffix visible', null);
      const row = await readAppearance(inputs[index]);
      ok(row.height >= 44 && row.height <= 44.5, frameworks[index], 'affixed control height is 44px', row.height);
      const clear = clearButton(stage);
      await expect(clear).toBeVisible();
      const box = await clear.boundingBox();
      ok(box.width >= 44 - 0.5 && box.height >= 44 - 3, frameworks[index], 'Clear target size', box);
      results.affix.push({ framework: frameworks[index], row: row.width, clear: [box.width, box.height] });
    }
    for (const [index, input] of inputs.entries()) {
      await resetState();
      const before = await captureLayout();
      const clearedBefore = await counter('clearedCount');
      await clearButton(stages[index]).click();
      await settle();
      for (const otherInput of inputs) await expect(otherInput, frameworks[index] + ' Clear empties the value').toHaveValue('');
      ok((await counter('clearedCount')) - clearedBefore === 1, frameworks[index], 'Clear emits one cleared', null);
      ok(await input.evaluate(el => el === el.getRootNode().activeElement), frameworks[index], 'focus returns to the field after Clear', null);
      await expect(clearButton(stages[index])).toHaveCount(0);
      // The Clear button unmounts, but the bordered control keeps its size and position.
      await compareLayout(frameworks[index] + ' Clear', before);
      await typeSlow('ok');
      await settle();
      await expect(clearButton(stages[index])).toHaveCount(1);
    }
    // Keyboard: Tab from the field reaches Clear, Enter and Space both activate it, in every renderer.
    for (const [index, input] of inputs.entries()) {
      for (const key of ['Enter', 'Space']) {
        await resetState();
        await input.focus();
        await input.press('Tab');
        await expect(clearButton(stages[index]), frameworks[index] + ' Tab reaches Clear').toBeFocused();
        await clearButton(stages[index]).press(key);
        await expect(input, frameworks[index] + ' ' + key + ' on Clear').toHaveValue('');
        ok(await input.evaluate(el => el === el.getRootNode().activeElement), frameworks[index], 'focus returns to the field after keyboard Clear (' + key + ')', null);
      }
    }
    await setProp('prefix', '');
    await setProp('suffix', '');
    await resetState();
    await setProp('clearable', false);
    for (const [index, stage] of stages.entries()) await expect(clearButton(stage), frameworks[index] + ' no Clear when not clearable').toHaveCount(0);

    // ---- Host-refused change restores the accepted value (controlled), delayed host included ---------------------------
    results.refused = [];
    await setProp('hostRefuses', true);
    await resetState();
    for (const [index, input] of inputs.entries()) {
      await input.click();
      await page.keyboard.press('ControlOrMeta+ArrowRight');
      await typeSlow('Q');
      await settle();
      await page.waitForTimeout(80);
      const shown = await input.inputValue();
      ok(shown === INITIAL, frameworks[index], 'refused change restores the accepted value', shown);
      results.refused.push({ framework: frameworks[index], shown });
    }
    await setProp('clearable', true);
    for (const [index, input] of inputs.entries()) {
      await clearButton(stages[index]).click();
      await settle();
      await page.waitForTimeout(80);
      ok((await input.inputValue()) === INITIAL, frameworks[index], 'refused Clear keeps the accepted value', await input.inputValue());
    }
    await setProp('clearable', false);
    await setProp('hostRefuses', false);

    // ---- Locked: readOnly stays focusable, disabled does not; neither mutates, at the control and at the handler -----
    const forceInput = (input, text) => input.evaluate((el, next) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, next);
      el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    }, text);
    results.locked = [];
    await resetState();
    await setProp('clearable', true);
    await setMode(true);
    for (const [index, input] of inputs.entries()) {
      const name = frameworks[index];
      const state = await readAppearance(input);
      ok(state.readOnly && !state.disabled, name, 'readOnly is readonly and not disabled', state);
      await input.focus();
      ok(await input.evaluate(el => el === el.getRootNode().activeElement), name, 'readOnly stays focusable', null);
      await typeSlow('zzz');
      await forceInput(input, 'hostile edit');
      await settle();
      ok((await input.inputValue()) === INITIAL, name, 'readOnly handler restores the accepted value', await input.inputValue());
      for (const otherInput of inputs) ok((await otherInput.inputValue()) === INITIAL, name, 'readOnly emitted no change', null);
      await expect(clearButton(stages[index]), name + ' no Clear while read-only').toHaveCount(0);
      const submitted = await counter('submittedCount');
      await input.press('Enter');
      await settle();
      results.locked.push({ framework: name, state: 'readOnly', submittedDelta: (await counter('submittedCount')) - submitted, fill: state.fill, borderStyle: state.borderStyle });
    }
    ok(new Set(results.locked.map(value => value.submittedDelta)).size === 1, 'Text Input', 'Enter on a read-only field is the same in every renderer', results.locked.map(value => value.submittedDelta));
    ok(new Set(results.locked.map(value => value.fill)).size === 1, 'Text Input', 'read-only fill parity', results.locked.map(value => value.fill));
    ok(new Set(results.locked.map(value => value.borderStyle)).size === 1 && results.locked[0].borderStyle === 'dashed', 'Text Input', 'read-only dashed border parity', results.locked.map(value => value.borderStyle));
    if (evidenceDir) for (const [index, stage] of stages.entries()) await stage.screenshot({ path: join(evidenceDir, [width, theme, frameworks[index], 'readonly'].join('-') + '.png'), animations: 'disabled' });
    await setMode(false);
    await setProp('disabled', true);
    const disabledFills = [];
    const disabledDim = [];
    for (const [index, input] of inputs.entries()) {
      const name = frameworks[index];
      const state = await readAppearance(input);
      ok(state.disabled, name, 'disabled attribute', state);
      disabledFills.push(state.fill);
      disabledDim.push(Number(state.opacity) * Number(state.rowOpacity));
    }
    for (const [index, input] of inputs.entries()) {
      // Programmatic edit on a disabled control: restored, nothing reaches the host.
      await forceInput(input, 'hostile edit');
      await settle();
      ok((await input.inputValue()) === INITIAL, frameworks[index], 'disabled handler restores the accepted value', await input.inputValue());
      await expect(input).toBeDisabled();
      await expect(clearButton(stages[index])).toHaveCount(0);
    }
    ok(new Set(disabledFills).size === 1, 'Text Input', 'disabled fill parity', disabledFills);
    ok(disabledDim.every(value => Math.abs(value - 0.7) < 0.01), 'Text Input', 'disabled control dimmed to 0.7 in every renderer', disabledDim);
    await setProp('disabled', false);
    await setProp('clearable', false);

    // ---- Interaction states: hover and keyboard focus ---------------------------------------------------------------
    await resetState();
    results.states = [];
    const idle = await Promise.all(inputs.map(readAppearance));
    for (const [index, input] of inputs.entries()) {
      await input.hover();
      await page.waitForTimeout(150);
      const hovered = await readAppearance(input);
      await page.mouse.move(0, 0);
      await page.keyboard.press('Tab');
      await input.focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      await settle();
      const focus = await readAppearance(input);
      ok(await input.evaluate(el => el.matches(':focus-visible')), frameworks[index], 'keyboard focus is :focus-visible', null);
      ok(focus.border !== idle[index].border || focus.shadow !== idle[index].shadow || focus.outline[0] !== 'none', frameworks[index], 'focus ring differs from rest', focus);
      results.states.push({ framework: frameworks[index], hoverBorder: hovered.border, focusBorder: focus.border, focusRing: focus.outline.join(' ') });
      await input.evaluate(el => el.blur());
    }
    for (const key of ['hoverBorder', 'focusBorder', 'focusRing']) ok(new Set(results.states.map(value => value[key])).size === 1, 'Text Input', key + ' parity', results.states.map(value => value[key]));

    // ---- Axe: zero violations in default, error and hidden-label states ----------------------------------------------
    await page.addScriptTag({ path: axePath });
    await angularFrame.addScriptTag({ path: axePath });
    const runAxe = async label => {
      const violations = [];
      // The Angular preview document is transparent over the gallery card: give axe the colour the card paints behind it.
      const cardBackground = await page.locator('iframe[title$="Angular preview"]').evaluate(el => {
        for (let node = el; node; node = node.parentElement) {
          const color = getComputedStyle(node).backgroundColor;
          if (color !== 'rgba(0, 0, 0, 0)' && color !== 'transparent') return color;
        }
        return '#fff';
      });
      await angularFrame.evaluate(color => { document.documentElement.style.backgroundColor = color; }, cardBackground);
      const hostRules = await page.evaluate(async selector => {
        const { violations: found } = await window.axe.run([...document.querySelectorAll(selector)].map(node => node.parentElement.parentElement), { rules: { region: { enabled: false } } });
        return found.map(rule => ({ id: rule.id, nodes: rule.nodes.map(node => node.target.join(' ')) }));
      }, previewSelector);
      const frameRules = await angularFrame.evaluate(async () => {
        const { violations: found } = await window.axe.run(document.body, { rules: { region: { enabled: false } } });
        return found.map(rule => ({ id: rule.id, nodes: rule.nodes.map(node => node.target.join(' ')) }));
      });
      violations.push(...hostRules.map(rule => ({ where: 'React/Lit', ...rule })), ...frameRules.map(rule => ({ where: 'Angular', ...rule })));
      ok(violations.length === 0, 'Text Input', 'axe ' + label, violations);
      return violations;
    };
    results.axe = { default: await runAxe('default') };
    await setProp('error', ERROR);
    await setProp('warning', WARNING);
    await setProp('showCount', true);
    await setProp('clearable', true);
    results.axe.error = await runAxe('error + warning + count + clear');
    await setProp('labelHidden', true);
    results.axe.hidden = await runAxe('hidden label');
    await setProp('labelHidden', false);
    await setProp('error', '');
    await setProp('warning', '');
    await setProp('showCount', false);
    await setProp('clearable', false);

    if (thorough && evidenceDir) {
      for (const [index, stage] of stages.entries()) await stage.screenshot({ path: join(evidenceDir, [width, theme, frameworks[index]].join('-') + '.png'), animations: 'disabled' });
    }
    console.log(JSON.stringify({ case: caseName, results }));
  } finally {
    await context.close();
  }
}

const only = process.env.EMR_AUDIT_CASES?.split(',');
const runCase = (width, theme, options) => (!only || only.includes(width + '-' + theme)) && auditAt(width, theme, options);
try {
  await runCase(1440, 'light', { thorough: true });
  await runCase(1440, 'dark', { thorough: false });
  await runCase(390, 'light', { thorough: false });
  await runCase(390, 'dark', { thorough: false });
  if (failures.length) {
    console.error(JSON.stringify({ tolerance, failures }, null, 2));
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
