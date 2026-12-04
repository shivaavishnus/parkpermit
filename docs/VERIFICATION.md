# ParkPermit: verification against the brief

Evidence for each UAT scenario, success measure and key constraint in the brief, as of
2026-12-04. Data: the synthetic two-term set (`data/samples/two-terms`), loaded into MongoDB with
`npm run seed:two-terms`. Re-run everything with the commands at the end.

## UAT scenarios

| Brief scenario | Where it is checked | Result |
| --- | --- | --- |
| A lot with fewer applicants than spaces | UAT-1 (`npm run uat`); `check:two-terms` coverage in Spring | Pass: all fit, no flags |
| A lot with more first-choice applicants than spaces | UAT-2; Library Lot (A) is first choice for about 45% | Pass: priority group, then distance, then id |
| Night-shift applicants who could share spaces with day staff | UAT-3; per-window load on lot pages | Pass: night load counted separately, so bays are shared |
| An applicant with an accessibility permit | UAT-4; invariant checks after every run and move; end-to-end DB check | Pass: Spring 8 of 8 and Autumn 11 of 11 holders in accessible bays, and no non-holders in them |
| Arrival times listed only as "varies" | UAT-5 (63 Spring rows, including `Varies` and `varies `) | Pass: treated as all windows, `HOURS_VARIES` flag, reason says so |
| A permit held by someone no longer on campus | UAT-6 (18 Spring rows; their Autumn permits are still `active`) | Pass: `excluded` + `NO_LONGER_ON_CAMPUS`, an open decision for the admin |
| An applicant who listed the same lot for every choice | UAT-7 (10 Spring rows) | Pass: choices collapsed, `SAME_LOT_ALL_CHOICES`, reason says so |

## Success measures

| Measure | Evidence | Value |
| --- | --- | --- |
| Reduction in time spent allocating each term | The engine proposes the whole term in about 1 ms for 262 applicants; the admin handles only the decision list | Spring: 179 placed automatically and 83 open decisions (suggestions, unplaced, not on campus). A before-and-after time saving needs the admin's current manual time as a baseline, which the brief does not give |
| Share of applicants placed in a lot they chose | Allocation summary by choice rank | Spring: 179 of 244 eligible (73%): 151 first choice, 28 second. Autumn: 178 of 236 (75%) |
| Peak occupancy kept within safe limits on test days | Per-window peak per pool; approval blocked above 100% without an override reason; `OVERCROWDING_RISK` at 90% or more | Both terms: highest peak 100% (Library Lot cars), no pool over 100%. Past hourly gate counts are shown on lot pages, labelled as including visitors and contractors |
| Accessibility needs honored in every case | Accessibility pass first; `assertInvariants`; approval refuses accessible overselling (no override) | 100% in both terms; 0 pending |
| Administrator confidence in the placement reasons | Every outcome has a one-sentence reason about that applicant only; reasons are in the export and audit log | 0 empty reasons in 502 placements. Confidence itself needs the admin's feedback (for example a short survey after the first term) |

## Key constraints

| Constraint | How it is enforced | Checked by |
| --- | --- | --- |
| Synthetic data only | Generator only; SHA-256 manifest; the database seed refuses files not in the manifest; invented names, `example.test` only | `npm run check:data`, script tests, seed test |
| Accessible bays never reallocated or oversold | Engine invariants after every run and move; moves block non-holders; approval blocks accessible overselling with no override | Engine invariant tests, move tests, end-to-end DB check |
| Accessibility records used only to honor the need | Records hold id, holder, type, validity and issuer only (no medical details); export shows only `bay_type=accessible` | Seed test (field list), export test, two-term tests (no medical words) |
| No personal characteristics in placement | The engine reads only type, home block, vehicle, shift, preferences, accessibility, active and id. Names and arrival and departure times are stored but never passed to it | `toEngineApplicant`; engine tests; export has no names |
| Administrator keeps final control | Engine proposes; the admin resolves, moves, approves each lot and explicitly confirms finalize. Approving all lots does not finalize; finalized terms are read-only | Approval API tests (finalize only on the explicit call; every write refused afterwards), client confirmation test |

## Everything the admin saves is stored in MongoDB

Checked end to end on 2026-12-04: real server, real MongoDB, each change made over HTTP and then
read back from the database.

| Admin action | Stored in | Audit event |
| --- | --- | --- |
| Create term | `terms` | — |
| Upload CSVs (including arrival and departure times) | `lots`, `applicants`, `terms.uploadSummary` | `upload` / `upload:replace` |
| Run allocation | `allocations` | `run` |
| Resolve a decision | `allocations.placements`, `applicants` (reinstate) | `decision:<action>` |
| Move (with override reason) | `allocations` (version bumped, stale versions refused) | `move` (with `overrideReason`) |
| Undo last move | `allocations` | `undo` |
| Approve or unapprove a lot (override reason when over 100%) | `allocations.approvals` (timestamped) | `approve`, `approve:override`, `unapprove` |
| Finalize | `terms.status`, `allocations.status`, `finalizedAt` | `finalize` |
| Sign in | `users.lastLoginAt` | — |

Brief datasets in MongoDB: `permits` 184, `permitusages` 184, `occupancyreadings` 2400,
`waitlistentries` 52, `accessibilityrecords` 11, `campusrules` 1, plus both terms' applicants and lots.

## Re-run

```bash
npm run uat && npm run check:two-terms && npm run check:data && npm test
npm run seed:two-terms        # into MONGODB_URI; skips terms that already exist
```
