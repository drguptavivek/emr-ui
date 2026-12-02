# Audit Report: `emr-tooltip` (Bead `emr-3f0.5.1` — Expose tooltip text on the focused control)

- **Date:** 2026-12-02
- **Layer:** L1 (`primitives`)
- **Bead:** `emr-3f0.5.1`
- **Branch / Worktree:** `fix/tooltip-focus-name` (`/Users/vivekgupta/workspace/EMR-tooltip`)
- **Verdict:** PASS (browser renderers + controller + native typecheck/unit specs verified; Expo iOS/Android runtime simulators not run in this environment)
- **Verified Renderers:** React Web · Angular · Lit · Expo (native typecheck + unit specs; live iOS/Android device/simulator runtime not executed)

---

## 0. Baseline Reproduction (Before Fix)

Reproduced on `main` (`f82a46b`) against isolated worktree dev servers (React/Lit gallery at `http://localhost:3311/#emr-tooltip`, Angular preview at `http://localhost:4211/?selector=emr-tooltip&theme=light`) by keyboard-focusing the trigger button (`GAT abbreviation`) and reading the Chromium CDP Accessibility Tree (`Accessibility.getFullAXTree`) and DOM attributes:

| Renderer | Focused element | Wrapper `aria-describedby` | Focused `<button>` `aria-describedby` | Focused `<button>` `aria-label` | Computed AXTree `name` | Computed AXTree `description` | AXTree `describedby` relation | Bubble `pointer-events` | Viewport-edge auto-flip |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| React Web | `<BUTTON>` | `<DIV>` (`_r_0_-tooltip`) | `null` | `null` | `"GAT abbreviation"` | `""` (missing) | `null` | `none` | No |
| Lit | `<BUTTON>` inside `<EMR-BUTTON>` shadow root | `<SPAN class="tooltip-root">` inside `<EMR-TOOLTIP>` shadow root (`emr-tooltip-1`) | `null` | `null` | `"GAT abbreviation"` | `""` (missing) | `null` | `none` | No |
| Angular | `<BUTTON>` inside `<EMR-BUTTON>` | `<SPAN class="emr-tooltip-wrap">` (`parity-tooltip-ng`) | `null` | `null` | `"GAT abbreviation"` | `""` (missing) | `null` | `none` | Vertical only (`top < 44`) |

**Root causes confirmed:**
1. All three browser renderers attached `aria-describedby` to an outer wrapper element instead of the focused child control, leaving the focused button's computed accessible description empty (`""`).
2. In Lit, `<emr-tooltip>` wraps slotted custom elements such as `<emr-button>` whose focusable `<button>` lives inside an open shadow root. Standard `aria-describedby` IDREFS only resolve within the referencing element's own tree, so neither a wrapper attribute nor a shadow-root bubble ID in `<emr-tooltip>` can describe a trigger across the shadow boundary.
3. All three renderers set `pointer-events: none` on the tooltip bubble and left a 6px gap between trigger and bubble, breaking WCAG 1.4.13 hover persistence.
4. Only Angular had top-edge vertical flipping; React Web and Lit lacked viewport-edge flipping and horizontal clamping, and none had touch long-press / Expo `accessibilityHint` parity.
5. In the gallery harness (`packages/emr-react/harness/gallery/parity/lit-element-host.tsx`), comparing `el.innerHTML !== slotHtml` wiped and recreated slotted Lit children whenever sibling iframe `postMessage` resize events triggered a React re-render (due to single- vs double-quote attribute normalization).

---

## 1. Architecture & Implementation Summary

- **Framework-neutral shared mechanics:** Added `packages/emr-controller/src/l1-tooltip.ts` (exported from `packages/emr-controller/src/index.ts`), owning:
  - Tooltip state machine (`createInitialEmrTooltipState`, `reduceEmrTooltipState`, `isEmrTooltipOpen`) across hover, keyboard focus, `Escape` dismissal, touch long-press (`EMR_TOOLTIP_TOUCH_LONG_PRESS_MS = 500`), outside press, and `disabled`.
  - Author-safe ARIA token merging/removal (`mergeEmrAriaDescribedBy`, `removeEmrAriaDescribedBy`), content normalization (`normalizeEmrTooltipContent`, `resolveEmrTooltipDescriptionText`), and focusable target selector (`EMR_TOOLTIP_FOCUSABLE_SELECTOR`).
  - Viewport-edge vertical flip & horizontal clamping (`computeEmrTooltipPlacement`).
  - Expo / React Native accessibility resolution (`resolveEmrTooltipNativeAccessibility`).
- **Angular (`emr-ui`):** Added type-only mirror `packages/emr-ui/src/lib/primitives/emr-overlays.logic.ts`, updated `EmrTooltipComponent` in `packages/emr-ui/src/lib/primitives/emr-overlays.component.ts` to attach `aria-describedby` directly to the focused/focusable control (preserving author tokens and cleaning up on disable/destroy), added document-level `Escape` and touch outside-tap dismissal, and updated `.emr-tooltip__bubble` in `packages/emr-ui/src/lib/foundations/emr.css` with `pointer-events: auto`, a `::before` 8px hover bridge, `[hidden] { display: none; }`, and `--emr-tooltip-offset-x` horizontal clamping.
- **React Web & Expo (`emr-react`):** Added `packages/emr-react/src/l1-tooltip.logic.ts` (respecting `.tsx` type-only controller import rule) and `packages/emr-react/src/l1-tooltip-context.ts`, updated `EmrTooltip` in `packages/emr-react/src/l1-overlays.tsx` and native `ButtonSurface` in `packages/emr-react/src/l1-button-surface.tsx`:
  - **Web:** attaches `aria-describedby` directly to the focused/focusable control, mounts a hidden `[role="tooltip"]` target when active content exists, bridges the 6px hover gap via a positioned hover-bridge container, supports global `Escape`, touch long-press, and `computeEmrTooltipPlacement`.
  - **Expo (iOS/Android):** provides `EmrTooltipContext` (consumed by native `ButtonSurface`) and clones RN primitives (`Pressable` / `View`) to expose `accessibilityHint` (falling back to `accessibilityLabel` when the trigger has no label) and toggle the native tooltip bubble on `onLongPress`. Documented in `docs/api-conventions.md`.
- **Lit (`emr-elements`):** Updated `EmrTooltipElement` in `packages/emr-elements/src/l1-primitives-extra.ts` to remove `aria-describedby` from `.tooltip-root`, locate the focused/focusable control across slotted Light DOM and open child shadow roots (`e.composedPath()` + deep focusable traversal + awaiting slotted `updateComplete`), maintain a hidden same-tree description `<span id="${id}-desc" hidden>` in the target control's own root (Light DOM slot for Light DOM triggers, or the child's open shadow root for shadow-encapsulated triggers such as `<emr-button>`), wire `aria-describedby` on the actual focused control, and add `pointer-events: auto` + `::before` hover bridge, global `Escape`, touch long-press, and `computeEmrTooltipPlacement`.
- **Gallery harness:** Fixed `LitElementHost` (`packages/emr-react/harness/gallery/parity/lit-element-host.tsx`) to track `lastSlotHtmlRef` instead of resetting `el.innerHTML` on unrelated parent re-renders, and removed hardcoded tooltip `inset` overrides in `packages/emr-react/harness/gallery/component-preview.css` so real component styling and viewport-edge placement are rendered in the gallery.

---

## 2. Props, Events & Validation Parity

- [x] Canonical props (`content`, `controlId`, `disabled`) preserved identically across Angular, React Web/Expo, and Lit
- [x] Host/controller retains full ownership of `content`; renderers wire only the accessibility relationship and transient UI state
- [x] `disabled` and empty/whitespace `content` suppress opening and remove `aria-describedby` without disturbing pre-existing author `aria-describedby` IDs

| Prop / Interaction | Tested values / action | Expected change | React Web | Lit | Angular | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| `content` (default fixture) | `"Goldmann applanation tonometry"` | Focused `<button>` exposes `name="GAT abbreviation"` and `description="Goldmann applanation tonometry"` via `aria-describedby` | PASS (`_r_0_-tooltip` / `_r_1_-tooltip`) | PASS (`emr-tooltip-1-desc`, same shadow tree) | PASS (`parity-tooltip-ng`) | `tests/gallery-tooltip-audit.mjs` (CDP AXTree + `toHaveAccessibleDescription`) |
| `controlId` | Custom ID (`react-tip-1`, `lit-tip-1`, `parity-tooltip-ng`) | Deterministic ID bound to `[role="tooltip"]` and referenced by focused control | PASS | PASS | PASS | Unit specs + `tests/gallery-tooltip-audit.mjs` |
| `disabled` | `false` -> `true` | Suppresses opening, hides/unmounts tooltip, removes tooltip ID while keeping author `aria-describedby` | PASS | PASS | PASS | `packages/emr-react/src/l1-tooltip.spec.ts`, `packages/emr-elements/src/l1-tooltip.spec.ts`, `packages/emr-ui/src/lib/primitives/emr-tooltip.spec.ts` |
| Keyboard focus | Focus `<button>` (`GAT abbreviation`) | Tooltip opens visibly; focused control has computed accessible description; wrapper has no `aria-describedby` | PASS | PASS | PASS | `tests/gallery-tooltip-audit.mjs` (390px & 1440px, light & dark) |
| `Escape` dismissal | Press `Escape` while open & focused | Tooltip hides immediately; keyboard focus stays on trigger; blur + re-focus re-opens | PASS | PASS | PASS | `tests/gallery-tooltip-audit.mjs` + unit specs |
| Hover persistence | Hover trigger -> move mouse across 6px gap onto tooltip bubble -> move away | Tooltip stays visible while pointer is on bubble; hides when pointer leaves | PASS | PASS | PASS | `tests/gallery-tooltip-audit.mjs` |
| Viewport-edge flip | Trigger near top edge (`top < 44`) | `data-placement="bottom"`, `bubble.top >= trigger.bottom` (`6px` gap) | PASS (`bottom`, 44 -> 50px) | PASS (`bottom`, 44 -> 50px) | PASS (`bottom`, 60 -> 66px) | `tests/gallery-tooltip-audit.mjs` |
| Horizontal clamping (390px) | 390px viewport in light & dark | Bubble remains inside viewport bounds (`left >= 0`, `right <= viewport.width`) | PASS (`214.5 × 31px`) | PASS (`214.72 × 30.8px`) | PASS (`214.5 × 30.8px`) | `tests/gallery-tooltip-audit.mjs` |
| Touch long-press / Expo native | 500ms long-press / `accessibilityHint` | Web touch long-press toggles & outside tap dismisses; Expo binds `accessibilityHint` (or fallback `accessibilityLabel`) and `onLongPress` | PASS (controller + React unit spec + `typecheck:native`; live iOS/Android runtime not run) | PASS (controller + touch handler) | PASS (logic + touch handler) | `packages/emr-controller/src/l1-tooltip.spec.ts`, `packages/emr-react/src/l1-tooltip.spec.ts`, `pnpm check:react` |

---

## 3. Visual, Geometry & Accessibility Parity (Light & Dark, 390px & 1440px)

- [x] Bubble geometry matches within `0.25px` across all three browser renderers (`214.5 × 31px` React, `214.72 × 30.8px` Lit, `214.5 × 30.8px` Angular)
- [x] Trigger, preview stage, and `#emr-component-usage` bounds remain unchanged (`0px` delta open and close) at 390px and 1440px in both light and dark themes
- [x] Zero `axe-core` WCAG 2.2 AA violations across gallery (closed, React open, Lit open) and Angular iframe (closed, open) in all four `(width, theme)` combinations

| Viewport & Theme | Gallery closed axe | Angular closed axe | React open axe | Lit open axe | Angular open axe | Max Usage Y delta (open / close) |
| --- | --- | --- | --- | --- | --- | --- |
| `390px` Light | 0 | 0 | 0 | 0 | 0 | `0px` / `0px` |
| `390px` Dark | 0 | 0 | 0 | 0 | 0 | `0px` / `0px` |
| `1440px` Light | 0 | 0 | 0 | 0 | 0 | `0px` / `0px` |
| `1440px` Dark | 0 | 0 | 0 | 0 | 0 | `0px` / `0px` |

---

## 4. Verification Commands & Results

1. `pnpm registry:build` — PASS (`Generated shadcn registry (211 items) -> registry/`)
2. `node scripts/build-component-api.mjs` — PASS (`Generated API docs for 210 components -> component-api-manifest.ts`)
3. `pnpm lit:public` — PASS (`Built public/lit/{emr-elements.bundle.js,emr.css,emr-print.css}`)
4. `pnpm check` — PASS:
   - `pnpm build:controller` — PASS
   - `pnpm registry:build` — PASS
   - `pnpm test` — PASS (`157/157` test files, `1886/1886` tests including new `l1-tooltip.spec.ts` in controller, Angular, React, and Lit)
   - `pnpm check:node-controller` — PASS
   - `pnpm build:ui` — PASS
   - `pnpm check:ssr` — PASS
   - `pnpm check:react` (`tsc -p tsconfig.json --noEmit` + `tsc -p tsconfig.native.json --noEmit`) — PASS
   - `pnpm build:react` — PASS
   - `pnpm build:elements` — PASS
   - `pnpm check:stories` — PASS
5. `EMR_GALLERY_URL=http://localhost:3311 EMR_ANGULAR_URL=http://localhost:4211 node tests/gallery-tooltip-audit.mjs` — PASS (all 4 `(390|1440) × (light|dark)` matrices, CDP AXTree checks, hover persistence, Escape dismissal, top-edge auto-flip across React/Lit/Angular, zero axe violations, `0px` layout shift).

## 5. Verification Gaps & Limitations

- **Expo iOS / Android native runtime:** Not verified on a live iOS Simulator or Android Emulator in this session. Expo compatibility was verified via `pnpm --filter @drguptavivek/emr-react typecheck:native`, controller unit specs for `resolveEmrTooltipNativeAccessibility`, and React jsdom tests for `EmrTooltipContext` + native long-press toggling.
- **Dev server ports during worktree testing:** Ports `:3300` and `:4200` were in use by another workspace checkout, so live Playwright verification ran against isolated dev servers launched from this worktree on `:3311` and `:4211` (`tests/gallery-tooltip-audit.mjs` still defaults to `:3300` and `:4200`).

---

## 6. Proposed Merge Notes (Do Not Edit Shared Files Directly)

### Proposed `Lessons.md` Entry

> - **Candidate — Wire `aria-describedby` onto the focused control inside its own DOM/shadow tree, never on a wrapper.** Wrapping `<emr-button>` in `<emr-tooltip>` left the focused `<button>` with an empty accessible description across React, Angular, and Lit; in Lit, `aria-describedby` IDREFS cannot cross shadow boundaries, and Playwright's AccName matcher does not yet read `ariaDescribedByElements`. Keep a hidden description target in the focused control's own tree (preserving author `aria-describedby` tokens), bridge the 6px hover gap with `pointer-events: auto`, and assert the focused control's computed description in the browser accessibility tree. [Tooltip focus audit](docs/audits/emr-tooltip-focus-fix.md) · [Tooltip browser checks](tests/gallery-tooltip-audit.mjs) · Bead `emr-3f0.5.1`

### Proposed `docs/audits/renderer-preview-matrix.csv` Note (Row `emr-tooltip`)

- Update `emr-tooltip` (`emr-3f0.5` / `emr-3f0.5.1`) audit status from `Pending / Open` to `Verified / Closed` once the independent verifier signs off and `emr-3f0.5.1` is closed, noting Expo iOS/Android native runtime smoke test as the remaining platform-runtime verification item.
