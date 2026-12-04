# E8-S3 · Load two terms of history

[E8 · Synthetic data and UAT](../../README.md) · [PRD epic](../../../../../../../PRD.md#e8--synthetic-data-and-uat-9-sp)

As the admin, I have two terms of synthetic history in the database: applications with typical hours, lots, accessibility permit records without medical details, past permit use, hourly occupancy, the previous waitlist and the campus rules.

**Story points** 3 · **UAT** all

## Acceptance criteria

- A seeded generator produces two terms with stable applicant ids; the previous term is allocated by the real engine and its permits, usage, hourly occupancy and waitlist derive from that result.
- The brief's known data issues are present and checked: "varies" hours, the same lot for every choice, permits held by people no longer on campus, occupancy counts that include visitors and contractors.
- One command loads everything into MongoDB through the app's services; the previous term's finalized placements equal its issued permits.
- Accessibility records hold only holder, permit type, validity and issuer; history is context only and never read by the engine.
- The lot page shows the previous term's hourly occupancy, labelled as including visitors and contractors.

## Tasks

- [E8-S3-T1 · Generate the two-term dataset](tasks/E8-S3-T1-generate-the-two-term-dataset.md)
- [E8-S3-T2 · Package a reusable synthetic-data kit](tasks/E8-S3-T2-package-a-reusable-synthetic-data-kit.md)
- [E8-S3-T3 · Store history in MongoDB and show it](tasks/E8-S3-T3-store-history-in-mongodb-and-show-it.md)
- [E8-S3-T4 · Load the history into production](tasks/E8-S3-T4-load-the-history-into-production.md)
