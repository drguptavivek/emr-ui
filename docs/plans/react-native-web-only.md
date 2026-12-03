# Plan: one renderer (React Native + React web), lighter and faster

> **Superseded on 3 Dec 2026** by the CARE plan, now at `~/workspace/ohc/plans/care-contribution-plan.md`. The owner chose to build
> the EMR by extending CARE. This file is kept for the record, along with the reviews of it (Fable, Codex, Neon).

**Status:** draft v2 for review. None of this has been done yet.
**Date:** 3 December 2026.
**Owner decision pending:** this reverses the "all three renderers at parity" direction set earlier today.
**Reviewers:** read-only. See [§11](#11-what-to-review).

Sources:
- facts checked in the EMR and vcms-app repos on 3 Dec 2026;
- Fable's independent opinion;
- Codex's static review of draft v1;
- an earlier external review that the owner pasted in.

§10 records where they disagreed and which way this plan went. Figures marked **(Fable)** or **(Codex)** come from
those reviews and have not been re-checked here.

**What changed from v1:**
- The fork is now treated as a two-way merge that puts saved form data at risk, not a copy-back.
- Baselines are recorded before anything changes.
- Retiring the renderers and closing the fork run as two separate tracks.
- Pulling the shared assets out of `emr-ui` is resized.
- Parity now includes clinical behaviour checks.
- The esbuild build is kept.
- Blanket lazy-loading is cut.
- Figures are corrected.

## 1. Goal

The owner wants a **mobile-first EMR UI**:
- built and iterated in the browser;
- **extremely lightweight and performant**;
- running on the web and on phones and tablets (through Expo).

**Where "lightweight" is actually decided:**
- **On the phone,** weight depends on what the app's entry point imports. Expo's release Hermes bundle does not split
  on ordinary dynamic imports, so `React.lazy` delays when code runs but does not shrink the file (Codex). vcms's
  slim `mobile.ts` entry is already the main lever.
- **On the web,** weight depends on package shape: `sideEffects`, entry points, and the size of the root barrel.
  Most of the bundle work in this plan pays off there.

Today the library keeps three renderers at parity for 210 catalog items: Angular (`emr-ui`), React (`emr-react`)
and Lit (`emr-elements`).

## 2. Decision

Keep **`emr-controller`** and **`emr-react`**. `emr-react` is React on React Native primitives; it runs on the web
through `react-native-web` and on iOS and Android through Expo.

Retire Angular and Lit:
1. Tag the repo: `git tag pre-react-only`.
2. Pull the shared assets out of `emr-ui` and publish them (§3.3).
3. Check that the gallery, the registry and the docs site work without Angular and Lit.
4. Delete `emr-ui`, `emr-elements`, Storybook and the Angular preview from `main`.

Deleting is chosen over freezing: a frozen renderer still runs in `pnpm check` and keeps drifting. The tag recovers
the source. Recovering the site, the packages or a consumer needs its own pinned version (§8).

Close the vcms fork by **bringing vcms's improvements into EMR first**, then re-linking vcms to EMR (§3.2, track B).

## 3. Rationale

### 3.1 Evidence

| Fact | Where | Why it matters |
| --- | --- | --- |
| **vcms-app does not consume EMR. It runs its own copy**, "copied from the EMR app on 21 Oct 2026; no longer synced" (fork commit `f0ffdd6`). It is consumed as TypeScript source, and the phone app routes `@drguptavivek/emr-react` to a vcms-only, 23-line `src/mobile.ts`. | `vcms-app/apps/web/next.config.mjs:7`; `packages/emr-react/package.json:6-9`; `apps/mobile/metro.config.js:17` | Nothing done in EMR reaches the only app until the fork is closed. |
| **The fork runs both ways.** vcms injects the phone's own date picker through `EmrDatePickerProvider`, which EMR lacks; EMR draws its own calendar and time dialogs. 13 React files have changed locally in vcms since the fork, including translatable labels (`c79149d`). | `vcms-app/apps/mobile/src/providers.tsx:19`; `vcms-app/packages/emr-react/src/inputs-core.tsx:138`; EMR `inputs-core.tsx:1389` (Codex) | Copying EMR over vcms would break the phone build and lose good design. The host-injected picker matches RULES R1 (native features belong to the host). |
| **The controller is forked too:** 72 files exist only upstream and 35 differ. vcms's `domain` and `forms` packages depend on it. (Codex) | `vcms-app/packages/domain/package.json:11`; `packages/forms/package.json:16` | Saved drafts and form payloads must survive the switch. This is a data risk, not just a build risk. |
| React drift: 97 files exist only upstream and 43 differ; 29 commits since the fork (+67.5k / −11.1k lines). (Fable, corrected by Codex) | `git log` | The merge is the largest piece of work in this plan. |
| vcms has 33 files that import `@drguptavivek/emr-react`, all from the root entry. It has a real native app: scanning, hardware Back, the Android date dialog and offline drafts. | `vcms-app/apps`, `packages` | Angular and Lit have no user. Native is in real use. |
| About 323k lines outside tests: controller 27k; Angular 85k, of which 9k is copied controller logic; React 75k; Lit 49k; gallery plus Angular preview 86k. | `packages/*/src` | Two renderers, the copies and most of the parity tooling serve no consumer. |
| React ships one ~2.5 MB `index.web.mjs` and one ~2.5 MB `index.native.mjs`, and no package sets `sideEffects`. | `packages/emr-react/scripts/build.mjs`; `package.json` | Mostly a web problem. vcms does not use `dist` today. |
| The esbuild bundles handle the `.web.tsx` resolution. Raw `tsc` output, with today's `.js` import rewrites, can bind the generic file before its web version, and the `./*` export has no platform conditions. (Codex) | `build.mjs:26,41-62`; `package.json:12` | Keep esbuild and add entry points (phase B4). |
| There are 74 `l4-*` files. The root barrel has 65 `export *` lines, 29 of them for L4 modules. The architecture spec enforces root-only imports. | `src/index.ts`; `architecture.spec.ts:105` | Narrowing the root breaks the guard and vcms's imports, so it comes last. |
| All 68 of 68 `StyleSheet.create` calls are module-level, and `useControllerState` has no callers inside `src`. (Codex, Fable) | `packages/emr-react/src` | Style caching and selector subscriptions are not needed now. |
| No component uses `FlatList`. `data-table.web.tsx` mounts every row. The bottom sheet has a hydration workaround and no safe-area insets. In vcms, keyboard avoidance and safe areas come from the host app. (Codex) | `data-table.web.tsx:766`; `l4-shell-sheet.tsx:34`; `vcms-app/apps/mobile/src/ui.tsx:19` | Matching types on web and native miss real clinical failures (§5). |
| The only CI workflow publishes the docs site. Nothing runs `pnpm check`. `registry/` (227 MB) is ignored by git but published to Pages. | `.github/workflows/gh-pages.yml:43`; `scripts/build-gh-pages.mjs:918` | No gate stops regressions. The registry's size matters for the site, not for git. |
| The 5.34 MB Hermes file exists but dates from 21 Oct. Next's installed route table does not report first-load bytes. (Codex) | `vcms-app/apps/mobile/dist`; `apps/web/node_modules/next/dist/build/utils.js:379` | Baselines need their own measurement method and must be recorded before the switch. |

### 3.2 Two tracks

The work splits into two tracks that do not depend on each other:

- **Track A: retire Angular and Lit.** This is housekeeping inside EMR. vcms reads its own copy, so this track cannot
  break it.
- **Track B: close the fork.** This is the real project and the real risk. It touches patient-facing data and the
  phone app.

### 3.3 What must leave `emr-ui` and `emr-elements` before deletion

| Asset | Today | Used by | Action |
| --- | --- | --- | --- |
| Tokens | `emr-ui/src/lib/foundations/emr.css` (168 KB, mostly Angular component CSS). `generate-tokens.ts` reads only its two theme blocks. | `generate-tokens.ts:11`; `harness/next/app/layout.tsx:3`; React files that read `var(--emr-*)` (`data-table.web.tsx`, `primitives.tsx`, `inputs-core.tsx`, `l1-new-inputs.tsx`, `l1-wave2-navigation.tsx`) | **Split.** Extract the `:root` and dark blocks to `packages/emr-controller/tokens/`, **add them to the controller's published `files` and `exports`** (`emr-controller/package.json:17`), and load them in the React gallery layout. |
| Print stylesheet | `foundations/emr-print.css`. The gallery reaches it through the Lit path (Codex). | web print; `gallery-page.tsx:659` | Move it with the tokens, publish it, and wire it into the React layout. |
| Anatomy assets | Synced into the dev site by `scripts/build-lit-public.mjs:19` | gallery anatomy views | Keep the sync when `build-lit-public.mjs` goes. |
| Catalog and device scheme | `emr-ui/catalog.manifest.ts`. Each entry's `file` points at an Angular component (line 77). | `build-registry.mjs` (which also builds Expo entries from renderer inputs, line 263); `build-component-api.mjs`; `build-component-usage.mjs`; `build-gh-pages.mjs`; `bin/emr.mjs`; `tests/button-form-contract.mjs`; `registry-manifest.ts`; `layout.tsx`; `emr-react/src/architecture.spec.ts` | **Rewrite.** Move it to `emr-controller/catalog/`, point `file` at the React module, and test the generated React and Expo registry entries. |
| Props and events in the docs | `build-component-api.mjs` parses Angular `input()` and `@Input` | gallery API tables | Read React prop types instead, or drop the tables until that works. |
| Icon glyphs | `generate-icon-button-glyphs.mjs` writes into `emr-elements` and `emr-ui` | `registry:build` | Drop the Angular and Lit targets. |
| Browser checks | `tests/ssr-smoke.mjs`, `ssr-host.mjs`, `clinical-workflows-pages.mjs`, `clinical-notes-pages.mjs`, `controller-matrix-pages.mjs`, `angular-preview-proxy.mjs`; Playwright starts Storybook (`playwright.config.ts:10`) | `pnpm check`, `test:visual` | **Port** the clinical page tests and visual tests to the React gallery **before** deleting. Then delete the Angular SSR checks. |
| Gallery parity code | `parity-workbench.*`, `lit-element-host.tsx`, `component-usage.tsx`, `gallery-page.tsx` | gallery | Remove the Angular and Lit columns. |
| Site publishing | `build-gh-pages.mjs` (with Storybook), `gh-pages.yml` | the docs site | Remove the Storybook and Angular steps, and prove a Pages build passes. |
| Inter font | `emr-ui` dependency, `layout.tsx:2` | gallery | `emr-react` dev dependency (RULES T6). |
| Guards | `emr-ui/.../architecture.spec.ts`, `catalog.spec.ts` | `pnpm check` | Move the catalog checks to the controller. |
| Controller comments | `consent`, `identity`, `privacy`, `l1-primitives` models mention `emr-ui` | none | Update the wording. |

### 3.4 Alternatives considered

| Option | Verdict |
| --- | --- |
| Keep all three renderers | No. Verification grows with components × renderers × states × widths, and two renderers have no consumer. |
| One web DOM stack plus Capacitor (the Ionic route) | Not now. It means rewriting `emr-react` on the DOM and turning vcms's native phone app into a WebView. Reconsider only if the web becomes the main product and the phone needs nothing native. |
| Flutter | No. It means rewriting the TypeScript controller and the React code in Dart, and canvas rendering loses Ctrl+F, text copy, browser print and screen-reader tables. (No size comparison is claimed; none was measured.) |
| Lit core with generated wrappers | No. It solves reuse on the web, not native. |
| Keep vcms vendored and add a sync script | No. The copies already drift in both directions, so a sync script only grows. Bringing vcms's changes into EMR converges. |

**Strongest objection** (Codex): browser-first clinical workflows still need per-platform work that a shared controller
and matching types cannot catch:
- hydration;
- focus return;
- Escape and Android Back;
- the on-screen keyboard and safe-area insets;
- picker intents;
- virtualised grids that must still print every row.

This plan accepts that objection and answers it with behaviour checks (§5), not with a different stack.

## 4. Phases

Sizes: S is under a day, M a few days, L a week or more. Each step ends with `pnpm check` passing.

### Start now (both tracks, in parallel)

| # | Step | Size | Done when |
| --- | --- | --- | --- |
| 0 | **Decide and tag.** Owner approves; tag `pre-react-only`. | S | Tag pushed |
| 0a | **Pinned baselines before any change.** Pin the vcms and EMR revisions. Record (1) release Hermes byte counts from the Android release export (`vcms-app/apps/mobile/package.json:11`) and (2) a production cold-load trace for one vcms web form route (bytes transferred and JS evaluated). Repeat each three times to measure variance. | S | Baselines and variance are committed with their revisions |
| 0b | **Fork inventory, both packages.** List every vcms-only change in `emr-react` (13 files) and `emr-controller`, every upstream API change that hits vcms's 33 importing files and its `domain` and `forms` packages, and every stored payload shape. | M | One bead per vcms-only change, and a list of payload-shape differences |
| 0c | **CI.** One workflow runs `pnpm check`, with a size step reporting only, not yet failing. | S | Green on `main` |

### Track A: retire Angular and Lit

| # | Step | Size | Done when | Reversible? |
| --- | --- | --- | --- | --- |
| A1 | **Extract and publish shared assets** (§3.3): tokens and print CSS published from the controller; anatomy sync kept; catalog rewritten to React files; API docs from React props; icon-glyph targets trimmed. | M | The gallery, registry (including the Expo entries) and API tables build from the new sources while Angular and Lit still exist | Yes |
| A2 | **Port the browser checks:** clinical page tests and Playwright visual tests to the React gallery; Playwright no longer starts Storybook. | M | The ported tests pass and cover the same clinical flows | Yes |
| A3 | **Prove the docs site** builds and deploys without Storybook and the Angular preview. | S | A Pages build passes | Yes |
| A4 | **Delete** `emr-ui`, `emr-elements`, Storybook, `angular.json`, the Angular preview, the parity probe, `build-lit-public.mjs`, the gallery's Angular and Lit columns, and their scripts. Rewrite the docs (§6). | M | `pnpm check` passes with two packages | Source through the tag; the site through a pinned Pages build |

### Track B: close the fork

| # | Step | Size | Done when | Reversible? |
| --- | --- | --- | --- | --- |
| B1 | **Bring vcms's improvements into EMR**: the host-injected date picker (`EmrDatePickerProvider`, `EmrPickDate`) as a port next to EMR's own dialogs; translatable labels; input behaviour; `mobile.ts` as a `./mobile` entry point; the controller changes. EMR becomes a superset. | L | Every bead from 0b is either upstreamed or rejected with a reason | Yes |
| B2 | **Clinical behaviour checks** (§5) for the components vcms uses. | M | The checks pass on web and on an Android emulator | Yes |
| B3 | **Switch vcms over with a fallback.** Point vcms at EMR on a branch, fix its imports, and keep the vendored copy buildable until the switch passes. Test: Android picker, translated forms, offline draft round trip, and that **old saved drafts and form payloads load and submit unchanged**. Then delete `vcms-app/packages/emr-*`. | L | All of the above pass; compare against the 0a baselines | Yes, until the vendored copy is deleted |
| B4 | **Additive entry points.** Keep esbuild's platform resolution. Add narrow entries (`./mobile`, `./l4/<domain>`, `./authoring`) with matching types, preserving `"use client"` directives. Add `"sideEffects": false` (except CSS). Test packed imports in Next and Metro. Leave the root entry unchanged. | M | The size report shows the effect, and vcms builds from the packed tarball | Yes: the entries are additive |
| B5 | **Narrow the root entry** to L1–L3 after vcms has moved to the new entries; update `architecture.spec.ts:105`; turn size gates from reporting to failing. | M | vcms builds; gates fail on regression | Needs a coordinated vcms revert |
| B6 | **Long lists:** virtualise the data table, clinical list and search results against the existing 100×12 budget. `FlatList` on native, windowing in `.web.tsx`. **Print renders all rows**, with patient identity repeated on each page. | M | A 100-row scroll is smooth on a low-end Android emulator, and the print preview shows every row | Yes |

**Order rationale:**
- Measure first (0a), so every later step can be judged.
- Track A cannot break vcms, so it can go fast. Its only hard ordering is extract (A1), then port the checks (A2),
  then prove the site (A3), then delete (A4).
- Track B brings vcms's changes into EMR before switching (B1 before B3), so nothing good in vcms is lost and the
  switch is a superset swap.
- Behaviour checks (B2) come before the switch, because that is when patients' data and the phone app are at risk.
- Package shape changes are additive (B4) before they are narrowing (B5).

## 5. What "parity" means after this

One source tree, two targets (web and Expo native). Parity means:

1. **Same contract:** the same view model and intents (shared controller).
2. **Both targets typecheck:** `typecheck` and `typecheck:native`.
3. **Clinical behaviour checks**, on web and on an Android emulator (and iOS if it is supported):
   - hydration without a flash or mismatch;
   - focus moves into overlays and returns afterwards;
   - Escape (web) and hardware Back (Android) close the top overlay first;
   - the on-screen keyboard never covers the focused field;
   - safe-area insets are respected in sheets and footers;
   - pickers emit the same intent whether the date comes from EMR's dialog or the host's native picker;
   - virtualised lists still print every row, with patient identity on each page.

There is no pixel parity between web and native. A `.web.tsx` file is a **declared** divergence and keeps the same
props and intents. Native checks run through an Expo harness screen and Maestro flows on an Android emulator, before
each release and before B3. No Detox, no native screenshot diffs.

## 6. Documentation changes (with A4)

- **RULES.md:**
  - **R4** becomes: shared logic lives once in `emr-controller`, and the renderer imports it.
  - **R5** (the Angular boundary) is deleted; its host-ownership half already lives in R1.
  - **R3, T2 and P3** are trimmed to one renderer.
  - **C7** is redefined as in §5.
  - **R1** names the host-injected native picker as the model for native features.
  - **§6 Devices** stays.
- **PROCESS.md:** revise §2–§5 to drop Angular, Lit and the three-way probe. The fast loop becomes: gallery at 390px
  and 1440px, Expo harness, specs.
- **AGENTS.md and CLAUDE.md:** a two-package table.
- **`docs/prompts/review-advisor.md`:** update the file list.

## 7. Budgets and CI gates

All thresholds are **provisional** until baseline 0a shows the variance between repeated builds.

| Gate | Proposed rule | Measured with |
| --- | --- | --- |
| Phone bundle | Fail on growth beyond variance + 2% | Release Hermes byte count |
| Web cold load | Fail on growth beyond variance + 5% on the pinned vcms route | Production cold-load trace (not Next's route table) |
| Library floor | `import { EmrButton }` from the root under 60 KB minified, excluding react-native-web | esbuild metafile script (target unmeasured) |
| Correctness | `pnpm check` on every PR | GitHub Actions |

Size gates report only until B5, then fail.

## 8. Risks

| Risk | Likelihood | Mitigation |
| --- | --- | --- |
| Saved drafts or form payloads break after the switch | Medium, and the most serious | 0b lists payload shapes; B3 tests old drafts round-trip; the vendored copy stays buildable until then |
| vcms improvements are lost (picker, labels, input behaviour) | High if B1 is skipped | B1 before B3; one bead per vcms-only change |
| Phone build breaks on unresolved imports | High if EMR is copied over vcms | Same as above |
| Docs site breaks when renderers go | Medium | A3 before A4; pinned Pages build for rollback |
| Narrowing the root breaks vcms | Medium | B4 adds entries first; B5 only after vcms has moved |
| `react-native-web` limits (grids, print, overlays) | Medium | `.web.tsx` per case; the §5 checks |
| Owner later needs Angular | Low | The tag; the controller stays framework-neutral |

## 9. Cut or deferred

- **Blanket lazy-loading of `typed-field` widgets:** cut. It does not shrink the Hermes file. Revisit only for web if
  B4's measurements show it matters.
- **React Compiler:** deferred until profiling finds a bottleneck.
- **Selector subscriptions and style caching:** not needed (§3.1).
- **Native visual regression and Detox:** not doing.
- **Splitting `emr-react` into several packages:** not doing; entry points are enough.

## 10. Where the sources disagreed

| Topic | External review | Fable | Codex | This plan |
| --- | --- | --- | --- | --- |
| Freeze or delete Angular and Lit | Freeze | Delete after tagging | Delete only after the site and gates are proven | **Delete after A1–A3** |
| First step | Bundle fixes | Close the fork | Baselines first | **Baselines, then both tracks in parallel** |
| How to close the fork | n/a | Copy `mobile.ts` and the vcms edits upstream | Two-way merge with a data round trip | **Two-way merge, then switch with a fallback** |
| Lazy `typed-field` widgets | Do it | Main phone lever | Doesn't shrink Hermes | **Cut** |
| Drop esbuild for `tsc` output | n/a | Drop it | Keep esbuild, add entries | **Keep esbuild** |
| Behaviour checks before deletion | n/a | n/a | Before retirement | **Before the switch (B2).** Only the browser page tests need porting before deletion (A2), since Angular and Lit never ran on native. |
| Selector subscriptions, style caching | Do them | Skip | Skip | **Skip** |

## 11. What to review

You are read-only. Check claims against the code and cite file:line.

1. Is the two-track split sound? Can Track A really not affect vcms?
2. Is §3.3 complete? What still breaks `pnpm check`, the gallery, the registry or the docs site at A4?
3. Is B1 scoped right? Check `vcms-app/packages/emr-*` against `EMR/packages/emr-*` for vcms-only changes that §3.1
   misses.
4. Are the §5 checks enough for clinical safety? What is missing, and how would each be automated?
5. Is the baseline method in 0a sound? Is the variance-plus-percentage rule enforceable?
6. Is B4's additive-entry approach right for both Next and Metro?
7. What should be cut?

**Output, under 1,000 words:** findings ranked by severity as `[severity] file:line — problem — recommendation`,
then the five changes you would make first.
