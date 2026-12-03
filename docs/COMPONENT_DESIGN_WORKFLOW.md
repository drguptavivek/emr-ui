# EMR Component Design, Parity & Verification Workflow

This document defines the mandatory workflow for designing, implementing, auditing, and documenting every component in `@drguptavivek/emr-controller`, `@drguptavivek/emr-ui` (Angular), `@drguptavivek/emr-react` (React Web & Expo / React Native), and `@drguptavivek/emr-elements` (Lit Web Components).

## 1. Non-Negotiable Quality & Parity Bar

Each catalog component shares its contract across React Web, Angular, Lit, and Expo. Match rendering and behavior across the three browser renderers. On Expo, preserve the same supported user outcomes through native interaction and accessibility.

1. **Identical Props, Events & Contracts**
   - Shared controller view models and discriminated intent unions live in `@drguptavivek/emr-controller`.
   - Expose the same canonical props, variations, and logical events wherever they apply. Document web or native features with distinct platform semantics in the [API conventions](api-conventions.md#component-names-and-platform-bindings).
   - Multi-part / paired controls (e.g. `EmrPairedInput`) must support per-side input types, `min`/`max`, `required`/`optional`, and per-side `error` / `aria-invalid` states consistently across all renderers.
2. **Data Validation, Error Handling & Gating**
   - Controllers own domain/clinical validation; UI components enforce mechanical constraints (`min`/`max`, `precision`, `maxLength`, `inputmode`, `required`) and render `error`, `warning`, and `hint` consistently through web ARIA or native accessibility APIs.
   - Mutation is gated at both the control and intent handler when `readOnly` or `disabled` (restoring the accepted value if rejected or locked).
   - Keep the six clinical assessment statuses distinct (`recorded`, `not-assessed`, `unable-to-assess`, `not-applicable`, `declined`, `unknown`).
3. **Visual, Icon & Theme Consistency**
   - All renderers use the shared L0 design values for typography, sizing, color, spacing, and shape. Fonts come from `--emr-font-family` and heights from `--emr-control-height`. Every interactive element keeps a hit area of at least 44px ([RULES A1–A2](RULES.md#3-controls-building-blocks)). Expo uses the native token representation and accessible touch sizing.
   - Hover, focus-visible, active/pressed, disabled, and read-only states must be present and visually consistent across Angular, React, and Lit.
   - The host sets the available width. Field-like controls fill it by default. Keep flex and grid children shrinkable and let grouped controls and option labels wrap within their host. Use intrinsic or compact sizing only when the control exposes it explicitly.
   - Use EMR primitives or shared styles for visible controls. Apply the same tokenized fill, border, text, and focus treatment for a given variant across renderers. Preserve native semantics where needed for keyboard, forms, or platform integration.
   - Use **monochrome SVG icons** or plain text in controls and hints — **never raw color emojis** (e.g. `📅`).
   - Alerts use sharp `2px` corners, a `1px` right vertical border, a `2px` bottom underline, and translucent glassmorphism (never a thick left colored band).
4. **Website & Registry Completeness**
   - Wired into the primary **Component Docs UI** (`http://localhost:3300/`), **standalone Angular preview** (`examples/angular-preview/preview-app.component.ts` on `:4200`), **parity gallery** (`packages/emr-react/harness/gallery/parity/`), **API manifest** (`component-api-manifest.ts`), **registry** (`registry/`), `catalog.manifest.ts`, `docs/catalog/L<n>-*.md`, and **Storybook** (secondary).
   - Framework preview cards must stay **1:1**: render **only the component itself** inside each card; place shared prop toggles in the **Active Props** bar (synced across React, Lit, and Angular).

---

## Standing rules for every component

Apply these rules to public packages, standalone examples, and gallery fixtures. Each selector uses the shared rules and its applicable category checks. Its audit report records the cases, results, and evidence.

### Design and implementation

| Rule | Requirement |
| --- | --- |
| React, Angular, and Lit parity | Start with the public props, defaults, values, slots, methods, and payloads in all three renderers. Use the same fixture and expected result, with equivalent framework bindings. Match semantic states, interaction rules, event order and counts, and rendered appearance. Preserve supported aliases and document their canonical equivalents. |
| Ownership | Give the host or controller ownership of accepted values, domain rules, persistence, and workflow transitions. The renderer consumes supplied state, emits typed requests, and owns transient UI state such as focus or an uncommitted draft. Share mechanical rules through framework-neutral logic. |
| Visual contract | Resolve typography, icon geometry, size, padding, borders, radius, fill, text color, and focus from the same EMR tokens. Compare default, hover, pointer-active, keyboard-focus, selected, loading, disabled, read-only, and invalid states. Use the same tint for the same role in light, dark, and a custom theme. |
| Geometry | Use the available host width and allow labels, captions, and descriptions to wrap without overlap. Commands that change selection, counts, or loading preserve the target and neighboring bounds. Reserve space for controls that appear conditionally. User-requested disclosure and content changes may resize their own region. |
| Overlays | Anchor menus, listboxes, tooltips, and popovers to their trigger. Keep them within the viewport, with scrolling when needed. Opening and closing preserve the trigger and adjacent layouts. Verify placement, dismissal, keyboard navigation, and focus return for the component’s interaction pattern. |
| Accessibility | Verify names, roles, relationships, announcements, keyboard and pointer operation, visible focus, contrast, and a hit area of at least 44px ([RULES A1](RULES.md#3-controls-building-blocks)). Provide cues in addition to color. Respect reduced motion and test the actual focused element. |
| Usage | Show the import, install command, and a practical example with the required model, options, slots, bindings, and host event code. Explain any additional setup in the framework tab. Render highlighted code and copy the complete source exactly. |

### React, Angular, and Lit verification matrix

Use one fixture and the same expected outcome for all three. A prop that applies to web has the same visual and behavioral contract in each renderer. Where a prop changes semantics only, verify the actual accessible name, role, association, form behavior, event, or payload.

| Dimension | Required comparisons |
| --- | --- |
| Props and values | Inventory the union of public APIs. Check defaults, each supported enum or boolean state, meaningful combinations, and representative boundaries for numeric, string, slot, and data props. Exercise framework aliases against the same canonical behavior. |
| Interaction states | Check resting, hover, pointer press, keyboard focus and activation, selected and unselected, open and closed, busy, disabled, read-only, and validation states where supported. Verify hover with a pointer and keyboard focus separately. Verify that busy and disabled controls suppress mutations. |
| Width and layout | Check actual browser viewports at 1440px and 390px. Add a tablet or container-width case on each side of relevant layout changes. Check clipping, overflow, wrapping, and positions before and after ordinary interactions. |
| Themes | Compare the same light, dark, and custom theme values. Resolve foreground, fill, border, focus, and state tokens on the visible elements. |
| Events and state | Drive the same actions in each renderer. Compare event names at the contract boundary, payloads, counts, order, side effects, and host acceptance, rejection, cancellation, and delayed updates. |

For each case, record the prop values, viewport or container width, theme, interaction, and expected result. Give React, Angular, and Lit separate outcomes and link the evidence. A web renderer difference keeps the case open until it has been fixed and reverified.

### Expo and React Native verification

Keep one React export and shared props for React Web and Expo. Reuse the portable implementation when it supports both. Use platform-specific rendering for native controls, file access, assistive technology, and browser-only mechanics. Both paths use the same presentation tokens and typed host requests.

Verify package resolution and the supported user flow in the Expo harness on iOS and Android. Record touch, focus, accessibility names and states, text scaling, and hardware keys where supported. Record native runtime evidence separately from web screenshots and native type checks. Document any platform-specific capability and the corresponding way to accomplish the task.

### Code quality and state ownership

| Boundary | Standing rule |
| --- | --- |
| Controller and host | Own accepted values and their updates, records, domain validation, permissions, scoring, persistence, network activity, and workflow transitions. Supply immutable view state. Keep asynchronous work cancellable and ignore stale results after replacement, cancellation, or disposal. |
| Shared mechanics | Put parsing, normalization, selection rules, and other reusable state transitions in framework-neutral logic. Use typed models and intents as the contract. Test boundaries, invalid drafts, and rejected requests where the rule lives. |
| Renderer | Render the supplied state, wire semantic controls to typed intents, and keep focus, hover, scrolling, overlay positioning, and edit drafts local where applicable. Preserve the last accepted value when a controlled request is delayed or rejected. Document controlled and uncontrolled behavior when both are offered. |
| Public boundaries | Keep dependencies in the approved layer direction. Reuse shared models, helpers, tokens, and primitives. Preserve existing public behavior when adding aliases or capabilities and verify the normal entry point against representative existing callers. |
| Readability and failure handling | Give branches, functions, and state meaningful names. Keep each change focused. Use one implementation for repeated rules. Make recoverable failures observable where the user or host can act on them. Clean up subscriptions, timers, observers, and asynchronous work on disposal. |
| Evidence | Unit-test shared mechanics and use live renderer tests for bindings, payloads, focus, styling, and host acceptance or rejection. Exercise the public API through real interactions. Report verification gaps and failed tests in the component audit. |

For example, Toggle Group receives its options and accepted selections from the host. Shared mechanics resolve a proposed selection under the configured limits and exclusivity. The renderer displays the result of the host’s next update, while the host decides what the preferences mean and whether to persist them.

Review integrated changes for duplicated logic, layer violations, compatibility regressions, inaccessible states, and silent failure paths before sign-off. The parent runs a read-only code-quality review after each pair and resolves material findings before advancing.

### Additional checks by category

| Category | Required cases where applicable |
| --- | --- |
| Buttons and actions | Verify each variant, size, icon or label, pressed state, and loading indicator. Measure stable bounds and compare pointer and keyboard activation. Exercise native submit and reset with a real form. Check activation suppression while disabled or loading. |
| Inputs and record fields | Check empty, populated, long, invalid, required, read-only, and disabled values. Exercise edit, commit, cancel, clear, and focus. Compare format, bounds, sizing and hint, warning, and error associations. |
| Selection controls | Exercise empty, single, partial, and multiple selection; grouping and disabled or locked items; exclusivity; limits; Clear; and bulk selection. Verify visible counts and stable positions as selected values change. |
| Navigation and overlays | Check controlled open or active state, keyboard traversal, Escape, outside dismissal, focus restoration, disabled items, and narrow viewport placement. Verify event counts and payloads. |
| Display and feedback | Compare text, semantics, icons, and tokens for each tone. Exercise loading, progress, empty, error, and completed states. Check announcement timing and stable neighboring geometry. |
| Layouts, tables, and workspaces | Test a narrow container, desktop, long content, and nested scrolling. Verify region order, collapsed or expanded state, sticky headers, row and column alignment, and focus when content changes. Keep table and grid scrolling within the intended region. |
| Clinical workflows and authoring | Use synthetic fixtures for empty, ready, stale, locked, and rejected state. Verify equivalent typed intents, host validation and permissions, content fidelity, and the relevant print, export, and preview behavior. |

### Audit and verification

1. **Start in gallery order.** Work from the top of the sidebar by category. Use the [ordered matrix](audits/renderer-preview-matrix.csv) to track progress and the public API plus the renderer sources to inventory the component.
2. **Write cases before signing off.** Give every public prop and event an evidence row. Exercise the default and each visible variant, plus representative boundaries and interactions between props. Record how to verify semantic and event-only props in the DOM, accessibility tree, form, or host log.
3. **Compare relevant peer capabilities.** Review the equivalent docs, examples, and tests of the peer libraries listed for `component-specifier` in §2. Record which capabilities exist, need work, or are inapplicable with a reason. Keep the EMR token palette and host/controller ownership.
4. **Run the same fixture across renderers.** Check React, Lit, and Angular live at desktop and 390px in light and dark. Cover pointer, keyboard, input states, and a custom theme where style tokens apply. Record the exact case and reference a screenshot, computed style, bounding box, or event assertion. Test within the smallest supported host when viewport width alone would miss the layout risk.
5. **Verify stability and behavior.** For ordinary actions compare the trigger, unchanged controls, and next preview before and after, within one CSS pixel. Test both sides of the overlay trigger near viewport edges. For controlled state, verify acceptance, rejection, delayed updates, replacement, and locked inputs with the same fixture.
6. **Record a verdict.** Record each case as verified, failed, or inapplicable with a reason. Fix regressions, rerun affected cases and builds, and log remaining issues in local Beads. Sign off only after every applicable case has evidence and passes in each renderer.

### Two-component audit batches

Start each batch with the next two components in gallery sidebar order. Assign one selector to each subagent. Give each agent the public contract, applicable standing rules, fixture, expected evidence, and ownership of its component report. The parent owns shared contracts, integration, and local Beads. If the two selectors need the same source file or shared contract changed, sequence those edits.

For each selector, map props and events, compare the relevant peer-library capabilities (§2), then run the same cases across React, Lit, and Angular. Record verified cases, confirmed gaps, and the evidence for each. Fix and recheck within the batch scope. The independent reviewer checks both reports and the integrated changes against the standing rules. The reviewer confirms the evidence, reproduces material findings, and returns a verdict for each selector. The parent resolves failures, re-runs the affected cases, and updates the ordered matrix and Beads. Keep the batch open while either selector has an unresolved defect, an untested applicable case, or an unfinished review. Start the next pair only after both selectors pass.

The Lessons Learned agent adds brief, reusable findings to [Lessons.md](../Lessons.md). Link each lesson to a verified case. The independent reviewer checks proposals before the parent adds them to the standing rules. Track component-specific defects in Beads.

The first batch is **Button and Icon Button**. The next batch is **Menu and Split Button**. Copy Button begins the following batch.

### What we adopt from peer repositories

- **shadcn/ui** updates shared examples across its Base UI and Radix implementations, preserving the same intent while adapting the public bindings. Its contribution rules require updating the docs and regenerating the registry across styles. EMR uses the same fixture intent across React, Lit and Angular and generates gallery usage excerpts from the source. [Base consistency rules](https://github.com/shadcn-ui/ui/blob/main/apps/v4/registry/bases/README.md#keep-them-in-sync), [contribution rules](https://github.com/shadcn-ui/ui/blob/main/CONTRIBUTING.md)
- **Ant Design** combines shared mount, RTL and focus helpers with component-specific interaction tests. Dropdown checks the open-change event after selection and keeps multiple-selection menus open. Visual regression tests compare rendered examples with screenshots. EMR applies the shared checks where relevant and pairs them with before/after geometry and resolved token comparisons. [Button tests](https://github.com/ant-design/ant-design/blob/master/components/button/__tests__/index.test.tsx), [Select tests](https://github.com/ant-design/ant-design/blob/master/components/select/__tests__/index.test.tsx), [Dropdown tests](https://github.com/ant-design/ant-design/blob/master/components/dropdown/__tests__/index.test.tsx), [visual regression](https://ant.design/docs/blog/visual-regression/)

## 2. Three-Stage Subagent Pipeline

Each selector in the active pair moves through three sequential stages defined in `.agents/agents/`:

| Stage | Subagent | Recommended Model Tier | Primary Output |
|---|---|---|---|
| **1. Spec & Gap Analysis** | `component-specifier` | **Opus** / **Soul Medium** / **Argon** | Component Specification & Cross-Framework Gap Report |
| **2. Implementation** | `component-implementer` | **Sonnet** / **Luna High** / **Hydrogen High** | Complete Angular, React/Expo, Lit, Tests & Preview implementations |
| **3. Verification & Sign-Off** | `component-verifier` | **Opus Low** / **Soul Low** / **Argon Low** | Live Browser/Test Audit Report (`docs/audits/<selector>.md`) + `PASS`/`FAIL` |

### Stage 1 — `component-specifier`
1. Inspect existing code for `<selector>` across `emr-controller`, `emr-ui`, `emr-react`, and `emr-elements`.
2. Benchmark props, events, validation/error handling, icons, outlines, hover/focus/disabled/read-only states, and responsive widths against **shadcn/ui, Radix, Ionic, MUI (free), Ant Design, and Flutter**.
3. Produce the **Component Specification & Gap Report**:
   - Clinical/UI role & all supported variations
   - Canonical **Props, Events, and Validation/Error** table
   - Visual & interaction spec (typography, heights, widths, icons, outlines, hover/focus, Light/Dark, `390px` mobile)
   - Exact per-framework gap list (`emr-controller`, `emr-ui`, `emr-react`, `emr-elements`, `angular-preview`, `parity`).

### Stage 2 — `component-implementer`
1. Execute the approved Stage 1 Spec across all packages (`emr-controller`, `emr-ui`, `emr-react` Web & Expo, `emr-elements`).
2. Wire/update:
   - `examples/angular-preview/preview-app.component.ts` (including bidirectional `postMessage` state sync)
   - `packages/emr-react/harness/gallery/parity/` (1:1 React & Lit cards)
   - `packages/emr-ui/catalog.manifest.ts`, `docs/catalog/L<n>-*.md`, and Storybook story
   - Focused unit & parity tests.
3. Regenerate derived artifacts:
   - `node scripts/build-component-api.mjs`
   - `pnpm registry:build`
   - `pnpm lit:public`
   - Targeted `vitest` + `pnpm check:react`.

### Stage 3 — `component-verifier`
1. Verify all unit/parity tests and typechecks pass (`vitest`, `check:react`, `build:ui`, `lit:public`).
2. Inspect the live component on `http://localhost:3300/#<selector>` (with `http://localhost:4200/` running) across **React, Lit, and Angular**:
   - Pixel measurements (height equals `--emr-control-height` for the active density and the hit area is at least 44px, widths, padding, radii, `--emr-font-family`, font size and weight)
   - Hover, focus, active/selected, disabled, and read-only states
   - Light & Dark theme contrast and `390px` mobile layout
   - Validation, error/warning/hint rendering, and `Active Props` sync across all 3 frameworks
   - One evidence row per public prop, with the tested value, expected visual or semantic change, each renderer result, and a reference to the screenshot, measurement, or event. Test relevant combinations such as inline layout with start/end labels and visible state labels.
   - Website docs completeness (**Properties**, **Events**, **Usage** snippets, description), including syntax highlighting and copying the full source.
3. Write the **Audit Report** at `docs/audits/<selector>.md` with a clear **`PASS`** or **`FAIL`** verdict. If **`FAIL`**, list exact regressions and return to Stage 2 before the pair can advance.

---

## 3. Audit Report Template (`docs/audits/<selector>.md`)

```markdown
# Audit Report: `<selector>`

- **Date:** YYYY-MM-DD
- **Layer:** L<n>
- **Verdict:** PASS | FAIL
- **Verified Renderers:** React Web · Angular · Lit · Expo iOS · Expo Android

## 1. Props, Events & Validation Parity
- [ ] All canonical props & events implemented identically across Angular, React, Lit
- [ ] Validation, `required`, `min`/`max`, `error`/`warning`/`hint`, and `readOnly`/`disabled` gating verified

## 2. Visual & Interactive Parity (Light & Dark, Desktop & 390px)
- [ ] Font (`--emr-font-family`), sizes, weights, control height (`--emr-control-height`) and the 44px hit area match (RULES A1–A2)
- [ ] Hover, focus-visible, active/selected, and error states match
- [ ] Monochrome SVG icons / no raw color emojis

| Prop | Default and values tested | Expected change | React | Lit | Angular | Evidence |
| --- | --- | --- | --- | --- | --- | --- |

## 3. Website & Registry Docs
- [ ] `http://localhost:3300/#<selector>` 1:1 preview cards + Active Props sync verified
- [ ] Properties & Events tables (`component-api-manifest.ts`) and Usage snippets verified
- [ ] Data configuration and host-side event handling visible in the framework usage examples

## 4. Component interaction rules
- [ ] Stable trigger, sibling and preview geometry verified for ordinary interactions
- [ ] Overlay anchor, boundaries, dismissal and focus return verified where applicable
- [ ] Foreground, fill, border, text and the single outer focus ring (RULES A3) compared across states and themes
- [ ] Shared model and equivalent payloads verified with accepted, rejected, delayed and locked states

## 5. Findings / Follow-ups
- None (or exact list of items to fix)
```
