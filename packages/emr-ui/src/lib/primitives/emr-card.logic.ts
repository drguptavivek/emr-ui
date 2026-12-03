/**
 * Mirror of emr-controller `isEmrCardNestedControlEvent` (emr-ui imports controller types only, so SSR bundles stay free of
 * runtime controller code). Keep the two in step; the controller spec is the source of truth.
 */
const NESTED_TAGS = new Set(['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'SUMMARY']);
const NESTED_ROLES = new Set([
  'button', 'link', 'checkbox', 'radio', 'switch', 'tab', 'menuitem', 'option', 'textbox', 'combobox', 'slider', 'spinbutton',
]);

export function isCardNestedControlEvent(path: readonly unknown[], card: unknown): boolean {
  for (const node of path) {
    if (node === card) return false;
    const el = node as { tagName?: string; getAttribute?: (name: string) => string | null } | null;
    if (!el || typeof el.getAttribute !== 'function') continue;
    const tag = (el.tagName ?? '').toUpperCase();
    if (NESTED_TAGS.has(tag)) return true;
    if (tag === 'A' && el.getAttribute('href') !== null) return true;
    const role = el.getAttribute('role');
    if (role && NESTED_ROLES.has(role)) return true;
    const editable = el.getAttribute('contenteditable');
    if (editable !== null && editable !== 'false') return true;
  }
  return false;
}
