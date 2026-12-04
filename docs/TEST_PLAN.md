# ParkPermit MVP test plan

Status: draft v1
Sources: [backlog](backlog/README.md) (27 stories, 92 SP), [PRD](PRD.md) §6, §8, §9, §10, [CLAUDE.md](../CLAUDE.md) non-negotiable rules.
Written for: the team (tech lead, developers, QA, product owner).

---

## 1. Scope

**In scope:** all 27 stories in E1–E9, the seven UAT cases, the non-functional requirements in PRD §9, and the CI and deployment gates.

**Out of scope:** real personal data (not permitted), penetration testing (security review only, per [SKILLS.md](SKILLS.md)), load beyond the 500-applicant target.

## 2. Objectives

1. Show that the non-negotiable rules hold on every allocation run and every move.
2. Show that UAT-1 to UAT-7 pass on the synthetic fixture with `npm run uat`.
3. Keep engine coverage at or above 90% (lines, branches, functions, statements).
4. Make sure every acceptance criterion in the backlog has at least one automated test, or a named manual check when automation is not practical.

## 3. Test levels and tools

| Level | What it covers | Tool | Location |
| --- | --- | --- | --- |
| Engine unit | Capacity, sorting, checks, occupancy, reasons, moves, decisions | Vitest | `server/test/engine/` |
| Engine invariants | Accessible bays, capacity and one-holder-per-bay after every run and move | Vitest | `server/test/engine/invariants/` |
| Determinism | Shuffled inputs give identical placements, reasons and occupancy | Vitest | `server/test/engine/determinism/` |
| Ingest | CSV parsing, header checks, normalisation, validation report | Vitest, papaparse | `server/test/ingest/` |
| UAT | UAT-1..7 against `data/fixtures/uat/expected.json` | Vitest (`npm run uat`) | `server/test/uat/` |
| API | Auth, route guards, moves, approvals, audit, export, error envelope | Supertest, mongodb-memory-server | `server/test/api/` |
| Client | Forms, lot cards, tables, copy action, redirects | Vitest, Testing Library, jsdom | `client/test/` |
| Accessibility | WCAG 2.1 AA checks per screen | axe-core in Testing Library tests, plus a manual keyboard and screen-reader pass | `client/test/a11y/` |
| Pipeline | Lint, tests, UAT, data manifest, secret scan, builds | GitHub Actions ([CICD.md](CICD.md)) | `.github/workflows/` |
| Deploy smoke | Bundled Lambda in CI (`npm run smoke:lambda`); health endpoint and sign-in page after each AWS deploy | Node script, curl | Build job and post-deploy step |
| Manual UAT | Product owner runs the seven cases on the deployed site | Checklist | Recorded in the PR |

**Tooling gap:** axe-core is not yet in `client/package.json`. Add it before the accessibility tests are written.

## 4. Priority

| Priority | Meaning | Areas |
| --- | --- | --- |
| P0 | Blocks release. A failure here breaks a non-negotiable rule. | Accessible bays (E3-S2, E4-S3, E6-S2). No personal data in placement, reasons or exports (E3-S5, E4-S4, E7-S2). Admin final control (E5, E6, E7-S1, E7-S2). Determinism (E3-S3-T3). Audit (E7-S3). Auth (E1). |
| P1 | Must work for the MVP demo. | Capacity and shift logic (E3-S1, E3-S3). Fallback (E3-S4). Dashboard and decision UI (E4, E5). Move preview (E6-S1). Upload and validation (E2). |
| P2 | Quality and delivery. | AWS deploy from main, smoke checks and release notes (E9-S2). Accessibility polish beyond AA minimums. |

## 5. Test matrix by story

Case IDs are short names for the test to write. They become the test titles.

### Term setup (E1, E2)

| Story | SP | Levels | Key cases | UAT | Priority |
| --- | ---: | --- | --- | --- | --- |
| E1-S1 Admin sign-in | 3 | API, client | Valid login returns 200 and an httpOnly cookie. Wrong password and unknown email return the same generic error. Sixth failed attempt within 15 minutes is rate-limited (429). Password checked against a bcrypt hash. Admin seeded from env. | — | P0 |
| E1-S2 Session protection and logout | 2 | API, client | Every `/api` route except login returns 401 with no, invalid or expired session. Logout clears the cookie and the next request returns 401. Direct navigation to a protected screen redirects to login. | — | P0 |
| E2-S1 Upload term CSV files | 5 | Ingest, API, client | Missing file returns VALIDATION. Wrong header is reported. Row counts are returned. Files over 2 MB are rejected. Re-upload without confirmation changes nothing. Confirmed re-upload replaces data and clears the proposal. Cancel keeps the previous data and proposal. | all | P1 |
| E2-S2 Review CSV validation results | 3 | Ingest, API, client | Missing ID, unknown lot and bad enum are listed with row numbers. A blocking error stops the run (VALIDATION). Warnings alone allow the run. Report shows errors and warnings separately. | — | P1 |
| E2-S3 Normalise known data issues | 3 | Ingest | `varies` maps to all three windows and sets `HOURS_VARIES`. Duplicate choices collapse in order. All-same-lot sets `SAME_LOT_ALL_CHOICES`. `active=no` is excluded with `NO_LONGER_ON_CAMPUS` and gets no bay. Changing `past_peak_count` leaves capacity results unchanged. | 5, 6, 7 | P0 |

### Allocation and review (E3, E4)

| Story | SP | Levels | Key cases | UAT | Priority |
| --- | ---: | --- | --- | --- | --- |
| E3-S1 Calculate lot capacity | 3 | Engine unit | Default car capacity is 13 and bike is 18 (BR-1). Zero visitor bays. Zero reserved bays. Zero accessible bays. Each pool starts with zero load in all three windows. Capacity values come from the CSV, not code. | 1 | P1 |
| E3-S2 Allocate accessible bays first | 5 | Engine unit, invariants, UAT | Holders take accessible bays in choice order. Holder with no free accessible bay gets `NEEDS_DECISION` and never a general bay. Accessible occupancy never exceeds 100%. One holder per bay regardless of shift. Non-holder never in an accessible bay. | 4 | P0 |
| E3-S3 Allocate general bays by rank and shift | 8 | Engine unit, determinism, invariants, UAT | All first choices are processed before any second choice, then third. Tie-break order is staff, faculty, contractor, student, then distance, then ID. BR-3 is checked for every window the shift covers. `varies` uses all three windows. Night permits share bays with early and afternoon holders. Shuffled inputs give identical output. | 1, 2, 3, 5 | P0 |
| E3-S4 Suggest fallback lots | 3 | Engine unit, UAT | No fitting choice gives the nearest lot to the home block as `suggested` with `NEEDS_DECISION`. Suggestions count toward occupancy. No fitting lot gives `unplaced` with `NEEDS_DECISION`. | 2, 7 | P1 |
| E3-S5 Explain every allocation outcome | 3 | Engine unit, invariants | Every placed, suggested, unplaced and excluded record has a non-empty one-sentence reason. Reasons mention only the applicant's own lot, choice rank, priority group and shift. No other applicant's ID or name appears. Output contains no name, gender, age or medical field. | all | P0 |
| E4-S1 Review the allocation dashboard | 3 | API, client | Lot cards show car and bike permit counts, peak percentage, accessibility status and approval state. Traffic-light colour also has a text label. Choice 1, 2 and 3 percentages plus unplaced and open decision counts are shown. | 1, 2 | P1 |
| E4-S2 Inspect lot occupancy and applicants | 5 | API, client | Per-shift bars for early, afternoon and night against capacity, for cars and bikes. Night load shown separately. Applicant table has type, shift, choice rank, flags and reason. Search and filters combine. Suggested rows are labelled in text, not only colour. | 2, 3 | P1 |
| E4-S3 Check accessibility on lot detail | 2 | API, client | Panel shows accessible bays used and available for each pool. Confirmation tick appears only when every holder is in an accessible bay or has an open decision. A holder with neither leaves the tick off. | 4 | P0 |
| E4-S4 Copy a placement reason | 2 | Client | Copy button on each row, operable by keyboard. Clipboard text equals the row's reason. Success or failure is announced to assistive technology. Text contains no other applicant's data. | all | P0 |

### Decisions and finalization (E5, E6, E7)

| Story | SP | Levels | Key cases | UAT | Priority |
| --- | ---: | --- | --- | --- | --- |
| E5-S1 List applicants needing a decision | 3 | API, client | List includes `NEEDS_DECISION`, `NO_LONGER_ON_CAMPUS` and unmet accessibility, with accessibility first. Flag and lot filters combine. Dashboard count equals the unfiltered list length. | 2, 4, 6, 7 | P0 |
| E5-S2 Resolve applicant decisions | 3 | API | Accept suggestion, move, waitlist, confirm exclusion and reinstate. Each needs a note (missing note returns VALIDATION). Each writes an audit event with before and after values. Resolved items leave the list. Reinstated applicant is awaiting placement (see open question 1). | 6 | P0 |
| E6-S1 Preview a placement move | 5 | API, client, performance | Preview returns before and after peak per shift for source and target, and saves nothing. At 90% or more, a warning label appears. Above 100%, the state is red and labelled in text. Preview responds in under 500 ms on the 500-applicant fixture. Rapid target changes show only the last selection. | 2, 3 | P0 |
| E6-S2 Validate and save a move | 3 | API, invariants | Non-holder into an accessible bay returns RULE_BLOCKED with an explanation. Exceeding accessible bays is blocked. Exceeding general capacity without a reason returns VALIDATION. With a reason, the move saves. Stale `expectedVersion` returns CONFLICT_VERSION. Moving an approved lot's applicant reopens that lot's approval. | 4 | P0 |
| E6-S3 Undo the last move | 2 | API | Undo restores placement and occupancy. Undo writes its own audit event. Undo is rechecked against the rules and blocked if it now breaks one. Undo after finalization is rejected (read-only). | — | P1 |
| E7-S1 Approve an allocation lot | 3 | API, client | Approval is rejected while the lot has open decisions or is over 100% without an override. The UI disables approval and states the reason. Approval stores the timestamp and the admin. Nothing is approved automatically. | — | P0 |
| E7-S2 Finalize the term and export | 3 | API | Finalize is rejected until all five lots are approved. After finalization, writes return RULE_BLOCKED. Export columns are exactly applicant ID, lot, bay type, shift, choice rank, status and reason. Export has no accessibility flag beyond `bayType` and no name. | — | P0 |
| E7-S3 Audit term changes | 3 | API | Audit log records upload, run, move, override, decision, approval and finalization. Each entry has a timestamp, an actor, and before and after values where state changes. History is returned in order. | — | P0 |

### Quality and delivery (E8, E9)

| Story | SP | Levels | Key cases | UAT | Priority |
| --- | ---: | --- | --- | --- | --- |
| E8-S1 Generate synthetic UAT data | 3 | Data | Two runs with the same seed give identical output. About 180 applicants and 5 lots. At least one lot is oversubscribed in a vehicle and shift window. Rows for UAT-1..7 exist. Manifest check passes. No real names. | all | P1 |
| E8-S2 Automate the seven UAT cases | 3 | UAT | One assertion per UAT case. A deliberately wrong expectation in a throwaway branch makes `npm run uat` exit non-zero. Pass/fail table is produced for the PR. | all | P0 |
| E8-S3 Load two terms of history | 3 | Data, API | Same seed gives identical files and the committed files match a fresh generation. `check:two-terms` passes (keys, rules, known issues, UAT coverage). Seeding twice skips existing terms. The previous term's finalized placements equal its permits. Accessibility records have no medical fields. Past occupancy is labelled as including visitors and contractors. | all | P1 |
| E9-S1 Gate changes with CI | 3 | Pipeline | A PR with a failing lint or test check cannot merge. Engine coverage below 90% fails the build. Branch protection requires the checks. | — | P0 |
| E9-S2 Deploy main to the cloud | 5 | Pipeline, smoke | Push to `main` deploys only after CI is green; branches and manual runs elsewhere are refused; health endpoint returns 200 and the sign-in page loads; a release with notes is published. | — | P1 |

## 6. Cross-cutting tests

These are required by the PRD but have no task in the backlog. Add them to the stories named.

| Test | Source | Add to |
| --- | --- | --- |
| Allocation of 500 applicants completes in under 2 seconds | PRD §9 | E3-S3 |
| CSV upload over 2 MB is rejected | PRD §9 | E2-S1 |
| Every endpoint validates input with zod and returns the error envelope `{ error: { code, message, details } }` | CLAUDE.md, PRD §9 | E1-S2 |
| helmet security headers are present on responses | PRD §9 | E1-S1 |
| Privacy sweep: scan every API response, export and reason for `name`, `gender`, `age` and medical fields. The accessibility flag appears only as `bayType` and on the accessibility panel and applicant row. | PRD §9, BR-5, BR-10 | E3-S5, E7-S2 |
| WCAG 2.1 AA check on every screen (axe, plus keyboard walk-through) | PRD §9 | E4-S1 to E7-S1 |
| Occupancy is never conveyed by colour alone | CLAUDE.md, PRD §9 | E4-S1, E4-S2, E6-S1 |
| `past_peak_count` never appears in a capacity calculation | BR-11 | E2-S3 |
| Engine has no I/O, `Date.now` or `Math.random` (static check) | CLAUDE.md | E3-S3 |

## 7. Entry and exit criteria

**Entry, per story:** code is on a `feat/E<n>-S<n>-<slug>` branch. Fixtures and the in-memory database are available.

**Exit, per story:** every case in section 5 is automated and passing. CI is green. The change has been reviewed with the `review-code` skill. Relevant UAT cases pass.

**Exit, release:**
- `npm run uat` is green.
- Engine coverage is at least 90%.
- No open P0 defects.
- Product owner has signed off the seven UAT cases on the deployed site.

## 8. Build order

Follow CLAUDE.md: engine tests first, because the UI depends on the engine.

1. E3-S1 and E3-S2 (capacity and accessible bays), then E3-S3 (general allocation and determinism).
2. E2 ingest tests, which feed the engine.
3. E3-S4 and E3-S5 (fallback and reasons).
4. E1 auth tests, then API and client tests for E4 to E7.
5. E8-S1 and E8-S2 (UAT automation). These depend on steps 1 to 3.
6. E9 pipeline gates.

## 9. Open questions

These affect the expected results. Decide them before writing the related tests. Each proposed answer is a default, not a decision.

1. **Reinstating an inactive applicant (E5-S2 vs BR-6 and E2-S3-T2).** Does reinstatement place the applicant immediately, or only on the next run? *Proposed:* next run, so the engine stays pure and every placement goes through a run.
2. **Undo after approval (E6-S3).** Does undoing a move re-approve the lot? *Proposed:* no. The approval stays reopened.
3. **Login lockout (E1-S1).** What response and lockout duration apply after five failures? *Proposed:* 429 for 15 minutes from the first failure.
4. **Deductions larger than the total (E3-S1).** What happens if accessible plus visitor plus reserved exceeds total? *Proposed:* reject at ingest with VALIDATION (E2-S2).
5. **Reserved special-staff bays (PRD §10.1).** Are they 5 per lot or campus-wide? Tests assume 5 per lot.
6. **`day` shift value (PRD §10.2).** Not in the backlog. Tests assume `varies` for day-staff workers.
7. **Accessibility holder with no accessible bay (PRD §10.5).** Tests assume `NEEDS_DECISION` with no automatic general bay.
8. **Deploy target.** Resolved: AWS (CloudFront + S3, API Gateway + Lambda, MongoDB Atlas); health endpoint `/api/health` (docs/CICD.md).

## 10. Test data

- **UAT fixture:** `data/fixtures/uat/` (`applications.csv`, `lots.csv`, `expected.json`). Never edit `expected.json` to make a test pass. Ask first.
- **Sample term:** `data/samples/term-seed42`, generated by `npm run gen:data`.
- **Unit tests:** build small inline fixtures in test helpers. Do not read from `data/` in unit tests.
- All data is synthetic. `npm run check:data` runs in CI.

## 11. Reporting

Each PR includes:
- The UAT-1..7 result table from `check-uat`.
- The coverage summary for the engine.
- The list of P0 tests run and their result.

Defects are filed as GitHub issues with the story ID in the title.
