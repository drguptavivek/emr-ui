# Split Button audit

**2026-11-21 · L1 · React Web, Lit, Angular, and Expo Android**

**Sign-off status:** Independent review passed the supported Split Button surface. The component still has open peer-capability work in Beads.

## Verification

| Rule | Evidence |
| --- | --- |
| Keep the primary and alternate actions distinct | The primary segment dispatches `clicked`. The toggle exposes its own accessible name and open state. Menu items dispatch `itemSelected` with the item. The gallery shows the item data and bindings. React aliases act only when their canonical callback is absent. |
| Opening must leave surrounding layout stable | Chromium at 320, 390, 768, 820, 1180, 1440, 1920 and 2560 CSS px. Both alignments keep the panel in the available viewport. The trigger, preview cards, Angular frame, Usage section and document height stay stable. |
| Match the joined visual treatment | All four variants and three sizes passed the desktop browser geometry checks. The actual outer border has the same token color, 1px width and 8px radius across React, Lit and Angular in both themes. Menu shadows, panel radii and rich-item heights matched. |
| Keep loading and read-only states stable | The accessible primary name stays the same while busy. Loading preserves the width and gates both actions. Read-only is reported with `aria-disabled`, retains web focusability and gates the actions. Disabled actions are inert. |
| Respect controlled state and keyboard focus | The host can refuse or accept an open request later. Focus enters after the host accepts while the toggle is still active. Escape returns focus after accepted close. Tab or an outside pointer closes without trapping focus. |
| Preserve Android native layout and interaction | Expo Go checks on the isolated Android emulator covered distinct action labels, rich and disabled items, loading, touch, Back, outside dismissal, hardware Tab and Enter, and focus callbacks. Sibling bounds and layout-callback counts stayed unchanged. |

The public name is `EmrSplitButton` in each package. Angular and Lit both use `<emr-split-button>`.

## Reproduce

- `node tests/gallery-split-button-audit.mjs`
- `node tests/gallery-command-menu-angular-controlled.mjs`
- `pnpm check`

## Open work

- Structured alternate actions and additional peer trigger modes are tracked in Bead `emr-3f0.3.3`. [shadcn Button Group](https://ui.shadcn.com/docs/components/base/button-group), [Ant Design Dropdown](https://ant.design/components/dropdown/)
- The Android hardware path reaches the first enabled option with Tab after opening. Initial TalkBack narration was not verified. The user excluded iOS from this audit.
- The browser evidence is from Chromium. Dedicated Safari/Firefox, a complete per-event count matrix and HTML consumer-container edge cases remain open verification coverage.
