# ParkPermit — decisions log

A running log of what's been built, in what order, and why — so anyone (human or Claude Code) picking up this backlog mid-way can read one place for current status before starting a task. One entry per checkpoint from the [implementation plan](../CLAUDE.md), added when the checkpoint starts and updated when it finishes.

This is a log, not a design doc: a decision that changes a PRD/ARCHITECTURE rule still gets those files updated directly. This file just records that it happened, when, and why.

---

## 2026-12-02 — Checkpoint 0: close the test debt on existing engine, ingest and fixtures

**Status:** done

**Scope:** `server/test/{engine,ingest,uat}`, `docs/DECISIONS.md`, `docs/PROJECT_STRUCTURE.md`, `CLAUDE.md`.

**Context:** an inventory of the repo found `server/src/engine/**`, `server/src/ingest/**` and `data/generator/**` already code-complete (covering E2, E3, and E8-S1), but with zero test files anywhere, despite `vitest.config.js` requiring ≥90% engine coverage and `expected.json` referencing a UAT test file that didn't exist. `npm test`/`npm run test:engine`/`npm run uat` would all fail. This checkpoint closes that gap before any new feature work (E1 onward) builds on top of it.

**Decided:**
- Keep the current engine file layout (`capacity.js`, `checks.js`, `occupancy.js`, `sort.js`, `reasons.js`, `summary.js`, `decisions.js`, `moves.js`, `index.js`) rather than refactor to the `exclusions.js`/`accessibilityPass.js`/`generalPass.js`/`fallback.js`/`flags.js` split named in `docs/PROJECT_STRUCTURE.md`. That split doesn't match how the pipeline is actually composed (exclusions/accessibility/general/fallback logic lives in `engine/index.js`, flags in `engine/occupancy.js`), and the code is correct and about to be tested — `PROJECT_STRUCTURE.md` is being corrected to match instead.
- Added a standing instruction to `CLAUDE.md` to read this file before starting any task/plan and update it when one finishes, so this log doesn't go stale the way the old file list did.
- Excluded `src/engine/types.js` from the coverage target in `server/vitest.config.js`, alongside the existing `cli.js` exclusion — it's JSDoc typedefs only, no runtime code, same rationale as `cli.js`.
- Ran `npm run format` (Prettier `--write`) repo-wide: `npm run lint` was failing on Prettier style even for pre-existing files (`CLAUDE.md`, `package.json`, most of `data/generator/**` and `server/src/{engine,ingest}/**`) that had apparently never been run through it. This is whitespace/quote-style only, no behavioral change; re-ran the full suite afterward to confirm.

**Shipped:** `server/test/{ingest,engine,uat}/*.test.js` (156 tests total: 37 ingest, 107 engine, 12 UAT). Coverage on `src/engine/**` (excluding `cli.js`/`types.js`): 99.6% statements, 93.1% branches, 100% functions, 99.6% lines — all above the 90% bar. `npm run test:engine -- --coverage`, `npm test -w server`, `npm run uat`, `node scripts/uat-coverage.js`, `node scripts/check-data-manifest.js`, and `npm run lint` all exit 0.

**Open questions:** none.

---

## 2026-12-02 — Checkpoint 0.5: minimal CI gate

**Status:** done

**Scope:** `.github/workflows/ci.yml`, `.github/pull_request_template.md`.

**Context:** CLAUDE.md's own Workflow section requires every merge to `main` to go "via PR with green checks," so CI can't wait until E9 at the end of the backlog — it needs to exist before the first feature PR (E1) opens.

**Decided:**
- Added only the `lint` and `test` jobs from `docs/CICD.md` §3 (lint; `test:engine` with coverage; `test -w server`; `uat`; the real-data guard). Left out `test -w client` (no client code exists yet — `vitest run` with zero test files would fail the job for the wrong reason), the `build` job (no `client/dist` or `server/Dockerfile` yet), and the `secrets`/gitleaks job. These land in checkpoint 6 once their prerequisites exist.
- Fixed a YAML quoting issue in the `concurrency` block copied from `docs/CICD.md`'s example (`ci-${{ github.ref }}` needs quotes inside a flow mapping or it doesn't parse) — validated with `js-yaml` before committing to it.

**Shipped:** `.github/workflows/ci.yml` (lint + test jobs, validated as parseable YAML with the expected job/step structure), `.github/pull_request_template.md` per CICD.md §2.

**Open questions:** none.

---

## 2026-12-02 — Checkpoint 1: E1 · Authentication and app shell

**Status:** done (server-side only; E1-S1-T3 and E1-S2-T3, the client-side login form and route guard, are deferred to checkpoint 3b once `client/src` exists — there's no UI to connect yet)

**Scope:** `server/src/{app.js,index.js,errors.js}`, `server/src/config/env.js`, `server/src/middleware/{requireAuth,validate,errorHandler,rateLimit}.js`, `server/src/models/User.js`, `server/src/routes/auth.js`, `server/src/seed/{seedAdmin,hashPassword}.js`, `server/test/api/*`.

**Decided:**
- Per E1-S2's acceptance criterion "every `/api` route except login returns 401 without a valid session," `requireAuth` is applied to `POST /auth/logout` and `GET /auth/me` as well, not just future feature routes — logout is not exempt. An expired/invalid session gets the same 401 as a missing one; the client (checkpoint 3b) treats any 401 on logout as "already logged out" and redirects anyway, so this doesn't create a dead end.
- Introduced one error code beyond CLAUDE.md's documented set: `RATE_LIMITED` (429), for the login throttle — none of `VALIDATION | UNAUTHORIZED | CONFLICT_VERSION | RULE_BLOCKED | NOT_FOUND` fit a rate-limit response. Also added `INTERNAL` (500) as the error handler's fallback for anything unexpected. Both follow the same `{ error: { code, message } }` shape.
- The login rate limiter uses `skipSuccessfulRequests: true` so only *failed* logins count toward the 5-in-15-minutes limit, matching the acceptance criterion's wording precisely (a correct login doesn't put the admin at risk of being locked out later).
- `server/test/api/setup.js` is a shared `mongodb-memory-server` + mongoose helper (`startTestDb`/`stopTestDb`/`clearTestDb`) meant to be reused by every future API test file (checkpoints 2 onward), not just auth's.
- The rate-limit test lives in its own file (`auth.rateLimit.test.js`) so it gets a fresh module graph and thus an un-exhausted limiter — express-rate-limit's counter is per-process/per-import, and sharing a file with other login tests would make test order matter.

**Verified:**
- `npm test -w server` (168 tests, including 12 new API tests) and `npm run lint` both green.
- End-to-end smoke test against a *real* MongoDB: since Docker wasn't actually running in this sandbox (docker-compose's `mongo` service couldn't start), used a standalone `mongodb-memory-server` instance in place of it — same real `mongod` binary, just not inside a container — pointed `server/src/index.js` and `seedAdmin.js` at it, and drove the real HTTP server with `curl`: health check, 401 with no cookie, 401 on wrong password (generic message), 200 + httpOnly/SameSite=Strict cookie on correct login, 200 on `/auth/me` with the cookie, 204 on logout, 401 on `/auth/me` after logout. All matched expectations. Worth re-running once against an actual `docker compose up -d mongo` when Docker Desktop is available, though the mechanics are identical.

**Open questions:** none.

---

## 2026-12-02 — Checkpoint 2: E2 · Data ingest and validation (HTTP layer)

**Status:** done (server-side only; E2-S1-T3 and E2-S2-T3, the upload screen and validation-report view, are deferred to checkpoint 3b)

**Scope:** `server/src/models/{Term,Lot,Applicant}.js`, `server/src/services/ingestService.js`, `server/src/routes/terms.js`, `server/test/api/terms.test.js`, plus a fix to `.prettierignore`.

**Decided:**
- A re-upload on a term that already has data (`status !== 'draft'`) is blocked with `409 RULE_BLOCKED` and `details.requiresConfirmation: true` unless the request includes `?confirm=true`. Nothing is written in that case, so a cancelled replacement (E2-S1-T3's client-side concern) is automatically safe — there's nothing to roll back.
- Blocking CSV errors (E2-S2-T2) are returned as a normal `200` with `canAllocate: false` and a populated `errors[]` — that's a successful *validation*, not a failed HTTP request. Nothing is persisted and the term's status doesn't move off `draft`.
- `Allocation.deleteMany({ termId })` on a confirmed re-upload is deferred to checkpoint 3a, noted with a comment in `ingestService.js` — the `Allocation` model doesn't exist yet, so there's no proposal to clear; `Term.status` reverting to `'uploaded'` already signals "no current proposal" in the meantime.
- Added `shift` to `ARCHITECTURE.md`'s `APPLICANT` collection row — the engine's `Applicant` type (and now the `Applicant` model) needs it; the doc had only listed `shiftRaw` and `windows`.
- **Found and fixed a process gap from checkpoint 0:** `npm run format` had reformatted `data/fixtures/uat/expected.json` (a generator-produced file), which the real-data guard then correctly flagged as "edited after generation." Fixed by excluding `data/fixtures`, `data/samples`, and `data/MANIFEST.json` from `.prettierignore` (they're regenerated with `npm run gen:data`, never hand-formatted) and running `npm run gen:data` to restore the file to the generator's own byte-exact output — confirmed identical to the pre-reformat version. `data/generator/**` itself (real source code) is still Prettier-formatted as normal.

**Verified:** `npm test -w server` (182 tests, 14 new), `npm run lint`, `npm run uat`, and `node scripts/check-data-manifest.js` all green.

**Open questions:** none.

---

## 2026-12-02 — Checkpoint 3a: E3 · Allocation engine (HTTP layer)

**Status:** done (server-side only; the dashboard/lot-detail UI that reads this API is E4, not scoped here)

**Scope:** `server/src/models/Allocation.js`, `server/src/services/allocationService.js`, `server/src/routes/allocation.js`, `server/src/routes/terms.js`, `server/src/services/ingestService.js`, `server/test/api/allocation.test.js`.

**Context:** the engine itself (`server/src/engine/**`) was already code-complete and tested as of checkpoint 0. This checkpoint wires it up to HTTP per `ARCHITECTURE.md` §6: `POST /terms/:termId/allocation/run`, `GET /terms/:termId/allocation`, and `GET /terms/:termId/lots/:lotId`. It also resolves the `Allocation.deleteMany` TODO left in `ingestService.js` by checkpoint 2.

**Decided:**
- `routes/allocation.js` is a separate router (`Router({ mergeParams: true })`) mounted under `termsRouter` at `/:termId`, matching `PROJECT_STRUCTURE.md`'s planned file layout rather than growing `terms.js` further. It relies on `termsRouter`'s own `requireAuth` rather than re-applying it.
- Each `run` **replaces** the term's existing `Allocation` outright (`deleteOne` + `create`, not update-in-place): `ARCHITECTURE.md` §3 says "`run` creates an `Allocation` with status `proposed`," and there are no moves yet (E6) for a rerun to disturb, so a fresh proposal is simplest. `version` therefore always starts at 1 — it exists now for `ARCHITECTURE.md`'s ERD shape and for E6's optimistic concurrency later, but isn't incremented by anything yet.
- `run` is blocked with `409 RULE_BLOCKED` on a `draft` term (nothing uploaded) and on a `finalized` term (read-only); otherwise (`uploaded` or `allocated`) it runs and sets `Term.status = 'allocated'`.
- `GET .../allocation` 404s until a run has happened (no silent empty-result response), and supports `?lot=`, `?status=`, `?flag=` query filters on `placements`, validated with the existing `validate` middleware against `req.query`.
- `GET .../lots/:lotId` returns lot detail with `occupancy: null` and `placements: []` when no allocation has run yet, rather than 404ing — the lot itself always exists once uploaded, independent of whether it's been allocated.
- Lot/Applicant Mongoose documents (`.lean()`) map directly onto the engine's `Lot`/`Applicant` input shape field-for-field, confirmed by an end-to-end smoke test (real `mongod` via a standalone `mongodb-memory-server`, real HTTP server, driven with `curl`): login, create term, upload, run, get allocation, get lot detail, 404 on an unknown lot — all matched expectations.
- Reused the `ruleBlocked` error helper already added to `errors.js` for this purpose (uncommitted leftover from before this checkpoint started) instead of constructing `ApiError` inline, and used it in `allocationService.js`'s two 409 cases.

**Shipped:** `server/src/models/Allocation.js`, `server/src/services/allocationService.js` (`runAllocation`, `getAllocation`, `getLotDetail`), `server/src/routes/allocation.js`, `Allocation.deleteMany` now wired into `ingestService.js`'s confirmed re-upload path.

**Verified:** `npm test -w server` (196 tests, 14 new — run with `--pool=forks --poolOptions.forks.singleFork`; the default pool crashed on worker teardown in this sandbox, unrelated to these changes), `npm run uat`, `npm run lint`, and the manual end-to-end smoke test above.

**Open questions:** none.

---

## 2026-12-02 — Checkpoint 3b: client app shell, sign-in and upload screens

**Status:** done (covers E1-S1-T3, E1-S2-T3, E2-S1-T3, E2-S2-T3 only — the proposal dashboard, lot detail, decisions, moves, approvals and finalize/export screens are E4-E7, not scoped here)

**Scope:** `client/{index.html,vite.config.js,.env.example}`, `client/src/**` (new: `main.jsx`, `App.jsx`, `routes.jsx`, `api/{client,auth,terms}.js`, `components/{RequireAuth,ValidationReport}.jsx`, `pages/{LoginPage,DashboardPage,UploadPage}.jsx`, `styles/index.css`, `__tests__/**`).

**Context:** `client/` had only `package.json` before this checkpoint. This scaffolds the app per `docs/PROJECT_STRUCTURE.md` and builds exactly the four tasks checkpoints 1 and 2 deferred, per `docs/APP_FLOW.md` steps 1-2 and the `ui-ux` skill's design principles (proposal-not-verdict framing isn't relevant yet since E4 isn't built, but the copy rules, one-`<h1>`-per-page, `role="alert"` for errors, and "never colour alone" all apply here).

**Decided:**
- `DashboardPage` is intentionally minimal: a "create term" form that hands off to `UploadPage`, not the KPI/lot-card dashboard from `APP_FLOW.md` step 3 (that's E4, and there's no `GET /terms` list endpoint yet to browse past terms against). It only exists so E1-S1-T3's "valid credentials open the dashboard" has somewhere to land.
- API calls use an absolute `VITE_API_URL` (default `http://localhost:4000/api`), not a same-origin relative path, matching `ARCHITECTURE.md` §8: client and server are deployed to separate hosts (static host vs. Node host), so they can't share an origin in production the way a dev-time proxy would assume.
- `RequireAuth` is a layout route (`<Route element={<RequireAuth />}>` wrapping nested routes) that calls `GET /auth/me` with `retry: false` and redirects to `/login` on any error or null data — this covers both "no session" (direct navigation) and "session just expired/logged out" (the cached query data flips to null) with one component.
- `useLogout`'s `onSettled` (not `onSuccess`) clears the cached session: checkpoint 1 decided the server gives a logged-out session the same 401 on `/auth/logout` as a missing one, and the client is supposed to treat that as "already logged out" rather than surfacing an error.
- The upload-replacement confirmation (E2-S1-T3) is a plain inline section, not a `<dialog>` with a focus trap — it's two buttons with no destructive-before-you-can-escape state, unlike the Move dialog the `ui-ux` skill describes for E6. Cancelling calls `upload.reset()` and sends no further request, so the existing term data and proposal are provably untouched (asserted in the test via the fetch mock's call count).
- Dropped the native `required` attribute from the two file `<input>`s in `UploadPage`: jsdom does not mark a `required` file input as valid after `userEvent.upload` sets its `.files` (confirmed by a throwaway repro test), which silently blocked form submission in tests. The rule itself ("both files required") is still enforced by the `Upload` button's `disabled` state and by the server's existing 400 `VALIDATION` response, so nothing is weakened.
- Client tests mock `fetch` directly (`__tests__/mockFetch.js`) rather than mocking the `api/*` modules or adding MSW (not a dependency) — a route table keyed by method + path substring, each with its own response cursor so a single endpoint can simulate "blocked once, then succeeds" for the confirmation flow.
- `client/src/__tests__/setup.js` explicitly imports `afterEach`/`cleanup` from vitest/Testing Library, since `vite.config.js` doesn't set `test.globals: true` — without that, Testing Library can't auto-detect a global `afterEach` and DOM trees accumulated across tests in the same file (caused duplicate-element test failures until fixed).
- Added `future={{ v7_startTransition, v7_relativeSplatPath }}` to both routers (app and test helper) to opt into React Router v7 behaviour now and silence the warnings, rather than defer it.

**Verified:** `npm test -w client` (12 new tests across `LoginPage`, `RequireAuth`, `ValidationReport`, `UploadPage`), `npm run build -w client` (Vite production build succeeds), `npm run lint`, and a manual smoke check serving the real `vite` dev server against the real HTTP server (from checkpoint 3a's smoke setup) — confirmed the login page, dashboard and upload page all load and the client reaches the server (health check, CORS). **Not verified in an actual browser**: no browser-automation tool is available in this environment, so interactive click-through relied on the Testing Library suite (which queries by role/accessible name against the real component tree) rather than a literal browser session. Worth a manual pass in a real browser when one is available.

**Open questions:** none.

---

## 2026-12-02 — Checkpoint 4: E4 · Allocation review

**Status:** done

**Scope:** `server/src/models/Allocation.js`, `server/src/services/allocationService.js`, `server/test/api/allocation.test.js`; `client/src/api/allocation.js`, `client/src/pages/{TermDashboardPage,LotDetailPage}.jsx`, `client/src/components/{KpiStrip,LotCard,OccupancyBars,AccessibilityPanel,ApplicantTable,FlagChip,ReasonCell}.jsx`, `client/src/{routes.jsx,pages/UploadPage.jsx,styles/index.css}`.

**Context:** builds all four E4 stories (dashboard KPIs/lot cards, lot occupancy/applicant table, accessibility confirmation, copy-reason) in one pass since they share one page and the same new API surface.

**Decided:**
- Added `Allocation.approvals` (keyed by lotId: `approved`/`approvedAt`/`overrideReason`, matching `ARCHITECTURE.md`'s `LOT_APPROVAL` ERD entity), defaulted to all-`false` on every `run`. E7 (approve/unapprove) isn't built yet, so every lot card and lot detail page currently shows "Not approved" — that's accurate, not a placeholder, since no lot has ever been approved before E7 exists.
- `GET /terms/:termId/allocation`'s `lots` map is now enriched with each lot's `name`, `block` and `approval` (joined from the `Lot` collection) alongside the engine's occupancy — the dashboard needs a display name and approval state per card, and this was the one call it already makes. Existing tests asserting `lots['LOT-A'].car.permits` kept passing since the enrichment only adds sibling fields, never restructures `car`/`bike`.
- `GET /terms/:termId/lots/:lotId`'s `placements` are now enriched with each applicant's `type`, `shift` and `vehicle` (joined from the `Applicant` collection) — the `Placement` shape in `ARCHITECTURE.md` doesn't carry those (they're applicant fields), but E4-S2's table needs them, and there's no separate "list applicants" endpoint to join them client-side.
- E4-S3's accessibility "green tick" is **term-wide** (`summary.accessibility.ok`, already computed by the engine), not per lot, per the story's literal wording ("every holder **in the term**") — `getLotDetail` now also returns `accessibility: allocation.summary.accessibility` so the per-lot panel can show its own accessible-bay counts next to that shared, term-wide confirmation state. The dashboard's per-card accessibility badge (E4-S1) uses the same flag for the same reason — there's no engine-computed per-lot accessibility confirmation to show instead.
- `OccupancyBars`'s per-pool ✓/⚠/✕ status word reuses the engine's own `pool.risk`/`pool.over` booleans (computed from the *worst* window) rather than recomputing 90%/100% thresholds per window client-side — the engine doesn't compute a per-window risk flag at all, only a pool-wide one from the peak window, so each window bar shows its real `load/cap` numbers and percentage but the status word is per pool, not per window.
- The dashboard is reached from `UploadPage`'s post-run "View dashboard" link (`/terms/:termId`), not from the term-creation `DashboardPage` at `/` — there's still no "list terms" endpoint, so `/terms/:termId` only becomes relevant once a term exists. Visiting it before any allocation has run shows an empty state linking to Upload rather than a loading spinner or an error.
- `ApplicantTable`'s search/filter (E4-S2-T3) is client-side over the already-fetched per-lot placements array — the data set is small (one lot's worth of applicants) and already in memory, so a server round-trip would be pure overhead.
- `ReasonCell`'s copy feedback is always-rendered (`<span role="status">`, empty when idle), not conditionally mounted, since an `aria-live` region that appears and disappears on every click isn't reliably announced — only its text content changes.

**Verified:** `npm test -w server` and `npm test -w client` (196 + 18 tests, 4 new server assertions on the enriched DTOs, 6 new client test files), `npm run uat`, `npm run lint`, `npm run build -w client`, and a manual end-to-end smoke test (standalone `mongodb-memory-server` + real server + `curl`) with a scenario crafted to exercise the interesting states in one pass: one lot at 100% peak (`risk: true`), one unplaced applicant with an open decision, and one accessibility holder confirmed in an accessible bay — confirmed the dashboard and lot-detail API responses match what the components expect field-for-field. **Not verified in an actual browser** (same limitation as checkpoint 3b): confirmed the Vite dev server serves the new routes' SPA shell via `curl`, but interactive click-through relied on the Testing Library suite.

**Open questions:** none.

---

## 2026-12-02 — Checkpoint 5: E5 · Decision list

**Status:** done

**Scope:** `server/src/models/AuditEvent.js`, `server/src/services/{decisionService,allocationService}.js`, `server/src/routes/{decisions,terms}.js`, `server/src/middleware/errorHandler.js`, `server/test/api/decisions.test.js`; `client/src/api/decisions.js`, `client/src/pages/DecisionsPage.jsx`, `client/src/components/DecisionActions.jsx`, `client/src/components/KpiStrip.jsx`, `client/src/pages/TermDashboardPage.jsx`, `client/src/routes.jsx`, `client/src/__tests__/DecisionsPage.test.jsx`.

**Context:** builds both E5 stories (the open decision list and resolving a decision) in one pass, same as checkpoint 4 did for E4. The engine side (`engine/decisions.js`'s `resolveDecision`, `engine/moves.js`'s `applyMove`) was already code-complete and tested as of checkpoint 0; this checkpoint wires it to HTTP and the UI, and adds the `AuditEvent` model the ERD always had but nothing had created yet.

**Decided:**

- The decision list's population and ordering is entirely derived from existing engine output, not reimplemented: `listDecisions` filters `Allocation.placements` to `!resolved && (NEEDS_DECISION || NO_LONGER_ON_CAMPUS)` — the same predicate `engine/summary.js`'s `openDecisions` KPI already uses — then sorts by a priority rank (accessibility-unmet holder → inactive/excluded → unplaced → suggested), tie-broken by `appId`. Because both numbers come from the same placement set, the dashboard KPI and the unfiltered decision-list count agree by construction (asserted in `decisions.test.js`), satisfying E5-S1-T3 without duplicating the count logic.
- E5-S2's "move" action is **not** the full E6-S1 Move dialog (live before/after preview, debounced `/moves/preview`) — that dialog and its dedicated endpoint are E6's scope, not built yet. Instead, `resolveOpenDecision` calls the same pure, already-tested `engine/moves.js#applyMove` that E6 will call too, through a minimal inline form (target-lot select + note, no bay-type picker — the engine's own accessible→general fallback default is used). A blocked attempt that needs an override reason surfaces the engine's own message (`RULE_BLOCKED`, "Override reason required…"); the UI reveals an override-reason field and lets the admin resubmit, rather than a live preview. This is a deliberate, narrower slice than E6's AC — flagged here so it isn't mistaken for E6 being done.
- Added `errorHandler.js` handling for `engine/checks.js#RuleViolation` → `409 RULE_BLOCKED` with `details.violations`. Nothing threw this across HTTP before (moves/decisions didn't exist yet), so the mapping didn't exist; `ARCHITECTURE.md` §3 already says "a violation is a 409," this just implements it.
- "Note required" and "unknown action" are both rejected at the HTTP layer by zod (`400 VALIDATION`) before reaching the engine, even though `engine/decisions.js#resolveDecision` also enforces a non-empty note itself (it throws `RuleViolation` there, for callers that don't go through HTTP, e.g. the `run-allocation` CLI). The two checks don't conflict — zod catches the common case with a clearer 400 before the engine's own 409 guard would.
- Exported `toEngineLot`/`toEngineApplicant` from `allocationService.js` instead of duplicating the Mongoose→engine mapping in `decisionService.js`.
- A successful `move` also clears the `approvals` entry (per `ARCHITECTURE.md` §5.4) for both the source and target lot on the `Allocation` document, matching what E6-S2 will require — harmless right now since E7 (approve) doesn't exist yet and every lot's approval is already `false`, but keeps `applyMove`'s one real caller correct as more of the pipeline is built.
- `AuditEvent` is written for every resolve (`decision:<action>` or `move`), with the placement's own `before`/`after` snapshot and the admin's cleaned note — a blocked attempt (missing override, invalid transition) persists and audits nothing, confirmed by a test.
- `resolveOpenDecision` returns the same shape as `listDecisions` (a fresh, unfiltered read after the write) so a non-TanStack caller gets a self-consistent result; the React client instead relies on TanStack Query's `invalidateQueries` on `['decisions', termId]` and `['allocation', termId]` and ignores the POST body, consistent with how `UploadPage`/`TermDashboardPage` already separate "did the write succeed" from "what does the screen show now."
- `KpiStrip`'s "Open decisions" number is now a link to `/terms/:termId/decisions` when a `termId` prop is passed (optional, so `TermDashboardPage`'s own test needed no change) — the only "open the decision list from the dashboard" entry point APP_FLOW.md asks for.

**Verified:** `npm test -w server` (209 tests, 13 new) and `npm test -w client` (23 tests, 5 new), `npm run uat`, `npm run lint`, `npm run build -w client`, `node scripts/check-data-manifest.js` all green. **Not verified in an actual browser** (same limitation as checkpoints 3b/4): relied on the Testing Library suite rather than interactive click-through.

**Open questions:** none.

---

## 2026-12-02 — Checkpoint 6: E6 · Move with live checks

**Status:** done

**Scope:** `server/src/{errors.js,models/AuditEvent.js,services/{moveService,decisionService,allocationService}.js,routes/{moves,terms}.js}`, `server/test/api/{moves,decisions}.test.js`; `client/src/{api/moves.js,components/{MoveDialog,ApplicantTable,DecisionActions}.jsx,pages/{TermDashboardPage,LotDetailPage,DecisionsPage}.jsx}`, `client/src/__tests__/{MoveDialog,TermDashboardPage,LotDetailPage,DecisionsPage}.test.jsx`.

**Context:** builds all three E6 stories (live preview, validate-and-save, undo) in one pass. The engine side (`engine/moves.js`'s `previewMove`/`applyMove`/`restorePlacement`) was already code-complete and tested as of checkpoint 0; this checkpoint wires it to `POST /terms/:termId/moves/preview`, `POST /terms/:termId/moves` and `POST /terms/:termId/moves/undo`, and builds the Move dialog APP_FLOW.md describes as reachable from both Lot detail and Decisions.

**Decided:**

- **Removed `move` as a `POST /terms/:termId/decisions/:appId/resolve` action**, undoing checkpoint 5's own narrower slice. E5 had `move` call `applyMove` directly from `decisionService` (no `expectedVersion`, no live preview) specifically because E6 didn't exist yet. Now that `moveService`/`POST /moves` is the real, versioned, previewed move path, keeping a second, lesser "move" inside the decisions endpoint would mean two divergent ways to do the same thing. `decisionService.resolveOpenDecision` now only handles the engine's own `DECISION_ACTIONS` (accept/waitlist/confirm/reinstate); `RESOLVE_ACTIONS` is gone. Client-side, `DecisionActions` no longer has a `move` option in its resolve dropdown — it has a separate "Move" button that opens the same `MoveDialog` used from `LotDetailPage`'s `ApplicantTable`, per APP_FLOW.md ("Select Move applicant from Lot detail or Decisions").
- `moveService.js` factors the shared pieces (`clearApproval`, `computeMove`) out of `commitMove` so they're not duplicated, but `commitMove` and `undoLastMove` each own their own fetch/persist/audit sequence — there wasn't enough shared structure between "commit a move" and "undo the last move" to extract further without a forced abstraction.
- `commitMove` **requires** `expectedVersion` (no fallback), unlike checkpoint 5's now-removed decisions-move path — this is the one real caller of optimistic concurrency CLAUDE.md asks for ("Moves use optimistic concurrency and always write an AuditEvent"), and the client always has the current `version` on hand (it's already fetching `useAllocation` for the lot list). A mismatch is `409 CONFLICT_VERSION`, a new error code (`errors.js`) that existed only in the documented list before this.
- **Undo tracks "last move" via the audit log, not a separate pointer.** `undoLastMove` finds the term's most recent `AuditEvent` with `action: 'move'` and `undone: false` (a new field on `AuditEvent`), restores its `before` snapshot with `engine/moves.js#restorePlacement`, marks that event `undone: true`, and writes a *separate* `action: 'undo'` event — so both remain visible in the eventual audit log (E7-S3), satisfying E6-S3-T3 literally. This only ever undoes a `move`; resolving a decision has no undo (not asked for, and decisions already have their own path back — e.g. `waitlist` then a fresh `move`).
- **The live preview is race-safe by construction, not by debouncing.** `usePreviewMove` is a TanStack `useQuery` keyed by `[termId, appId, targetLotId, bayType]`, not a mutation holding one mutable "last result." Changing the target lot creates a new cache entry; a slow, stale response populates the *old* key's cache, never the one currently rendered, so rapid target changes (E6-S1-T3) can't flicker to a stale result. No artificial latency exists in this stack to violate the "within 500 ms" AC — the preview is a single in-memory engine call over synthetic-scale data.
- Extended `allocationService`'s lot DTO with `distances` (from `Lot.distances`) and `getLotDetail`'s placement enrichment with `homeBlock`/`prefs`/`accessibility` — `MoveDialog` needs an applicant's own choices and each lot's distance from their home block to sort targets "chosen lots first, with distance" (APP_FLOW.md), and `decisionService`'s existing enrichment already carried `homeBlock`/`prefs` for the same reason.
- `MoveDialog` exposes a plain "Bay type" select (Automatic / General / Accessible) rather than hiding bay choice entirely — E6-S2-T1's accessible-bay block ("non-holder into an accessible bay") can only be exercised through the UI if the admin can request an accessible bay explicitly; the engine's own default (holder → accessible, else general) is always available as "Automatic."
- `MoveDialog` is a `role="dialog" aria-modal="true"` div (same pattern `UploadPage`'s replace-confirmation already uses), not a native `<dialog>` — focus moves to its heading on open and returns to the triggering button on close (`triggerRef`), and Esc closes it. **Not implemented:** a full keyboard Tab-cycle focus trap (ui-ux skill's "traps focus" is only partially met — focus starts and ends in the right place, but Tab can still leave the dialog). Worth revisiting with a small trap utility if this becomes a real accessibility finding.
- `TermDashboardPage` gets a single global "Undo last move" button (undo is a term-wide "last move," not scoped to one lot or dialog instance) rather than repeating it per lot or per decision row.

**Verified:** `npm test -w server` (218 tests, 10 new) and `npm test -w client` (31 tests, 8 new), `npm run uat`, `npm run lint`, `npm run build -w client`, `node scripts/check-data-manifest.js` all green. **Not verified in an actual browser** (same limitation as checkpoints 3b/4/5): relied on the Testing Library suite rather than interactive click-through, so the dialog's real focus/keyboard behavior in a browser is unconfirmed.

**Open questions:** none.

---

---

## 2026-12-03 — UI design direction, v0 prompts and front-end skills

**Status:** proposed (docs only; no client code changed)

**Scope:** `docs/UI_DESIGN.md`, `docs/V0_PROMPTS.md`, `.claude/skills/{v0-to-vite,design-system,occupancy-dataviz,motion-design,3d-campus-view,e2e-a11y-testing,frontend-performance}`, `docs/SKILLS.md`, `docs/PROJECT_STRUCTURE.md`, `CLAUDE.md`.

**Context:** the client (checkpoints 3b–6) is functionally complete through E6 but essentially unstyled. The team wants a polished UI generated with Vercel v0, plus skills for advanced front-end work, including a 3D view.

**Decided (to confirm before implementation):**
- Palette from the brief, adjusted for WCAG AA: brief teal `#14877f` (4.37:1) and coral `#e4572e` (3.68:1) fail text contrast on white, so text and buttons use `#0f6e67` and `#b8401c`; coral stays decorative. All ratios are recorded in UI_DESIGN §6.
- Adopt Tailwind CSS + shadcn/ui (Radix) + lucide-react + framer-motion in `client/`, so v0 output ports with little rework. React 18 + Vite + React Router + TanStack Query stay.
- The 3D campus view (three.js via `@react-three/fiber@8`/`drei@9`, the React 18 lines) is an optional, lazy-loaded enhancement that visualises shift sharing. It is never the only view: HTML overlay, table toggle and 2D fallback are required.
- Keep existing component names and tests; restyle rather than replace.

**Open questions:** confirm the Tailwind/shadcn adoption and whether the 3D campus view is in MVP scope or a stretch goal after E7.

---

## 2026-12-03 — UI redesign of the client

**Status:** done (branch `feat/ui-redesign`)

**Scope:** `client/src/{styles,lib,components,pages,api/terms.js,routes.jsx,App.jsx}`, `client/src/__tests__/*`, `docs/UI_DESIGN.md`, `docs/screenshots/`.

**Context:** implements `docs/UI_DESIGN.md` across every built screen (E1–E6), replacing the unstyled client.

**Decided:**
- Plain CSS with design tokens instead of Tailwind/shadcn, and inline SVG icons instead of an icon package: no new dependencies, initial JS 84 kB gzipped. This supersedes the "adopt Tailwind + shadcn" proposal above for the hand-built UI; it is still the route if v0 output is ported.
- A signed-in layout route (`AppLayout`) wraps every page except sign-in; pages stay testable on their own.
- Per-window status tone uses `RISK_THRESHOLD = 0.9` in `client/src/lib/status.js`, mirroring server config for display only; pool and lot status come from the API's `risk`/`over` flags.
- Campus view built as a 2D SVG map with an accessible lot list and table; WebGL 3D stays a stretch goal.
- `useRunAllocation`/`useUploadTerm` now invalidate cached term data so the sidebar and pages refresh after a run.
- Three test expectations changed deliberately: the accessibility badge no longer embeds "✓" in its text (icon is separate), and shift-meter labels now end with the status word (e.g. "…, near capacity").

**Verified:** 45 client tests (14 new: status helpers, campus mapping and controls, app shell), 218 server tests, 12 UAT, lint and build pass. Full flow driven in Chrome (sign in → upload UAT CSVs → run → overview → lot → move preview → decisions → campus) in light and dark; screenshots in `docs/screenshots/`.

**Open questions:** none new; E7 (approve, finalize, export, audit screen) is next.

---

## 2026-12-03 — E9 · CI/CD with AWS deployment from main, and release notes

**Status:** built; first AWS deploy waits for the one-time AWS setup (docs/CICD.md §5)

**Scope:** `.github/workflows/{ci,deploy}.yml`, `infra/{bootstrap,app}.yml`, `server/src/{lambda.js,middleware/originVerify.js,app.js,config/env.js}`, `client/src/api/client.js`, `scripts/{build-lambda,smoke-lambda,release-notes,setup-github.sh}`, `scripts/lib/release-notes.js`, skills `ci-pipeline`, `deploy-aws`, `release-notes`, docs.

**Decided:**
- **Only `main` deploys**, enforced three times: workflow trigger + guard job, GitHub environment `production` limited to `main` (configured), and an AWS OIDC role that trusts only that environment. This replaces the PRD's staging-on-main / production-on-tag flow; E9-S2 re-scoped and re-estimated 2 → 5 SP (total 86 → 89).
- **AWS shape:** CloudFront (S3 site via OAC, SPA rewrite function) with `/api/*` to an API Gateway HTTP API and the Express app on Lambda (Node 22, arm64); MongoDB Atlas; Secrets Manager. One domain keeps the `SameSite=Strict` session cookie working without CORS. A CloudFront-only `X-Origin-Verify` header blocks direct API calls. CloudFormation (no extra tooling), linted with cfn-lint.
- **Lambda bundle** with esbuild (already a Vite dependency), smoke-tested in CI with API Gateway v2 events against in-memory Mongo and the UAT fixture. That test found that serverless-http v4 leaves `Set-Cookie` in headers with an empty v2 `cookies` array, which would have broken sign-in on AWS; `lambda.js` now moves it explicitly.
- **Release notes on every push:** preview in each branch run's summary; on `main`, a `vX.Y.Z` GitHub Release after a successful (or not-yet-configured) deploy. Generated from Conventional Commits; semver bump rules in `scripts/lib/release-notes.js`.
- **Node 22** for CI, Lambda and `.nvmrc` (Node 20 reached end of life in April 2026).
- Branch protection is scripted (`scripts/setup-github.sh protect`) but applied only after `ci.yml` is on `main`, so open PRs are not blocked by check names they cannot produce.

**Verified locally:** lint; 226 server, 45 client (after the UI redesign merged), 14 script and 12 UAT tests; client build; Lambda bundle smoke test 10/10; cfn-lint clean on both templates; workflow YAML parses; history scanned for common secret patterns.

**Verified on GitHub Actions:** all six CI jobs green on the PR branch, including gitleaks (no leaks) and the Lambda smoke test.

**Not yet verified:** a real AWS deploy; it needs the one-time setup (`scripts/atlas-setup.sh`, `scripts/aws-setup.sh`), which the owner runs with their own credentials.

---

## 2026-12-04 — Azure as a deployment target

**Status:** built; first Azure deploy waits for `az login` + `scripts/azure-setup.sh`

**Context:** the AWS deployment (account 877969058937) works, but an organisation Cloud Custodian enforcer attaches an IP-allowlist CloudFront Function to `/api/*`, so the API answers 403 outside allowlisted networks and the pipeline's live smoke test cannot pass. AWS is kept as is (not removed); Azure added as an alternative target.

**Decided:**
- One Linux App Service (Node 22) serves the API and the React build from one origin (`serveClient` middleware, off unless `CLIENT_DIR` is set), bundled with esbuild (`npm run build:azure`), smoke-tested in CI (`npm run smoke:azure`).
- `DEPLOY_TARGET` repository variable chooses the cloud; the release notes record which one deployed.
- GitHub OIDC to a user-assigned managed identity with federated credentials for both subject formats (classic and immutable), Website Contributor on the web app only; basic-auth publishing and FTP disabled.
- MongoDB Atlas reused with a separate `parkpermit-azure` database user; the connection string goes straight into App Service settings.
- Login rate limiting keys on the client IP without its port, because App Service's front end includes the port in `X-Forwarded-For` (otherwise every request would get its own counter).

---

## 2026-12-04 — Two-term synthetic dataset and a portable synthetic-data kit

**Status:** done (branch `feat/E8-S1-two-term-synthetic-data`)

**Context:** the brief lists data "covering two terms": applications with arrival and departure times, lot list, accessibility records without medical details, past permit use and hourly occupancy, previous waitlist, campus rules. Only single-term applications and lots existed.

**Decided:**
- New dataset `data/samples/two-terms/` built by `data/generator/twoTerms.js` (seed 2026). Autumn 2026 is allocated by the **real engine**, and its permits, usage, hourly occupancy and waitlist derive from that result, so the previous term obeys the same rules as the app. Spring 2027 mixes returning applicants (some hours drift), still-waiting applicants, people who left campus (renewal rows marked not on campus, their permits still active) and new applicants.
- Applications gain `arrival_time`/`departure_time`; ingest already ignores extra columns, so the files upload unchanged. Day workers spanning two windows are recorded as `varies` (PRD §10 Q2).
- The brief's known issues are injected and asserted: "varies" hours (and messy spellings), same lot for every choice, permits held by people no longer on campus, occupancy counts including visitors and contractors.
- Existing outputs are byte-identical (UAT fixture, `expected.json`, term-seed42); the real-data guard now covers 16 files.
- Generic, dependency-free library and method as a portable skill, `synthetic-data-kit` (`lib/`: rng with forked streams, time, csv, integrity, manifest, names; plus a runnable template). The project generator and validator use it.

**Verified:** `npm run check:two-terms` 45/45 (keys, references, enums, ranges, campus rules, issues, UAT-1..7 coverage, both terms upload and allocate); 25 script tests (kit units, determinism, committed-file staleness, no medical or contact data in CSVs); template runs deterministically.


---

## 2026-12-04 — Backlog brought up to date and synced to GitHub

**Status:** done (branch `docs/backlog-current-state`)

**Decided:**
- The backlog tooling from the closed PR #3 (`backlog:jira`, `backlog:github`, `scripts/lib/backlog.js`) now ships with the repo.
- Status reflects `main` plus open PRs: code complete in an open PR stays **In Progress** until it merges. A `NOTES` map gives each unfinished story a "Current state" line in its GitHub issue.
- E9-S2 renamed "Deploy main to the cloud" (AWS or Azure, task T5 Azure target) and marked **Done**: live on Azure with a green deploy and live smoke test; AWS paused behind the organisation IP allowlist.
- New story **E8-S3 · Load two terms of history** (3 SP; PRD, backlog, test plan): covers PRs #46 and #47 and the production seed (T4, To Do). Totals: 27 stories, 92 SP, 84 subtasks.
- Remaining real gap: E6-S1-T3, an automated 500 ms preview responsiveness check.

**Synced:** 36 GitHub issues updated, #48 created (E8-S3, linked under E8). Stories: 21 Done, 6 In Progress. Project board not synced: the token lacks the `project` scope.

---

## 2026-12-04 — Approve, finalize, export, audit (E7) and the two-term data in MongoDB

**Status:** done. #47 squash-merged into the #46 branch after #46 had merged, so it reached `main` through a follow-up PR. Lesson: retarget a stacked PR to `main` before merging its base.

**Context:** the admin asked that every save lands in the database and that the brief's two-term data be in it. Create, upload, run, decisions, moves and undo already persisted, but E7 (approve, finalize, export, audit log) did not exist, upload and run wrote no audit events, finalized terms were not read-only, there was no way to list saved terms, and the history files (permits, usage, hourly occupancy, waitlist, accessibility records, rules) existed only as CSV.

**Decided:**
- E7 per ARCHITECTURE §6: approve and unapprove a lot (blocked by open decisions in the lot; over 100% needs an override reason; accessible overselling has no override), finalize (every lot approved and no open decisions, only on an explicit call, then every write returns `RULE_BLOCKED`), CSV export after finalizing (no names, accessibility only as `bay_type`), and an audit log covering upload, run, move, undo, decision, approve and finalize, with an override reason when one is given.
- Resolving a decision and undoing a move now reopen the affected lots' approval, like a move does.
- History collections (`permits`, `permitusages`, `occupancyreadings`, `waitlistentries`, `accessibilityrecords`, `campusrules`) are context only; the engine never reads them. The lot page shows the previous term's hourly gate counts labelled "Includes visitors and contractors; context only".
- `npm run seed:two-terms` loads the data through the real services. Autumn's decisions are replayed from its records and the term is finalized, and the result must equal `permits_issued.csv` (184 of 184). Spring is left as a proposal for the admin.
- `terms.code` uses a partial unique index (string codes only). A sparse index still counted `null`, so a second admin-created term would have failed (caught by a test).

**Verified:** server 256 tests (21 new), client 59 (6 new), UAT 12, scripts 25, `check:two-terms` 45/45, both bundle smoke tests, and an 18-step end-to-end check on a real server and MongoDB, reading every save back from the database. Evidence for the brief: `docs/VERIFICATION.md`.

---

## 2026-12-04 — E10 history and term carry-over

**Status:** done (branch `feat/E10-history-and-carry-over`)

**Context:** the admin wants history in the app, not a one-off upload. The demo history was only loadable by script.

**Decided:**
- History is produced by the app where possible. Finalize writes permits and the waitlist (E10-S1). A term can start from a previous one, copying its lots (E10-S5). Lots are edited in the app with the upload's validation, and an edit after a run marks the proposal stale (E10-S4).
- Only data the app cannot produce is imported. Gate counts come by CSV or a key-protected feed (`FEED_KEY`, off when unset, constant-time comparison). Accessibility records come by CSV with a column allowlist: anything else, such as medical fields, is dropped and reported, never stored (E10-S6). Every run is logged for the Data sources page.
- Admin views:
  - History list and term history: permits with use, waitlist, planned vs observed (E10-S2, S7);
  - applicant history with no name or accessibility fields (E10-S3);
  - carry-over report with stale-permit cancellation (E10-S5);
  - read-only campus rules with per-term snapshot match (E10-S8).
- All of it is advisory context: the engine reads none of it, and the waitlist, past use and gate counts never change ranking or capacity.
- Observed peaks are compared with total bays, not general capacity, because the counters include visitors and contractors.
- The seed uses the same import service and checks that Autumn's finalize-generated permits (184) and waitlist (52) match the records before replacing them with the richer records.

**Verified:** server 281 tests (25 new), client 69 (10 new), UAT 12, scripts 25, `check:two-terms` 45/45, both smoke tests, and a 12-step end-to-end run on a real server and MongoDB (close Spring → 184 permits; start Autumn 2027 from it; applications-only upload; carry-over; lot edit and stale flag; import; planned vs observed; applicant history; rules).
