# Audit Report for `emr-button`

- **Date** 2026-11-21
- **Layer** L1 · Buttons and actions
- **Verdict** PASS for the web and Expo simulator audit.
- **Renderers** React Web, Lit, and Angular in Chromium. Expo Go on iOS and Android simulators.
- **Evidence** Run `EMR_AUDIT_EVIDENCE_DIR=/tmp/emr-button-evidence node tests/gallery-button-audit.mjs` from the repository root. The runner emits per-case JSON including resolved styles and can capture screenshots of the three implementations.

## Public props

| Prop | Default and case | React | Lit | Angular |
| --- | --- | --- | --- | --- |
| `variant` | Primary by default. Exercise primary, secondary, outline, ghost, and danger in light and dark. | Idle fill and foreground match. | Idle fill and foreground match. | Idle and hover colors match. |
| `size` | Medium by default. Small, medium, and large measured 44px, 44px, and 48px high, with 13px, 14px, and 16px text. | `sm/md/lg` | `sm/md/lg` | `sm/md/lg` with existing size aliases. |
| `shape` | Default and pill at every size. | Default and pill rendered. | Default and pill rendered. | Default and pill rendered. |
| `block` | False by default. True fills the available stage. | Within 1 CSS pixel of host width at both viewports. | Same. | Same. |
| `pressed` | Omitted by default. Explicit false and true set the respective toggle state. | Attribute and primary pressed tint match. | Same. | Same. |
| `disabled` | False by default. Danger with disabled set. | Activation suppressed, 0.52 opacity. | Same. | Same. |
| `loading` | False by default. Danger with loading set. | Busy and disabled, accessible name retained, spinner centered. | Same. | Same. |
| `type` | Default button, submit, and reset in a real form. | **Verified.** The HTML button performs validation, submit, and reset. | **Verified.** A hidden native submitter preserves browser form behavior without adding a tab stop. | **Verified.** The inner HTML button performs native submit and reset. |
| `controlId` | Supply distinctive IDs. | Verified on the visible button. | Verified on the visible shadow button. | Verified on the visible button. |
| `ariaLabel` / `accessibilityLabel` | Override the visible label. | Verified. Canonical `ariaLabel` takes precedence over the React alias. | Verified on the focused shadow button. | Verified on the HTML button. |
| `label` / content | Compare a visible text label and renderer composition. | `label` and children verified with text and decorative icons. | `label` and default slot verified. | Projected text and decorative icons verified. |
| `small` | React compatibility alias used when `size` is omitted. | Verified. `small` resolves to `sm` when size is omitted. Explicit `size` takes precedence. | Use `size="sm"`. | Use `size="small"`. |
| `expanded` | Omitted by default. The form contract checks true and false. | Verified on the actual button. | Verified on the actual button. | Verified on the actual button. |

Visible text and dimensions came from the gallery fixture. The form, ID and accessible-name findings came from Chromium probes that mounted the actual React and Lit packages and the Angular component compiled with ngc. The original form probes used each renderer in a real form. The three-renderer regression runner `node tests/button-form-contract.mjs` also exercises validation, pointer and keyboard activation, implicit Enter, reset, fieldset disable, and dynamic type. A text-only localized label wraps at 160px and 250px without horizontal overflow and has identical bounds in all three renderers. The same runner verifies short and long localized labels with leading and trailing icons, RTL placement, exact names, equal geometry and keyboard activation. It measured 72 matched cases and six focused axe scans passed without violations or incomplete checks.

## Events and interaction

| Event or case | React | Lit | Angular | Evidence |
| --- | --- | --- | --- | --- |
| Activation | `onPress()` | `clicked` composed and bubbling `CustomEvent` with no application payload | `clicked(MouseEvent)` | Gallery hosts update the accepted count and optional pressed state. Each implementation advanced the shared count by one for pointer, Enter and Space in every matrix case. |
| Focus | `onFocus()` | `focused` composed and bubbling `CustomEvent` | `focused()` | Each button receives keyboard focus and resolves to a 2px inset outline. The shared form contract verifies the raw focus event count in all three renderers. |
| Blur | `onBlur()` | `blurred` composed and bubbling `CustomEvent` | `blurred()` | The shared form contract verifies the raw blur event count in all three renderers. |
| Native form effects | Verified. | Verified. | Verified for submit and reset. | All three regression cases include constraint validation, one browser submitter, and disabled/loading suppression. |
| Host-owned state | Gallery updates the controlled state from the event. | Same. | Same. | Explicit false/true ARIA remains synchronized on activation. The standalone contract proves that a rejected press leaves the supplied value unchanged and a later host update sets the pressed state. Releasing a held pointer outside cancels the activation. Replacing the supplied pressed value updates rendering and the accessible state without emitting an additional press. |

## Visual and layout evidence

- Stock light and dark at 1440px and 390px all resolved to Inter Variable at 14px and weight 700, with `cv05/cv08/ss03`, tabular digits, and 20.3px line height. The default button width matched at 159.828px in every renderer.
- Settled hover fill, text and border matched for all five variants. The custom brand `#365C9A` changed the primary foreground to RGB 54, 92, 154 in every renderer at 390px.
- Small and large variants, both shapes, and full-width layout were exercised. Loading preserved the button's width and height and retained its accessible name. The 16×16px spinner remained static under reduced motion in all three. The five-case matrix captured 75 actual held-pointer palette comparisons and 140 geometry comparisons. All gated control, adjacent preview, and iframe dimensions stayed stable, including loading and updates with a stable label. The 9→10 sample count added 9.05px to the host-supplied label in each renderer. Gallery feedback now follows Usage and the API docs. Usage moved 0 CSS pixels across 145 checks, including immediate first action, repeated activation, and feedback wrapping. A separate stress run reached 320px.
- Read-only, invalid, warning, and overlay placement are inapplicable to the Button primitive. The host determines whether an action is available. Disclosure triggers and compound buttons have their own placement contracts.

## Expo runtime

Expo Go SDK 58 ran on the iPhone 17e simulator (iOS 26.5) and a separate Pixel 6 emulator (Android 13). The native accessibility hierarchies exposed exact visible names for leading/trailing icon compositions, explicit and preset Icon Button names, named busy controls, and disabled or checked states. Touch emitted the exact expected host actions and no disabled or busy action. Android Tab focused both Button and Icon Button and Enter activated each. At 160% Android text size and iOS Accessibility Large, the labels wrapped inside the 210-point host and the decorative icons remained visible at their declared size. The iOS evidence comes from the simulator accessibility tree and touch flow. Spoken VoiceOver on a physical iPhone was outside this run. [Apple testing guidance](https://developer.apple.com/documentation/accessibility/performing-accessibility-testing-for-your-app) · [iOS scaled capture](/tmp/emr-native-closeout/ios/.maestro/tests/2026-11-21_104053/ios-final-large/takeScreenshot/composed-ios-final-accessibility-large.png) · [Android scaled capture](/tmp/emr-native-closeout/android-large-ready.png) · [Android keyboard results](/tmp/emr-native-closeout/android-keyboard.log)

## Peer capabilities and decisions

| Capability | EMR finding or decision |
| --- | --- |
| Standard, outline, secondary, ghost, destructive/danger, full width, and three regular sizes | Covered by the EMR palette and sizes. Use Icon Button for icon actions and keep the shared minimum 44px activation target. The general Button offers default and pill shapes. [shadcn Button](https://ui.shadcn.com/docs/components/radix/button) · [Ant Design Button](https://ant.design/components/button/#api) |
| Native form actions, ID and accessible-name props | Applicable to EMR and required for interchangeable form actions. Real form behavior, naming, and identity are now verified in the focused browser cases. [Ant Button API](https://ant.design/components/button/#api) |
| Label with start/end icon, RTL, and accessible icon-only actions | Verified both logical positions through React children, Angular projection, and the Lit default slot in LTR and RTL. Keep decorative SVGs hidden from assistive technology and opt the glyph out of flex shrinking. [shadcn Button examples](https://ui.shadcn.com/docs/components/radix/button) · [Ant Button icon placement](https://ant.design/components/button/#icon-placement) |
| Link rendering and composition | shadcn's Radix variant offers `asChild`; its Base UI docs use a styled anchor for link semantics. Ant supports `href` and `target`. Navigation is a semantic link and falls outside this action primitive. Grouped actions belong to the container or Split Button audit. [shadcn Radix Button](https://ui.shadcn.com/docs/components/radix/button#as-child) · [shadcn Base Button](https://ui.shadcn.com/docs/components/base/button#as-link) · [Ant Button API](https://ant.design/components/button/#api) |
| Controlled loading, delay, custom loader | Boolean loading and inert activation are applicable and supported. Ant tests delayed, customized, and cancelled loaders as well as click suppression. The host owns loading delay and cancellation through the supplied value. The component uses the shared spinner and retains the accessible name. For complex native loading content, the host supplies an explicit `ariaLabel`. [Ant Button tests](https://github.com/ant-design/ant-design/blob/master/components/button/__tests__/index.test.tsx#L143-L235) |
| Independent tone/style, theme overrides, and locale features | Ant's color × variant matrix, dashed/text styles, waves, and two-Han-character spacing are EMR design or localization decisions. EMR uses shared semantic tokens, gallery theme customization, and the product typography. RTL and long German and Arabic labels were exercised. [Ant Button API](https://ant.design/components/button/#api) · [Ant Button localization tests](https://github.com/ant-design/ant-design/blob/master/components/button/__tests__/index.test.tsx#L47-L129) |

Local tracking is in `emr-3f0.3.1`. The ordered matrix records the first-pair sign-off. [Standing rules](../COMPONENT_DESIGN_WORKFLOW.md) · [Ordered matrix](renderer-preview-matrix.csv)
