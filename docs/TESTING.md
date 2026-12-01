# Testing report

Date: 2026-12-01 · Environment: Windows 11, Node 24, Microsoft Edge (Chromium).

## Automated (Vitest) — `npm test`

39 tests, all passing.

| Suite | Covers |
|---|---|
| `tests/workflow.test.ts` (15) | Stage skipping blocked; payment verification cannot be bypassed; automated docs need a printed job; manual docs need preparation; legacy TOR never automated; QA requires all mandatory checks; dry seal enforced; exceptions block progress; registrar cannot verify payments; cashier cannot approve QA; supervisor cannot release; duplicate payment verification/creation prevented; claim tokens single-use; release requires used token + verified ID |
| `tests/stats.test.ts` (14) | Mean/median/sample SD/range; empty input; quantiles; histogram conservation & Sturges; Pareto ordering, cumulative 100 %, data-driven vital few (no forced 80/20); Pearson ±1 and undefined; I-MR constants; out-of-control detection; insufficient-data and provisional warnings; p-chart variable limits |
| `tests/simulation.test.ts` (10) | Determinism; every request completes; resource capacity never exceeded; no service before enqueue; proposed flow reduces physical transactions & manual steps; staff-hours equal busy time; entity state; seed consistency (verified payments for paid stages, synthetic IDs, active claims) |

## Static checks

- `npm run lint` — 0 errors, 0 warnings
- `npm run typecheck` — 0 errors
- `npm run build` — production build succeeds (19 routes + middleware)

## Manual end-to-end (Microsoft Edge)

| Scenario | Result |
|---|---|
| Sign-in per role; middleware redirects unauthenticated users; restricted modules redirect with notice | ✅ |
| Presentation mode steps 1–14 (request → preview → payment → cashier verification → sync → queue → print → QA → certify → claim slip → release → logbook → analytics → lab) | ✅ |
| Student preview reflects cashier verification, receipt, claim slip and release notification in real time | ✅ |
| Re-scanning a released token is rejected (“Token already used”) | ✅ |
| Print engine animation follows queued → preparing → printing → printed | ✅ |
| Process Improvement Lab playback, scrubbing, speed, comparative metrics | ✅ |
| Check sheet tallies, Pareto threshold, control chart signals, fishbone rendering | ✅ |
| Light / dark themes | ✅ |
| Data persists after refresh (localStorage) | ✅ |

### Defects found and fixed during testing

- Kanban page froze due to shared-layout (`layoutId`) animation across ~40 cards → switched to position-only layout animation.
- Presentation bar rendered beneath modal slide-overs (stacking context) → floating chrome is portaled to `<body>`.
- Zustand selectors returning new arrays caused render loops → `useShallow`.
- Control chart showed a spurious low point for the current day (right-censoring) → days with < 80 % releases are excluded.
- Overly broad payment-update RLS policy → restricted to the `reconciled` column.

## Not verified here

- Narrow mobile viewport visually (the test browser window could not be resized); layouts use responsive breakpoints throughout.
- Vercel deployment and Supabase connectivity (require account authorization).
