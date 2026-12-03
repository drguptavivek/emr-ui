# Audit Report: `emr-date-input`

- **Date:** 2026-12-03
- **Bead:** emr-3f0.2.5
- **Layer:** L1
- **Verdict:** PASS (implementer evidence from `tests/gallery-date-input-audit.mjs`; component-verifier sign-off pending)
- **Verified Renderers:** Angular · React Web · Lit Web Component (Expo typechecks only)
- **Benchmark:** Ant Design DatePicker (typed input plus calendar, `allowClear`, `minDate`/`maxDate`, `onFocus`/`onBlur`/`onChange`, caller-sized width)

## 1. Findings fixed
- **Hook order.** `EmrDateInput` already called `useEmrLabels` unconditionally in this tree (`useControl`, then `useEmrLabels()`, then `p.displayFormat ?? dateFormat`), so no hook error reproduced. The call order is now documented in the component and pinned by `l1-date-input.spec.ts`, which renders the component and toggles `displayFormat` between set and unset (and the labels provider's `dateFormat`) with `console.error` asserted silent.
- **Different defaults.** Lit defaulted to `yyyy-mm-dd`; React and Angular to `dd-mm-yyyy`. All three now show `dd-mm-yyyy` when `displayFormat` is unset (`EMR_DATE_INPUT_DEFAULT_FORMAT`). React still lets the labels provider's `dateFormat` change the unset default.
- **Different month/year text.** Angular showed `YYYY-MM` / `YYYY` and the placeholder `YYYY-MM`, ignoring `displayFormat`; React and Lit narrowed it. All three now use `resolveDateInputFormat` (month: `mm-yyyy` or `yyyy-mm`, year: `yyyy`) for text, placeholder and parsing.
- **Different parsers.** Three parse/format/bounds copies disagreed (Lit accepted canonical ISO text, React did not; Angular could not read bare digits or month/year text in display order and offered four formats). One policy now lives in `emr-controller` `l1-primitives.models.ts` (`parseDateInputText`, `formatDateInputText`, `sanitizeDateInputText`, `isDateInputOutOfBounds`, `resolveDateInputEdit`), re-used by React and Lit and mirrored in `emr-inputs.logic.ts` (parity spec).
- **Different calendar props.** `clearable` and `cleared` were Angular-only for dates; `size`, `fullWidth`, `onBlur`, `onSubmit` and `onCleared` were missing in React; Lit lacked `clearable`/`cleared`. All three expose `value, min, max, precision, displayFormat, size, fullWidth, clearable` plus valueChange / cleared / focused / blurred / submitted.
- **Draft on blur.** React kept a rejected half-typed date on screen; Lit and Angular restored the accepted text. React dates now restore on blur (React times keep their flagged draft, unchanged).
- **Enter.** React emitted `onSubmit` on a read-only control and blurred the field on web Enter; both fixed (submit only while editable, web keeps focus).
- **Accessible name.** React named the field `<label>, required` (via `aria-labelledby` to the chrome label) and set no `aria-required`; Lit and Angular name it by the label and set `aria-required`. React matches now.
- **Width.** Angular `clearable` widened by 36px, React ignored `fullWidth` (always 100%). One `resolveDateInputMaxWidth` (224 day, 180 month, 140 year, +36 with Clear) now drives all three.

## 2. Evidence (`node tests/gallery-date-input-audit.mjs`, gallery :3300 + Angular :4200)
Every scenario runs per renderer against a fresh gallery state and must equal both the expected sequence and the other renderers:
- [x] Default display: unset `displayFormat` is `dd-mm-yyyy`; month `mm-yyyy`; year `yyyy`; explicit `yyyy-mm-dd`, `mm/dd/yyyy`; back to unset.
- [x] Typed, cleared: `05-11-2026`, bare digits `01122026`, canonical `2026-12-25`, blank to `null`; `31-02-2026` and `12-1` never emit; blur restores the accepted text.
- [x] Out of range (min/max 2026-10-01..31): `15-11-2026` and `30-09-2026` never emit, `01-10-2026` and `31-10-2026` do. Calendar (Lit, Angular): out-of-range days and Today are disabled, forced clicks are ignored, an in-range pick emits.
- [x] Clear: button present only with a value and an editable control; emits `valueChange(null)` then `cleared` once.
- [x] Locked (`readOnly`): typing, Enter and the picker do nothing.
- [x] Events: focus, input (value change), Enter (`submitted`) and blur (`blurred`) counts identical; Enter does not blur.
- [x] Accessible names: field named by the label alone with and without `required`, `Choose date` and `Clear <label>` buttons.
- [x] Width of the bare control at 1440 and 390 (default fills the container; `fullWidth=false` stops at 224/180/140, 260 with Clear; never wider than the viewport). Measured with no gallery width rule: Angular on its standalone page and Lit as a bare element in a fixed-width div, both with the gallery stylesheet's `[data-emr-preview]` cap removed; React Web has no standalone page, so it is measured in the gallery card with the same cap removed.

## 3. Light/Dark, 390px visuals, website docs
- Unchanged from the 2026-11-18 audit (44px targets, focus, tokens, `390px` layout); only width and the Clear button were re-measured above.
- Active Props now drive `displayFormat` (incl. `default`), `precision`, `size`, `fullWidth`, `clearable`, `range`, `required`, `readOnly`, `disabled` and the event counters; `component-api-manifest.ts` regenerated.

## 4. Follow-ups
- The React Web calendar popover (an RN-web `Modal`) does not mount under headless Chromium: `aria-expanded` flips to `true` but no dialog reaches the DOM. Reproduced against a clean `HEAD`, so it is not caused by this bead; the calendar-pick scenario therefore compares Lit and Angular only. Verify in a headed browser and track separately.
- Behaviour changes to flag: Lit default order is now `dd-mm-yyyy` (L2/L3 Lit fields that omitted `displayFormat` change from ISO order to day-first); Angular month/year text is now `mm-yyyy`/`yyyy` and its `displayFormat` input accepts the full `EmrDateInputFormat` set.
