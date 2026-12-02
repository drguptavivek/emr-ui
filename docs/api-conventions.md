# EMR component API conventions

Binding contract for the EMR component catalog. The Angular catalog tests enforce package-specific declarations. Renderer audits verify the shared contract and platform behavior.

Use the [component layer rules](component-layers.md) to classify a component before applying these API conventions.

The library's architecture is *controlled components*: a component renders an immutable
view model and emits typed intents. It never owns domain state. Every rule below follows
from that single premise — where a name implies ownership, it is wrong.

---

## Component names and platform bindings

Use one public name per component, in the form `Emr<MeaningfulName>`. Export the same name from each package. Use the lower-case `emr-` tag in HTML templates. Move existing names to this convention within their audit batch.

| Surface | Button usage |
| --- | --- |
| React Web and Expo | Import `EmrButton` from `@drguptavivek/emr-react` and use `<EmrButton>`. |
| Angular | Import `EmrButton` from `@drguptavivek/emr-ui` in the standalone imports and use `<emr-button>` in the HTML template. |
| Lit | Use `<emr-button>` after registration. Direct TypeScript imports use `EmrButton` from `@drguptavivek/emr-elements`. |

Give interactions stable names and typed payloads. An input change uses React and Expo `onValueChange(next)`, Angular `(valueChange)`, and a Lit `valueChange` event with `next` in `detail`. Structural and clinical actions map the same typed intent into each framework. Keep package and JSX names stable when a platform-specific file implements the rendering.

HTML form submission and browser hover apply to web. On Expo, activation uses native touch and accessibility and gives the host the action through `onPress`. Provide equivalent input and selection behavior through the native control. Scope browser-specific props in the API and usage examples.

For supplementary tooltip text (`EmrTooltip` / `emr-tooltip`), the host or controller owns `content`, while each renderer binds the accessibility relationship directly onto the interactive trigger rather than an outer wrapper:
- **React Web, Angular, and Lit**: attach `aria-describedby` onto the focused/focusable control (using a same-tree description target when crossing custom-element shadow boundaries in Lit), open on hover, keyboard focus, or touch long-press, persist while hovered, dismiss on `Escape`, and flip/clamp at viewport edges.
- **Expo (iOS and Android)**: expose the tooltip text on the native trigger via `accessibilityHint` (falling back to `accessibilityLabel` when the trigger has no label of its own) and toggle the visual tooltip on native `onLongPress`, because hover and DOM `aria-describedby` do not exist on native mobile platforms.

See [React Native platform-specific code](https://reactnative.dev/docs/platform-specific-code), [Expo web guidance](https://docs.expo.dev/workflow/web/), [Angular component selectors](https://angular.dev/guide/components/selectors), and [Lit component definition](https://lit.dev/docs/components/defining/).

## 1. Inputs

### 1.1 The view model is always `model`

```ts
@Input({ required: true }) model!: TViewModel;
```

One name, every layer. `model` is the immutable snapshot the component renders.

Retired names and their replacements:

| Was | Now | Components affected |
|---|---|---|
| `state` | `model` | PatientList, FavouritesPanel, HierarchyOrderPicker, DocumentUploadQueue, PatientDocuments |
| `view` | `model` | DocumentViewer, PacChecklist, StagedChecklist |
| `patient` | `model` | PatientBanner |
| `order` | `model` | OrderDetails |
| `result` | `model` | DiagnosticResultSummary |

`state` was rejected because it implies the component owns the data, which is exactly what
this architecture forbids. Domain-specific names (`patient`, `order`, `result`) hide the
shared pattern and do not scale.

### 1.2 Schema-driven components take `definition` + `model`

Where a component is driven by a *shape* as well as *data*, the two are separate inputs.
Definitions are typically static; values change on every keystroke. Folding them together
would force controllers to rebuild the whole object per edit.

```ts
@Input({ required: true }) definition!: TDefinition;   // what fields exist
@Input()                   model?: TValues;            // what has been entered
```

| Component | Was | Now |
|---|---|---|
| `EmrClinicalMatrix` | `schema` + `values` | `definition` + `model` |
| `EmrTypedField` | `field` + `state` | `definition` + `model` |
| `EmrRepeatableGroup` | `group` + `items` | `definition` + `model` |

### 1.3 Identity inputs — exactly three, each with a distinct job

| Name | Use | Layer |
|---|---|---|
| `controlId` | the id of the one form control the component renders | L1, L2 |
| `headingId` | the id of the component's region heading, for `aria-labelledby` | L3, L4, L6 |
| `idPrefix` | namespace for a component that generates many ids | any |

Retired: `inputId` → `controlId`; `titleId` → `headingId`; `detailsId` → derived from `idPrefix`.

### 1.4 Boolean state

| Name | Meaning | Where |
|---|---|---|
| `readOnly` | value is visible but not editable | L1/L2 as a plain input; L3/L4/L6 as a field on `model` |
| `disabled` | control is inoperable | **L1/L2 only** |
| `required` | value must be supplied | L1/L2 only |

`readOnly` must never be both an input and a model field on the same component. The
setter-OR'd-with-model pattern in `EmrFieldGenerator`, `EmrTemplateComposer` and
`EmrTemplatePreview` is retired: at L6 it lives on `model` alone.

`disabled` is forbidden above L2. A controlled component's operability is a property of
its view model, not a separate binding that can contradict it.

---

### 1.5 `labelHidden` is chromeless

`labelHidden` hides the visible label only. The label stays as the control's accessible name (`aria-label`), a counter that belongs to the control stays visible, and `aria-invalid` and the invalid border remain. The hint, warning and error text are **not rendered**, and `aria-describedby` does not point at them. The surrounding L2 frame or L3 cell that hid the label owns that text: it renders the error and links it to the control. Use it only inside such a frame; a standalone control keeps its label. `EmrTextInput` is the reference; other components list any deviation in their audit.

---

## 2. Outputs

### 2.1 L3, L4 and L6 emit exactly one `intent`

```ts
@Output() readonly intent = new EventEmitter<TIntent>();
```

Every user action becomes a member of one discriminated union. Adding an interaction
means adding a union member, not a new output — so a consumer's `(intent)` handler keeps
compiling and the controller stays the single place that decides what an action means.

Retired ad-hoc outputs, folded into their component's intent union:

| Component | Was | Becomes intent member |
|---|---|---|
| `EmrClinicalList` (+4 domain lists) | `action` | `ClinicalListIntent` |
| `EmrOrderDetails` | `detailChanged`, `removeRequested` | `OrderDetailsIntent` |
| `EmrTimeline` | `eventSelected` | `TimelineIntent` |
| `EmrPatientBanner` | `expandedChangeRequested` | `PatientBannerIntent` |
| `EmrLeftNav` | `collapseToggled`, `itemSelected`, `itemExpansionRequested` | `LeftNavIntent` |
| `EmrRightFlyout` | `closeRequested`, `backRequested` | `RightFlyoutIntent` |
| `EmrSectionCard` | `toggleRequested` | `SectionCardIntent` |
| `EmrAppShell` | — (none today) | `AppShellIntent` when it gains one |

Application chrome (shell, nav, flyout) is included deliberately: it is controlled by the
same contract, and exempting it would leave the rule with an arbitrary boundary.

### 2.2 L1 mechanical changes and L2 field actions

L1 controls emit mechanical changes such as `valueChange`, `checkedChange`,
`unitChange`, `firstValueChange`, and `secondValueChange`. They can also emit interaction
events, such as focus or a request to search. Angular two-way binding uses the
`<prop>Change` output paired with that input.

L2 fields use `valueChange` when a replacement field value is sufficient. When the
controller must distinguish field actions, such as editing one side, clearing a value,
changing assessment status, or removing a coded concept, use one typed `intent` channel
for those actions. `EmrPairedField` and `EmrCodedInput` are examples. Choose one
canonical channel per action and keep it consistent across renderers. Preserve existing
public bindings during migration.

### 2.3 Event naming — tense carries meaning

| Suffix | Meaning | Example |
|---|---|---|
| `<prop>Change` | this value changed; partner for `[(prop)]` | `valueChange`, `unitChange` |
| past tense verb | a DOM event passed through unchanged | `clicked`, `blurred`, `focused` |
| `native<Thing>` | a non-serializable browser object escaping the intent channel | `nativeFilesSelected` |

Retired: the `-Changed` past-tense form (`tabChanged`, `queryChanged`, `detailChanged`)
and the `-Toggled` / `-Selected` forms at L3+. `-Requested` disappears as an output suffix
because that meaning now lives inside intent union members, where it belongs.

`EmrSearchSelect` is the one L1 component with a rich interaction surface
(`queryChanged`, `searchRequested`, `openRequested`, `closeRequested`, `optionSelected`,
`removeRequested`). It keeps named outputs: it sits below the intent layer and its
consumers are other primitives. `queryChanged` is renamed `queryChange` for tense
consistency.

### 2.4 Sanctioned escape hatches

Two outputs deliberately bypass `intent` because they carry objects that cannot live in a
serializable union:

| Output | Payload | Why |
|---|---|---|
| `nativeFilesSelected` | `readonly File[]` | `File` is a live browser handle |
| `nativeTriggerElement` | `HTMLElement` | focus-return origin, transient UI concern |

`previewTrigger` on `EmrPatientDocuments` is renamed `nativeTriggerElement`. Any future
escape hatch must use the `native` prefix and be justified in the catalogue entry.

---

### 2.5 Clipboard actions report the real outcome

`EmrCopyButton` is the reference. `copied` (React `onCopied`) means the clipboard write succeeded; it never fires on a swallowed rejection, an unavailable clipboard, or a `false` return. Every failed attempt fires one `copyFailed` (React `onCopyFailed`) with `{ value, reason }`, where `reason` is `unavailable` (no clipboard provider) or `rejected` (the provider threw, rejected or returned `false`). The button shows and announces `failedLabel` (default `Copy failed`) with a close icon and a danger border, and resets like `copied` after `feedbackDurationMs` (`0` keeps feedback until the next copy or a `value`/`disabled` change).

| Rule | Behavior |
| --- | --- |
| Providers | React Web and Lit use the browser clipboard (Async Clipboard API, `execCommand` fallback when absent). Angular uses the CDK `Clipboard`. Expo has no default: pass `clipboardWriter` (for example `expo-clipboard`) or each copy reports `unavailable`. `clipboardWriter` exists in all three renderers and returns or resolves `false`, throws or rejects to fail. |
| Order and counts | The writer is called synchronously inside the activation, then awaited. One effective activation yields exactly one `copied` or `copyFailed`, after the write settles. A newer activation, a `value` or `disabled` change, or disposal supersedes an in-flight write: its late result changes no state and emits nothing. |
| Locked | A disabled button or empty `value` does not activate, write or emit. `readOnly` does not apply because copying does not mutate. |
| Announcement | Web uses one polite `role="status"` region for both outcomes. Expo calls `AccessibilityInfo.announceForAccessibility`. |

---

## 3. Declaration style

All components use Angular signal `input()` / `output()`. At the time of writing only
four do (`EmrSeparator`, `EmrCard`, `EmrColumns`, `EmrFieldValueRow`, `EmrSectionCard`,
`EmrFieldFrame`); the remainder use decorators and are migrated in the same pass as the
renames above.

`architecture.spec.ts` currently detects only `@Output()` when checking that interactive
components expose an output, and carries an exclusion list to work around that. The check
must recognise `output()` and the exclusion list must be deleted rather than extended.

---

## 4. Quick reference

```ts
// L3 / L4 / L6 — a controlled workflow surface
@Input({ required: true }) model!: TViewModel;
@Input() headingId?: string;
@Output() readonly intent = new EventEmitter<TIntent>();

// L3 — schema-driven
@Input({ required: true }) definition!: TDefinition;
@Input() model?: TValues;
@Output() readonly intent = new EventEmitter<TIntent>();

// L1 — a mechanical control, or L2 — a simple value adapter
@Input() controlId?: string;
@Input() value: T | null = null;
@Input() readOnly = false;
@Input() disabled = false;
@Output() readonly valueChange = new EventEmitter<T | null>();

// L2 — a field with distinct actions
readonly controlId = input<string>();
readonly model = input.required<TFieldViewModel>();
readonly intent = output<TFieldIntent>();
```
