// Fast parity probe: one command, any selector(s), seconds per component.
//
//   node tests/parity-probe.mjs emr-time-input emr-paired-input
//   node tests/parity-probe.mjs emr-time-input --keys ArrowUp,ArrowUp     # focus first textbox, press keys, compare values
//   node tests/parity-probe.mjs --layer 1                                 # sweep every building block, list only the ones that differ
//   flags: --width 1440  --dark  --shots <dir> (default test-results/parity-probe)
//
// Measures every control in the React, Lit and Angular preview cards (Lit shadow DOM included): control counts per
// kind, the number of visual rows the controls sit on, box size, font, padding, radius, border, and clipped text.
// Prints only differences. Exit code 1 when any selector differs. Needs :3300 (pnpm site / harness:next) and :4200
// (pnpm preview:angular). Lit edits show up only after `pnpm lit:public`.
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { proxyAngularPreview } from './angular-preview-proxy.mjs';

const argv = process.argv.slice(2);
const flag = name => { const i = argv.indexOf('--' + name); return i < 0 ? undefined : argv.splice(i, 2)[1]; };
const width = Number(flag('width') ?? 1440);
const keys = flag('keys')?.split(',');
const layer = flag('layer');
const shots = flag('shots') ?? 'test-results/parity-probe';
const dark = argv.includes('--dark') && argv.splice(argv.indexOf('--dark'), 1);
let selectors = argv;
if (layer) {
  const manifest = JSON.parse(readFileSync('registry/index.json', 'utf8'));
  selectors = manifest.items.filter(item => String(item.layer) === layer && item.selector).map(item => item.selector);
}
if (!selectors.length) { console.error('usage: node tests/parity-probe.mjs <selector...> | --layer <n> [--keys A,B] [--width n] [--dark]'); process.exit(2); }
mkdirSync(shots, { recursive: true });

const baseURL = process.env.EMR_GALLERY_URL ?? 'http://localhost:3300';
const TOL = { px: 2, font: 0.5 };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width, height: 1100 }, colorScheme: dark ? 'dark' : 'light', reducedMotion: 'reduce' });
await proxyAngularPreview(page);
page.setDefaultTimeout(15000);
await page.addInitScript(scheme => localStorage.setItem('emr-gallery-theme:v1', JSON.stringify({ scheme })), dark ? 'dark' : 'light');
await page.goto(baseURL);
await page.waitForFunction(() => !!customElements.get('emr-button'));
const frame = page.frameLocator('iframe[title$="Angular preview"]');

// Runs inside each card (page or Angular frame). Walks light + shadow DOM and measures visible controls.
function measure(root) {
  const KIND = el => {
    const role = el.getAttribute('role');
    if (el.matches('input[type=checkbox],input[type=radio]') || role === 'checkbox' || role === 'radio' || role === 'switch') return 'check';
    if (el.matches('input:not([type=hidden]),textarea,[contenteditable=true]') || role === 'textbox' || role === 'spinbutton' || role === 'combobox' && el.matches('input')) return 'text';
    if (el.matches('select') || role === 'combobox' || role === 'listbox') return 'select';
    if (role === 'slider') return 'slider';
    if (el.matches('button,a[href]') || role === 'button' || role === 'tab' || role === 'option' || role === 'treeitem' || role === 'menuitem') return 'button';
    return null;
  };
  const out = [];
  const walk = node => {
    for (const el of node.children ?? []) {
      const kind = KIND(el);
      const box = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      // Native checkbox/radio inputs are often visually hidden behind a drawn box: count them, but do not size them.
      const drawn = box.width > 1 && box.height > 1 && cs.visibility !== 'hidden' && cs.opacity !== '0';
      if (kind && (drawn || kind === 'check')) {
        const text = (el.textContent || '').trim().replace(/\s+/g, ' ');
        const name = (el.getAttribute('aria-label') || el.value || text).trim().slice(0, 28);
        // Clipped: the control or any descendant hides overflowing text (ellipsis or overflow: hidden).
        const clipped = [el, ...el.querySelectorAll('*')].some(node => {
          const style = getComputedStyle(node);
          return style.overflowX !== 'visible' && node.scrollWidth > node.clientWidth + 1 && (node.textContent || node.value || '').trim() !== '';
        });
        // Measure what is drawn: the font of the element holding the first visible text (React nests <Text> inside
        // <button>), and the border of the control or, failing that, a wrapper up to two levels out (RN-web Views,
        // input groups). Inputs draw their own text.
        let textEl = el;
        if (kind !== 'text') {
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: n => n.textContent.trim() ? 1 : 3 });
          textEl = walker.nextNode()?.parentElement ?? el;
        }
        const ts = getComputedStyle(textEl);
        let frame = el;
        for (let up = el, i = 0; i < 3 && up; i++, up = up.parentElement) {
          // A wrapper counts only when it hugs the control; a bordered panel around many controls does not.
          if (up !== el && up.getBoundingClientRect().height > box.height + 16) break;
          if (parseFloat(getComputedStyle(up).borderTopWidth) > 0) { frame = up; break; }
        }
        const fs = getComputedStyle(frame);
        out.push({
          kind, name, text: Boolean(text), drawn,
          x: box.x, y: box.y, w: box.width, h: frame.getBoundingClientRect().height,
          font: parseFloat(ts.fontSize), weight: ts.fontWeight,
          pad: [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].map(parseFloat).join('/'),
          radius: parseFloat(fs.borderTopLeftRadius), border: parseFloat(fs.borderTopWidth),
          clipped,
          value: 'value' in el ? el.value : undefined,
        });
      }
      if (el.shadowRoot) walk(el.shadowRoot);
      walk(el);
    }
  };
  walk(root);
  const texts = out.filter(c => c.kind === 'text');
  const rows = new Set(texts.map(c => Math.round(c.y / 8))).size;
  return { controls: out, rows };
}

async function stagesFor(selector) {
  await page.evaluate(id => { location.hash = id; }, selector);
  const q = `[data-emr-preview="${selector}"]`;
  const stages = [page.locator(q).nth(0), page.locator(q).nth(1), frame.locator(q)];
  await stages[2].waitFor({ state: 'attached' });
  await page.locator('iframe[title$="Angular preview"]').evaluate(el => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  return stages;
}

const NAMES = ['React', 'Lit', 'Angular'];
function diff(results) {
  const issues = [];
  const byKind = results.map(r => Object.groupBy(r.controls, c => c.kind));
  const kinds = new Set(results.flatMap(r => r.controls.map(c => c.kind)));
  for (const kind of kinds) {
    const counts = byKind.map(k => k[kind]?.length ?? 0);
    if (new Set(counts).size > 1) issues.push(`${kind} count ${counts.join(' / ')}`);
    const n = Math.min(...counts);
    for (let i = 0; i < n; i++) {
      const [a, b, c] = byKind.map(k => k[kind][i]);
      const label = `${kind}[${i}] "${a.name || b.name || c.name}"`;
      if (kind === 'check') continue;
      // Font only matters where text is drawn; icon-only buttons are named by aria-label.
      const textual = [a, b, c].every(x => x.text || kind === 'text');
      for (const [prop, tol] of [['h', TOL.px], ...(textual ? [['font', TOL.font]] : []), ['radius', TOL.px], ['border', 0.5]]) {
        const vals = [a, b, c].map(x => x[prop]);
        if (Math.max(...vals) - Math.min(...vals) > tol) issues.push(`${label} ${prop} ${vals.map(v => +v.toFixed(1)).join(' / ')}`);
      }
      const weights = [a, b, c].map(x => x.weight);
      if (textual && new Set(weights).size > 1) issues.push(`${label} weight ${weights.join(' / ')}`);
    }
  }
  results.forEach((r, i) => r.controls.filter(c => c.clipped).forEach(c => issues.push(`${NAMES[i]} clips text in ${c.kind} "${c.name}"`)));
  const rows = results.map(r => r.rows);
  if (new Set(rows).size > 1) issues.push(`text controls on ${rows.join(' / ')} rows`);
  return issues;
}

let failed = 0;
for (const selector of selectors) {
  let stages;
  try { stages = await stagesFor(selector); } catch (error) { console.log(`✗ ${selector}: preview not found (${error.message.split('\n')[0]})`); failed++; continue; }
  const results = await Promise.all(stages.map(s => s.evaluate(measure)));
  const issues = diff(results);
  const textbox = stage => stage.locator('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]), textarea').first();
  if (keys && await textbox(stages[0]).count()) {
    // The three cards share one gallery state, so reset before each renderer and compare what each one produced.
    const reset = page.getByRole('button', { name: 'Reset', exact: true });
    const values = [];
    let before;
    for (const stage of stages) {
      await reset.click();
      await page.waitForTimeout(150);
      const box = textbox(stage);
      before ??= await box.inputValue();
      await box.focus();
      for (const key of keys) { await box.press(key); await page.waitForTimeout(120); }
      await page.waitForTimeout(150);
      values.push(await box.inputValue());
      await box.blur();
    }
    await reset.click();
    console.log(`  keys ${keys.join(',')} from "${before}" → ${values.map((v, i) => `${NAMES[i]} "${v}"`).join('  ')}`);
    if (new Set(values).size > 1) issues.push(`keys ${keys.join(',')} give ${values.map(v => JSON.stringify(v)).join(' / ')}`);
    else if (values[0] === before && keys.some(k => /^Arrow(Up|Down)$/.test(k)) && await textbox(stages[0]).evaluate(el => /numeric|decimal/.test(el.inputMode) || el.type === 'number' || el.getAttribute('role') === 'spinbutton')) issues.push(`keys ${keys.join(',')} change nothing in any renderer`);
  }
  const shot = `${shots}/${selector}${dark ? '-dark' : ''}-${width}.png`;
  await page.locator('[data-emr-preview]').first().locator('xpath=ancestor::*[.//iframe][1]').screenshot({ path: shot }).catch(() => {});
  if (issues.length) { failed++; console.log(`✗ ${selector}  (${shot})`); for (const issue of issues) console.log('    ' + issue); }
  else console.log(`✓ ${selector}`);
}
await browser.close();
console.log(`\n${selectors.length - failed}/${selectors.length} at parity`);
process.exit(failed ? 1 : 0);
