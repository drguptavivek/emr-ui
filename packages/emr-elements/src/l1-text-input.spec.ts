// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerL1Elements, type EmrTextInputElement } from './l1-primitives.js';

registerL1Elements();

describe('emr-text-input', () => {
  let el: EmrTextInputElement;
  const changes: Array<string | null> = [];
  const events: string[] = [];
  const root = () => el.shadowRoot!;
  const field = () => root().querySelector('.emr-field')!.textContent!;
  const input = () => root().querySelector<HTMLInputElement>('input')!;
  const type = (text: string) => { input().value = text; input().dispatchEvent(new Event('input')); };
  const frame = () => vi.advanceTimersByTimeAsync(40);

  beforeEach(async () => {
    vi.useFakeTimers();
    changes.length = 0;
    events.length = 0;
    el = document.createElement('emr-text-input') as EmrTextInputElement;
    el.label = 'Chief complaint';
    el.value = 'Blurred vision';
    document.body.append(el);
    el.addEventListener('valueChange', event => changes.push((event as CustomEvent).detail));
    for (const name of ['cleared', 'submitted', 'focused', 'blurred']) el.addEventListener(name, () => events.push(name));
    await el.updateComplete;
  });
  afterEach(() => {
    el.remove();
    vi.useRealTimers();
  });

  it('restores the accepted value when the host refuses a change (controlled)', async () => {
    type('Something else');
    expect(changes).toEqual(['Something else']);
    await frame();
    expect(input().value).toBe('Blurred vision');
  });

  it('keeps the draft and the caret when the host accepts synchronously', async () => {
    el.addEventListener('valueChange', event => { el.value = (event as CustomEvent<string | null>).detail ?? ''; });
    input().focus();
    input().value = 'Blurred vision OD';
    input().setSelectionRange(4, 4);
    input().dispatchEvent(new Event('input'));
    await el.updateComplete;
    await frame();
    expect(input().value).toBe('Blurred vision OD');
    expect(input().selectionStart).toBe(4);
  });

  it('never emits when readOnly or disabled and restores the accepted value at the handler', async () => {
    for (const lock of ['readOnly', 'disabled'] as const) {
      el[lock] = true;
      await el.updateComplete;
      type('hostile');
      expect(input().value).toBe('Blurred vision');
      el[lock] = false;
      await el.updateComplete;
    }
    expect(changes).toEqual([]);
  });

  it('keeps readOnly focusable and makes disabled a real disabled control', async () => {
    el.readOnly = true;
    await el.updateComplete;
    expect(input().readOnly).toBe(true);
    expect(input().disabled).toBe(false);
    el.readOnly = false;
    el.disabled = true;
    await el.updateComplete;
    expect(input().disabled).toBe(true);
  });

  it('clips to maxLength and shows an n / max counter only when asked', async () => {
    el.maxLength = 6;
    el.showCount = true;
    await el.updateComplete;
    type('0123456789');
    expect(changes).toEqual(['012345']);
    expect(input().getAttribute('maxlength')).toBe('6');
    expect(field()).toContain('14 / 6');
    el.showCount = false;
    await el.updateComplete;
    expect(field()).not.toContain(' / ');
  });

  it('Clear asks for null, emits cleared once, returns focus to the field and is hidden when locked', async () => {
    el.clearable = true;
    await el.updateComplete;
    const clear = () => root().querySelector<HTMLButtonElement>('button[aria-label="Clear"]');
    clear()!.click();
    expect(changes).toEqual([null]);
    expect(events.filter(name => name === 'cleared')).toEqual(['cleared']);
    expect(root().activeElement).toBe(input());
    el.readOnly = true;
    await el.updateComplete;
    expect(clear()).toBeNull();
  });

  it('submits on Enter and reports focus and blur', async () => {
    input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    input().dispatchEvent(new Event('focus'));
    input().dispatchEvent(new Event('blur'));
    expect(events).toEqual(['submitted', 'focused', 'blurred']);
  });

  it('stacks hint, warning and error, each described by id', async () => {
    el.hint = 'Free text';
    el.warning = 'Check laterality';
    el.error = 'Required';
    await el.updateComplete;
    expect(root().querySelector('label')?.textContent).toContain('Chief complaint');
    expect(input().getAttribute('aria-invalid')).toBe('true');
    const described = input().getAttribute('aria-describedby')!.split(' ').map(id => root().getElementById(id)?.textContent);
    expect(described).toEqual(['Free text', 'Check laterality', 'Required']);
    el.error = '';
    await el.updateComplete;
    expect(input().getAttribute('aria-invalid')).toBeNull();
  });

  it('is chromeless with a hidden label: the control keeps its name, aria-invalid and the counter, not the label or message text', async () => {
    el.hint = 'Free text';
    el.error = 'Required';
    el.showCount = true;
    el.maxLength = 30;
    el.labelHidden = true;
    await el.updateComplete;
    expect(root().querySelector('label')).toBeNull();
    expect(field()).toContain('14 / 30');
    expect(field()).not.toContain('Free text');
    expect(field()).not.toContain('Required');
    expect(input().getAttribute('aria-label')).toBe('Chief complaint');
    expect(input().getAttribute('aria-invalid')).toBe('true');
    expect(input().hasAttribute('aria-describedby')).toBe(false);
  });

  it('passes type, autocomplete and placeholder to the native input', async () => {
    el.type = 'email';
    el.autocomplete = 'off';
    el.placeholder = 'name@example.org';
    await el.updateComplete;
    expect(input().type).toBe('email');
    expect(input().getAttribute('autocomplete')).toBe('off');
    expect(input().placeholder).toBe('name@example.org');
  });
});
