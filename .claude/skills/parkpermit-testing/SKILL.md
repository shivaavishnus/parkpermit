---
name: parkpermit-testing
description: Test the ParkPermit parking-permit allocation app: occupancy recount, allocation rules, Move, upload, filters, approval checklist, plus test cases and bugs.
---

# ParkPermit testing

ParkPermit allocates campus parking permits per term. Each lot has general bays shared across three shifts (Early 05–13, Afternoon 13–21, Night 21–05), separate accessible bays, and car and bike capacity. Admins review placements, resolve Decisions, upload applicant data and move applicants between lots. Every outcome has a one-sentence reason.

Use this skill to test a ParkPermit page or feature, plan coverage, or turn findings into test cases or bugs.

## Safety rules (always)

- Check the URL first. If it contains `production`, only **read** the page: view, filter, search, paginate and switch the theme.
- On production, never click **Move**, **New term**, **Upload data**, approve, or anything else that changes data. Run those tests on dev or staging, and say so in the report.
- Don't log out or change account settings unless the user asks.

## Step 1: Read the page

1. Take a screenshot and get the page text.
2. Read **every** page of the applicants table (click Next until the last page). Totals can't be checked from page 1 alone.
3. Note the lot status badges (Near capacity, Not approved), the approval checklist and the accessible bays panel.

## Step 2: Recount occupancy (core check)

Work out each bar from the applicant list and compare it with what the page shows:

- **Early count** = Early applicants + "Varies (full day)" applicants
- **Afternoon count** = Afternoon applicants + Varies applicants
- **Night count** = Night applicants + Varies applicants
- Accessible-bay applicants count toward the **accessible bays** total, never toward the general shift bars.
- Split car and bike counts. The table has no vehicle column, so infer the vehicle from the bars, the reason text or the applicant ID range, and say that you inferred it.
- Check the summary sentence ("N permits share X general bays"). N should be the general-bay permits only, not accessible ones.
- Check that the percentages equal count ÷ capacity, and that the status badge matches (100% shows Near capacity; above 100% must never happen).
- Check that the "Showing X of Y" total equals the real number of rows across all pages.

## Step 3: Test checklist

### Allocation rules

- "Varies" shift is counted in all three windows and flagged "Hours vary (full day assumed)".
- Peak occupancy is never over 100% of general capacity, including after a Move.
- Accessible bays: never shift-shared, never oversold, never given to non-holders. Every accessibility permit holder in the term is in an accessible bay.
- Choice order: a 1st-choice placement when there's room; 2nd or 3rd choice when the lot is full; the reason text matches the choice that was used.
- The reason text names the right shift, the right hours and the right lot. Note it when the wording differs between similar cases (e.g. "share bays with other shifts" vs "has space for early hours").

### Boundary cases

- Exactly 100% vs 101% capacity; 0% capacity; a lot with 0 bays.
- The night shift crossing midnight (21–05).
- Pagination at 25 rows: 25, 26 and 50 applicants.
- Empty lot (no applicants).

### Move action (dev/staging only)

- Move into a full lot: blocked or warned.
- Move an accessible-bay holder into a general bay: blocked.
- After a Move: the occupancy bars, the reason text, the status badge, the Decisions count and the source lot all update.
- Cancel a Move: nothing changes.

### Upload data (dev/staging only)

- A valid CSV.
- Missing or extra columns, duplicate applicant IDs, unknown shift values, blank rows, an empty file, the wrong file type, a very large file.
- Error messages are clear and nothing is partly imported.

### Approval checklist

- Reach each "not ready" state: Decisions unresolved, peak over 100%, accessibility not confirmed.
- Each item turns green only when its condition is truly met.
- Retest when E7 (lot approval) ships: approve only when all items are green.

### Filters and search

- Status, Shift and Flag filters, alone and combined.
- Search by applicant ID: exact, partial, lowercase (`app-0021`), with spaces, not found.
- Filters persist across pages, and pagination resets correctly when a filter changes.
- The Copy button copies the exact reason sentence.

### Non-functional

- Light and dark theme: contrast and readability.
- Keyboard navigation and screen-reader labels (e.g. "Move APP-0001", "Copy reason for APP-0001").
- Access control: open a term or lot URL directly while logged out, or as a non-admin.
- Responsive and mobile layout; slow network; refreshing in the middle of an action.

## Known issues (seen on Library Lot, Dec 2026)

Check whether these are still present:

1. "24 permits share 13 general bays" counts the 2 accessible-bay permits. Only 22 share general bays.
2. The applicants table has no Vehicle column, and bike reasons don't mention "bike".
3. Page 2 says "Showing 4 of 29" instead of "Showing 26–29 of 29".
4. The reason wording differs between car and bike placements on the same shift.

## Automation suggestion

A Playwright test can do Step 2 automatically: read all table pages, recount the bars with the formulas above and assert them against the UI. Add one test per lot.

## Output

Ask which format the user wants if they haven't said:

- **Findings summary:** what was verified correct, the issues found (with evidence and counts), and what couldn't be tested on production.
- **TestRail-style test cases:** ID, Title, Section (e.g. Occupancy, Move, Upload), Preconditions, Steps, Expected result, Priority, Environment (prod read-only / staging).
- **Jira bugs:** if the `bug-report-authoring` skill is available, use it for each issue.
