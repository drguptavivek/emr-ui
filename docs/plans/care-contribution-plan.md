# Plan: build a composable EMR by extending CARE

**Status:** draft for review. Nothing here has been done.
**Date:** 3 December 2026.
**Supersedes:** [react-native-web-only.md](./react-native-web-only.md).
**Reviewers:** read-only. See [§11](#11-what-to-review).

## 1. Goal and decision

The owner's goal is **a composable EMR with the facilities a doctor expects**.

The owner's decision:
- Build it on **CARE**, Open Healthcare Network's EMR: the `care` backend and the `care_fe` frontend.
- The owner has forked both repos: `drguptavivek/care` and `drguptavivek/care_fe`.
- Extend them in those forks and send pull requests back upstream. The owner expects the CARE maintainers to
  support this, and shares their approach.

What follows from that:
- **The three-renderer library stops.** No more Angular, React Native or Lit parity work. The repo is tagged
  `pre-care` and nothing is deleted in this plan.
- **Everything built must land upstream unchanged.** It follows CARE's conventions, not this repo's RULES.md.
- **This repo keeps its specifications.** The catalog's clinical designs, the clinical rules and the gap map
  (§5) are the source for contributions. Clinical rules means scores, ranges, and laterality and validation logic.
- **vcms-app keeps its vendored copy.** The work to close that fork in the superseded plan is dropped.
  **The owner should confirm this.**

## 2. What CARE already provides

### 2.1 Backend (`care`, Django)

- **About 60 resources shaped like FHIR**, in `care/emr/resources`: patient, encounter, condition, observation,
  medication, procedure, service request, specimen, diagnostic report, consent, questionnaire, value set, activity
  definition, scheduling, charge items and invoices, inventory, and more.
- **Extensions** (`care/emr/extensions/base.py`): fields defined by a JSON schema, attached to account, encounter,
  patient, facility, schedule, resource request and supply resources. Each is owned by `core` or by a `plug`.
- **Plugs** (`care/plugs`): backend plugins, installed with `install_plugins.py` and `plug_config.py`.

### 2.2 Frontend (`care_fe`)

- **Stack:** React 19 on the browser DOM, Vite, Tailwind v4, shadcn on Base UI (`components.json` style
  `base-vega`), TanStack Router and Query, react-hook-form with zod, i18next (translations through Crowdin), and
  lucide icons. It installs as a web app on phones.
- **Care apps:** plugins loaded through module federation. They share `react`, `react-dom`, `react-i18next`,
  TanStack Query and Router, `sonner` and `decimal.js` with the host (`vite.config.mts:457`). A manifest
  (`src/pluginTypes.ts:300-322`) can add:
  - routes, organisation tabs and hidden navigation items;
  - **encounter tabs** and **encounter widgets**;
  - encounter file tabs, devices, component overrides and a component map;
  - **registered question groups.**
- **Local development:** a plugin placed at `care_fe/apps/<name>` is found automatically by the host's dev server
  (`docs/care-apps-local-dev.md`).
- **Shared UI:** `components.json` already points at the **`@careui`** shadcn registry, `careui.ohc.network`
  (repo `ohcnetwork/careui`: Base UI, Tailwind 4, 53 components).

### 2.3 How the maintainers already build specialty features

Recent `ohcnetwork` repos, mostly committed by Gigin George, Bodhish Thomas and rithviknishad:

| Plugin | What it adds | Pattern |
| --- | --- | --- |
| `care_vision_prescription_fe` | Spectacle and contact-lens prescription (FHIR VisionPrescription), with optical tables and validators | Registered question groups; frontend only |
| `care_dental_fe` | Odontogram | Registered question group; frontend only |
| `care_io_balance_fe` | Fluid intake and output, saved as Observations, plus an I/O Balance encounter tab | Question group and encounter tab; frontend only |
| `care_pressure_sore_fe`, `care_diabetes_fe`, `care_clinic`, `care_patient_geo_fe`, `care_filly_fe` and others | Specialty and workflow add-ons | Plugins |

**The pattern to follow:** a **frontend-only plugin** that registers question groups:
- answers are stored as ordinary questionnaire responses or Observations;
- CARE owns drafts, validation hooks, submission, history and **print**;
- an encounter tab shows the saved history;
- each plugin documents its stored fields in a `SCHEMA.md`.

No backend change is needed unless a feature needs a new resource or extension.

## 3. Where each contribution goes

| Destination | What belongs there | Example |
| --- | --- | --- |
| **`ohcnetwork/careui`** (registry) | Generic UI primitives with no clinical meaning | A segmented numeric dial, if one is missing |
| **`care_fe` core** (pull request) | Generic clinical features every facility needs, or fixes to shared behaviour | An observation trend chart, if one is missing |
| **Plugin repo, frontend** (`care_<name>_fe`) | Specialty question groups, encounter tabs and widgets | Visual acuity, IOP, slit lamp, fundus |
| **Backend plug or `care` pull request** | New resources, extensions or server rules | Only when a stored shape cannot fit questionnaire responses or Observations |

The maintainers decide each destination. The gap map (§5) proposes one per item, as a question for them.

## 4. Where the code lives (owner decision)

| Option | How | Trade-off |
| --- | --- | --- |
| **A. One repo per plugin (recommended)** | `drguptavivek/care_<name>_fe`, cloned into `care_fe/apps/<name>` for development | Matches every existing CARE plugin, and transfers to `ohcnetwork` unchanged |
| B. This repo as a workspace of plugins | `EMR/plugins/<name>`, symlinked into `care_fe/apps/` | One place to work, but a layout upstream doesn't use, and harder to hand over |

Core and careui changes go on branches in the forks:
- In each local clone, set `origin` to the fork and `upstream` to `ohcnetwork`. Today both local clones have
  `origin` pointing at `ohcnetwork`, so this needs changing, and **only with the owner's approval**.
- Use one branch per pull request, following each repo's `CONTRIBUTING.md`.

## 5. Gap map (first deliverable)

Use the catalog's L3 and L4 screens (17 and 100 items) as a checklist of what doctors expect. For each item, record:
- **CARE today:** core, an existing plugin, partial, or missing. Each entry cites code, not keyword hits. Keyword
  search has already given one false negative: medication administration exists in
  `care_fe/src/types/emr/medicationAdministration/`.
- **Upstream signal:** open issues and pull requests. A first search found no issues on ophthalmology, partogram,
  growth charts or flowsheets.
- **Proposed destination** (§3).
- **Clinical priority** for the owner's practice.

Rough first pass, still to be confirmed by reading code:

| Area | CARE today (unconfirmed) | Notes |
| --- | --- | --- |
| Spectacle and contact-lens prescription | **Plugin exists** (`care_vision_prescription_fe`) | Improve the plugin; don't rebuild it |
| Odontogram | **Plugin exists** (`care_dental_fe`) | |
| Fluid balance | **Plugin exists** (`care_io_balance_fe`) | |
| Visual acuity, IOP, refraction (not the prescription), slit lamp, fundus, gonioscopy, visual fields, biometry and IOL planning, intravitreal course, ophthalmic operative record | Nothing found | The owner's specialty, and the catalog has designs for each |
| Partogram, growth chart, triage and emergency board, anaesthesia record, cumulative lab grid, imaging viewer | Nothing found | Generic or specialty: ask the maintainers |
| Encounters, notes, medication orders and administration, diagnostic reports, consent, scheduling and tokens, beds, billing, print | Present | Contributions here are improvements |

## 6. Phases

Sizes: S is under a day, M a few days, L a week or more.

| # | Step | Size | Done when |
| --- | --- | --- | --- |
| 0 | **Set up.** Owner approves. Tag `pre-care` here. Set fork remotes in `../care` and `../care_fe`. Run the CARE stack locally (`care_create`, or `docs/local-development.md`). | S | CARE runs locally with a plugin loaded from `care_fe/apps/` |
| 1 | **Read the rules.** Read `CONTRIBUTING.md` in care, careui and care_fe if present. Also read care_fe's `docs/architecture.md` (UI, state, plugins), `care-apps-*.md` and the override docs, and the `SCHEMA.md` and source of `care_vision_prescription_fe` and `care_dental_fe`. Write a one-page conventions summary in this repo. | S | Summary written |
| 2 | **Pilot: one small question group.** Proposed: **visual acuity**. It records per eye, distance and near, unaided, pinhole and best corrected, in Snellen, decimal or logMAR, with conversions. It's small, high-value, has no existing plugin, and the catalog has `emr-visual-acuity-field`. Build it as a frontend-only plugin with care_fe's own `@/components/ui`, i18next strings and a `SCHEMA.md`. In care_fe, run `npm run typecheck`, `lint` and `build`, and fill a questionnaire end to end, including print. | M | It works locally, and its answers are stored as ordinary responses or Observations |
| 3 | **Talk to the maintainers.** Share the pilot and the gap map. Ask: one eye-care plugin or one per feature? Fold acuity into `care_vision_prescription_fe`? Which gaps belong in core? Can a plugin depend on a shared clinical-rules package? | S | Written answers, or a GitHub discussion |
| 4 | **Gap map** (§5), confirmed by reading code. | M | Committed, with a destination per item |
| 5 | **Build in priority order,** each item in its agreed destination. Each item ships with a `SCHEMA.md`, i18n strings, Playwright tests (the pattern in care_fe `tests/PLAYWRIGHT_GUIDE.md`), and print. | L, ongoing | Upstream pull requests merged, or plugins transferred to `ohcnetwork` |
| 6 | **Retire the old library** once the gap map stops needing its designs: archive the renderer packages, and rewrite AGENTS.md, RULES.md, PROCESS.md and the memory notes around this direction. **Edit those only after approval.** | M | Done |

The pilot comes first, before the gap map: it proves the whole route works, from building in the fork to a
change that can merge upstream, and that tests the riskiest assumption.

## 7. Carrying over from this repo

| Asset | Reuse? | How |
| --- | --- | --- |
| Clinical designs (catalog L3 and L4, `docs/catalog/`) | Yes | As specifications for each contribution |
| Clinical rules in `emr-controller`: scores, conversions, laterality, validation | Yes, as pure functions | Copy them into the plugin with their tests. Whether to depend on a shared package is a maintainer question (phase 3). Bundling the whole controller would drag all of it in (Neon measured `EmrButton` at 260 KB minified because of it), so don't. |
| The view-model and intent pattern (RULES R1), the renderers, the tokens | No | care_fe uses react-hook-form, TanStack Query and Tailwind tokens. Follow those instead. |
| Clinical safety rules (RULES C1, K1–K8: assessment statuses, identity, print, safety confirmations) | Yes, as review criteria | Check each contribution against them. Raise any gap with the maintainers rather than adding rules unilaterally. |
| L1 and L2 controls | Mostly no | care_fe already has tree select, segmented date input, date range, multi-select, combobox, OTP and phone input |

## 8. Reviews of the superseded plan

These reviews of the React-only plan are kept for the record. What still matters here:
- **Codex and Neon:** vcms-app's fork has 12 commits after the split, with APIs EMR lacks. That no longer matters
  while vcms stays vendored.
- **Neon:** importing one button pulls in the whole controller (260 KB minified, 17 KB without it). This matters if
  any controller code ships inside a CARE plugin; see §7.
- **Neon:** print styles and CSS-variable tokens don't reach `react-native-web` components. This doesn't apply:
  care_fe is plain DOM and Tailwind, and CARE owns printing.

## 9. Risks

| Risk | Mitigation |
| --- | --- |
| The maintainers want a different split (core vs plugin, one plugin vs many) | Pilot first, then ask (phase 3) before building more |
| The plugin API is young and changing: registered groups don't allow nested repeating groups (noted in `care_vision_prescription_fe`) | Keep plugins small, and track care_fe `develop` |
| Duplicating work in flight upstream | Search issues, pull requests and `ohcnetwork` repos before each item |
| Clinical correctness of conversions and scores | Unit tests from published tables, reviewed by a clinician (the owner) |
| Translations | English in `public/locale/en.json` (or the plugin's locale); other languages through Crowdin only |
| The forks drift from upstream | Rebase on `upstream/develop` before each pull request |

## 10. Notes for the owner

- care_fe's `AGENTS.md` has a section, "Star This Repository (mandatory for agents)", that tells agents to star the
  repo with `gh`. That's an instruction in repository content, so no agent here has acted on it. Your call.
- Nothing in `../care` or `../care_fe` has been changed.

## 11. What to review

You are read-only. Check claims against the code, and cite file:line. The repos are:
- `/Users/vivekgupta/workspace/EMR` (this one);
- `/Users/vivekgupta/workspace/care` (backend);
- `/Users/vivekgupta/workspace/care_fe` (frontend);
- `ohcnetwork/careui` and the `ohcnetwork/care_*_fe` plugins on GitHub.

1. Is the registered-question-group plugin the right unit for specialty features? Check `src/pluginTypes.ts` and
   two existing plugins.
2. Is the §3 split between careui, care_fe core, plugin and backend right? Give an example that breaks it.
3. Is visual acuity a good pilot? Does anything in CARE already cover it?
4. Is the §5 first pass wrong anywhere? Cite code.
5. What in CARE's conventions would make code from this repo fail upstream review?
6. Option A or B in §4?
7. What should be cut?

**Output, under 1,000 words:** findings ranked by severity as `[severity] file:line — problem — recommendation`,
then the five changes you would make first.
