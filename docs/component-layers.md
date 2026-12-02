# EMR component layers

Use this classification when designing, reviewing, or reclassifying a component. Apply it to the responsibility the component exposes across Angular, React Web and Expo, and Lit. Its name, appearance, number of controls, and specialty tags are insufficient to determine its layer.

The catalog records each component’s layer. Some source bundles and registration functions retain historical names for compatibility. For example, Lit’s `registerL1Elements()` still registers Radio Group, which the catalog classifies as L2.

## Choose the layer

| Layer | Responsibility | Decision test | Examples |
| --- | --- | --- | --- |
| L0 Foundations | Tokens, themes, and shared styles | Does it define presentation shared by components? | Color, typography, spacing, print styles |
| L1 Primitives | Domain-neutral inputs, feedback, navigation, and layout | Could another application use it with its own labels, options, and values? | Radio, Select, Search Select, Quantity Input, Paired Input, Dialog |
| L2 Fields | Capture or display one logical record item, with field identity, value shape, and applicable assessment state or validation messages | Can a form address this as a single field, even when its value has multiple parts? | Radio Group, Duration, Paired Field, Coded Input, Signature Capture Field |
| L3 Structures | Reusable arrangements of fields, records, or regions driven by a schema or model | Can another specialty reuse it by supplying different definitions or data? | Clinical Form, Repeatable Group, Clinical Matrix, Clinical List, Data Table |
| L4 Domain | A clinical or operational surface with domain-specific records, actions, or workflow state | Does it expose actions whose meaning or availability depends on a particular workflow? | Inpatient MAR, Prescribing Table, Clinical Note Workspace |
| L5 Recipes | Versioned definitions, presets, and assets for use by existing renderers | Is the difference fully expressible as data or configuration? | A vitals schema, a named list preset, an anatomy outline |
| L6 Authoring | Surfaces for creating, editing, previewing, or exporting definitions | Is the user designing a definition that a runtime surface will later consume? | Field Generator, Template Composer, Logic Rule Builder |

## Apply the boundaries

- **Choice controls.** A Radio is one option at L1. Radio Group coordinates multiple options for one field value at L2. A searchable single-select or multi-select stays at L1 when it searches supplied options and returns the selected values. Keep independent answers, such as priority and laterality, in separate controls.
- **L1 → L2.** Quantity Input edits a number and a supplied unit option. Duration owns a duration-shaped field value and presents field messages and assessment status. A fixed-unit field can render a number and suffix. Keep the recorded unit code separate from its display label. Paired Field owns one two-part field and its side-specific validation messages. Reuse Paired Input or shared lower-layer editing logic for the mechanics.
- **L2 → L3.** One bilateral reading or blood pressure pair can be one L2 value. A matrix of multiple addressable readings or a repeatable set of field instances belongs to L3. L3 coordinates identity, structure, and child intents. Use `EmrNodePath` for nested addresses.
- **L3 → L4.** A generic list or grid renders records and generic row actions. A medication administration surface exposes actions such as verification and recording a dose against a schedule. A signature capture field records one signature value at L2. A sign/witness/co-sign/amend workflow is L4, including when embedded in another surface. Existing catalog placements may need migration.
- **L3/L4 → L5.** Use a preset when only the heading, defaults, labels, schema, or assets differ. Medication, allergy, chronic disease, and personal history lists illustrate named presets for a shared list renderer. Preserve published selectors and APIs through a migration or compatibility alias when consolidating.
- **L6 → capture.** Authoring and capture should share the canonical `EmrFieldDefinition`, with distinct contract, presentation, and instance state. Preview through the runtime renderer. Preserve terminology identity, unit codes, cardinality, and validation through the authoring-to-capture path.

## Choose field widths

A control fits its host. Number Input reserves room for five characters by default and exposes `inputChars` for wider entry. This setting affects width only. Opt in to its EMR stepper with `showSteppers`.

Clinical Forms and Repeatable Groups use a 12-column desktop grid. Short text, numeric, date and time, and boolean fields default to three columns. Standard choices and scales use six, search fields use nine, and coded diagnoses and multiline advice use the full row. Explicit schema spans take precedence. Fields stack on narrow screens.

## Reuse, dependencies, and API

1. Before adding a component, identify the closest existing control, field, structure, or recipe. Use a variant or recipe for configuration differences. Use an adapter when the public role differs but the editing mechanics match. Share parsing, selection, identity, keyboard behavior, and accessibility wiring where the behavior is the same.
2. UI implementations can depend on their own layer and lower UI layers. L5 is a separate data layer. Hosts and controllers select recipes and supply definitions or view models to renderers. Recipe data has no UI dependencies. L6 can compose runtime renderers for preview. Runtime renderers consume the definitions through shared contracts.
3. Controllers and hosts own terminology, clinical validation, permissions, routing, persistence, and scoring. Renderers own presentation and transient interaction state such as focus and popover visibility.
4. L1 emits mechanical value changes or interaction events. L2 can use `valueChange` for a simple field edit, or one typed `intent` for distinct actions such as changing a value, assessment status, or coded concept. L3, L4, and L6 controlled surfaces expose one typed intent channel for user actions. Follow the [API conventions](api-conventions.md) and [field contract](field-contract.md).
5. In component specs and catalog reviews, record the layer, its decision test, the nearest existing implementation, and what will be reused. Keep the catalog and all renderer registrations aligned. Green dependency checks confirm import direction within their coverage. Review classification and behavioral overlap separately. See the [component design workflow](COMPONENT_DESIGN_WORKFLOW.md).
