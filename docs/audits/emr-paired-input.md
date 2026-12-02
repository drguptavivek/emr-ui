# Audit Report: `emr-paired-input`

- **Date:** 2026-12-03
- **Layer:** L1
- **Bead:** emr-3f0.2.2
- **Verdict:** PASS (web; Expo runtime unverified). Supersedes `neon-supervisor` Sign-Off #100, see sections 4 to 7
- **Verified Renderers:** Angular · React Web · Lit Web Component · (Expo typecheck)

## 1. Props, Events & Validation Parity
- [x] Canonical props & events (`firstLabel`/`secondLabel`, `firstValue`/`secondValue`, `inputType`/`firstInputType`/`secondInputType` `'text' | 'integer' | 'decimal' | 'select'`, `options`/`firstOptions`/`secondOptions`, `min`/`max`, `firstRequired`/`secondRequired`, `firstError`/`secondError`, `firstPlaceholder`/`secondPlaceholder`, `firstValueChange`, `secondValueChange`, `blurred`) implemented across Angular, React, Lit
- [x] Per-side `aria-invalid`, `role="alert"`, and `readOnly`/`disabled` gating verified

## 2. Visual & Interactive Parity (Light & Dark, Desktop & 390px)
- [x] Font (`Inter Variable`), sizes (`14px`), `44px` target heights, and `132px` desktop input widths match
- [x] At `390px` mobile viewport, React, Lit, and Angular all keep `OD / OS` inputs side-by-side on one row (`~105px–109px` width) with zero wrapping or overflow
- [x] Light & Dark theme contrast verified

## 3. Website & Registry Docs
- [x] `http://localhost:3300/#emr-paired-input` 1:1 preview cards + bidirectional `od`/`os` Active Props sync + Reset verified across React, Lit, and Angular
- [x] Properties & Events tables (`component-api-manifest.ts`) and Usage snippets verified

## 4. Findings fixed (Bead emr-3f0.2.2, 2026-12-03)

The 2026-11-19 PASS checked props and visuals; it never compared what each renderer emits for the same edit. Re-audited.

| # | Finding | Before | Now |
| --- | --- | --- | --- |
| 1 | Per-side bounds unused | `min`/`max`/`firstMin`/`firstMax`/`secondMin`/`secondMax` published, read by no renderer | A side bound wins over the shared one; out-of-range text on an `integer`/`decimal` side is never emitted |
| 2 | Non-numeric text on a numeric side | Lit (and Angular, React) emitted `abc` as the first value of an integer side | `resolvePairedSideEdit` (reuses the Number Input policy): half-typed, non-numeric, fractional-in-integer and out-of-range text is a draft and is never emitted |
| 3 | Accepted value after a rejected edit | Host held whatever was last typed | Rejected text stays on screen as a draft, that side is `aria-invalid`, the other side is untouched, blur snaps back to the accepted value |
| 4 | Explicit empty options | `[]` fell back to the shared options in Lit and Angular, stayed empty in React | An explicit side list wins even when empty (`resolvePairedSideOptions`); only an unset side list inherits. Lit and Angular side-option defaults changed from `[]` to unset |
| 5 | Blur | Angular only | `blurred` for text and select sides in all three (React `onBlurred`, Lit `blurred` event, no detail) |
| 6 | Per-side errors | One merged `role="alert"` string (`error · firstError · secondError`), no association with a side; `aria-describedby` pointed at the shared message | Each side error is its own `role="alert"` with id `<id>-first-error` / `<id>-second-error`, referenced only by that side's `aria-describedby`; the shared `error` marks both sides |
| 7 | Empty sides | Lit defaulted to `''`, Angular preview coerced `null` to `''` | `null` default, `null` payload for a cleared side everywhere; the Angular preview now forwards an explicit `null` |
| 8 | Event output | Raw typed text (`3,5`, `007`) | Numeric sides emit canonical text (`3.5`, `7`); blank is `null`; select emits the option value or `null` |

## 5. Shared policy

- `resolvePairedSideEdit({ locked, accepted, proposed, type, min, max })` in `packages/emr-controller/src/l1-primitives.models.ts` returns `commit` (emit `next`, `null` = cleared), `draft` (keep text, never emit) or `locked` (restore `accepted`). `integer`/`decimal` call `resolveNumberInputEdit`; `text` commits any non-blank text unchanged.
- `resolvePairedSideOptions(side, common)`: `side ?? common ?? []`.
- React consumes it through `l1-inputs.logic.ts`, Lit imports the controller, Angular uses the mirror in `emr-inputs.logic.ts` (type-only controller imports). `emr-paired-input.logic.spec.ts` asserts the mirror matches the controller.
- New controller exports (additive): `resolvePairedSideEdit`, `resolvePairedSideOptions`, `EmrPairedSideType`, `EmrPairedSideEdit`. Nothing removed or renamed.

## 6. Evidence

- Unit: `packages/emr-controller/src/l1-paired-input.models.spec.ts`, `packages/emr-react/src/l1-paired-input.spec.ts`, `packages/emr-elements/src/l1-paired-input.spec.ts`, `packages/emr-ui/src/lib/primitives/emr-paired-input.logic.spec.ts` (parity plus source contract).
- Browser: `node tests/gallery-paired-input-audit.mjs` (1440 light, :3300 with the Angular iframe from :4200). Active Props added to the gallery: `firstType`, `secondType`, `bounds`, `firstOptions`, `firstError`, `secondError`, `blurs`.

| Scenario | Result (same in React, Lit, Angular) |
| --- | --- |
| OD integer, OS decimal, range 0 to 20: `abc`, `21`, `7.5`, `12`, then OS `x`, `2,5`, `-1` (typed per character) | od `6/6`, `2`, `7`, `12`, `12`; os `6/9`, `6/9`, `2.5`, `2.5` |
| Rejected `abc` on OD | only OD `aria-invalid`; blur restores `6/6`, clears `aria-invalid`, emits one blur |
| `firstError` set | only OD `aria-invalid`; OD `aria-describedby` set and an alert with the text; OS has neither |
| Clear OD then OS (decimal, integer) | `null` then `null`, inputs show empty |
| `inputType: select`, `firstOptions: []` | OD lists 0 options, OS lists the 12 shared |

## 7. Remaining

- Expo runtime not run (typecheck only).
- `labelHidden` still renders no hint or error text (the surrounding frame owns it), as before; the side `aria-invalid` and border still apply.
- A rejected draft marks the side `aria-invalid` but has no built-in message text (no i18n string was invented); hosts supply `firstError`/`secondError`.
- Select sides emit only on option choice; no min/max applies to them.

**Verdict:** PASS (web; Expo runtime unverified). One shared per-side policy now drives React Web, Lit and Angular and the gallery audit shows identical payloads, aria state and events.
