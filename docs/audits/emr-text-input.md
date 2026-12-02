# Audit Report: `emr-text-input`

- **Date:** 2026-12-03
- **Layer:** L1 (`primitives`)
- **Verdict:** PASS (web; Expo runtime unverified). React Web, Lit and Angular pass the audit below at 1440 and 390 in light and dark, independently verified by a second reviewer (audit script, 6 specs, `pnpm check:react`, live probes). The reviewer's findings (Angular `maxLength` clip, Clear/Enter focus assertions, keyboard Clear on all renderers, `labelHidden` convention, React name-only `required`) are fixed. Expo iOS and Android runtime was not run (typecheck and a mocked-`Platform` unit spec only).
- **Verified Renderers:** React Web · Lit · Angular · Expo Android emulator (Expo Go) · typecheck · mocked-`Platform` native unit spec; iOS not run
- Supersedes the 2026-11-18 PASS, which covered 9 props and never checked the computed accessible name, `disabled` versus `readOnly` in the DOM, the Clear button, the counter or a refused change.

## 1. Findings fixed

| # | Finding (confirmed live) | Before | Now |
| --- | --- | --- | --- |
| 1 | Angular accessible name polluted | The whole field sat inside one `<label>`, so the textbox name read `Chief complaint Clear 51 / 120 Free-text presenting symptom Chief complaint is required` | `<div class="emr-field">` with a `<label for>` that holds only the label text. Name is `Chief complaint`. |
| 2 | Lit showed one message | `error` replaced `hint`, and `warning` vanished next to `error` | Hint, warning and error stack in that order (as React and Angular) |
| 3 | Descriptions | Angular warning had no id and was missing from `aria-describedby`; Lit pointed at one shared id | Each line has its own id; `aria-describedby` lists hint, warning, error in order in all three |
| 4 | `labelHidden` | Lit and Angular dropped the counter; React dropped it too but kept hint and error | One contract (chromeless): label hidden visually and kept as the name, hint, warning and error text not rendered (the L2 frame and L3 cells own them), `aria-invalid`, border and counter remain, no dangling `aria-describedby` |
| 5 | React `disabled` | react-native-web rendered `editable={false}` as `readonly`, so a disabled field was focusable and submitted | Web passes a real `disabled` attribute; Expo still locks through `editable` |
| 6 | React Enter | Blurred the field (`blurOnSubmit` default) | `blurOnSubmit` only on native; web keeps focus like Lit and Angular |
| 7 | Handler gating (Angular `onInput` previously emitted the unclipped value; it now goes through the mirrored `resolveTextInputEdit`) | React `onChangeText` and Clear, and Lit Clear, had no lock guard | Shared `resolveTextInputEdit` (locked: no emit, restore accepted value, clip to `maxLength`, empty is `null`); Clear guarded in all three |
| 8 | Refused change | Lit restored only on blur | Lit reconciles after the host's turn (frame); Angular microtask (existing); React is controlled |
| 9 | Clear focus | The button unmounted and focus fell to `body` | Focus returns to the field in all three |
| 10 | Locked and interaction looks | Lit hover used the strong border (Angular and React used the focus colour); Lit and Angular focus was a 3px translucent offset ring against React's 2px inset; Lit had no disabled look; Angular affixed row was 46px against 44px; Lit affixed wrapper ignored `error`, `readOnly`, `disabled`; React read-only was solid not dashed and disabled was not dimmed | Same hover colour, 2px inset focus ring, dashed read-only, 0.7 dim for disabled and a 44px affixed row in every renderer (component-scoped CSS; global L0 focus rules untouched) |
| 11 | Gallery fixture | Only `value` was exposed; Angular had no `controlId`, a stray placeholder and coerced `null` to `''` | Every public prop is an Active Prop (plus `hostRefuses` and event counters), mirrored into the Angular preview |
| 12 | Gallery geometry | Angular iframe jumped 150px to 220px on the first state update at 390 and showed an empty 220px card | `text-input` is a compact Angular preview and starts at 93px; Latest event stays out of flow; the typed value no longer re-wraps the Active Props strip |

## 2. Per-prop and per-event evidence

Evidence: `node tests/gallery-text-input-audit.mjs` (1440 and 390, light and dark, :3300 with the Angular iframe from :4200; passed) and the unit specs `packages/emr-controller/src/l1-text-input.models.spec.ts`, `packages/emr-react/src/l1-text-input.spec.ts`, `l1-text-input.native.spec.ts`, `packages/emr-elements/src/l1-text-input.spec.ts`, `packages/emr-ui/src/lib/primitives/emr-text-input.component.spec.ts`. "Browser" means the audit script drives all three renderers with the same fixture and expected result. Expo is verified only by `pnpm check:react` (typecheck) and the mocked Android spec.

| Prop or event | Cases | React | Lit | Angular | Expo |
| --- | --- | --- | --- | --- | --- |
| `controlId` | `parity-text-react/-lit/-angular` becomes the input id and the label `for` target | Browser | Browser | Browser | Typecheck |
| `label` | Accessible name `Chief complaint` (React adds `, required` through its label text; Lit and Angular expose required natively) | Browser | Browser | Browser | Typecheck |
| `labelHidden` | Label not visible, name kept, counter kept, no hint, warning or error text, `aria-invalid` and border kept, no `aria-describedby` | Browser, unit | Browser, unit | Browser, source test | Native unit (counter kept) |
| `value` | Typing reaches the other renderers; empty draft becomes `null`; accepted value shown | Browser, unit | Browser, unit | Browser | Typecheck |
| `type` | `text`, `email`, `tel`, `url` give the same `input.type` | Browser, unit | Browser, unit | Browser | Keyboard mapping by code only |
| `maxLength` | attribute 120, 20, none; 30 inserted characters stop at 20; a hostile 40-character `input` event is clipped to 20 by `resolveTextInputEdit` in all three (browser; Angular through its mirror in `emr-inputs.logic.ts`, logic spec) | Browser, unit | Browser, unit | Browser, logic spec | Native `maxLength` by code only |
| `showCount` | `n / max` with a positive `maxLength`; absent without it or when false; kept under `labelHidden` | Browser, unit | Browser, unit | Browser, logic spec | Native unit |
| `clearable` | Clear is a 44px button, empties the value, emits `cleared` once, returns focus, hidden when locked or empty, Tab then Enter or Space activates it, control size unchanged | Browser, unit | Browser, unit | Browser, source test | Native unit (hidden when locked) |
| `prefix`, `suffix` | `OD` and `chars` visible, 44px bordered row, same width as the plain field | Browser | Browser | Browser | Typecheck |
| `placeholder` | Rendered as the native placeholder | Browser | Browser | Browser | Typecheck |
| `autoComplete` (Lit `autocomplete`) | `off` and `email` reach the `autocomplete` attribute | Browser, unit | Browser, unit | Browser | Typecheck |
| `hint`, `warning`, `error` | Stack in order; each in the textbox description in order; `error` gives `aria-invalid="true"` and the same danger border; showing and clearing messages moves neither the control size nor its offset inside the preview | Browser, unit | Browser, unit | Browser, source test | Typecheck |
| `required` | Marker `*` and required exposed (native `required`, or `, required` in the React name); off removes both | Browser | Browser | Browser | Name suffix by code only |
| `readOnly` | `readonly`, not disabled, focusable, typing and a hostile `input` event change nothing and emit nothing, Clear hidden, dashed border and soft fill in all three, Enter emits one `submitted` | Browser, unit | Browser, unit | Browser | Native unit (locked) |
| `disabled` | Real `disabled`, hostile `input` reverted, Clear hidden, raised fill and 0.7 dim in all three | Browser, unit | Browser, unit | Browser | Native unit (no `disabled` attribute, locked through `editable`) |
| `onFocus`, `focused` | Fires on focus | Unit (the gallery log hides `focused`) | Unit | Source (output) | Not run |
| `onBlur`, `blurred` | Fires on blur; value restored to the accepted one | Browser (counter), unit | Unit | Browser (counter) | Not run |
| `onSubmit`, `submitted` | Enter emits exactly once and the field keeps focus; Escape does nothing (inapplicable: a text field has no cancel) | Browser, unit | Browser (DOM event count), unit | Browser | Native Return blurs by design |
| `onCleared`, `cleared` | One event per Clear, after `valueChange(null)` | Browser, unit | Browser, unit | Browser | Not run |
| `onValueChange`, `valueChange` | Payload `string | null`; host refusal (`hostRefuses`) restores the accepted value for typing and for Clear | Browser, unit | Browser, unit (sync host also keeps caret) | Browser | Typecheck |

Cross-cutting browser results (each in 1440 and 390, light and dark): control 44px tall, Inter Variable, equal font size, weight and radius; control width fills the host (292px at 390, 1074px at 1440) and is equal in the three renderers within 1px; Usage section and all three previews moved by 0px (tolerance 1px, document coordinates) while typing, on Clear and on first state sync; hover and focus-visible resolve to the same border colour, and the focus ring is the same 2px inset in all three; invalid border equal; axe (full default rule set except the page-level `region` rule, which flags the Angular preview shell) reported zero violations for the default, error plus warning plus count plus Clear, and hidden-label states.

## 3. Website and registry docs
- [x] `http://localhost:3300/#emr-text-input` previews are 1:1; Active Props now cover every public prop and sync to the Angular preview.
- [x] `component-api-manifest.ts`, registry, `docs/catalog/L1-primitives.md` and `catalog.manifest.ts` regenerated or updated.

## 4. Component interaction rules
- [x] Stable control, neighbour and Usage geometry while typing, showing and clearing messages and Clear.
- [x] Accepted, refused (and Clear refused) and locked states, with the same fixture in all three renderers.
- [ ] Delayed host acceptance is not reproducible in the gallery without losing keystrokes (see below); covered by the synchronous-host Lit unit spec only.

## 5. Peer capabilities (shadcn/ui Input, Ant Design Input)

| Capability | Status |
| --- | --- |
| `allowClear`, `showCount`, `maxLength`, `prefix`, `suffix` | Present |
| `status` (error, warning) and addons | Present as `error`, `warning`; addons are not planned (composition with L1 buttons) |
| `name`, `inputMode`, `onPressEnter` | `onPressEnter` is `submitted`. **`name` and `inputMode` are absent** and were not added here: that changes the public API in three renderers and needs Lit form-association. Logged on Bead emr-3f0.2.9. |
| `type` password, search, number | Separate components (`EmrPasswordInput`, `EmrSearchInput`, `EmrNumberInput`) |

## 6. Follow-ups
- **React `required` is name-only** (`, required` in the label text; no `required` or `aria-required` on the DOM input), while Lit and Angular expose native `required`. Accepted difference: Expo has no required state, and adding `aria-required` on web would announce required twice. The browser audit accepts either form.
- **Angular behavioural coverage** is logic-level only (`emr-inputs.logic.spec.ts`, plus a wiring check in `emr-text-input.component.spec.ts`); the repo has no Angular TestBed harness, so the live browser audit is the behavioural evidence for the component.
- **Expo Android runtime (2026-12-03, emulator API 36, 420dpi, Expo Go 58.0.5, Metro :8095, `uiautomator dump` and `dumpsys input_method` evidence).** Harness addition: `packages/emr-react/harness/expo/copy-text-probe.tsx` (tab `Copy/Text`, harness only).
  - **Defect found and fixed (Expo only):** `disabled` did not lock the native field. `useControl` passes `readOnly={false}` and RN gives an explicit `readOnly` precedence over `editable` (`TextInput.js`: `editable={readOnly !== undefined ? !readOnly : editable}`), so the Disabled field was `enabled=true clickable=true`, took focus and raised the keyboard (the controller gate kept the value at `fixed`). `EmrTextInput` now passes `readOnly` only when true. After the fix the Disabled field is `enabled=false clickable=false` and a tap shows no keyboard. The same `useControl` pattern exists in the other L1 inputs (Number, Date, Time...) and is **not** changed here: follow-up for those audits.
  - PASS: typing emits `onValueChange` (`Hello`; the IME re-capitalised and re-composed, one transient `null` emitted); Return emits one `submitted` then `blur` and dismisses the keyboard (`mInputShown=false`), as the code intends. `keyboardType`: `email` inputType 0x4021 (email address), `tel` 0x3 (phone), `url` 0x10 (URI variation bit; the class bit is not shown in the readout, treat as indicative). Read-only field `enabled=false` (not focusable on Android, unlike web). `maxLength=5` with 9 digits typed gives `12345` and `5 / 5`. Clear (`android.widget.Button`, name `Clear`, 115x120px = 44x46dp) empties the value, emits `cleared`, removes the button, keeps focus in the field and the keyboard up. `labelHidden`: accessible name `Hidden label` (content-desc), the error text is not rendered. Error and hint are separate text nodes (`Error: Invalid email`, `Hint text here`); Android has no `aria-describedby`, so they are exposed adjacent, not associated. Field height 126px = 48dp (>= 44dp). Font scale 2.0 and light/dark render correctly (screenshots; label, hint and error wrap, field keeps its height).
  - UNVERIFIED: TalkBack speech output (not run); iOS (not run).
  - Not a defect, noted: `readOnly` is `enabled=false` on Android, so it cannot take focus there.
- The gallery host answers asynchronously (React state, then a postMessage round trip to Angular), so characters typed under about 300ms apart can be overwritten by a late echo, and a mid-text caret jumps for Lit and Angular. The component behaves correctly with a synchronous host (unit spec); the browser audit paces keystrokes.
- Label, hint and error line heights differ by 1 to 2px per line between React (fixed 20px and 16px) and Lit and Angular (relative 1.4 to 1.45). A three-line message stack is up to 9px taller in Lit. This is a shared L0 typography issue across all L1 fields, not specific to Text Input.
- `name` and `inputMode` props (above).
