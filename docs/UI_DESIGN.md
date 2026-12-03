# ParkPermit — UI/UX design

Design spec for the admin client (`client/`). It turns the brief ([BRIEF.md](BRIEF.md)) and the
built API into screens, tokens and components. To generate screens with Vercel v0, use
[V0_PROMPTS.md](V0_PROMPTS.md). Skills that apply this spec are listed in [SKILLS.md](SKILLS.md).

## 1. What the brief asks the UI to do

| Brief says | Design consequence |
| --- | --- |
| "See a proposed allocation per lot with expected peak occupancy" | The dashboard shows each lot's **worst shift window** as `load / capacity · %`, for cars and bikes. Peak is per window, never a daily total. |
| "Using arrival and departure times to allow sensible overselling" | Shift sharing must be visible. Every occupancy view splits **early 05–13 / afternoon 13–21 / night 21–05**, so the admin can see 40 night workers reuse day bays (UAT-3). Signature visual: the **shift strip** (§5.1). |
| "Accessibility needs confirmed" | A dedicated accessibility status on every lot and on the dashboard (holders placed / holders total). It never appears on reasons about others, and has no override control anywhere (CLAUDE.md rules 2–3). |
| "A short list of applicants who need a decision" | Decisions are a first-class destination: a count in the top bar, sorted by severity, one action panel per applicant. |
| "A reason for each placement… in a sentence the administrator can share" | The reason is shown in full in every row, with a **Copy** button. It is never hidden in a tooltip. |
| "Move an applicant and see the occupancy checks update" | The move panel shows **before → after** for source and target, live, before anything is saved. Blocking rules disable Confirm and explain why. |
| "What should the administrator see to approve a lot's allocation quickly?" (team decision 4) | A per-lot **approval checklist**: decisions resolved ✓, peak ≤ 100% ✓ (or override recorded), accessibility ✓. Approve is enabled only when all are green. |
| Known data issues ("varies", same lot ×3, no longer on campus, past counts include visitors) | Upload shows an **issues summary** with plain explanations. Flag chips use the same wording everywhere. `past_peak_count` is always labelled "Includes visitors and contractors · context only". |
| Success measure: "administrator confidence in the reasons" | Reasons are written in second person, one sentence, about that applicant only. The UI shows them verbatim from the engine. |

**Who uses it.** One parking administrator at a desktop (≥ 1280 px), several focused sessions per
term, accountable for every permit. They are expert in the lots and rules, not in software. The
interface is a calm, dense work tool: trust and legibility first, delight second.

## 2. Design principles

1. **Proposal, not verdict.** Engine output is labelled *Proposed*. `suggested` placements have a
   dashed outline and the word *Suggested*. Nothing becomes final without an explicit admin action
   and a confirmation step (rule 5).
2. **Every number next to its limit.** `12 / 13 · 92%`, never just `92%` or just a bar.
3. **Never colour alone.** Each status is colour, icon and word: ✓ *Within capacity* (< 90%),
   ⚠ *Near capacity* (≥ 90%), ✕ *Over capacity* (> 100%). Bars also carry a text label.
4. **Decisions first.** Open-decision count is always visible; the next action is always obvious.
5. **Explain, don't decorate.** Motion and 3D are used only where they show something real (shift
   sharing, before→after). Every animated or 3D view has an equivalent table or 2D view.
6. **Privacy by default.** No medical wording. The accessibility flag appears only in the
   accessibility panel and as `bayType: Accessible bay` in that applicant's row. Names are shown
   for recognition only; never sorted or filtered as a ranking.

## 3. Information architecture

```mermaid
flowchart LR
  Login --> Terms["Terms (list / create)"]
  Terms --> Upload["Term · Upload & validate"]
  Upload --> Dash["Term · Overview"]
  Dash --> Lot["Lot detail"]
  Dash --> Dec["Decisions"]
  Dash --> Campus["Campus view (3D, optional)"]
  Campus --> Lot
  Lot --> Move["Move panel"]
  Dec --> Move
  Dash --> Approve["Approve & finalize"]
  Approve --> Export["Export CSV"]
  Dash --> Audit["Audit"]
```

**Layout shell.** Left sidebar (collapsible to icons at < 1280 px): *Overview, Lots (A–E),
Decisions (count), Campus view, Approve & finalize, Audit*. Top bar: term name and status chip
(*Draft → Uploaded → Proposed → Approved n/5 → Finalized*), **Undo last move**, theme toggle, account
menu. Breadcrumbs inside the content area. Routes keep the existing pattern
`/terms/:termId/{upload,lots/:lotId,decisions,campus,approve,audit}`.

## 4. Screens

Each screen lists its purpose, content, actions and states. Data shapes are the real API responses
(§8).

### 4.1 Sign in
Centred card on the brand background. Email and password fields with visible labels; *Sign in*
button; one generic error (“Email or password is incorrect.”) in a `role="alert"` region; a
rate-limit message after 5 failures. No “forgot password” (single seeded admin).

### 4.2 Terms
Table of terms (name, status chip, applicants, last run, updated) plus **New term** (name only).
Empty state: “No terms yet. Create one to upload this semester's applications.”

### 4.3 Upload & validate (E2)
- Two drop zones side by side: **applications.csv** and **lots.csv**, each with a normal file
  input, expected-columns hint, and file name or size once chosen.
- After upload: a **summary row** (lots, applicants, rows read) and a **data issues card**:
  hours vary ×5 (“treated as full day”), same lot every choice ×3, no longer on campus ×2,
  duplicate choices ×0, and past occupancy (“context only, includes visitors and contractors”).
- **Errors** (blocking) and **warnings** in two tabs, as a table with file, row, field and message.
- **Run allocation** is enabled only when `canAllocate` is true. Re-upload over an existing proposal
  opens a confirmation dialog (“This clears the current proposal and moves.”).

### 4.4 Overview (term dashboard, E4-S1)
- **KPI strip:** placed in a chosen lot `96%` (with the 1st / 2nd / 3rd split as a small stacked bar
  and numbers), suggested, unplaced, excluded, **open decisions** (link), accessibility
  `4 / 4 placed ✓`.
- **Lot cards** (5, grid): lot name and block; car and bike permits; the **shift strip** per vehicle
  pool; worst-window status (icon and word); accessible bays used / total; approval state; *Open
  lot*. At-risk and over-capacity lots sort first.
- **Attention banner** when anything blocks finalizing: “2 lots near capacity · 5 decisions open.”

### 4.5 Lot detail (E4-S2, E4-S3, E4-S4)
- Header: lot name, block, distances to blocks (small table), approval checklist and **Approve
  lot**.
- **Occupancy panel:** for each vehicle pool, three shift bars (early / afternoon / night) with a
  capacity marker at 100% and a guide at 90%. Below: “24 permits share 13 bays across shifts”, which
  makes overselling explicit. `past_peak_count` is shown separately with its label.
- **Accessible bays:** `2 / 2 used`, holders pending, no names.
- **Applicant table:** ID, type, shift, vehicle, choice rank, status (Placed / Suggested), flags,
  reason (full text, Copy), and actions (Move). Search by ID, plus filters by status, flag, shift and
  vehicle. Sticky header; 25 rows per page; row count announced.

### 4.6 Decisions (E5)
- Two-pane layout: list on the left, sorted *accessibility unmet → no longer on campus → unplaced →
  suggested → over capacity*, with filter chips by lot and flag. The selected applicant's panel is
  on the right.
- The panel shows the applicant's situation (type, shift, choices in order with distances), the
  engine reason, and the **actions** allowed for that flag: Accept suggestion · Move · Waitlist ·
  Confirm exclusion · Reinstate. A required note field; Resolve. Resolved items animate out of the
  list and focus moves to the next item.

### 4.7 Move panel (E6)
Side sheet (not a small modal) so the lot context stays visible.
1. Target picker: the applicant's chosen lots first (rank and distance), then other lots by
   distance. Bay type selector (general / accessible), disabled with an explanation for
   non-holders.
2. Live preview (debounced ≤ 300 ms, result < 500 ms): **source** and **target**, each as
   before → after shift strips, with changed windows highlighted and statuses re-evaluated.
3. Messages: blocking (red, Confirm disabled, rule explained); warnings (amber, e.g. “Arts Lot is
   not one of this applicant's choices.”); an override-reason field appears only when general
   occupancy would exceed 100%. **No override exists for accessible bays.**
4. Note (required), then Confirm move. A toast offers *Undo*. A version conflict shows “This
   proposal changed since you opened it” and a *Reload* button.

### 4.8 Approve & finalize (E7)
Five rows, one per lot, each with its checklist and Approve / Unapprove. **Finalize term** is
enabled when 5 / 5 are approved and opens a typed confirmation (“Type the term name to finalize”).
After finalizing: read-only banner and **Export allocation CSV**.

### 4.9 Audit (E7-S3)
Filterable event table (time, event, applicant / lot, before → after, note). Export CSV.

### 4.10 Campus view (3D, optional enhancement)
A 3D isometric campus: five building blocks (A–E) and their lots, each lot drawn as a grid of bay
tiles. A **shift scrubber** (Early · Afternoon · Night, plus *Play*) re-colours and raises the
occupied tiles for that window, so shift sharing in Lot A is visible at a glance (UAT-3).
Accessible bays are distinct tiles with the ♿ symbol that never change with shifts. Selecting a
lot opens its detail.

Guardrails:
- **Optional and lazy-loaded.** It is never the only way to see data. A *Show as table* toggle
  and the Overview give the same numbers.
- Keyboard and screen reader access come from an HTML overlay list of lots (buttons with full
  `aria-label`), not the canvas.
- `prefers-reduced-motion` means no camera flights or tile animation; a static view.
- If WebGL is unavailable or the device is low-power, fall back to a 2D SVG campus map.
- Budget: ≤ 250 kB gzipped for the 3D chunk, 60 fps on a mid-range laptop, no textures beyond
  simple materials. Details in the `3d-campus-view` skill.

## 5. Signature components

### 5.1 Shift strip
Three horizontal segments (early | afternoon | night), each a bar with fill = `load / generalCap`,
tick at 90% and 100%, and label `12/13`. The status word and icon sit at the end for the worst
window. Used on lot cards (compact), lot detail (large), and the move panel (before → after). The
night segment shows "21–05" to make the wrap-around explicit.

### 5.2 Status badge
`✓ Within capacity` · `⚠ Near capacity` · `✕ Over capacity` · `♿ Accessibility OK` /
`♿ Needs attention` · `Suggested` (dashed) · `Approved` (check). Always icon + text.

### 5.3 Flag chip
| Flag | Label | Tooltip / description |
| --- | --- | --- |
| `NO_LONGER_ON_CAMPUS` | No longer on campus | Excluded; confirm or reinstate. |
| `HOURS_VARIES` | Hours vary | Counted in all three shift windows. |
| `SAME_LOT_ALL_CHOICES` | Same lot every choice | Choices collapsed to one lot. |
| `OVERCROWDING_RISK` | Near capacity | A shift window is at 90% or more. |
| `NEEDS_DECISION` | Needs your decision | Not placed in a chosen lot. |

### 5.4 Reason cell
Full sentence, `max-width: 60ch`, Copy button with “Copied” feedback in an `aria-live` region.

## 6. Visual design tokens

Brand base comes from the brief (deep teal, teal, coral). Brief teal `#14877f` (4.37:1) and coral
`#e4572e` (3.68:1) **fail AA for text on white**, so text and buttons use darker steps. All
ratios below were measured.

| Token | Light | Use | Contrast |
| --- | --- | --- | --- |
| `--bg` | `#f4f7f8` | App background | — |
| `--surface` | `#ffffff` | Cards, tables | — |
| `--ink` | `#1f2d33` | Body text | 14.2:1 on surface |
| `--muted` | `#5a6d75` | Secondary text, control borders | 5.4:1 |
| `--line` | `#dbe5e8` | Dividers only (decorative) | — |
| `--brand` | `#0d4f52` | Header, sidebar | white on it 9.3:1 |
| `--primary` | `#0f6e67` | Buttons, links, focus ring | 6.1:1; white on it 6.1:1 |
| `--accent` | `#e4572e` | Decorative accents only, never text | 3.7:1 |
| `--accent-ink` | `#b8401c` | Accent text | 5.5:1 |
| `--ok` / `--ok-fill` | `#1e7a4a` / `#278a5b` | Within capacity text / bar | 5.3:1 / 4.3:1 |
| `--risk` / `--risk-fill` | `#8a5a00` / `#b77900` | Near capacity text / bar | 5.9:1 / 3.7:1 |
| `--over` / `--over-fill` | `#b42318` / `#d92d20` | Over capacity text / bar | 6.6:1 / 4.8:1 |

Dark theme (via `prefers-color-scheme` and a toggle): `--bg #0e1719`, `--surface #142225`,
`--ink #e4eef0` (15.4:1), `--muted #9bb0b6` (7.2:1), `--primary #8fe0d6` (10.7:1),
`--ok #5fd39b`, `--risk #f5b83d`, `--over #ff8a7a` (all ≥ 7:1 on surface).

- **Type:** "Nunito Sans" (self-hosted via Fontsource), with system-ui fallback. Scale: 14 / 16
  (body) / 18 / 22 / 28 / 36. Numbers use `font-variant-numeric: tabular-nums`.
- **Spacing:** 4 px base (4, 8, 12, 16, 24, 32, 48). **Radius:** 8 (controls), 14 (cards).
  **Elevation:** one soft shadow for cards; none on tables.
- **Focus:** 2 px `--primary` outline, 2 px offset, on every interactive element.
- **Bars and charts:** fills use the `*-fill` tokens; over-capacity bars also get a diagonal hatch,
  so status survives greyscale and colour-blindness.

## 7. Motion

Purposeful, short, and optional. 150–200 ms ease-out for UI feedback; 300 ms for before → after
bar transitions in the move panel; list items leaving the decision list fade and collapse in
200 ms. Under `prefers-reduced-motion: reduce`, all transitions become instant and the 3D view is
static. Details in the `motion-design` skill.

## 8. Data the UI binds to

Real responses from the API (trimmed). Use these shapes for v0 mock data.

```js
// POST /api/terms/:id/allocation/run  → summary, plus per-lot occupancy keyed by lotId
summary: { applicants: 87, placed: 82, suggested: 3, unplaced: 0, excluded: 2, waitlisted: 0,
  byChoiceRank: { 1: 74, 2: 8, 3: 0 }, inChoicePct: 0.965, openDecisions: 5,
  lotsOverCapacity: [], lotsAtRisk: ['LOT-A', 'LOT-B'], maxPeakPct: 1,
  accessibility: { holders: 4, inAccessibleBay: 4, pending: 0, ok: true } }
lots['LOT-A']: { lotId: 'LOT-A', name: 'Library Lot', block: 'A',
  distances: { A: 80, B: 330, C: 580, D: 880, E: 1180 },
  car:  { generalCap: 13, accessibleCap: 2, load: { early: 13, afternoon: 6, night: 9 },
          accessibleUsed: 2, permits: 24, peak: 13, peakPct: 1, risk: true, over: false, shared: true },
  bike: { generalCap: 18, accessibleCap: 2, load: { early: 5, afternoon: 0, night: 0 }, ... },
  approval: { approved: false, approvedAt: null, overrideReason: null } }

// GET /api/terms/:id/lots/:lotId → { lot, occupancy, approval, accessibility, placements[] }
placement: { appId: 'APP-0001', lotId: 'LOT-A', bayType: 'general', status: 'placed',
  choiceRank: 1, flags: [], reason: 'Placed in Library Lot, your first choice, where your early
  (05:00-13:00) hours share bays with people on other shifts.', unmet: [], resolved: false,
  type: 'staff', shift: 'early', vehicle: 'car', homeBlock: 'A', prefs: ['LOT-A','LOT-B','LOT-C'] }

// GET /api/terms/:id/decisions → { count, items[], lots[{lotId,name}], flags[] }
// POST /api/terms/:id/moves/preview → { allowed, requiresOverride, blocking[], warnings[],
//   bayType, choiceRank, source: { lotId, before, after }, target: { lotId, before, after } }
// POST /api/terms/:id/moves { appId, targetLotId, bayType?, note, overrideReason?, expectedVersion }
```

## 9. Implementation notes

### As built (feat/ui-redesign)

The redesign is implemented directly in `client/` with **no new dependencies**:

- **Styling:** plain CSS with the §6 tokens as CSS variables (`client/src/styles/tokens.css`,
  `index.css`), light and dark themes, reduced-motion support. Tailwind/shadcn (§9 below) is only
  needed if v0 output is ported later; the token names map one-to-one.
- **Icons:** a small inline SVG set (`components/Icon.jsx`), always paired with text.
- **Shell:** `components/AppLayout.jsx` — brand sidebar (term navigation, open-decision count, lot
  list with status icons), sticky top bar (term name and status, theme toggle, log out), skip link,
  scroll reset per route.
- **Screens:** sign in (split layout), start a term, upload (stepper, drop zones, validation
  report), overview (attention banner, KPI row, lot cards with compact shift strips), lot detail
  (shift strips, approval checklist, accessible bays, paged and filterable applicant table), decisions,
  move side sheet (focus trap, before → after per shift), and the **campus view**.
- **Differences from §4:** decisions are full cards (situation and reason left, actions right)
  rather than a two-pane list, which keeps every item's actions visible; the campus view is a 2D
  SVG map (the required fallback of §4.10) rather than WebGL; Approve & finalize and Audit wait for
  the E7 API — the lot page shows the approval checklist read-only.
- Screenshots: [`docs/screenshots/`](screenshots/).

### For a v0-generated version

- **Stack:** keep React 18, Vite and TanStack Query. Add **Tailwind CSS** and **shadcn/ui**
  (Radix primitives) so v0 output ports with minimal change, plus `lucide-react` icons. The 3D view
  uses `three`, `@react-three/fiber@8` and `@react-three/drei@9` (the React 18 lines). Motion uses
  `framer-motion`.
- v0 generates Next.js/TypeScript by default. The prompts ask for client-only React in JavaScript
  and the `v0-to-vite` skill covers porting.
- Keep existing component names (`LotCard`, `OccupancyBars`, `MoveDialog`, …) and their tests;
  restyle and extend rather than replace, so the client tests keep guarding behaviour.

## 10. Accessibility acceptance (WCAG 2.1 AA)

- Contrast meets §6; every interactive element is keyboard reachable with a visible focus ring.
- Tables use `<th scope>`, sortable headers with `aria-sort`; the move panel traps focus, Esc
  closes, focus returns to the trigger.
- Live regions: move preview results (`polite`), blocking errors (`role="alert"`), copy
  confirmations.
- Charts and 3D: every visual has an equivalent text or table.
- Works at 200% zoom and 320 px reflow for reading. Editing assumes ≥ 1024 px.
- Automated: axe checks in component tests and Playwright end-to-end tests (see the
  `e2e-a11y-testing` skill).
