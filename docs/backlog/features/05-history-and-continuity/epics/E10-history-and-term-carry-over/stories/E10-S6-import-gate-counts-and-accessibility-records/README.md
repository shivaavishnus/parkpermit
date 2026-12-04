# E10-S6 · Import gate counts and accessibility records

[E10 · History and term carry-over](../../README.md) · [PRD epic](../../../../../../../PRD.md#e10--history-and-term-carry-over-31-sp)

As the admin, gate counts and accessibility records arrive by import, and I can see when each source last updated.

**Story points** 5 · **UAT** 4

## Acceptance criteria

- Admin CSV import for hourly gate counts (matched to the term by date) and for accessibility records.
- A key-protected feed endpoint accepts gate counts from the counting system; disabled when no key is configured.
- Accessibility imports keep only record id, holder, permit type, validity and issuer; any other column is dropped and reported.
- A Data sources page lists each import run: source, time, rows stored, rows rejected.

## Tasks

- [E10-S6-T1 · Import gate counts](tasks/E10-S6-T1-import-gate-counts.md)
- [E10-S6-T2 · Import accessibility records](tasks/E10-S6-T2-import-accessibility-records.md)
- [E10-S6-T3 · Build the data sources page](tasks/E10-S6-T3-build-the-data-sources-page.md)
