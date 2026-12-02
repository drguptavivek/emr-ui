# Split Button audit

**2026-11-21, structured menus 2026-12-03 · L1 · React Web, Lit, Angular, and Expo Android**

**Sign-off status:** Independent review passed the supported Split Button surface. Independent review then passed the structured menu contract from Bead `emr-3f0.3.3`.

## Verification

| Rule | Evidence |
| --- | --- |
| Keep the primary and alternate actions distinct | The primary segment dispatches `clicked`. The toggle exposes its own accessible name and open state. Menu items dispatch `itemSelected` with the item. The gallery shows the item data and bindings. React aliases act only when their canonical callback is absent. |
| Opening must leave surrounding layout stable | Chromium at 320, 390, 768, 820, 1180, 1440, 1920 and 2560 CSS px. Both alignments keep the panel in the available viewport. The trigger, preview cards, Angular frame, Usage section and document height stay stable. |
| Match the joined visual treatment | All four variants and three sizes passed the desktop browser geometry checks. The actual outer border has the same token color, 1px width and 8px radius across React, Lit and Angular in both themes. Menu shadows, panel radii and rich-item heights matched. |
| Keep loading and read-only states stable | The accessible primary name stays the same while busy. Loading preserves the width and gates both actions. Read-only is reported with `aria-disabled`, retains web focusability and gates the actions. Disabled actions are inert. |
| Respect controlled state and keyboard focus | The host can refuse or accept an open request later. Focus enters after the host accepts while the toggle is still active. Escape returns focus after accepted close. Tab or an outside pointer closes without trapping focus. |
| Preserve Android native layout and interaction | Expo Go checks on the isolated Android emulator covered distinct action labels, rich and disabled items, loading, touch, Back, outside dismissal, hardware Tab and Enter, and focus callbacks. Sibling bounds and layout-callback counts stayed unchanged. |
| Structured menus share one host-owned model | `EmrMenuEntry` adds groups with labels, checkbox items, radio groups and one-level submenus to the flat `EmrMenuItem` list, which renders unchanged. Renderers emit `checkedChange` and `openSubmenuIdChange` requests and never flip checked state. React, Lit and Angular passed refused and delayed checkbox, radio and submenu requests. One gesture emits one request, and a refused toggle keeps `aria-checked`, the indicator and row focus. |
| Structured keyboard and placement | Arrows skip group labels, separators and disabled rows across groups. Home, End and typeahead stay within the current level. Right opens a submenu and Left or Escape closes it before the root. RTL mirroring is unit-tested in the shared helpers only; no renderer ran in RTL. At 1440px the submenu flies out beside its trigger and opens on mouse hover after 150ms. At 390px it drills in with a Back row. Angular's gallery iframe always drills in, so its flyout was checked in the standalone preview at 1440px. Trigger, root panel, neighbours and Usage stayed stable while open and after dismissal. Axe passed on the root, flyout and drill-in panels in both themes. |
| Structured menus on Android | Expo Go 58.0.5 on an isolated Android emulator showed group labels, separators without an accessibility role, and checkbox and radio nodes with checked state. The Export submenu drilled in with a "Back, Export" button, and Back closed the submenu before the root. Hardware Tab and Enter reached and toggled rows. Sibling bounds were unchanged in light and dark. |

The public name is `EmrSplitButton` in each package. Angular and Lit both use `<emr-split-button>`.

## Reproduce

- `node tests/gallery-split-button-audit.mjs`
- `node tests/gallery-command-menu-angular-controlled.mjs`
- `node tests/gallery-menu-structured-audit.mjs`
- `pnpm check`

## Open work

- Additional trigger modes and a consumer overlay container are tracked in Bead `emr-3f0.3.5`. [shadcn Dropdown Menu](https://ui.shadcn.com/docs/components/radix/dropdown-menu), [Ant Design Dropdown](https://ant.design/components/dropdown/)
- Structured follow-ups are tracked in Bead `emr-3f0.3.6`: Android focus lands on the panel rather than the Back row after Enter drills in, the Back label is English only, and Angular refusal is covered by browser tests because the repo cannot unit-test Angular components.
- The Android hardware path reaches the first enabled option with Tab after opening. Initial TalkBack narration was not verified. The user excluded iOS from this audit.
- The browser evidence is from Chromium. Dedicated Safari/Firefox, a complete per-event count matrix and HTML consumer-container edge cases remain open verification coverage.
