# AGENTS.md

EMR component library: one framework-neutral controller and three renderers that must behave and look the same.

| Package | What it is |
| --- | --- |
| `@drguptavivek/emr-controller` | Immutable models, ports, headless controllers, the condition engine (`condition.*`, `form-logic.ts`, `engine-version.ts`), and shared mechanics |
| `@drguptavivek/emr-ui` | Angular 22 standalone components (L1–L6) and the L0 tokens (`foundations/emr.css`). Imports controller **types only** |
| `@drguptavivek/emr-react` | React for web (`react-native-web`) and Expo (SDK 58 / RN 0.88 / React 19.3). Harnesses: `harness/next` (:3300), `harness/expo` |
| `@drguptavivek/emr-elements` | Lit 3 web components that emit bubbling, composed `intent` events |

## Read before working

| Document | Read it for |
| --- | --- |
| [docs/RULES.md](./docs/RULES.md) | **Every must.** Architecture, clinical and design invariants, control rules by family, theming and tokens, shared props, devices (phone, tablet, desktop; web and Expo), and clinical robustness. The single rulebook: if another doc disagrees, RULES.md wins and the other doc gets fixed. |
| [docs/PROCESS.md](./docs/PROCESS.md) | **How work gets done.** Beads, servers, the fast parity-probe loop, the component pipeline, definition of done, commands and gotchas. |
| [docs/COMPONENT_DESIGN_WORKFLOW.md](./docs/COMPONENT_DESIGN_WORKFLOW.md) | The full three-stage pipeline, audit checklist and report template |
| [docs/api-conventions.md](./docs/api-conventions.md) | Prop, event and binding names per framework |
| [docs/field-contract.md](./docs/field-contract.md) | `EmrFieldContract`, presentation, state, and `EmrNodePath` addressing |
| [docs/component-layers.md](./docs/component-layers.md) | Which layer a component belongs to, and the reuse rules |
| [docs/print.md](./docs/print.md), [docs/value-coercion.md](./docs/value-coercion.md) | Print context; how values are coerced |

## The five rules you must not miss

1. **The One Rule.** Components render an immutable view model and emit typed intents. They own nothing else ([R1](./docs/RULES.md#1-architecture)).
2. **Parity.** React web, Lit and Angular match in props, events, visuals and keyboard behaviour. Check with `node tests/parity-probe.mjs <selector>` ([C7](./docs/RULES.md#2-clinical-and-design-invariants), [controls](./docs/RULES.md#3-controls-building-blocks)).
3. **Clinical safety.** Keep the six assessment statuses distinct, and use synthetic data only ([C1](./docs/RULES.md#2-clinical-and-design-invariants)).
4. **Accessibility is a gate.** WCAG 2.2 AA, keyboard operable, visible focus, never colour alone ([C2](./docs/RULES.md#2-clinical-and-design-invariants)).
5. **Done means `pnpm check` passes** and the beads are updated ([PROCESS §5](./docs/PROCESS.md#5-definition-of-done)).
