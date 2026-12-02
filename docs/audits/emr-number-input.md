# Audit Report: `emr-number-input`

- **Date:** 2026-12-03
- **Layer:** L1 (`primitives`)
- **Bead:** emr-3f0.2.1
- **Verdict:** PASS (web; Expo runtime unverified). One shared accepted-value / draft / commit policy now drives React Web, Lit and Angular; the gallery audit shows identical emitted payloads for pointer, arrow keys and raw decimal typing, including the inherited default step. Expo iOS and Android runtime was not run (typecheck only).
- **Verified Renderers:** React Web · Lit · Angular · Expo (typecheck)
- Supersedes the 2026-11-18 PASS, which checked props and visuals but never compared what each renderer emits for the same action.
- **Benchmark:** [Ant InputNumber](https://ant.design/components/input-number/): default `step` 1, steps clamp to `min`/`max`, a step from an empty field starts at 0, keyboard ArrowUp/ArrowDown step like the buttons, `readOnly` blocks every edit.

## 1. Findings fixed

| # | Finding (browser confirmed, `foundations-layout-parity.md`) | Before | Now |
| --- | --- | --- | --- |
| 1 | Default step differed | One step from -1.75: React nominal 0.5 (rounded to -1.3), Lit 1, Angular 0.01 | Default `step` is 1 in all three (`resolveQuantityStep`); integer mode rounds the step to a whole number. Result -0.75 everywhere |
| 2 | Out-of-range typing | Angular and React emitted it, Lit suppressed it | `resolveNumberInputEdit` never emits text outside `[min, max]`; it stays a draft and snaps back to the accepted value on blur (all three) |
| 3 | Half-typed and odd text | React treated `1.` as incomplete, Lit and Angular emitted `1`; React stripped `.` in integer mode so `1.5` became `15`; a comma worked only in React | One parser: `-`, `.`, `1.`, `1e3`, text, `1.2.3` and fractional text in integer mode are drafts; a lone comma is the decimal point; empty emits `null` |
| 4 | Step source | React stepped from the draft text, Lit from the value, Angular from the value with a different empty-field rule | `stepNumberInputValue` from the accepted value; empty steps from 0; rounds to the finer of value and step decimals (no float drift); a fractional value in integer mode moves to the adjacent whole number; clamps into the range |
| 5 | Bounds on buttons | Lit left buttons enabled at the bound; React and Angular disabled them | `canStepNumberInput`: disabled when locked or when the step would not change the value |
| 6 | Arrow keys | Native `type=number` stepping in Angular only (browser step base and its own `min`/`max` handling); none in React or Lit | ArrowUp/ArrowDown take the same step as the buttons in all three. Angular is now `type="text"` with `inputmode` (role textbox like React and Lit; the previous spinbutton note is closed) |
| 7 | Units | React and Angular lost the unit without steppers | `unit` renders beside the control with and without steppers in all three |
| 8 | Locked | Each renderer gated differently | `locked` result: never emits, restores the accepted value, buttons disabled |

## 2. Shared policy (`packages/emr-controller/src/l1-primitives.models.ts`)

- `resolveNumberInputEdit({ locked, accepted, proposed, mode, min, max })` returns `commit` (emit `next`, `null` for empty), `draft` (keep the text on screen, never emit) or `locked` (restore `accepted`).
- `stepNumberInputValue({ current, direction, step, mode, min, max })` and `canStepNumberInput(...)` for buttons, arrow keys and button state.
- `formatNumberInputText(value)`: accepted value as text, `null` is empty, never `0`.
- Angular uses the mirror in `emr-inputs.logic.ts` (type-only controller imports); `emr-number-input.component.spec.ts` asserts the mirror matches the controller over a grid of texts, bounds, steps and current values.
- Not changed: `EmrQuantityInput` and the L2 number fields keep `stepQuantityValue` (null steps to `min`), which differs from Number Input only for an empty field with `min`. Follow-up if they should share this policy.

## 3. Evidence

- Unit: `packages/emr-controller/src/l1-number-input.models.spec.ts`, `packages/emr-react/src/l1-number-input.spec.ts`, `packages/emr-elements/src/l1-number-input.spec.ts`, `packages/emr-ui/src/lib/primitives/emr-number-input.component.spec.ts` (parity plus source contract). `l1-primitives.spec.ts` (Lit) was updated: `1.` is now a draft.
- Browser: `node tests/gallery-number-input-audit.mjs` (1440 light, :3300 with the Angular iframe from :4200). Each scenario runs against a fresh state per renderer and compares the accepted `value=` after every action:

| Scenario | Payloads (same in React, Lit, Angular) |
| --- | --- |
| Default step, pointer (+, -, -) | -0.75, -1.75, -2.75 |
| Default step, ArrowUp, ArrowUp, ArrowDown | -0.75, 0.25, -0.75 |
| Step 0.01, pointer then ArrowDown x2 | -1.74, -1.75, -1.76 |
| Range -3 to 0: -, -, disabled at bound, ArrowDown, + x4 | -2.75, -3, -3, 0 |
| Raw typing `-`, `2`, `.`, `5`, `3,5`, clear | -1.75, -2, -2, -2.5, 3.5, null |
| Range -3 to 0: type `5`, `50`, `-2.5`, `-9`; blur shows -2.5 | -1.75, -1.75, -2.5, -2.5 |
| Integer mode from -1.75: + (to the next whole number), type `4.5` (draft, `4` stays), ArrowUp | -1, 4, 5 |
| Locked (`readOnly`): ArrowUp, type, buttons disabled | -1.75, -1.75 |
| Unit `D` with and without steppers | rendered in all three |

The gallery fixture now exposes `mode`, `step` (`default`, `0.01`, `0.25`), `range` (`none`, `-3 to 0`), `unit`, `readOnly` and `disabled` as Active Props, mirrored into the Angular preview. `step: default` leaves the prop unset so each renderer's inherited default is what runs.

## 4. Remaining

- Expo runtime (iOS and Android) not run: typecheck only. ArrowUp/ArrowDown handling is web-only by nature.
- `precision`, `formatter`/`parser`, string precision and wheel stepping (Ant) are not part of this component's contract.
- 390px and dark theme were not re-run for this change (no layout change except the unit now sitting beside the plain input).
