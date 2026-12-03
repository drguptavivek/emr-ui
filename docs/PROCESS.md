# Process

How work gets done in this repository. What the work must satisfy is in [RULES.md](./RULES.md). The full component
pipeline, audit checklist and report template are in [COMPONENT_DESIGN_WORKFLOW.md](./COMPONENT_DESIGN_WORKFLOW.md).

## 1. Track work in Beads

- Use `bd` for all task tracking (`bd ready`, `bd create`, `bd update <id> --claim`, `bd close <id>`). No markdown to-do lists.
- Create or claim a bead before writing code. File every gap you find but don't fix as its own bead, under the matching
  `emr-3f0.<n>` audit scope.
- Commit or push only when the user asks.

## 2. Run the servers

| Server | Command | Port |
| --- | --- | --- |
| Component Docs gallery (primary) | `pnpm site`, or `pnpm --filter @drguptavivek/emr-react harness:next` if already built | 3300 |
| Angular preview (gallery's Angular cards) | `pnpm preview:angular` | 4200 |
| Storybook (secondary, Angular only) | `pnpm storybook` | 6006 |

The gallery's Lit cards load `public/lit/emr-elements.bundle.js`. Run `pnpm lit:public` after every Lit edit, or you are
checking stale code. React reloads on save, and the Angular preview rebuilds on save.

## 3. The fast loop (every fix)

1. **Probe:** `node tests/parity-probe.mjs <selector> [--keys ArrowUp,…]`. It takes seconds per component and prints only
   the differences between the React, Lit and Angular cards. Screenshots go to `test-results/parity-probe/`. Use
   `--layer 1` to sweep every building block.
2. **Fix** where the rule lives. Shared mechanics go in `emr-controller`, with the Angular copy in `*.logic.ts`
   ([RULES R4](./RULES.md#1-architecture)). Wiring goes in each renderer.
3. **Rebuild** only what changed, before probing again: `pnpm build:controller` for the controller, `pnpm lit:public`
   for Lit. Otherwise the gallery shows stale code.
4. **Probe again**, then run only the touched specs: `npx vitest run <spec files>`.
5. **Check by hand** what the probe can't see yet, at 390px and 1440px:
   - focus ring, hover and press, and event order in the gallery's event log
   - disabled, read-only, invalid and warning states (RULES A6)
   - live Theme studio switches: density, font, radius, light and dark (RULES T5, A1, A2), with axe clean in both themes
   - print preview in all three cards (RULES K6)
   - the declared device pattern at compact width (RULES §6), and the flow on Expo for anything touch- or keyboard-dependent

The probe compares the renderers with each other at default density, light theme, unfocused. Three renderers that are
equally wrong pass. So check the rules it does not cover by hand, especially the rules not tagged `probe` in RULES.md.

## 4. New or reworked components: the pipeline

Use the three subagents in `.agents/agents/`, two selectors at a time in gallery order:

1. **`component-specifier`**: reads all renderers and benchmarks peers. Output: a specification and gap report.
2. **`component-implementer`**: implements across controller, Angular, React (web and Expo), Lit, the Angular preview,
   the parity gallery, Storybook, `catalog.manifest.ts`, `docs/catalog/L<n>-*.md` and tests.
3. **`component-verifier`**: runs the tests and live checks and writes `docs/audits/<selector>.md` with `PASS` or `FAIL`.

The detailed steps, audit cases and report template are in
[COMPONENT_DESIGN_WORKFLOW.md §2–3](./COMPONENT_DESIGN_WORKFLOW.md#2-three-stage-subagent-pipeline).

For an independent, read-only review of the rules, tokens, shared props and device scheme, paste
[prompts/review-advisor.md](./prompts/review-advisor.md) into a fresh agent.

## 5. Definition of done

A change is done when all of these hold:

- [RULES.md](./RULES.md) holds for every component touched, and `parity-probe` is clean for its selectors. A known
  difference goes in a bead, and the component stays open until it is fixed; filing a bead is not sign-off.
- Derived artifacts are regenerated: `pnpm registry:build`, `node scripts/build-component-api.mjs`, and
  `pnpm lit:public` after Lit changes.
- `pnpm check` passes. It runs the tests, builds, the SSR check, React web and native typechecks, Lit and stories.
- Beads are closed or updated. For a component, its audit report says `PASS`.

## 6. Commands and gotchas

```bash
pnpm check                            # everything; run once before finishing
pnpm test                             # vitest
pnpm check:react                      # typecheck React Web + Expo native
pnpm lit:public                       # rebuild the gallery's Lit bundle
node scripts/build-component-api.mjs  # regenerate component-api-manifest.ts
pnpm --filter @drguptavivek/emr-react tokens   # regenerate React tokens after emr.css changes
pnpm test:visual                      # playwright (darwin baselines)
```

- `storybook-static/` is stale. Take story IDs from `stories/*.stories.ts`.
- The controller is ESM, so relative imports need `.js`. Spec files are excluded from `tsc`.
- `emr-ui` imports only types from `emr-controller` (`check:ssr` fails on runtime imports). Its runtime helpers live in `*.logic.ts`.
- `react-native-web` strips `color-mix(...)` in a `View`'s `backgroundColor`. Use the `rgba(...)` helper in `emr-react`.
- Serialized state must use enumerable own properties. New form blocks or operators need an `EMR_ENGINE_VERSION` bump (`engine-version.ts`).
- Lessons worth keeping go in [Lessons.md](../Lessons.md), linked to the case that proved them.
