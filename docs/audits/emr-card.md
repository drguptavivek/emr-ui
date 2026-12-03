# Component Audit Report: `emr-card`

- **Verdict**: `PASS` (re-audited 2026-12-03, bead emr-3f0.6.1)
- **Date**: 2026-11-18
- **Layer**: L1 (`primitives/`)
- **Audited Targets**:
  - Controller: `packages/emr-controller/src/l1-primitives.models.ts` (`EmrCardVariant`, `EmrCardPadding`, `normalizeEmrCardVariant`, `normalizeEmrCardPadding`, `normalizeEmrCardTone`, `canActivateEmrCard`, `resolveEmrCardLabel`)
  - Angular: `packages/emr-ui/src/lib/primitives/emr-card-layout.component.ts` (`EmrCardComponent`), `emr.css`
  - React / Expo: `packages/emr-react/src/l1-display.tsx` (`EmrCard`)
  - Lit Web Component: `packages/emr-elements/src/l1-primitives.ts` (`EmrCardElement`), `packages/emr-elements/src/index.ts`
  - Previews & Docs: `examples/angular-preview/preview-app.component.ts`, `packages/emr-react/harness/gallery/parity/entries-l1-l2.tsx`, `packages/emr-react/harness/gallery/components-docs.tsx`, `docs/catalog/L1-primitives.md`

## Automated Verification
- `pnpm build:controller` — PASS
- `pnpm lit:public` — PASS
- `node scripts/build-component-api.mjs` — PASS (208 components)
- `pnpm registry:build` — PASS (210 items)
- `pnpm check:react` (`tsc --noEmit` Web + Expo Native) — PASS
- `pnpm build:ui` (`ng build emr-ui`) — PASS
- `pnpm vitest run packages/emr-elements/src/l1-primitives.spec.ts packages/emr-react/harness/gallery/parity/parity-workbench.spec.ts` — PASS (26/26 tests)

## Live Browser Verification (`http://localhost:3300/#emr-card`)
- **Initial Render & 1:1 Parity**: PASS — Header bar (`Baseline refraction summary` + `Recorded at 09:30 IST`) and body lines rendered identically across React, Lit, and Angular. Zero console/page errors.
- **Interactive Selection & Active Props (`variant`, `padding`, `tone`, `disabled`)**: PASS — Clicking card toggled `selected=true` (`aria-pressed="true"`, primary border & header tint) across all 3 frameworks; cycling `variant` (`outlined`/`elevated`/`filled`/`subtle`), `padding` (`md`/`lg`/`sm`/`none`), `tone`, and `disabled` synced 1:1 across React, Lit, and Angular.
- **Dark Theme & `390px` Width**: PASS — Strong contrast in Dark theme and clean `390px` stacking with zero horizontal overflow.

## Re-audit emr-3f0.6.1 (benchmark: Ant Design Card)
Findings fixed:
- **Header-only projection swallowed** (Angular, Lit): the header bar and its `header` slot rendered only with a title or subtitle. The header now renders for projected header content alone (Angular: always rendered, hidden by CSS `:has` when empty; Lit: `slotchange`). Lit also shows the footer whenever the `footer` slot has content; `hasFooterSlot` stays for compatibility.
- **Nested controls activated the card** (all renderers): a click, Enter or Space from a nested button, link, field or ARIA widget bubbled to the card. Shared policy `isEmrCardNestedControlEvent` (emr-controller; mirrored in emr-ui `emr-card.logic.ts`; React via `l1-controller.logic`) now ignores them; plain content and the card itself still activate. React Web uses the Pressable ref as the boundary.
- Evidence: `tests/gallery-accordion-card-audit.mjs` shows identical results in React, Lit and Angular (nested button and link by click, Enter, Space: 0 activations; plain content, Enter, Space on the card: activated; header-only and footer projection render). Specs: `l1-accordion-card.models.spec.ts`, `l1-accordion-card.spec.ts`.
- Verdict stays `PASS`; no remaining findings.
