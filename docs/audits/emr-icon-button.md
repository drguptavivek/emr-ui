# Audit Report for `emr-icon-button`

- **Date** 2026-11-21
- **Layer** L1
- **Renderers** React Web, Lit, Angular, and Expo
- **Verdict** PASS for the web and Expo simulator audit.
- **Evidence** `EMR_AUDIT_EVIDENCE_DIR=/tmp/emr-icon-button-evidence node tests/gallery-icon-button-audit.mjs` checks React Web, Lit, and Angular at 1440 and 390 CSS px in light, dark, and a custom profile. It optionally captures pressed and loading states. `node scripts/generate-icon-button-glyphs.mjs --check` compares the checked-in Angular and Lit glyph mirrors with the UI source.

## Props and content

| Public prop or content | Case and evidence |
| --- | --- |
| `controlId` | The fixture supplies a distinct ID to the internal button in all three renderers. The browser checks each ID. All three omit the ID when the caller omits it. |
| `action` | The browser compares accessible name and SVG geometry for edit, add, view, delete, copy, move-up, move-down, hide, unhide, play, and pause. The preset supplies the icon, accessible name, and default variant. Delete defaults to danger. The host handles action intent. |
| `ariaLabel` | “Edit encounter note” overrides the preset label in all three. The gallery also exercises the preset label fallback. Actionless mode retains the same explicit accessible name in all three. All three fall back to the preset name for an empty label. Supply an explicit accessible name when omitting the action preset. |
| `icon` | The audit compares the paths, stroke attributes, and accessibility flags for each preset and a calendar override. An unrecognized explicit `edit` glyph renders as clipped decorative text while the action remains named Edit. Built-in glyph path data lives in the UI layer. |
| `children` or projected content | A caller-supplied star replaces the preset SVG in React children, the Lit slot, and Angular projection. Each renderer retains the button name and accepts a click on the projected glyph. |
| `variant` | The browser tests primary, secondary, outline, ghost, and danger at rest, hover, pointer-held, and controlled pressed. Holding the pointer leaves bounds stable. The selected border, fill, and glyph stroke use the EMR theme. |
| `size` | `sm`, `md`, and `lg` use 44, 44, and 48 px square targets with 16, 18, and 22 px glyphs. The browser checks both dimensions and glyph widths. The custom touch profile uses 48 px targets at all sizes. Compact density keeps the 44 px minimum. |
| `pressed` | Omitted, false, and true are separate states. True is visually persistent and retains the accessible name. The host owns the toggle value. |
| `loading` | The native button is disabled and reports busy. The decorative 16 px spinner is centered, respects reduced motion, and leaves the button dimensions and accessible name stable. |
| `disabled` | The browser checks a stable target and 0.52 opacity, and verifies activation is suppressed while disabled. |
| `type` | All three web renderers expose button, submit, and reset. A real form receives exactly one submit with a form-owned submitter or one reset that restores the input. A plain button preserves form data. The disabled fieldset and busy cases suppress clicks and submission. Expo retains Pressable semantics. |

## Events and interaction

| Public event | Case and evidence |
| --- | --- |
| React `onActionRequested`, Lit `actionRequested`, Angular `actionRequested` | The Edit fixture records the exact emitted action value and one event per renderer for pointer and keyboard activation. Disabled and busy buttons suppress activation. The actionless case emits no action payload. A Lit unit test separately asserts the Delete payload. |
| React `onPress`, Lit `clicked`, Angular `clicked` | The browser counts one base event per pointer and keyboard activation and one per actionless activation. Disabled and busy states suppress both real and synthetic click delivery into the callback. |

The browser checks the same 2 px inset outline on focus. The custom Surgical Teal profile also checks soft 12 px corners, a purple focus/selected border and glyph stroke, and a teal selected fill. These components declare no public focused or blurred event. The rendered icon and spinner are decorative, and the action name supplies the accessible button name. The composed browser fixture verified 12 named Icon Button cases. The 42 Usage geometry comparisons measured 0 CSS pixels of movement, including first and repeated activation.

## Peer capabilities

- shadcn/ui provides icon sizes, arbitrary child icons, a composed spinner, rounded styling, and Radix `asChild` composition. EMR covers the compact icon action with an explicit name, an EMR token palette, 44 px minimum targets, and a controlled busy state. Smaller targets are excluded by the EMR touch target rule. The projected star validates caller-supplied content. Semantic link composition remains separate from this native action role. [shadcn/ui Button](https://ui.shadcn.com/docs/components/radix/button)
- Ant Design covers an icon node, selectable shapes, submit/reset `htmlType`, link destinations, and configurable loading delay or icon. Equivalent caller-supplied icon content and actual form semantics passed. Icon placement, block width, and labelled button layouts belong to the regular Button. Alternate shape and custom spinner timing would add capabilities to the current fixed-square contract. [Ant Design Button](https://ant.design/components/button/)

The public source export is `EmrIconButton` in each package. Expo native type-check and bundle resolution succeeded, and the native bundle resolves to Pressable.

## Expo runtime

Expo Go SDK 58 ran on the iPhone 17e simulator (iOS 26.5) and a separate Pixel 6 emulator (Android 13). The native accessibility hierarchies exposed exact visible names for leading/trailing icon compositions, explicit and preset Icon Button names, named busy controls, and disabled or checked states. Touch emitted the exact expected host actions and no disabled or busy action. Android Tab focused both Button and Icon Button and Enter activated each. At 160% Android text size and iOS Accessibility Large, the labels wrapped inside the 210-point host and the decorative icons remained visible at their declared size. The iOS evidence comes from the simulator accessibility tree and touch flow. Spoken VoiceOver on a physical iPhone was outside this run. [Apple testing guidance](https://developer.apple.com/documentation/accessibility/performing-accessibility-testing-for-your-app) · [iOS scaled capture](/tmp/emr-native-closeout/ios/.maestro/tests/2026-11-21_104053/ios-final-large/takeScreenshot/composed-ios-final-accessibility-large.png) · [Android scaled capture](/tmp/emr-native-closeout/android-large-ready.png) · [Android keyboard results](/tmp/emr-native-closeout/android-keyboard.log)

See the [audit rules](../COMPONENT_DESIGN_WORKFLOW.md) and [ordered preview matrix](renderer-preview-matrix.csv).
