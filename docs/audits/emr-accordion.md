# Audit Report: `emr-accordion`

- **Date:** 2026-11-19
- **Layer:** L1 (`primitives`)
- **Verdict:** PASS (re-audited 2026-12-03, bead emr-3f0.6.1)
- **Verified Renderers:** Angular · React Web · Lit Web Component · (Expo typecheck via `emr-react` `check:react`)

## 1. Props, Events & Validation Parity
- [x] Canonical props & outputs implemented across Angular, React, and Lit (`controlId`, `items` with optional `icon`, `expandedIds`, `defaultExpandedIds`, `multiple`, `variant`, `size`, `headingLevel`, `readOnly`, `disabled`, React `renderContent`; outputs `expandedIdsChange`, `itemToggled`, `focused`, `blurred`).
- [x] Fixed Lit `"[object Object]"` `EmrBadge` rendering bug (`litNoObjectObject: true`), kept collapsed Web panels mounted in DOM with `hidden` for `.emr-print` / `@media print` reveal across Angular, React Web, and Lit (`accPanelRegionsInDom: 4`), added `role="heading" aria-level` wrapping triggers, monochrome `chevron-down` SVGs, and `ArrowDown`/`ArrowUp`/`Home`/`End` header navigation.
- [x] Verified `pnpm test` (`117/117` files, `1701/1701` tests), `check:react`, `check:ssr`, and `check:stories`.

## 2. Visual & Interactive Parity (Light & Dark, Desktop & 390px)
- [x] `1280x900` Light & Dark themes and `390x844` mobile layout verified on `http://localhost:3300/#emr-accordion` and `http://localhost:4200/?selector=emr-accordion&theme=dark` with `0` console/page errors, `0` failed requests, `60px` trigger height (`>= 44px`), and `0px` horizontal overflow (`mobileDiff: 0`, standalone `diff: 0`).

## 3. Website & Registry Docs
- [x] `http://localhost:3300/#emr-accordion` preview cards, Active Props & `components-docs.tsx` cycles, `examples/angular-preview/preview-app.component.ts` wiring, `entries-l1-l2-wave2.tsx`, `docs/catalog/L1-primitives.md`, `catalog.manifest.ts`, `component-api-manifest.ts` (`208`), and `registry` (`210`) updated and verified.

## 4. Findings / Follow-ups
Re-audit, bead emr-3f0.6.1 (benchmark: shadcn Accordion). The earlier "None" missed controlled-state defects:
- **Fixed (Lit):** `defaultExpandedIds` overwrote an explicitly empty host `expandedIds`, and a toggle then wrote the controlled `expandedIds` itself. Lit now keeps a private local selection used only while `expandedIds` is `undefined`; a host array is never mutated, so a rejected change leaves the UI unchanged.
- **Fixed (shared policy):** `resolveAccordionActiveIds` in `emr-controller` (controlled array, even `[]`, wins over local state and defaults); used by React and Lit, Angular already followed the rule. New export, nothing removed or renamed. Lit `expandedIds` is now typed `readonly string[] | undefined` and defaults to `undefined` (was `[]`).
- **Fixed (React Web):** header buttons exposed no `aria-expanded` in the DOM; now set via web props.
- **Fixed (rich content):** Angular had no way to project rich panel bodies; added `EmrAccordionPanelDirective` (`<ng-template emrAccordionPanel="id">`). React `renderContent` returning `null`/`undefined` now falls back to `item.content`.
- **Evidence:** `tests/gallery-accordion-card-audit.mjs` (React, Lit, Angular identical): explicit empty beats defaults, including after remount; rejected change by pointer, Enter and Space emits the intent and leaves the UI alone; multiple and single mode; Enter, Space, ArrowDown, Home; rich panel content visible only while open. Specs: `l1-accordion-card.models.spec.ts`, `l1-accordion-card.spec.ts`.
- Verdict stays `PASS`; no remaining findings.
