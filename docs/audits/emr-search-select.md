# Audit Report — `emr-search-select`

- **Component:** `emr-search-select` (L1 Primitive — Single & Multiple Search-Select with Best-Match Highlight)
- **Date:** 2026-12-03
- **Bead:** emr-3f0.2.3
- **Verdict:** **PASS** (web; Expo runtime unverified). The 2026-11-18 PASS stands for visuals and search; capacity enforcement is superseded by sections below

## Verification Summary

| Check | Result | Notes |
| --- | --- | --- |
| Automated Tests (`vitest`) | PASS | `64/64` tests passed across `packages/emr-controller/src/l1-primitives.models.spec.ts` (15/15), `packages/emr-elements/src/l1-primitives.spec.ts` (25/25), `packages/emr-react/src/l1-l2-bulletproof.spec.ts` (14/14), and `packages/emr-react/src/l1-l2-wave2.spec.ts` (10/10); plus `emr-ui` `catalog.spec.ts` (215/215) |
| Typechecks & Builds | PASS | `pnpm build:controller`, `pnpm lit:public`, `pnpm build:ui`, `pnpm check:react` (Web + Expo Native), `pnpm exec ng build emr-angular-preview --configuration=development`, `pnpm registry:build`, `node scripts/build-component-api.mjs` all exited 0 |
| Search, Best-Match Highlight & `filterMode` (`:3300` + `:4200`) | PASS | Verified deterministic best-match ranking + `"Best match"` cue on top match, `<mark>` / highlighted spans across `label`, `code`, and `description`, `filterMode` (`local` / `remote` / `none`), `creatable=true` (`Create "..."` row + `createRequested`), and keyboard `ArrowDown`/`ArrowUp`/`Home`/`End`/`Enter`/`Escape` keeping focus inside `<input role="combobox" aria-activedescendant>` |
| Single & Multiple Modes + Option Locking | PASS | Verified single & `multiple=true` removable chips (`44x44px` hit targets across React, Lit, and Angular), `maxTagCount=2` (`+2` overflow pill), `maxSelections=4` (`aria-disabled="true"` on unselected options), and per-option `readOnly` lock SVG vs `disabled` |
| Variants, States & Responsive (`390x844`) | PASS | Verified `variant` (`outline` / `filled` / `subtle` without outer border on Lit), `size` (`md` / `sm`), `loading` (`aria-busy="true"` + spinner), `required`, `readOnly` (dashed border + `aria-readonly="true"`), `disabled`, `invalid`, `warning`, `labelHidden`, dropdown `z-index` layering without occlusion, Light & Dark contrast, `0` horizontal overflow at `390x844`, and `0` console/page/network errors |

## Findings fixed (Bead emr-3f0.2.3, 2026-12-03)

The 2026-11-18 PASS checked that unselected options render `aria-disabled` at `maxSelections`; it never tried to create a value or press Enter at capacity.

| # | Finding | Before | Now |
| --- | --- | --- | --- |
| 1 | Creatable bypassed `maxSelections` | `creatable` row and Enter on a typed query appended past the limit in React (`l1-interactive.tsx`), Lit (`l1-primitives.ts`) and Angular (`emr-search-select.component.ts`) | Create is ignored at capacity; the `Create "..."` row is `aria-disabled`/`disabled` |
| 2 | Refused attempt side effects | A blocked option cleared the typed query (and a blocked create emitted `createRequested`/`customValueCommitted`/`optionSelected` first) | An ignored intent emits nothing and keeps the query |
| 3 | Three copies of the rule | Each renderer inlined `selected.length >= maxSelections` for pointer, row state and Enter | One policy `resolveSearchSelectCommit` decides select / create / remove / ignore for every path; row state uses `isEmrSelectOptionBlockedByMax` |
| 4 | Duplicate create | Creating an already-selected value emitted events with no change | Ignored |

Unchanged on purpose: removal at capacity (chip button, or pressing a selected option) still emits and frees a slot; single mode ignores `maxSelections`; `readOnly`/`disabled` ignore every intent; arrow keys can still land on a refused option and Enter on it is a no-op.

## Shared policy

- `resolveSearchSelectCommit({ value, isCreate, multiple, locked, selectedValues, maxSelections, option })` in `packages/emr-controller/src/l1-primitives.models.ts` returns `select`/`create` (with `next`), `remove` (with `next`) or `ignore`.
- React consumes it through `l1-wave2.logic.ts`, Lit imports the controller, Angular uses the mirror in `emr-wave2.logic.ts` (type-only controller imports). `emr-search-select.logic.spec.ts` asserts the mirror matches the controller across mode, capacity, lock and intent.
- New controller exports (additive): `resolveSearchSelectCommit`, `EmrSearchSelectCommit`. Nothing removed or renamed. `isEmrSelectOptionBlockedByMax` is reused as is.

## Evidence

- Unit: `packages/emr-controller/src/l1-search-select.models.spec.ts`, `packages/emr-elements/src/l1-search-select.spec.ts`, `packages/emr-ui/src/lib/primitives/emr-search-select.logic.spec.ts`.
- Browser: `node tests/gallery-search-select-audit.mjs` (1440 light, :3300 with the Angular iframe from :4200; one renderer on screen at a time because the gallery shares state, so an open Lit panel closes the others). Active Props added: `chosen` (the emitted value list), `grouped`. `multiple`, `creatable`, `maxSelections=2`.

| Scenario (flat and grouped options, local and remote filtering) | Result (same in React, Lit, Angular) |
| --- | --- |
| Fill to two (alpha, beta), then press Gamma | `alpha,beta`, Gamma `aria-disabled` |
| `End` then Enter on Gamma | `alpha,beta` |
| Type `Zeta`, press the create row; then Enter | `alpha,beta`, query still `Zeta`, create row `aria-disabled` |
| Remove Alpha by its chip | `beta` |
| Type `Zeta`, Enter (below capacity) | `beta,Zeta` |
| Press selected Beta (removal by toggle) | `Zeta` |
| `readOnly` at capacity: open, type `Zeta`, Enter | `alpha,beta`; no listbox, no remove buttons, `aria-readonly` |

## Remaining

- Expo runtime not run (typecheck only).
- Query cancellation: a refused attempt keeps the typed query (audited); Escape cancel and a remote request in flight are not covered here (the component only emits `searchRequested`; the host owns cancelling).
- Arrow navigation does not skip refused options.
- The gallery host keeps its own `query` after a create, so the input still shows `Zeta` there.

**Verdict:** PASS (web; Expo runtime unverified). One shared commit policy now stops creation and selection at capacity in all three renderers, keeps removal working, and the gallery audit shows identical results.
