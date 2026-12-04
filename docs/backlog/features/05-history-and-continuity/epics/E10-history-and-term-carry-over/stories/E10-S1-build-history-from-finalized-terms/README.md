# E10-S1 · Build history from finalized terms

[E10 · History and term carry-over](../../README.md) · [PRD epic](../../../../../../../PRD.md#e10--history-and-term-carry-over-31-sp)

As the admin, finalizing a term records its permits and waitlist as history, with nothing to upload.

**Story points** 3 · **UAT** —

## Acceptance criteria

- Finalize creates one permit per placed applicant (lot, vehicle, bay type, term dates, status active) and a waitlist entry per waitlisted applicant, in the same transaction-like step and audit event.
- Positions follow campus priority (group, then application id); the engine is not involved.
- Re-finalizing is impossible (term is read-only), so history is created once.

## Tasks

- [E10-S1-T1 · Generate permits on finalize](tasks/E10-S1-T1-generate-permits-on-finalize.md)
- [E10-S1-T2 · Generate the waitlist on finalize](tasks/E10-S1-T2-generate-the-waitlist-on-finalize.md)
- [E10-S1-T3 · Test history creation](tasks/E10-S1-T3-test-history-creation.md)
