# E10-S4 · Manage lots in the app

[E10 · History and term carry-over](../../README.md) · [PRD epic](../../../../../../../PRD.md#e10--history-and-term-carry-over-31-sp)

As the admin, I edit a term's lots in the app instead of uploading lots.csv every term.

**Story points** 5 · **UAT** 1

## Acceptance criteria

- Lots page lists capacity per pool (total, accessible, visitor, reserved), general capacity and distances.
- Edits use the same validation as the upload; accessible bays can never be negative or exceed the total.
- Each edit is audited with before and after; editing after a run marks the proposal stale until it is re-run; finalized terms are read-only.
- Upload accepts applications only when the term already has lots.

## Tasks

- [E10-S4-T1 · Edit lots through the API](tasks/E10-S4-T1-edit-lots-through-the-api.md)
- [E10-S4-T2 · Build the lots page](tasks/E10-S4-T2-build-the-lots-page.md)
- [E10-S4-T3 · Make lots.csv optional](tasks/E10-S4-T3-make-lots-csv-optional.md)
