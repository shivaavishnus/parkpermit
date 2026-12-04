# ParkPermit: 3-minute video script

**Length:** 3:00 (about 390 spoken words at 130 a minute). **Format:** screen recording with voice-over.
**Structure:** the three phases, **Dream**, **Build** and **UAT**, with AI-assisted delivery (AIDLC)
woven through and named once near the end.

Lines in *italics* are spoken. **[SCREEN]** is what to show. Cut between screens on the sentence
boundaries; don't narrate clicks.

## Before you record

- Load the demo history so History and Carry-over aren't empty: `cd server && MONGODB_URI="…" npm run seed:two-terms` (or record locally: `docker compose up -d mongo`, `npm run seed:two-terms`, `npm run dev`).
- Sign in on the live site first: https://parkpermit-production-5pikk3xhgrbpm.azurewebsites.net
- Open tabs in this order: `docs/PRD.md`, GitHub Issues, `docs/ARCHITECTURE.md`, `CLAUDE.md`, the live app, `server/src/engine/index.js`, GitHub Actions, terminal (`npm run uat` already run), `docs/VERIFICATION.md`, `.claude/skills/`.
- Backup images: `docs/screenshots/`.

## Run of show

| Time | Segment | Phase | Screen |
| --- | --- | --- | --- |
| 0:00–0:15 | Opening | — | Live dashboard |
| 0:15–0:55 | Shape and decide | Dream | PRD → Issues → Architecture → CLAUDE.md |
| 0:55–2:00 | Create and iterate | Build | Live app → engine code → GitHub Actions |
| 2:00–2:35 | Validate and prepare | UAT | Terminal → VERIFICATION.md → Releases |
| 2:35–2:50 | How AI built it | AIDLC | `.claude/skills/` |
| 2:50–3:00 | Close | — | Live dashboard |

## Transcript

### 0:00 · Opening (15 s)

**[SCREEN]** Live term dashboard, Spring 2027.

*Every term, a campus parking administrator fits hundreds of applicants into five lots. ParkPermit
proposes a fair allocation, explains every outcome, protects every accessible bay, and leaves the
final call with the administrator. Everything you'll see is synthetic data.*

### 0:15 · Dream: shape and decide (40 s)

**[SCREEN]** `docs/PRD.md` rules → GitHub Issues (epics) → `docs/ARCHITECTURE.md` diagram → `CLAUDE.md` non-negotiables.

*We turned the brief into a requirements document and 35 user stories, each with testable acceptance
criteria, synced to GitHub and exportable to Jira. The key design decision is shift sharing: capacity
is checked per shift window, so night staff can share bays with day staff, and no window may exceed
100%.*

*The architecture is MERN with a pure, deterministic allocation engine. We wrote six rules that can
never break, such as accessible bays for permit holders only with no override, and no personal
characteristics in placement, and we planned tests for every story before building.*

### 0:55 · Build: create and iterate (65 s)

**[SCREEN]** Live app: dashboard → Library Lot detail (shift bars) → open Move (before/after) → Decisions → Approve → History → an applicant's history.

*Here's the working build. The dashboard shows the proposal: 73% of eligible applicants placed in a lot
they chose. Each lot shows load by shift, and every applicant has a one-sentence reason. When I move
someone, I see the impact before saving; going over capacity needs a written reason, and an accessible
bay can't be given away at all. I resolve decisions, approve each lot and finalize, and that builds the
history: permits, usage, waitlist, and planned versus observed peaks.*

**[SCREEN]** `server/src/engine/index.js` → `allocate()`.

*Under the hood, one pure function: the accessibility pass first, then rounds by choice, sorted by
priority group, distance and ID, with invariants re-checked after every run and move.*

**[SCREEN]** GitHub Actions run, then `docs/DECISIONS.md`.

*Every push runs lint, about 375 tests, UAT and a secret scan. When AWS was blocked by a network rule,
we added Azure and switched with one variable; that's logged with every other decision.*

### 2:00 · UAT: validate and prepare (35 s)

**[SCREEN]** Terminal `npm run uat` → `docs/VERIFICATION.md` → GitHub Releases.

*All seven UAT cases pass. The highest peak is exactly 100% with nothing over, and accessibility is
honoured in every case. Time saved and administrator confidence need real users to measure, so we've
listed them as gaps. Only main deploys, using OIDC with no stored keys, and each release gets
generated notes; we're on version 0.5.0.*

### 2:35 · AIDLC: how AI built it (15 s)

**[SCREEN]** `.claude/skills/` folder.

*We built this with Claude Code across all three phases, guarded by our rules file and 19 reusable
skills, while people approved every plan, merge and deploy.*

### 2:50 · Close (10 s)

**[SCREEN]** Live dashboard.

*ParkPermit proposes, explains and protects. The administrator decides. Thank you.*

---

## Context: evidence behind each line

| Phase | Deliverable | Where to point if asked |
| --- | --- | --- |
| Dream | Problem/requirements | `docs/BRIEF.md`, `docs/PRD.md` |
| Dream | User stories and acceptance criteria | `docs/backlog/`, GitHub Issues #4–#59, `docs/backlog/jira-import.csv` |
| Dream | UX/solution design | `docs/UI_DESIGN.md`, `docs/APP_FLOW.md`, `docs/screenshots/` |
| Dream | Architecture/technical design | `docs/ARCHITECTURE.md`, `CLAUDE.md` |
| Dream | Test strategy/roadmap | `docs/TEST_PLAN.md`, `docs/CICD.md` |
| Build | Working build | Live Azure site; `npm run dev` locally |
| Build | Updated architecture | `docs/ARCHITECTURE.md` §6, `infra/azure/main.bicep` |
| Build | Build/integration evidence | `.github/workflows/`, merged PRs, Releases v0.1.0–v0.5.0 |
| Build | Testing/quality evidence | `server/test/`, `client/src/__tests__/`, `npm run check:two-terms` |
| Build | Iteration evidence | `docs/DECISIONS.md` |
| UAT | UAT results, outcome validation and gaps | `npm run uat`, `docs/VERIFICATION.md` |
| UAT | Deployment/release approach | `.github/workflows/deploy.yml`, `docs/CICD.md` |
| UAT | Handover and next steps | Open issue #48 (load demo history into production); measure admin time and confidence over a real term |

## Numbers used (checked 2026-12-04)

- Spring 2027: 179 of 244 eligible placed, 73% in a chosen lot; highest peak 100%, none over; accessibility 8 of 8 (Autumn 11 of 11).
- Tests: server 282 (includes 12 UAT), client 69, scripts 25: about 375.
- Backlog: 10 epics, 35 stories; 34 done. Skills: 19. Release: v0.5.0.
