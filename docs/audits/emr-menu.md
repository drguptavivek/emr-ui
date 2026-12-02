# Menu audit

**2026-11-21 · L1 · React Web, Lit, Angular, and Expo Android**

**Sign-off status:** Independent review passed the supported Menu surface. The component still has open peer-capability work in Beads.

## Verification

| Rule | Evidence |
| --- | --- |
| Opening must leave surrounding layout stable | Chromium at 320, 390, 768, 820, 1180, 1440, 1920 and 2560 CSS px. The trigger, preview cards, Usage section and document height stayed stable. The panel uses viewport coordinates and scrolls inside its available space. |
| Position follows the trigger | Browser checks covered logical start/end placement and viewport clamping. The pure placement tests cover RTL, an upper flip and a capped panel. Android opened a menu above a bottom-edge trigger. |
| Match the EMR visual treatment | Light and dark Chromium measurements matched across renderers for the outer trigger border, typography, fill, hover fill, panel surface and shadow, and item radii and heights. The fixture includes description, icon, shortcut, divider, danger and disabled states. |
| Keep controlled state host-owned | React, Lit and Angular exercised refusal and delayed acceptance. Keyboard requests transfer focus when the host opens and the trigger still has focus. Escape returns focus after the host accepts close. Outside dismissal issues one close request. |
| Keep the action and usage contract consistent | The public name is `EmrMenu` in each package, and the Angular/Lit tag is `<emr-menu>`. Canonical labels and variants take precedence over deprecated trigger aliases. React calls the canonical item callback or its legacy fallback once. The gallery usage shows the rich item data and the event bindings. |
| Preserve Android native layout and interaction | Expo Go checks on the isolated Android emulator covered touch, Back, outside dismissal, hardware Tab and Enter, focus and blur callbacks, action payloads and read-only/disabled gates. Sibling bounds and layout-callback counts stayed unchanged. |

## Reproduce

- `node tests/gallery-menu-audit.mjs`
- `node tests/gallery-command-menu-angular-controlled.mjs`
- `pnpm exec vitest run packages/emr-elements/src/l1-menu-controlled.spec.ts packages/emr-react/src/l1-wave2-navigation.spec.ts`
- `pnpm check`

## Open work

- Grouped and nested menus, checkable and radio items, and additional trigger modes are peer feature gaps tracked in Bead `emr-3f0.3.3`. The current model is a flat command list. [shadcn Dropdown Menu](https://ui.shadcn.com/docs/components/radix/dropdown-menu), [Ant Design Dropdown](https://ant.design/components/dropdown/)
- The Android hardware path reaches the first enabled option with Tab after opening. Initial TalkBack narration was not verified. The user excluded iOS from this audit.
- The browser evidence is from Chromium. Dedicated Safari/Firefox, a complete per-event count matrix and HTML consumer-container edge cases remain open verification coverage.
