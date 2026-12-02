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
