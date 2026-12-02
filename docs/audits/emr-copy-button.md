# Audit Report: `emr-copy-button`

- **Date:** 2026-12-02
- **Layer:** L1 (`primitives`)
- **Verdict:** OPEN. Web (React, Lit, Angular) passes and was independently verified by a second reviewer, who raised four findings that are fixed below. Expo Android runtime was run with a stub clipboard writer (see Follow-ups); the TalkBack announcement, a real `expo-clipboard` paste and iOS remain unverified, so sign-off stays open.
- **Verified Renderers:** React Web · Lit · Angular · Expo Android emulator (Expo Go, stub writer) · `pnpm check:react`
- Supersedes the 2026-11-19 PASS, which described `readOnly` and React `data-copied` that did not exist and treated any click as a successful copy.

## 1. Findings fixed (Bead emr-3f0.3.4)

| Finding | Before | Now |
| --- | --- | --- |
| React emitted `copied` despite a swallowed rejection | `writeText(...).catch(() => {})` then `setCopied(true)` | `copied` fires once, after the write resolves. A rejection, throw or `false` fires `copyFailed` (`onCopyFailed`) with `reason: 'rejected'`. |
| Lit did not await the promise | `void clipboard.writeText()` then `copied` | Same shared `runEmrClipboardCopy`. |
| Angular ignored `Clipboard.copy` `false` or missing service | `this.clipboard?.copy(text)` ignored | `false` reports `rejected`; no service reports `unavailable`. |
| Expo copied nothing | `Platform.OS === 'web'` guard, then `copied` anyway | No default provider. `clipboardWriter` supplies it (for example `expo-clipboard`); without it every copy reports `unavailable`. Native announces through `AccessibilityInfo`. |
| Control width changed with feedback | `Copy MRN` to `Copied` resized the button | Every feedback label is laid out at zero height so one width holds (measured 0px change). |
| Renderer parity | React icon gap 6px, Lit and Angular 8px; Lit and Angular 3px focus outline against React 2px inset | 8px gap everywhere (widths 119.9, 120.3 and 119.9px); 2px solid inset `-2px` focus in all three. |
| React data attributes | `data-copied` was silently dropped by react-native-web | Uses `dataSet`: `data-copied` and `data-copy-state` (`idle`, `copied`, `failed`) now render. |
| Gallery Usage position | Copy Button used the in-flow event log | Joins the out-of-flow Latest event region after Usage. |
| Review findings (independent web verification) | Native path untested; React used `??` for `ariaLabel` while Lit and Angular used `||`; a second identical outcome left the live region text unchanged | Native Android unit spec (`l1-copy-button.native.spec.ts`: no writer gives `unavailable` and announces `Copy failed`; a host writer announces `Copied`); `||` in all three with tests; each outcome renders a new status node (keyed in React and Lit, `@for` track in Angular) with no geometry change, covered by unit specs and the browser audit |
| `feedbackDurationMs=0` | Undocumented | Documented: keeps feedback until the next copy or `value`/`disabled` change. |

One failure contract is defined in [API conventions 2.5](../api-conventions.md#25-clipboard-actions-report-the-real-outcome) and the [catalog entry](../catalog/L1-primitives.md): `copyFailed` / `onCopyFailed` with `{ value, reason: 'unavailable' | 'rejected' }`, `failedLabel` (default `Copy failed`) with a close icon and danger border, one polite status announcement, and the same reset timer.

## 2. Per-prop and per-event evidence

Evidence: `node tests/gallery-copy-button-audit.mjs` (1440 and 390, light and dark, :3300 and :4200; passed), unit specs `packages/emr-controller/src/l1-primitives.models.spec.ts`, `packages/emr-elements/src/l1-copy-button.spec.ts`, `packages/emr-react/src/l1-copy-button.spec.ts`.

| Prop or event | Cases | React | Lit | Angular | Expo |
| --- | --- | --- | --- | --- | --- |
| `value` | clipboard read back equals `MRN-2026-0419`; empty disables; change supersedes a pending write | Verified (browser, unit) | Verified (browser, unit) | Verified (browser); supersession code-reviewed only | Typecheck only |
| `label`, `copiedLabel`, `failedLabel` | names `Copy MRN`, `Copied`, `Copy failed`; width unchanged within 1px | Verified | Verified | Verified | Typecheck only |
| `iconOnly` | 44x44 target, name kept, feedback does not resize | Verified | Verified | Verified | Typecheck only |
| `ariaLabel` | overrides the feedback name; empty falls back to the feedback label (`||` everywhere) | Unit | Unit | Source test | Not run |
| `variant` | primary, secondary, outline, ghost: equal fill; hover palette equal across renderers | Verified | Verified | Verified | Typecheck only |
| `size` | sm and md height 44, lg 48, equal font size, widths within 1px | Verified | Verified | Verified | Typecheck only |
| `feedbackDurationMs` | default 2000ms; a second copy at 1.4s resets 2066, 2070 and 2120ms later; `0` never resets (unit) | Verified | Verified | Browser default and restart only | Not run |
| `disabled` | native disabled, dimmed, programmatic click writes nothing and emits nothing | Verified | Verified | Verified | Typecheck only |
| `readOnly` | Inapplicable: copying does not mutate, so it is not a prop and does not gate copying | n/a | n/a | n/a | n/a |
| `clipboardWriter` | false, rejection and throw give `rejected`; missing gives `unavailable` (unit) | Unit | Unit | Source only (gallery uses CDK) | Android path simulated in unit (`Platform.OS = 'android'`); no device |
| `controlId`, `focused`, `blurred` | id applied; 2px inset focus in every renderer; Tab focus | Verified | Verified | Verified | Not run |
| `copied` | success by pointer, Enter, Space; clipboard read back; one event per effective copy | Verified | Verified (one event for three clicks with a pending write) | Verified | Not run |
| `copyFailed` | rejected write (React, Lit) and refused legacy copy (Angular): name `Copy failed`, danger border, 14px close icon, status text, clipboard unchanged, no `copied` | Verified | Verified | Verified | Not run |

Cross-cutting browser results: Usage section and all previews moved by 0px (tolerance 1px, document coordinates) for success, failure and icon-only copy; the Latest event region stays out of flow; a repeated success adds a status node in every renderer; axe (`button-name`, `aria-hidden-focus`, `aria-valid-attr-value`, `color-contrast`, `aria-allowed-attr`) reported zero violations in both themes and widths; `type="button"`; Inter Variable at equal font size.

## 3. Website and registry docs
- [x] `component-api-manifest.ts`, registry, usage excerpts, catalog entry, `catalog.manifest.ts` and Component Docs guidance regenerated for `failedLabel`, `clipboardWriter` and `copyFailed`.
- [x] Gallery cards and the Angular preview log `copyFailed` / `onCopyFailed`.

## 4. Component interaction rules
- [x] Stable control, sibling and Usage geometry while feedback shows.
- [x] Accepted, rejected, delayed and superseded writes, locked inputs.

## 5. Follow-ups
- **Expo Android runtime (2026-12-03, Pixel-class emulator API 36, 420dpi, Expo Go 58.0.5, Metro :8095, `uiautomator dump` evidence).** Harness addition: `packages/emr-react/harness/expo/copy-text-probe.tsx` (tab `Copy/Text` in `index.tsx`, harness only). `expo-clipboard` is not a dependency, so the writer is a stub (sets a visible `clip:` line), a rejecting stub, a `false` stub, or absent.
  - PASS: success writer shows `Copied`, accessible name `Copied`, `clip: MRN-0042`, one `copied`; resets to `Copy` after `feedbackDurationMs` (3000ms probe value). No writer: `Copy failed`, one `copyFailed unavailable`, no `copied`. Rejecting writer: `copyFailed rejected`. `false` writer: `copyFailed rejected`, `clip` unchanged. Disabled: `enabled=false`, a tap emits nothing. Class `android.widget.Button` (role button). Height 126px = 48dp at 420dpi (>= 44dp); icon-only 126x126px, accessible name `Copy MRN` kept.
  - PASS: geometry. Button bounds `[42,x][345,y]` identical in idle, `Copied` and `Copy failed`; the neighbour button bounds (`[366,..][637,..]`) did not move. At font scale 2.0 the button stayed `[42,..][502,..]` in all three states and the neighbour at `[523,..]`.
  - PASS: light and dark render (screenshot: green `Copied`, red `Copy failed`, themed border and text).
  - Rapid taps: two taps on the no-writer button gave two `copyFailed`; three taps in one `adb shell` on the success button gave two `copied` (the third landed before the previous write settled and was superseded, or was dropped by `input tap` pacing; never more outcomes than taps, never a duplicate for one tap). Not a strict proof of the supersession rule on device.
  - UNVERIFIED: `AccessibilityInfo.announceForAccessibility` delivery (TalkBack not run; only the accessible-name change to `Copied` / `Copy failed` is observed in the dump); pasted text from a real `expo-clipboard` (not installed, no new dependencies); iOS.
  - No Expo-specific defect found for Copy Button.
- Angular supersession of a pending write is verified by code review and the shared helper tests only: the CDK writer is synchronous and zone.js flushes per event, so the gallery cannot stage a slow write there. The `clipboardWriter` input exists for hosts that need it.
- Angular uses the CDK writer (`execCommand`). In an insecure context it can succeed where React and Lit report `rejected` or fall back to `execCommand` themselves; hosts can pass `clipboardWriter` to make behavior uniform.
- The old stale `public/angular/browser` static build was not regenerated (already out of date before this change).
