# REGISYNC

**Integrated Document Fulfillment and Quality Control System** — an academic prototype for the Registration Services Office, Batangas State University – The National Engineering University, Alangilan Campus.

> Developed for **IE 424 – Manufacturing and Quality Control** as part of the case study
> *“Process Evaluation and Quality Improvement of Student Document Request and Releasing at Batangas State University through Time Study and Statistical Quality Control.”*
>
> ⚠️ **Not an official university system.** All students, personnel, payments, grades and documents are **synthetic**. No real payments are processed. Interview findings are used only as contextual motivation, not as validated statistical results.

---

## 1. What REGISYNC does

The university already has an **Online Document Request System (ODRS)** for requests, appointments and tracking. Payment, preparation, verification, certification and releasing still require separate physical transactions.

REGISYNC is a **proposed extension** — not a replacement — focused on post-request fulfillment:

| Area | Proposed improvement |
|---|---|
| Payments | Online payment (simulated GCash / Maya / bank) + integrated cashier verification — removes the registrar → cashier → registrar walk |
| Preparation | Automated generation & printing for eligible documents (led by **Certified True Copy of Grades**); manual workflow preserved for legacy transcripts and diplomas |
| Controls | Quality verification, certification and dry seal are never bypassed |
| Releasing | Digital claim slip with a one-time QR token, identity/representative verification, duplicate-claim prevention |
| Operations | Command center, appointment capacity, workload of Windows 1–7 (incl. back-office duties), digital logbook |
| Quality | Seven basic QC tools computed live: check sheet, histogram, Pareto, scatter, fishbone, control charts, descriptive statistics |
| Improvement | **Process Improvement Lab** — resource-constrained discrete-event simulation comparing current vs. proposed processes |

## 2. Modules

1. **Command Center** — bento dashboard; every metric drills down to its records.
2. **Document Fulfillment** — drag-and-drop pipeline (`Received → Awaiting Payment → Payment Verified → Preparation → Quality → Certification → Ready → Released`, plus *On Hold / Requires Correction / Requires Reprint / Cancelled*), request table, Release Desk.
3. **Payments & Transactions** — verification queue, receipts, reconciliation, daily totals, method mix, CSV.
4. **Automated Print Center** — animated printers bound to real job states, batch/individual printing, capacity, failures, supervisor reprint authorization.
5. **Quality Assurance** — side-by-side inspection with document highlighting, approval/rejection, rework history, certification + dry seal.
6. **Appointments & Capacity** — calendar, AM/PM capacity, utilization, walk-ins, no-shows, reschedules, alerts.
7. **Workload Management** — Windows 1–7, back-office responsibilities, heatmap, what-if automation assumptions.
8. **Digital Logbook** — auto-maintained register with date range, filters, masking for non-registrar roles, CSV.
9. **Quality Control Analytics** — the seven tools, filters, CSV import/export, PNG download, fullscreen.
10. **Process Improvement Lab** — scenario presets, 16 parameters, animated side-by-side playback, comparative results.
11. **Student Experience Preview** — interactive phone that shares state with the portal (pay, receipt, tracking, notifications, claim slip, feedback).
12. **Reports** — daily, documents, payments, workload, QA, SQC, simulation comparison, feedback, audit trail.
13. **Settings** — configurable document catalog, theme, mock adapters, permission matrix, demo reset/export.

Global: command palette (**Ctrl/⌘ K**), notifications, quick actions, role switcher, **presentation mode**.

## 3. Architecture

```
Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS v4
├─ middleware.ts            HMAC-signed session → route-level role authorization
├─ app/(portal)/*           13 module routes (server layout re-verifies session)
├─ app/actions.ts           server actions: sign in / switch role / sign out (zod-validated)
├─ lib/workflow.ts          single source of truth for transition prerequisites
├─ lib/roles.ts             permission matrix & separation of duties
├─ lib/store.ts             Zustand store: all mutations go through workflow guards,
│                           write audit entries and notifications; throttled persistence
├─ lib/stats.ts             descriptive stats, histogram, Pareto, Pearson, I-MR, p-chart
├─ lib/simulation.ts        discrete-event simulation engine
├─ lib/seed.ts              deterministic synthetic dataset generator
├─ lib/adapters.ts          mock ODRS / SIS / payment / docgen / print / notify adapters
└─ supabase/                PostgreSQL schema, RLS, triggers, RPCs, seed
```

**Libraries:** Motion, Recharts, React Flow (`@xyflow/react`), TanStack Table, Radix primitives (shadcn-style components), cmdk, sonner, qrcode.react, date-fns, zod, html-to-image.

### Data modes

| Mode | When | Persistence |
|---|---|---|
| **Persistent demo mode** (default) | No Supabase env vars | Browser `localStorage`, per browser. Reset affects only that browser. Clearly labeled in the UI. |
| **Supabase** | `NEXT_PUBLIC_SUPABASE_*` set | Schema in `supabase/migrations` with RLS, workflow trigger, `verify_payment()` and `release_document()` RPCs. |

> The UI currently reads/writes through the demo store. The Supabase schema, policies and client helpers are complete and ready; wiring the store to Supabase queries is the next integration step (see *Limitations*).

### Security & privacy

- **Server-side authorization:** middleware verifies an HMAC-SHA256 signed, `httpOnly` cookie and blocks modules the role may not open; the portal layout re-verifies.
- **Separation of duties:** cashier verifies payments but cannot approve/certify/release; registrar cannot verify payments; supervisor authorizes reprints and capacity.
- **Workflow integrity:** `lib/workflow.ts` (client) and `enforce_stage_transition()` (database trigger) enforce the same prerequisites.
- **Duplicate prevention:** one live payment per request (partial unique index), `SELECT … FOR UPDATE` in RPCs, single-use claim tokens.
- **Privacy:** QR codes contain only a random token; student IDs are masked for non-registrar roles in the logbook; CSV export neutralizes spreadsheet formula injection; documents carry a **SAMPLE** watermark.
- **Audit:** every state change writes an audit entry (and DB audit triggers in Supabase mode).

## 4. Getting started

```bash
cd regisync
npm install
cp .env.example .env.local      # set SESSION_SECRET (any long random string)
npm run dev                     # http://localhost:3000
```

Sign in by choosing a demonstration role. Switch roles anytime from the top-right menu.

| Script | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript |
| `npm test` | Vitest unit tests (workflow, statistics, simulation, seed) |

### Environment variables

| Variable | Required | Notes |
|---|---|---|
| `SESSION_SECRET` | **Yes in production** | Signs session cookies. A development fallback exists — never rely on it when deployed. `/api/health` reports whether it is set. |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional | Enables Supabase mode. |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional | Server-only, for integration adapters. Never expose. |

## 5. Supabase setup (optional)

1. Create a project at supabase.com.
2. Run `supabase/migrations/20261201000000_init.sql` in the SQL editor (or `supabase db push`).
3. Run `supabase/seed.sql`.
4. Create staff users in **Authentication → Users** (use `@example.test` style emails) and insert matching `profiles` rows with roles.
5. Add the URL and anon key to `.env.local` / Vercel.
6. Auth callback URLs: add `http://localhost:3000/**` and `https://<your-vercel-domain>/**` under **Authentication → URL Configuration**.

## 6. GitHub workflow

- `main` is the stable branch; features are developed on `feat/*` branches and merged with `--no-ff` (or via pull requests).
- Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:` …).
- `.github/workflows/ci.yml` runs lint, type check, tests and a production build on every push to `main` and on pull requests.

Publish the repository (requires your GitHub account):

```bash
# Option A — GitHub CLI
gh auth login
gh repo create regisync --private --source . --remote origin --push

# Option B — create an empty repo named "regisync" on github.com, then:
git remote add origin https://github.com/<your-username>/regisync.git
git push -u origin main
git push origin --all
```

Before pushing, set your own commit identity for this repo if needed:
`git config user.name "Your Name"` and `git config user.email "<your GitHub noreply email>"`.

## 7. Deploying to Vercel

1. vercel.com → **Add New… → Project** → import the `regisync` GitHub repository (framework auto-detected: Next.js).
2. **Environment Variables** (Production + Preview): `SESSION_SECRET` (required); optionally the Supabase variables.
3. Deploy. Production deploys from `main`; every branch / PR gets a preview URL automatically.
4. Verify: open `/api/health` → `{"status":"ok", "sessionSecretConfigured": true}`, sign in, run presentation mode, refresh to confirm persistence.

The app uses no local filesystem persistence and no long-running processes; the print engine and simulation run client-side.

## 8. Simulation methodology (Process Improvement Lab)

- **Model:** discrete-event simulation; entities (requests) traverse step sequences; steps needing staff/printers wait in FIFO queues for a free unit of the resource pool (registrar, cashier, certifier, printer). In-person steps are served before back-office tasks in the shared registrar pool.
- **Service times:** triangular(0.7m, m, 1.5m) around each configurable mean m.
- **Arrivals:** appointments cluster at AM/PM session openings; walk-ins are uniform. Both scenarios use the **same arrival stream** (common random numbers).
- **Outputs:** cumulative staff-hours (Σ staff service time — personnel workload), turnaround and student in-office time (individual waiting — reported separately), completions within working hours, backlog, utilization (busy ÷ units × working minutes), bottleneck (max utilization), queue accumulation, physical transactions, manual steps.
- **Limitations:** hypothetical parameters; multi-day waits and back-office interruptions simplified; results indicate *potential* effects only.

## 9. Statistical methods

| Tool | Method |
|---|---|
| Descriptive | n, mean, median (linear interpolation), min, max, range, **sample** SD (n−1), quartiles |
| Histogram | Sturges’ rule default (k = ⌈log₂ n⌉ + 1), adjustable |
| Pareto | Descending frequencies, cumulative %, configurable reference threshold — no assumed 80/20 |
| Scatter | Pearson r, r², least-squares line; association ≠ causation note |
| Control charts | I-MR (X̄ ± 2.66·MR̄, UCL_MR = 3.267·MR̄); p-chart with variable n; rules: beyond 3σ, run of 8. Warnings below 20 points, no limits below 8. Days with < 80 % of requests released are excluded from turnaround series (right-censoring guard). |
| Fishbone | Editable 6M categories; causes marked hypothetical / under review / validated with evidence |

## 10. Testing

See [`docs/TESTING.md`](docs/TESTING.md). Summary: 39 automated unit tests (workflow prerequisites, separation of duties, duplicate prevention, statistics, simulation invariants, seed consistency) + a manual end-to-end walkthrough of all 14 presentation steps in Microsoft Edge.

## 11. Academic presentation

See [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md) for a ≤ 10-minute script. Start from **Quick actions → Start presentation mode**; each run creates a fresh demo request, switches roles automatically and can be reset at any time.

## 12. Known limitations

- Demo mode persists per browser; two presenters do not share state.
- The UI data layer is not yet wired to Supabase queries (schema, RLS and RPCs are provided and documented).
- Supabase Auth sign-in UI is not implemented; demo sign-in uses signed role cookies.
- No physical printer, payment gateway, ODRS or SIS integration — adapters are mocks with documented contracts.
- Statistical outputs and simulation parameters are synthetic/hypothetical and must be replaced by validated time-study data before drawing conclusions.

### Troubleshooting

- *Hydration warning mentioning an injected element (e.g. `scrnli_recorder_root`)* — caused by a browser extension modifying the page; React recovers automatically. Disable the extension or use a private window for presentations.
