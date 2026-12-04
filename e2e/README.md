# ParkPermit end-to-end tests (Playwright)

Browser tests for the admin app, one spec per module. They check the rules in `CLAUDE.md` and the acceptance
criteria in `docs/TEST_PLAN.md`. Read tests run against any environment. Write tests change data, so they run
only when you set `PP_WRITE=1`.

## Setup

```bash
cd e2e
npm install
npx playwright install chromium   # once per machine
```

Credentials come from environment variables, or from `../test-data.local.json` (git-ignored):

| Variable | Purpose | Default |
| --- | --- | --- |
| `PP_BASE_URL` | Client URL | `http://localhost:5173` (or `baseUrl` in `test-data.local.json`) |
| `PP_API_URL` | API URL | `http://localhost:4000/api` locally, `<PP_BASE_URL>/api` otherwise |
| `PP_EMAIL` / `PP_PASSWORD` | Admin login | `admin` entry in `test-data.local.json` |
| `PP_TERM_ID` | A term with a completed allocation | Term created by global setup, if `PP_WRITE=1` |
| `PP_WRITE` | `1` runs `@write` tests and creates a term | off |

## Run

```bash
# Read-only checks against a term that already has an allocation (safe on production with a read-only account)
PP_TERM_ID=<termId> npm test

# Full run on dev: creates a term "E2E run <time>", uploads the synthetic UAT fixture, runs the allocation,
# then moves and undoes one applicant. Do not run on production unless the owner has approved the writes.
PP_WRITE=1 npm test

npm run report     # open the HTML report
```

Run one module: `npx playwright test tests/moves.spec.js`.

## Modules (one spec per module)

| Spec | Module | Stories | Mode |
| --- | --- | --- | --- |
| `tests/auth.spec.js` | Sign-in, session guard, security headers | E1-S1, E1-S2 | read (one failed login) |
| `tests/upload.spec.js` | Upload summary, known data issues, replace confirmation | E2-S1, E2-S3 | read; `@write` replace |
| `tests/allocation.spec.js` | Totals, peaks, risk flag, one-sentence reasons | E3-S1, E3-S3, E3-S4, E3-S5 | read (API) |
| `tests/occupancy.spec.js` | Independent recount vs API and lot pages | E4-S2 | read |
| `tests/accessibility.spec.js` | Accessible bays: holders only, one per bay, panel | E3-S2, E4-S3 | read (API and UI) |
| `tests/privacy.spec.js` | No names, medical wording or personal fields; reasons shareable | E3-S5, E4-S4, E7-S2 | read |
| `tests/decisions.spec.js` | Decision list and ordering | E5-S1 | read; resolve actions are fixme |
| `tests/lot-detail.spec.js` | Applicant table, search, shift filter, copy reason | E4-S2, E4-S4 | read |
| `tests/dashboard.spec.js` | Overview numbers and lot cards match the API | E4-S1 | read |
| `tests/moves.spec.js` | Move preview, blocks, commit and undo | E6-S1, E6-S2, E6-S3 | read; `@write` commit |
| `tests/audit.spec.js` | Audit log order and content | E7-S3 | `@write` |
| `tests/accessibility-ui.spec.js` | Keyboard order, names, focus in the Move dialog | WCAG 2.1 AA | read |
| `tests/pending.spec.js` | Planned, not yet supported | E6, E7, E9 | fixme |

## Known defects

Tests for the defects in the validation report are wrapped in `test.fail`. They pass while the defect exists and
fail once it is fixed, which tells you to remove the wrapper:

1. Lot summary counts accessible-bay permits (`occupancy.spec.js`).
2. Applicant table page 2 range (`occupancy.spec.js`).
3. Audit log does not record uploads or runs (`audit.spec.js`). Confirm against E7-S3 scope first.
4. Move dialog has no full focus trap (`accessibility-ui.spec.js`).

## Rules for these tests

- Assert against the API where possible. Use the UI to check that the screen shows what the API says.
- Never sign in more than needed. Each failed sign-in counts toward the 15-minute lock. Only one test does a failed sign-in.
- Use only synthetic data (`data/fixtures/uat`). Never add a real person's data.
- Write tests leave the term in a usable state. The move test undoes its own change.
- `.state/` and `playwright-report/` are git-ignored.
