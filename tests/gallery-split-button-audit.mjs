import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import axe from 'axe-core';
import { proxyAngularPreview } from './angular-preview-proxy.mjs';

const baseURL = process.env.EMR_GALLERY_URL ?? 'http://localhost:3300';
const browser = await chromium.launch();
const failures = [];

function check(condition, message) {
  if (!condition) failures.push(message);
}

async function geometry(views, iframe, usage) {
  return Promise.all([...views, iframe, usage].map(view => view.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return [rect.top + window.scrollY, rect.left, rect.width, rect.height];
  })));
}

async function placementGeometry(view, index, group, menu, viewportWidth) {
  if (index === 2) {
    return view.evaluate(el => {
      const groupEl = el.querySelector('[role="group"]');
      const menuEl = el.querySelector('[role="menu"]');
      const groupRect = groupEl.getBoundingClientRect();
      const menuRect = menuEl.getBoundingClientRect();
      return {
        group: { x: groupRect.left, right: groupRect.right },
        menu: { x: menuRect.left, width: menuRect.width },
        viewportWidth: window.innerWidth,
      };
    });
  }
  const [groupBox, menuBox] = await Promise.all([group.boundingBox(), menu.boundingBox()]);
  return {
    group: { x: groupBox.x, right: groupBox.x + groupBox.width },
    menu: { x: menuBox.x, width: menuBox.width },
    viewportWidth,
  };
}

function expectedMenuLeft(placement, align) {
  const requested = align === 'end' ? placement.group.right - placement.menu.width : placement.group.x;
  return Math.max(8, Math.min(requested, placement.viewportWidth - placement.menu.width - 8));
}

function assertStable(before, after, context) {
  for (const [index, box] of before.entries()) {
    assert.ok(box.every((value, coordinate) => Math.abs(value - after[index][coordinate]) <= 1),
      `${context}: preview ${index} shifted: ${JSON.stringify({ before: box, after: after[index] })}`);
  }
}

async function checkViewport(width, scheme) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: scheme });
  await proxyAngularPreview(page);
  await page.addInitScript(theme => localStorage.setItem('emr-gallery-theme:v1', JSON.stringify({ scheme: theme })), scheme);
  const iframe = page.locator('iframe[title$="Angular preview"]');
  const angularFrame = page.frameLocator('iframe[title$="Angular preview"]');
  const usage = page.locator('#emr-component-usage');

  try {
    await page.goto(baseURL);
    await page.waitForFunction(() => !!customElements.get('emr-split-button'));
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => { location.hash = 'emr-split-button'; });

    const selector = '[data-emr-preview="emr-split-button"]';
    const views = [page.locator(selector).nth(0), page.locator(selector).nth(1), angularFrame.locator(selector)];
    await expect(views[2]).toBeAttached();
    await iframe.evaluate(el => el.scrollIntoView({ block: 'center' }));
    await expect(iframe).toHaveAttribute('data-emr-measured-preview', 'emr-split-button');

    for (const [index, view] of views.entries()) {
      const trigger = view.getByRole('button', { name: 'Sign encounter options', exact: true });
      if (index === 2) await trigger.focus();
      else await trigger.scrollIntoViewIfNeeded();
      const documentHeight = await page.evaluate(() => document.documentElement.scrollHeight);
      const before = await geometry(views, iframe, usage);
      const triggerBefore = await trigger.boundingBox();
      await trigger.press('Enter');

      const menu = view.getByRole('menu');
      await expect(menu).toBeVisible();
      assert.equal(await page.evaluate(() => document.documentElement.scrollHeight), documentHeight, `Split Button document height changed at ${width}px renderer ${index}`);
      await expect(menu.getByRole('menuitem').first()).toBeFocused();
      const signAndLock = menu.getByRole('menuitem', { name: /Sign & lock encounter/ });
      await expect(signAndLock).toContainText('Prevent further edits');
      await expect(signAndLock).toContainText('⌘⇧S');
      const draftItem = menu.getByRole('menuitem', { name: /Save unsigned draft/ });
      await expect(draftItem).toBeVisible();
      const externalReview = menu.getByRole('menuitem', { name: /Send for external review/ });
      await expect(externalReview).toBeDisabled();
      if (index === 2) await expect(menu).toHaveCSS('position', 'fixed');
      await expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
      await expect(trigger).toHaveAttribute('aria-expanded', 'true');
      const afterOpen = await geometry(views, iframe, usage);
      try {
        assertStable(before, afterOpen, `${width}px ${scheme} open ${['React', 'Lit', 'Angular'][index]}`);
      } catch (error) {
        failures.push(error.message);
      }

      const triggerAfter = await trigger.boundingBox();
      assert.ok(Math.abs(triggerBefore.width - triggerAfter.width) <= 1, 'trigger width changed on open');
      const group = view.getByRole('group', { name: 'Sign encounter', exact: true });
      const [triggerBox, groupBox, menuBox] = await Promise.all([trigger.boundingBox(), group.boundingBox(), menu.boundingBox()]);
      check(menuBox.x >= -1 && menuBox.x + menuBox.width <= width + 1,
        `${width}px ${scheme} ${['React', 'Lit', 'Angular'][index]} menu extends horizontally outside viewport: ${JSON.stringify({ width, triggerBox, menuBox })}`);
      check(menuBox.y >= -1 && menuBox.y + menuBox.height <= 900 + 1,
        `${width}px ${scheme} ${['React', 'Lit', 'Angular'][index]} menu extends vertically outside viewport: ${JSON.stringify({ height: 900, triggerBox, menuBox })}`);
      const placement = await placementGeometry(view, index, group, menu, width);
      check(Math.abs(placement.menu.x - expectedMenuLeft(placement, 'end')) <= 2,
        `${width}px ${scheme} ${['React', 'Lit', 'Angular'][index]} end alignment/clamping differs: ${JSON.stringify({ triggerBox, groupBox, menuBox, placement })}`);
      const controls = await trigger.getAttribute('aria-controls');
      const menuId = await menu.getAttribute('id');
      check(Boolean(menuId) && controls === menuId, `${['React', 'Lit', 'Angular'][index]} aria-controls does not identify the open menu`);

      await page.keyboard.press('Escape');
      await expect(menu).toHaveCount(0);
      if (!(await trigger.evaluate(el => el === document.activeElement || el.getRootNode().activeElement === el))) {
        failures.push(`${['React', 'Lit', 'Angular'][index]} Escape did not restore focus to the toggle`);
      }
      try {
        assertStable(before, await geometry(views, iframe, usage), `${width}px ${scheme} close ${['React', 'Lit', 'Angular'][index]}`);
      } catch (error) {
        failures.push(error.message);
      }

      await trigger.focus();
      await trigger.press('Space');
      await expect(menu).toBeVisible();
      const firstSpaceItem = menu.getByRole('menuitem').first();
      await expect(firstSpaceItem).toBeFocused();
      await firstSpaceItem.press('Tab');
      await expect(menu).toHaveCount(0);
      check(!(await trigger.evaluate(el => el === document.activeElement || el.getRootNode().activeElement === el)),
        `${['React', 'Lit', 'Angular'][index]} Tab dismissal should preserve forward tab movement instead of returning focus to the toggle`);
    }

    const alignChip = page.getByRole('button', { name: /^align=/ });
    if (!(await alignChip.textContent()).includes('"start"')) await alignChip.click();
    await expect(alignChip).toContainText('"start"');
    for (const [index, view] of views.entries()) {
      const trigger = view.getByRole('button', { name: 'Sign encounter options', exact: true });
      if (index === 2) await trigger.focus();
      else await trigger.scrollIntoViewIfNeeded();
      const before = await geometry(views, iframe, usage);
      await trigger.click();
      const menu = view.getByRole('menu');
      await expect(menu).toBeVisible();
      if (index === 2) await expect(menu).toHaveCSS('position', 'fixed');
      await expect(trigger).toHaveAttribute('aria-expanded', 'true');
      try {
        assertStable(before, await geometry(views, iframe, usage), `${width}px ${scheme} align=start open ${['React', 'Lit', 'Angular'][index]}`);
      } catch (error) {
        failures.push(error.message);
      }
      const group = view.getByRole('group', { name: 'Sign encounter', exact: true });
      const placement = await placementGeometry(view, index, group, menu, width);
      const menuBox = await menu.boundingBox();
      check(menuBox.x >= -1 && menuBox.x + menuBox.width <= width + 1,
        `${width}px ${scheme} ${['React', 'Lit', 'Angular'][index]} align=start menu extends beyond viewport: ${JSON.stringify({ width, menuBox, placement })}`);
      check(Math.abs(placement.menu.x - expectedMenuLeft(placement, 'start')) <= 2,
        `${width}px ${scheme} ${['React', 'Lit', 'Angular'][index]} start alignment/clamping differs: ${JSON.stringify({ placement })}`);
      await page.keyboard.press('Escape');
      await expect(menu).toHaveCount(0);
      try {
        assertStable(before, await geometry(views, iframe, usage), `${width}px ${scheme} align=start close ${['React', 'Lit', 'Angular'][index]}`);
      } catch (error) {
        failures.push(error.message);
      }
    }

    if (width === 1440) {
      const setChip = async (property, value) => {
        const chip = page.getByRole('button', { name: new RegExp(`^${property}=`) });
        for (let attempt = 0; attempt < 12; attempt += 1) {
          if ((await chip.textContent()).includes(`"${value}"`) || (await chip.textContent()).includes(`=${value}`)) return chip;
          await chip.click();
        }
        throw new Error(`Could not set ${property}=${value}; last value was ${await chip.textContent()}`);
      };

      for (const variant of ['primary', 'secondary', 'outline', 'danger']) {
        await setChip('variant', variant);
        for (const size of ['sm', 'md', 'lg']) {
          await setChip('size', size);
          for (const [index, view] of views.entries()) {
            const trigger = view.getByRole('button', { name: 'Sign encounter options', exact: true });
            if (index === 2) await trigger.focus();
            else await trigger.scrollIntoViewIfNeeded();
            const before = await geometry(views, iframe, usage);
            const triggerBefore = await trigger.boundingBox();
            await trigger.click();
            const menu = view.getByRole('menu');
            await expect(menu).toBeVisible();
            assertStable(before, await geometry(views, iframe, usage), `${variant}/${size} open ${['React', 'Lit', 'Angular'][index]}`);
            const menuBox = await menu.boundingBox();
            check(menuBox.x >= -1 && menuBox.x + menuBox.width <= width + 1 && menuBox.y >= -1 && menuBox.y + menuBox.height <= 900 + 1,
              `${variant}/${size} ${['React', 'Lit', 'Angular'][index]} menu is outside viewport: ${JSON.stringify(menuBox)}`);
            await page.keyboard.press('Escape');
            await expect(menu).toHaveCount(0);
            const triggerAfter = await trigger.boundingBox();
            check(Math.abs(triggerBefore.width - triggerAfter.width) <= 1,
              `${variant}/${size} ${['React', 'Lit', 'Angular'][index]} trigger width changed on open`);
          }
        }
      }

      await setChip('variant', 'primary');
      await setChip('size', 'md');
      const loadingChip = await setChip('loading', 'true');
      const busyWidths = [];
      for (const [index, view] of views.entries()) {
        const primary = view.getByRole('button', { name: 'Sign encounter', exact: true });
        await expect(primary).toHaveAttribute('aria-busy', 'true');
        await expect(primary).toHaveAttribute('aria-label', 'Sign encounter');
        busyWidths[index] = (await primary.boundingBox()).width;
      }
      await loadingChip.click();
      for (const [index, view] of views.entries()) {
        const normal = view.getByRole('button', { name: 'Sign encounter', exact: true });
        await expect(normal).toBeVisible();
        const normalWidth = (await normal.boundingBox()).width;
        check(Math.abs(busyWidths[index] - normalWidth) <= 1,
          `${['React', 'Lit', 'Angular'][index]} loading changed primary segment width: ${busyWidths[index]} -> ${normalWidth}`);
      }
      await page.addScriptTag({ content: axe.source });
      const readOnlyChip = page.getByRole('button', { name: /^readOnly=/ });
      if (!(await readOnlyChip.textContent()).includes('true')) await readOnlyChip.click();
      await expect(readOnlyChip).toContainText('true');
      const angularFrameHandle = page.frames().find(frame => frame.url().includes('4200'));
      if (angularFrameHandle) await angularFrameHandle.addScriptTag({ content: axe.source });
      for (const [index, view] of views.entries()) {
        const primary = view.getByRole('button', { name: 'Sign encounter', exact: true });
        const trigger = view.getByRole('button', { name: 'Sign encounter options', exact: true });
        check(await primary.getAttribute('aria-disabled') === 'true',
          `${['React', 'Lit', 'Angular'][index]} readOnly primary action must remain focusable and expose aria-disabled`);
        check(await primary.getAttribute('aria-readonly') === null,
          `${['React', 'Lit', 'Angular'][index]} readOnly primary action must not use aria-readonly on a button`);
        check(await trigger.getAttribute('aria-disabled') === 'true',
          `${['React', 'Lit', 'Angular'][index]} readOnly options trigger must expose aria-disabled`);
        await primary.focus();
        check(await primary.evaluate(el => el === document.activeElement || el.getRootNode().activeElement === el),
          `${['React', 'Lit', 'Angular'][index]} readOnly primary must remain keyboard focusable`);
        const violations = await view.evaluate(async el => {
          const result = await window.axe.run(el, { runOnly: ['aria-prohibited-attr'] });
          return result.violations.map(violation => ({ id: violation.id, nodes: violation.nodes.map(node => node.html) }));
        });
        check(violations.length === 0,
          `${['React', 'Lit', 'Angular'][index]} readOnly axe aria-prohibited-attr violations: ${JSON.stringify(violations)}`);
      }

      const controlledLit = await page.evaluate(async () => {
        const element = document.createElement('emr-split-button');
        element.label = 'Controlled sign';
        element.items = [{ id: 'draft', label: 'Save draft' }];
        element.open = false;
        document.body.append(element);
        await element.updateComplete;
        const changes = [];
        element.addEventListener('openChange', event => changes.push(event.detail));
        element.shadowRoot.querySelector('[data-split-trigger="true"]').click();
        await element.updateComplete;
        const result = {
          open: element.open,
          expanded: element.shadowRoot.querySelector('[data-split-trigger="true"]').getAttribute('aria-expanded'),
          changes,
        };
        element.remove();
        return result;
      });
      check(controlledLit.open === false && controlledLit.expanded === 'false' && controlledLit.changes[0] === true,
        `Lit controlled open=false changed local state or failed to request open: ${JSON.stringify(controlledLit)}`);

      const controlledCloseLit = await page.evaluate(async () => {
        const element = document.createElement('emr-split-button');
        element.label = 'Controlled close sign';
        element.items = [{ id: 'draft', label: 'Save draft' }];
        element.open = true;
        document.body.append(element);
        await element.updateComplete;
        const requests = [];
        element.addEventListener('openChange', event => requests.push(event.detail));
        const item = element.shadowRoot.querySelector('[role="menuitem"]');
        const toggle = element.shadowRoot.querySelector('[data-split-trigger="true"]');
        item.focus();
        item.click();
        await element.updateComplete;
        const refused = {
          open: element.open,
          expanded: toggle.getAttribute('aria-expanded'),
          focusedItem: element.shadowRoot.activeElement === item,
          requests: [...requests],
        };
        element.open = false;
        await element.updateComplete;
        const accepted = {
          open: element.open,
          expanded: toggle.getAttribute('aria-expanded'),
          focusedToggle: element.shadowRoot.activeElement === toggle,
        };
        element.remove();
        return { refused, accepted };
      });
      check(controlledCloseLit.refused.open === true && controlledCloseLit.refused.expanded === 'true' &&
        controlledCloseLit.refused.focusedItem && controlledCloseLit.refused.requests[0] === false,
        `Lit controlled close refusal must preserve open state and focus while requesting close: ${JSON.stringify(controlledCloseLit.refused)}`);
      check(controlledCloseLit.accepted.open === false && controlledCloseLit.accepted.expanded === 'false' &&
        controlledCloseLit.accepted.focusedToggle,
        `Lit accepted controlled close should move focus to the toggle only after host update: ${JSON.stringify(controlledCloseLit.accepted)}`);

      const focusDismissLit = await page.evaluate(async () => {
        const delay = () => new Promise(resolve => setTimeout(resolve, 0));
        const outside = document.createElement('button');
        outside.textContent = 'External focus target';
        document.body.append(outside);

        const delayedOpen = document.createElement('emr-split-button');
        delayedOpen.label = 'Delayed keyboard open';
        delayedOpen.items = [
          { id: 'disabled', label: 'Unavailable first', disabled: true },
          { id: 'first', label: 'First enabled action' },
          { id: 'last', label: 'Last enabled action' },
        ];
        delayedOpen.open = false;
        document.body.append(delayedOpen);
        await delayedOpen.updateComplete;
        const delayedToggle = delayedOpen.shadowRoot.querySelector('[data-split-trigger="true"]');
        const delayedRequests = [];
        delayedOpen.addEventListener('openChange', event => delayedRequests.push(event.detail));
        delayedToggle.focus();
        delayedToggle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
        await delay();
        outside.focus();
        delayedOpen.open = true;
        await delayedOpen.updateComplete;
        const delayedItem = delayedOpen.shadowRoot.querySelector('[data-item-id="first"]');
        const delayed = {
          enabledItemMounted: Boolean(delayedItem),
          request: delayedRequests[0],
          opened: delayedToggle.getAttribute('aria-expanded') === 'true',
          externalFocusPreserved: document.activeElement === outside,
          firstItemDidNotStealFocus: delayedOpen.shadowRoot.activeElement !== delayedItem,
        };
        delayedOpen.open = false;
        await delayedOpen.updateComplete;
        delayedToggle.focus();
        delayedToggle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
        await delay();
        delayedOpen.open = true;
        await delayedOpen.updateComplete;
        delayed.focusMovedOnAcceptedOpen = delayedOpen.shadowRoot.activeElement?.getAttribute('data-item-id') === 'first';
        delayedOpen.remove();

        const pointerDismiss = document.createElement('emr-split-button');
        pointerDismiss.label = 'Pointer dismissal';
        pointerDismiss.items = [{ id: 'first', label: 'First action' }];
        pointerDismiss.open = true;
        document.body.append(pointerDismiss);
        await pointerDismiss.updateComplete;
        const pointerRequests = [];
        pointerDismiss.addEventListener('openChange', event => pointerRequests.push(event.detail));
        pointerDismiss.shadowRoot.querySelector('[role="menuitem"]').focus();
        outside.dispatchEvent(new Event('pointerdown', { bubbles: true, composed: true }));
        outside.focus();
        await delay();
        const pointer = { requests: [...pointerRequests], open: pointerDismiss.open };
        pointerDismiss.remove();

        const tabDismiss = document.createElement('emr-split-button');
        tabDismiss.label = 'Tab dismissal';
        tabDismiss.items = [{ id: 'first', label: 'First action' }];
        tabDismiss.open = true;
        document.body.append(tabDismiss);
        await tabDismiss.updateComplete;
        const tabRequests = [];
        tabDismiss.addEventListener('openChange', event => tabRequests.push(event.detail));
        tabDismiss.shadowRoot.querySelector('[role="menuitem"]').focus();
        tabDismiss.shadowRoot.querySelector('[role="menuitem"]').dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }),
        );
        outside.focus();
        await delay();
        const tab = { requests: [...tabRequests], open: tabDismiss.open };
        tabDismiss.remove();
        outside.remove();
        return { delayed, pointer, tab };
      });
      check(focusDismissLit.delayed.request === true && focusDismissLit.delayed.opened &&
        focusDismissLit.delayed.enabledItemMounted && focusDismissLit.delayed.externalFocusPreserved &&
        focusDismissLit.delayed.firstItemDidNotStealFocus && focusDismissLit.delayed.focusMovedOnAcceptedOpen,
        `Lit delayed keyboard acceptance must focus options only while the originating toggle remains focused: ${JSON.stringify(focusDismissLit.delayed)}`);
      check(focusDismissLit.pointer.requests.length === 1 && focusDismissLit.pointer.requests[0] === false,
        `Lit outside pointer plus focusout must issue one close request: ${JSON.stringify(focusDismissLit.pointer)}`);
      check(focusDismissLit.tab.requests.length === 1 && focusDismissLit.tab.requests[0] === false,
        `Lit Tab plus focusout must issue one close request: ${JSON.stringify(focusDismissLit.tab)}`);

      const defaultOpenLit = await page.evaluate(async () => {
        const element = document.createElement('emr-split-button');
        element.label = 'Default open sign';
        element.items = [{ id: 'draft', label: 'Save draft' }];
        element.defaultOpen = true;
        document.body.append(element);
        await element.updateComplete;
        const result = {
          open: element.open,
          expanded: element.shadowRoot.querySelector('[data-split-trigger="true"]').getAttribute('aria-expanded'),
          menuVisible: Boolean(element.shadowRoot.querySelector('[role="menu"]')),
        };
        element.remove();
        return result;
      });
      check(defaultOpenLit.open === undefined && defaultOpenLit.expanded === 'true' && defaultOpenLit.menuVisible,
        `Lit defaultOpen should initialize local state without changing controlled open: ${JSON.stringify(defaultOpenLit)}`);
    }

    console.log(`Split Button open/close geometry passed at ${width}px in ${scheme}.`);
  } finally {
    await page.close();
  }
}

try {
  for (const width of [320, 390, 768, 820, 1180, 1440, 1920, 2560]) {
    await checkViewport(width, width <= 820 ? 'dark' : 'light');
  }
  assert.deepEqual(failures, [], `Split Button parity failures:\n${failures.join('\n')}`);
} finally {
  await browser.close();
}
