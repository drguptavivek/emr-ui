# Menu audit

**2026-11-21, structured menus 2026-12-03 · L1 · React Web, Lit, Angular, and Expo Android**

**Sign-off status:** Independent review passed the supported Menu surface. Independent review then passed the structured menu contract from Bead `emr-3f0.3.3`.

## Verification

| Rule | Evidence |
| --- | --- |
| Opening must leave surrounding layout stable | Chromium at 320, 390, 768, 820, 1180, 1440, 1920 and 2560 CSS px. The trigger, preview cards, Usage section and document height stayed stable. The panel uses viewport coordinates and scrolls inside its available space. |
| Position follows the trigger | Browser checks covered logical start/end placement and viewport clamping. The pure placement tests cover RTL, an upper flip and a capped panel. Android opened a menu above a bottom-edge trigger. |
| Match the EMR visual treatment | Light and dark Chromium measurements matched across renderers for the outer trigger border, typography, fill, hover fill, panel surface and shadow, and item radii and heights. The fixture includes description, icon, shortcut, divider, danger and disabled states. |
| Keep controlled state host-owned | React, Lit and Angular exercised refusal and delayed acceptance. Keyboard requests transfer focus when the host opens and the trigger still has focus. Escape returns focus after the host accepts close. Outside dismissal issues one close request. |
| Keep the action and usage contract consistent | The public name is `EmrMenu` in each package, and the Angular/Lit tag is `<emr-menu>`. Canonical labels and variants take precedence over deprecated trigger aliases. React calls the canonical item callback or its legacy fallback once. The gallery usage shows the rich item data and the event bindings. |
| Preserve Android native layout and interaction | Expo Go checks on the isolated Android emulator covered touch, Back, outside dismissal, hardware Tab and Enter, focus and blur callbacks, action payloads and read-only/disabled gates. Sibling bounds and layout-callback counts stayed unchanged. |
| Structured menus share one host-owned model | `EmrMenuEntry` adds groups with labels, checkbox items, radio groups and one-level submenus to the flat `EmrMenuItem` list, which renders unchanged. Renderers emit `checkedChange` and `openSubmenuIdChange` requests and never flip checked state. React, Lit and Angular passed refused and delayed checkbox, radio and submenu requests. One gesture emits one request, and a refused toggle keeps `aria-checked`, the indicator and row focus. |
| Structured keyboard and placement | Arrows skip group labels, separators and disabled rows across groups. Home, End and typeahead stay within the current level. Right opens a submenu and Left or Escape closes it before the root. RTL mirroring is unit-tested in the shared helpers only; no renderer ran in RTL. At 1440px the submenu flies out beside its trigger and opens on mouse hover after 150ms. At 390px it drills in with a Back row. Angular's gallery iframe always drills in, so its flyout was checked in the standalone preview at 1440px. Trigger, root panel, neighbours and Usage stayed stable while open and after dismissal. Axe passed on the root, flyout and drill-in panels in both themes. |
| Structured menus on Android | Expo Go 58.0.5 on an isolated Android emulator showed group labels, separators without an accessibility role, and checkbox and radio nodes with checked state. The Export submenu drilled in with a "Back, Export" button, and Back closed the submenu before the root. Hardware Tab and Enter reached and toggled rows. Sibling bounds were unchanged in light and dark. |

## Reproduce

- `node tests/gallery-menu-audit.mjs`
- `node tests/gallery-command-menu-angular-controlled.mjs`
- `node tests/gallery-menu-structured-audit.mjs`
- `pnpm exec vitest run packages/emr-elements/src/l1-menu-controlled.spec.ts packages/emr-react/src/l1-wave2-navigation.spec.ts`
- `pnpm check`

## Open work

- Additional trigger modes and a consumer overlay container are tracked in Bead `emr-3f0.3.5`. [shadcn Dropdown Menu](https://ui.shadcn.com/docs/components/radix/dropdown-menu), [Ant Design Dropdown](https://ant.design/components/dropdown/)
- Structured follow-ups are tracked in Bead `emr-3f0.3.6`: Android focus lands on the panel rather than the Back row after Enter drills in, the Back label is English only, and Angular refusal is covered by browser tests because the repo cannot unit-test Angular components.
- The Android hardware path reaches the first enabled option with Tab after opening. Initial TalkBack narration was not verified. The user excluded iOS from this audit.
- The browser evidence is from Chromium. Dedicated Safari/Firefox, a complete per-event count matrix and HTML consumer-container edge cases remain open verification coverage.
