# US-17.7 Quality C — evidence (2026-12-20)

Scope: domain C (weather + outfits + wear history), screens 4 and 9–11. Branch: `feat/us-17-7-c`.
Contract reference: `contracts/manifest.json` (v1.1), `docs/project/quality/CONTRACTS.md`.

## Automated checks (local, reproducible)

| Command | Result |
| --- | --- |
| `npm run test:domain-c` | PASS (125 tests, 0 fail) — includes new `a11y.test.mjs` and `quality.test.mjs` |
| `npm run test:contracts` | PASS (21 tests, 0 fail) |
| `npm run typecheck` | PASS |
| `npm run check:project` | PASS |
| `npm run check:migrations` | PASS (includes C migrations + atomic outfit writes) |
| `npm run lint` | FAILS on pre-existing unrelated files (`src/features/lookbook/sharing.ts` unresolved expo modules; `src/lib/weather/index.ts` BOM warning). No domain-C lint errors reported by this run. |

## What is covered by domain-C tests

- **Success/empty/error/loading:** `kit.test.mjs`, `what-to-wear.screen.test.mjs`, `suggestions.screen.test.mjs`, `today.screen.test.mjs`, `outfit-detail.screen.test.mjs`.
- **Weather failed / no city / fallback:** `weather.service.test.mjs`, `today.screen.test.mjs`, `what-to-wear.screen.test.mjs`, `suggestions.screen.test.mjs` (slow/failure cases).
- **Proposals with own IDs only:** `suggestions.model.test.mjs`, `suggestions.screen.test.mjs`, `suggest-function.test.mjs` (rejects foreign IDs / malformed AI output; deterministic fallback uses own ready garments).
- **Persistence / atomicity / RLS:** `adapters.test.mjs` (RPC payloads + session headers), `database.test.mjs` (PGlite real migrations + RLS + atomic save/replace + idempotent mark worn + rollback).
- **Wear events immutable + idempotent:** `outfit-detail.wear.test.mjs`, `database.test.mjs`, `kit.test.mjs`, `quality.test.mjs`.
- **Edited outfit after five uses (key case):** `quality.test.mjs` + `database.test.mjs` — 5 historical events keep original garment snapshot after replace/edit; new wear creates a new snapshot; count derives from real events.
- **Two-user isolation / permissions:** `database.test.mjs` (RLS, cannot write/read other user), `quality.test.mjs` (other user cannot read/mutate demo outfit).
- **Slow network:** `weather.service.test.mjs`, `adapters.test.mjs` (network/abort mapped to retryable error), `quality.test.mjs` (loading stays pending until transport resolves).

## Accessibility / Stitch evidence (heuristic + visual)

- Static heuristic guard added: `tests/domain-c/a11y.test.mjs` checks C screens for roles/labels/states, touch targets >=44px, and loading/error/empty semantics.
- Visual evidence (screens 4, 9, 10, 10 regenerated, 11): `docs/project/evidence/domain-c/` (`screen-*.png`, `walkthrough-c.webm`, `REVIEW.md`, `media-manifest.json`).
- Manual screen-reader / keyboard focus audit on real device remains pending (tracked for #83 / cross validation).

## Defect found and fixed in this branch

- **C-QA-001 (a11y, low, fixed):** Weather edit icon in `WhatToWearScreen.tsx` was 40x40px; raised to 44x44px to meet touch-target minimum. Covered by `tests/domain-c/a11y.test.mjs`.

## Producer/consumer contract evidence

- Producer/consumer handoff tests: `tests/domain-c/handoff.test.mjs` (C -> A try-on request, C -> D save-look request, domain errors on invalid input).
- Contract/fixture compatibility: `tests/domain-c/contract.test.mjs`, `tests/domain-c/kit.test.mjs`.
- Real adapter shape (simulated transport, no real Supabase/AI credits): `tests/domain-c/adapters.test.mjs`.

## Not claimed as real integration

- No real Supabase Auth/RLS/storage with two real users in this run (local DB uses PGlite migrations + simulated JWT claims).
- No real Open-Meteo / LLM / Clothsy / provider credentials used.
- Cross-domain real integration remains for #83 hitos.
