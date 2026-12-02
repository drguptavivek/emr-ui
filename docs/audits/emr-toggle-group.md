# Audit Report for `emr-toggle-group`

- **Date** 2026-11-21
- **Layer** L1
- **Verdict** FAIL. Layout regression checks passed. Selection contracts and visual parity remain open.
- **Renderers** React Web, Lit, and Angular
- **Evidence** `node tests/gallery-parity-layout.mjs` with the gallery on port 3300 and Angular preview on port 4200. Chromium checked 1440px light and 390px dark. Coverage includes horizontal and grid layouts with all three label placements and visible On/Off captions.

| Public prop | Case and evidence | Result |
| --- | --- | --- |
| `controlId` | React and Lit have explicit fixture IDs. Angular uses a generated ID. Association checks for supplied and fallback IDs remain open. | Pending |
| `label` | Communication preferences rendered across all three. | Verified for fixture |
| `ariaLabel` | Custom name and naming fallback need browser checks. Source fallbacks differ when the visible label is absent. | Gap |
| `labelHidden` | The fixture uses the default visible label. Check focus, count, and Clear alignment with a hidden label. | Pending |
| `options` | Five switches render two group headings, descriptions, badges, a phone icon, read-only SMS, and disabled Fax. Individual locked actions and exact colors remain open. | Partly verified |
| `value` | Lit covers the array alias. Compare scalar and null single-mode bindings in all renderers. | Pending |
| `values` | Controlled multi-selection synchronized after clicks driven from each renderer. | Verified for fixture |
| `multiple` | Browser checks covered multi-selection. Single-mode event payloads differ. | Gap |
| `allowEmpty` | The default true case was used. False has controller coverage and needs renderer checks. | Partly verified |
| `orientation` | Vertical, horizontal, and grid passed selection and containment checks. | Verified for fixture |
| `columns` | Default two-column grid uses one column in a narrow container. Custom counts and gallery bindings remain open. | Partly verified |
| `variant` | Tile and inline were exercised. Card and the standard alias have source or unit evidence. | Partly verified |
| `size` | Medium was measured. Small needs visual coverage. React also accepts large. | Gap |
| `labelPlacement` | Start, end, and space-between passed for inline horizontal and grid layouts in all three. | Verified for fixture |
| `showStateLabels` | Off in the default fixture and on in the layout matrix. Position stayed stable when the caption changed. | Verified for fixture |
| `onLabel` | Default On was measured. Exercise custom long labels. | Partly verified |
| `offLabel` | Default Off was measured. Exercise custom long labels. | Partly verified |
| `showSelectAll` | All three drove Enable all without moving sibling previews. Hide and mixed states need browser checks. | Partly verified |
| `selectAllLabel` | Default Enable all was exercised. Custom label needs a case. | Partly verified |
| `exclusiveValues` | The fixture supplies the opt-out value. Controller and Lit tests cover exclusivity and preservation of locked selections. | Pending visual |
| `minSelections` | The controller has a validation helper. The declared prop has no renderer effect. | Gap |
| `maxSelections` | Lit and controller tests cover a cap of two. Compare capped styling and rejected changes in all renderers. | Pending visual |
| `showSelectionCount` | The visible count stayed in its row during selection and clearing. Hiding the count needs a case. | Partly verified |
| `clearable` | Clear kept its slot while changing enabled state across all three. Test omission when false. | Partly verified |
| `clearLabel` | Default Clear was exercised. Custom label needs a case. | Partly verified |
| `required` | Default false was used. Required cue and validation need checks. | Pending |
| `readOnly` | Individual SMS is locked. Group lock semantics and presentation need checks. | Pending |
| `disabled` | Disabled Fax is visible. Group disabled semantics and presentation need checks. | Pending |
| `invalid` | Default false was used. Compare invalid borders and announcements. | Pending |
| `hint` | Empty default was used. Compare nonempty hint with concurrent messages. | Pending |
| `warning` | React fixture tests cover warning text. Compare warnings and precedence visually. | Pending |
| `error` | React and Angular stack concurrent messages. Lit shows the highest-priority message. | Gap |

Selection, Clear, and state label changes preserve measured option and preview geometry in the tested cases. Small spacing differences remain between renderers. For single selection, Angular emits an array through `valueChange`, while React and Lit emit a scalar or null. Angular omits the `cleared` event on deselecting the last single option. Verify exact event counts and focus transitions as part of sign-off.

[Audit workflow](../COMPONENT_DESIGN_WORKFLOW.md) · [Foundation and layout audit](foundations-layout-parity.md)
