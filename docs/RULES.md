# Rules

Every "must" for this repository, in one place. How the work gets done (loops, pipeline, definition of done) is in
[PROCESS.md](./PROCESS.md). Detail lives in the linked documents; this file is the index of obligations.

A component that breaks a rule here is not done, whatever its audit report says. `probe` marks rules where
`node tests/parity-probe.mjs <selector>` catches a difference between renderers. The probe compares the three cards with
each other at default density, light theme, unfocused, so three equally wrong renderers still pass it. Check every rule
by hand until the probe asserts the absolute value.

## 1. Architecture

| # | Rule |
| --- | --- |
| R1 | **The One Rule.** Components render an immutable view model and emit typed intents. Renderers own only transient UI state: focus, overlays, scroll position and uncommitted input drafts. Every mutation is gated twice, at the control and in the intent handler, with one shared lock predicate (for example `isPrescribingTableLocked`). Controllers and hosts own HTTP, routing, storage, clinical validation, terminology and scoring. |
| R2 | **Layers.** L0 tokens · L1 primitives (no clinical meaning) · L2 fields · L3 structures · L4 clinical surfaces · L5 recipes (data only) · L6 authoring. A component depends only on its own or lower layers. Apply the [component layer rules](./component-layers.md) before adding or reclassifying one, and prefer an L5 preset when configuration is enough. |
| R3 | **API shapes and names are fixed.** L1 control: `controlId` + `value` + `readOnly` + `valueChange` (or a mechanical event). L2 field: `controlId` + field definition/state + `valueChange` or a typed intent. L3 schema-driven: `definition` + `model`. L3/L4/L6 surface: `model` + `headingId` + `intent`. Names: `model`, `definition`, `controlId`, `headingId`, `idPrefix`, `readOnly`. `disabled` is forbidden above L2. Angular uses signal `input()`/`output()`, React uses `onIntent`, Lit uses bubbling composed `intent` events. See [API conventions](./api-conventions.md) and the [field contract](./field-contract.md). |
| R4 | **Shared logic lives once.** Parsing, stepping, selection and validation rules go in `emr-controller`. `emr-ui` (Angular) imports controller types only, so it keeps runtime copies in `*.logic.ts`, with a spec proving they match the controller. |
| R5 | **Angular boundary.** No browser globals via `window.`/`document.`, no `@Inject()`, no HTTP or router (`architecture.spec.ts`). |
| R6 | **No shells.** Never ship title-and-slot shells or no-op handlers. Every new component has a `catalog.manifest.ts` entry and a `docs/catalog/L<n>-*.md` page. |

## 2. Clinical and design invariants

| # | Rule |
| --- | --- |
| C1 | Keep the six assessment statuses distinct: `recorded`, `not-assessed`, `unable-to-assess`, `not-applicable`, `declined`, `unknown`. Badge labels and tones come from the controller. **Synthetic data only.** |
| C2 | Accessibility is a hard gate: WCAG 2.2 AA, zero axe violations in both themes, visible focus, keyboard operable, a hit area of at least 44px for every interactive element (A1), never colour alone for status. |
| C3 | Tokens come from `foundations/emr.css` only; never hard-code font sizes, colours or radii. After a token change, regenerate the React tokens and verify that Lit and Angular pick up the CSS token. Lit `foundations.ts` must not declare or copy token values (T1). **Not yet true:** it carries its own `:where(:root)` token block, already drifted from `emr.css`; tracked in emr-3f0.1.6. |
| C4 | Monochrome SVG icons or plain text only. Never colour emoji. |
| C5 | Alerts have 2px corners, a 1px right border, a 2px bottom underline and a translucent fill. Never a thick coloured left band. |
| C6 | Print is a context (`.emr-print`), never a component input. Print never clips overflow or leaves sections collapsed ([print.md](./print.md)). |
| C7 | **Parity.** React Web, Lit and Angular share public props, defaults, events, payloads, visual states and keyboard behaviour. Expo uses the same React export with native interaction. Multi-part controls (such as paired input) support per-side type, `min`/`max`, required and error state. |
| C8 | **Gallery cards are 1:1.** Each framework card renders only the component; shared prop toggles live in the Active Props bar. |

## 3. Controls (building blocks)

### Every control

| # | Rule |
| --- | --- |
| A1 | **Density sets the box; the hit area never drops below 44px.** The visible height of every `md` control is exactly `--emr-control-height` (Compact 36, Standard 44, Touch 48). `sm` and `lg` change padding and font only, unless the component documents otherwise. Every interactive element keeps a hit area of at least `--emr-hit-min` (44px, a token to add), extended invisibly when the box is smaller (a pseudo-element on web, `hitSlop` on native). On coarse pointers and native, the theme raises `--emr-control-height` to at least 44px. Components never clamp it themselves: no `max(44px, …)` in CSS, no `Math.max(44, …)` in React. **Not yet enforced:** `emr.css` and React still clamp; tracked in emr-3f0.1.4. `probe` (relative height) |
| A2 | **Theme reaches every control.** Value text uses `--emr-text-md` and `--emr-font-family`; field labels use `--emr-weight-medium`. No renderer invents weight tokens. Changing the Theme studio's font, density, radius or scheme changes every control in all three cards. Monospace only via `--emr-font-mono`. `probe` (size, weight) |
| A3 | **One focus ring.** A focused control shows exactly one ring: 3px `--emr-focus` at 70% on the outer box, via `:has(:focus-visible)` or `:focus-within`. Inner elements have `outline: none`, so there is never a double ring. Buttons show no ring on pointer click (`:focus-visible`). Text fields may show it on click. |
| A4 | **One selected style.** Selected = `--emr-primary-soft` fill, `--emr-primary-border` border and a check or dot. Hover = `--emr-surface-soft` only. Keyboard-active = the A3 ring, never the selected fill. The same for options, tree items, menu items, radios and segments. |
| A5 | **No clipped values.** At 1440px no value in the gallery fixture is truncated. A number field's minimum width fits `min`, `max` and the `step` precision, sign included (`-18.75`). Field-like controls fill the host width by default. The exceptions are Number Input, which defaults to five characters (`inputChars`), and `fullWidth={false}`; both must still meet this rule. Ellipsis only when the text is longer than the full host width. `probe` |
| A6 | **States.** Disabled: muted, not focusable. Read-only: dashed border, focusable, value selectable. Invalid: `--emr-danger` border plus `aria-invalid`. Warning: `--emr-warning` border. |
| A7 | **Buttons inside a control** (clear, picker, chevron, stepper) meet the A1 hit area and are named `"<Action> <label>"`. They sit at the end of the box in this order: clear, then picker or chevron. `probe` (count) |
| A8 | **Same anatomy, same text.** Each card renders the same parts in the same left-to-right order, on the same number of rows, and shows the same displayed value string. `probe` (counts, rows, values) |
| A9 | **Clear.** Every control whose value can be empty takes `clearable`, with the same default in all three renderers. When it is set and the control is non-empty, enabled and not read-only, a Clear button shows at the end of the box (A7). |
| A10 | **Stacking breakpoint.** Multi-part controls (paired, quantity, date range) keep their parts on one row while the control's own container is at least 360px wide, using a container query. Below that they stack, identically in every renderer. |

### By family

| Family | Members | Must have |
| --- | --- | --- |
| Text entry | text-input, textarea, password-input, search-input, masked-input, otp-input | A character counter when `maxLength` is set. Escape clears search-input. |
| Number inputs | number-input, numeric-stepper | ArrowUp/ArrowDown step by `step` and clamp to `min`/`max`. Steppers are optional and the same size as the field. Negative decimals fit (`-18.75`). `probe --keys ArrowUp` |
| Paired and unit inputs | quantity-input, paired-input | Both sides and the unit sit on one row (label, field, separator, label, field). They stack only below the A10 breakpoint. Each side validates on its own. `probe` (rows) |
| Dates and times | date-input, time-input, datetime-input, date-range-input | Typed entry in `displayFormat`. It defaults to one library constant (`EMR_DATE_INPUT_DEFAULT_FORMAT`, `dd-mm-yyyy`, or the labels provider), never the browser locale, and is the same in every renderer, range included. ArrowUp/ArrowDown step the segment under the caret and keep it selected. A picker button. `min`/`max` respected. Range: start and end on one row, one Clear, presets in one place. `probe --keys ArrowUp` |
| Dropdowns and pickers | select, search-select, combobox, tree-select, tag-input, color-picker | Trigger anatomy is [value, with ellipsis only when too long] [clear ×] [chevron]. The chevron flips when open. The popup is anchored under the trigger at the trigger's width. When searchable, the filter sits inside the popup. Selected options follow A4. Keys: ArrowUp/Down, Home/End, Enter, Escape (focus returns to the trigger), type-ahead. Multiple selection shows chips with "+N" past `maxTagCount`. |
| Sliders and scales | slider, range-slider, vas, likert | Arrow keys ±`step`, PageUp/PageDown ±10%, Home/End. A value readout. Ticks and end labels align under the track the same way in every renderer. |
| Checkboxes, radios and toggles | checkbox, checkbox-group, radio, toggle, toggle-group, segmented-control | The whole row (indicator and label) is the click target. The focus ring wraps indicator and label the same way in every renderer. Space toggles. Arrow keys move within radio groups and segmented controls. A group offers Select all when configured. |

## 4. Theming and tokens

| # | Rule |
| --- | --- |
| T1 | **One source of tokens.** Every token is declared once in `packages/emr-ui/src/lib/foundations/emr.css`. The light theme is `:root, .emr-theme-light`. The dark theme is `.emr-theme-dark`, which overrides colours only; typography and sizes are inherited. React's `tokens.ts` is generated from it (`pnpm --filter @drguptavivek/emr-react tokens`), and `tokens.spec.ts` fails on drift. Lit and Angular read the CSS custom properties directly; CSS custom properties cross the shadow DOM boundary, so Lit never copies token values. |
| T2 | **One theme configuration.** Brand palette, font stack, density, radius and font scale are one framework-neutral configuration with one resolver. It produces CSS custom properties for web and token overrides for React (`EmrThemeProvider overrides`). The resolver lives in `emr-controller`. React, Lit, the gallery, the Angular preview and host apps call it; `emr-ui` consumes only the resulting CSS custom properties (R4). Nobody keeps their own preset table, and no component detects dark mode by comparing against one hex value. **Not yet true:** the presets live in both `emr-elements/src/foundations.ts` and the gallery's `theme-studio.logic.ts`, with different ids; tracked in emr-3f0.1.6. |
| T3 | **Components consume tokens only.** No literal colours, font sizes, font families, radii or control heights in component code or styles. Allowed literals: 1px hairlines and icon geometry. React reads `useEmrTheme()`; Lit and Angular use `var(--emr-*)`. |
| T4 | **The host owns the scheme.** Light or dark is a class (`emr-theme-light` / `emr-theme-dark`) on an ancestor, or `EmrThemeProvider scheme` in React. Components never query `prefers-color-scheme`. |
| T5 | **Theme changes apply live.** Change CSS variables for Angular and Lit, and provider overrides for React, and verify that mounted controls and the gallery's Angular iframe (which receives `cssVariables` by `postMessage`) restyle without a remount. No literal radius, size or `max(44px, …)` may block a token change. |
| T6 | **Fonts.** Components name families only through `--emr-font-family` and `--emr-font-mono`, each a stack with system fallbacks. Loading the font files is the host's job, and any font the gallery offers must actually be loaded there. |
| T7 | **Adding a token.** Add it to the light block, and to the dark block when it is a colour. Regenerate the React tokens, and document it on the Foundations page. `react-native-web` drops `color-mix()` in `View` backgrounds, so precompute an `rgba()` for React instead. |

## 5. Shared properties across frameworks

| # | Rule |
| --- | --- |
| P1 | **One public API per component.** The props and events table that the docs show is extracted from the Angular component (`node scripts/build-component-api.mjs` → `component-api-manifest.ts`). React and Lit expose the same set, with the same names, types, defaults and meaning. **To be enforced** by extracting React and Lit APIs too and diffing them per selector in a spec (emr-3f0.13.7); until then, check by hand. Only the spelling of the binding differs, as in the binding table of [API conventions](./api-conventions.md#component-names-and-platform-bindings). |
| P2 | **Shared types come from the controller.** Value types, enums and unions (such as `EmrTimePrecision` and `DatePrecision`), and intent unions, are defined once in `emr-controller` and imported. Angular imports them as types only. |
| P3 | **Shared defaults are constants.** A default that must match across renderers (such as `EMR_DATE_INPUT_DEFAULT_FORMAT` or the number input's five characters) is an exported constant. Renderers import it, never retype the literal. Angular keeps a copy in `*.logic.ts` with a parity spec (R4). |
| P4 | **Events match.** Each event has the same name, payload and order everywhere: React `on<Event>` callbacks, Angular `output()` named `<event>`, Lit a `CustomEvent('<event>', { bubbles: true, composed: true })`. Two-way values use `value` + `valueChange` in all three. |
| P5 | **Every public prop is exercised.** Each prop and event appears in the gallery's Active Props bar or event log, and has an evidence row in the component's audit. A prop that exists in one renderer only is a parity bug, unless the binding table marks it platform-specific. |

## 6. Devices

Every component works on phones, tablets and desktop, on the web and in Expo. Nothing is desktop-only. Ionic, MUI and
Flutter are the reference for how a layout adapts. Each component's adaptation is declared in
`EMR_DEVICE_OVERRIDES` (`packages/emr-ui/catalog.manifest.ts`) and published as `devices` on its registry item. The
pattern names and their meanings are `EMR_DEVICE_ADAPTATIONS`.

| # | Rule |
| --- | --- |
| D1 | **Declared.** Every catalog item has a pattern for each width class (`compact`, `medium`, `expanded`), plus its `input` needs (keyboard, gesture, native module). `same` is the default. `catalog.spec.ts` rejects unknown selectors and patterns, and shell-only patterns (`tabs`, `drawer`) on other components. |
| D2 | **Width classes** are `compact` < 600px, `medium` 600–1023px and `expanded` ≥ 1024px, measured on the component's own container: a container query on web, `onLayout` width in React Native. Only shell patterns follow the viewport. Breakpoints in `emr.css` use these values, not ad-hoc pixels. |
| D3 | **No sideways page scroll** at 390px or 820px. Only `pan` components scroll horizontally, and only inside their own box. |
| D4 | **`sheet`.** At compact width the open overlay is bottom-anchored and full width, has a close action and safe-area padding, and returns focus to its trigger. Destructive confirmations stay a centred alert. |
| D5 | **`cards`.** At compact width no table or grid role is visible. A list shows one card per row, with the same rows and the same actions. Never use cards for comparison grids, which must keep rows against columns (OD/OS, home vs inpatient medicines); those use `pan`. |
| D6 | **`push` and `split`.** At compact width exactly one pane is visible. Selecting shows the detail, and Back restores the list's scroll and selection. At medium width `split` keeps both panes, with the list as a rail. |
| D7 | **`pan`.** Panning grids keep row labels and headers pinned and cells aligned. Panning diagrams keep their scale, orientation and legend. |
| D8 | **`stack`.** Parts sit on one row at or above the A10 breakpoint and stack below it. |
| D9 | **Soft keyboard and safe areas.** A focused input is never covered by the soft keyboard. Sheets and fixed bars respect safe-area insets. `input.keyboard` sets `inputMode` / `keyboardType`. |
| D10 | **No hover dependency.** Every hover affordance (tooltip, row action) also has a tap or focus path, such as an info button or long-press. |
| D11 | **Keyboard contract at every width.** A tablet with a hardware keyboard gets the desktop keyboard behaviour, so arrow keys, Escape and Tab work at compact width too. |
| D12 | **Layout only.** Adapting changes layout, never values, events or payloads. |
| D13 | **Native capabilities** (`input.native`: picker, camera, file) come from the host or a declared peer dependency, never from a hidden import. On Expo, date and time inputs open the OS picker, and typed entry stays available. |

`probe` coverage of D3–D8 and D10–D11 is planned (emr-3f0.13.6). Until then, check them by hand at 390px and 820px.

## 7. Clinical robustness

| # | Rule |
| --- | --- |
| K1 | **Localised strings.** Visible and accessible strings come from labels or the controller, never hard-coded English. **Not yet true:** only React has a labels provider; Angular and Lit hard-code strings such as "Choose date" and "Show"/"Hide". Under RTL, laterality identity (OD/OS, left/right) and ISO payloads do not change. |
| K2 | **Drafts survive failure.** An offline or rejected save keeps the user's draft and shows an explicit unsaved or error state, with a retry. A save that failed is never announced as successful. Empty, loading, error and unsaved are distinct states, each with its own fixture. |
| K3 | **Printed identity.** Every printed clinical page repeats the patient identity. Verify with a multi-page fixture. **Not yet implemented:** see the known limitation in [print.md](./print.md); until then, hosts render a running header. |
| K4 | **Performance budget.** Grids of at least 100 rows × 12 columns (MAR, flowsheet, lab grid) virtualize rows. They hold a median frame time ≤ 16.7 ms and input latency ≤ 100 ms on a baseline Android device (4 GB RAM, Snapdragon 6-series class), or under a 4× CPU-throttled trace on web. Record the measurements in the audit. |
| K5 | **RTL geometry and bidi isolation.** Styles use logical properties (`padding-inline`, `inset-inline-start`), not `left`/`right`. Numbers, doses, MRNs, phone numbers and ratios render with left-to-right isolation, so `-18.75` and `120/80` never reverse under RTL. |
| K6 | **Print parity.** React Web, Lit and Angular produce equivalent print output under `@media print` and `.emr-print`: no clipped overflow, no collapsed sections, values printed rather than input boxes. |
| K7 | **Patient context.** Changing the patient clears every transient renderer draft. A cached or offline read model shows the staleness (`asOf`) the controller supplies. |
| K8 | **Safety confirmations.** Destructive or safety-critical confirmations (delete, allergy override, patient merge, drug hold) name the affected patient or item, use an explicit action verb (never "OK" or "Yes"), and never put initial focus on the destructive button. |
