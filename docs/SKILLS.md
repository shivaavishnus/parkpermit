# ParkPermit — Skills

## 1. Team skills per epic
| Epic | Primary skills | Supporting |
|---|---|---|
| E1 Auth & shell | Express middleware, JWT/cookie sessions, bcrypt, React Router | Security review |
| E2 Ingest | CSV parsing (papaparse), zod schemas, data-quality rules | Domain knowledge of the known data issues |
| E3 Engine | Algorithm design (greedy and priority allocation), pure functional JS, unit testing, property tests | Parking ops domain (shifts, accessibility policy) |
| E4 Review UI | React, data-heavy tables, accessible charts (per-shift bars), WCAG 2.1 AA | UX writing for reasons and labels |
| E5 Decisions | React forms, REST design | Product: decision taxonomy |
| E6 Move | Optimistic concurrency, debounced preview calls, dialog UX | Engine (`checks.js`) |
| E7 Approve/export | State machines, CSV export, audit logging | Compliance review |
| E8 Synthetic data/UAT | Seeded data generation, test fixtures, QA scripting | Product owner for UAT sign-off |
| E9 CI/CD | GitHub Actions, Docker, hosting provider, MongoDB Atlas | Secrets management |

Roles for the sprint: **Product owner** (parking admin proxy, signs off UAT), **Tech lead** (engine and architecture), **Full-stack dev ×2** (API and UI), **QA** (part-time; UAT scripts, can be the tech lead).

## 2. Claude Code skills (`.claude/skills/`)
Each skill is a folder with a `SKILL.md` (YAML frontmatter `name` and `description`, then instructions). Claude Code loads a skill when its description matches the task; you can also call one by name, e.g. `/check-uat`.

| Skill | Use it when | Main guardrail |
|---|---|---|
| [`generate-synthetic-data`](../.claude/skills/generate-synthetic-data/SKILL.md) | A new sample, a fixture edge case or a coverage check is needed | Synthetic only; refuses real CSVs; asks before `expected.json` changes |
| [`synthetic-data-kit`](../.claude/skills/synthetic-data-kit/SKILL.md) | Any project needing test, demo or seed data (portable: copy the folder) | Seeded and deterministic, deliberate edge cases, integrity checks, real-data guard; never derived from real people |
| [`write-tests`](../.claude/skills/write-tests/SKILL.md) | Adding engine, ingest, UAT, API or client tests | Tests named after rules; engine coverage ≥ 90%; never edit `expected.json` |
| [`review-code`](../.claude/skills/review-code/SKILL.md) | Before opening or merging a PR | Blocks on any breach of the CLAUDE.md non-negotiables (R1–R10) |
| [`ui-ux`](../.claude/skills/ui-ux/SKILL.md) | Designing, building or auditing a screen, or writing UI copy | WCAG 2.1 AA; occupancy never by colour alone; no override UI for accessible bays |
| [`write-user-stories`](../.claude/skills/write-user-stories/SKILL.md) | Adding or refining backlog items in PRD.md | In scope, INVEST, Fibonacci SP, mapped to UAT and BR rules |
| [`run-allocation`](../.claude/skills/run-allocation/SKILL.md) | Inspecting engine output, explaining a placement, diffing a change | Read-only; never writes to MongoDB or `data/` |
| [`check-uat`](../.claude/skills/check-uat/SKILL.md) | Before a PR touching the engine, ingest or data; "are we UAT-ready?" | Never weakens assertions or edits `expected.json` to pass |
| [`bug-report-authoring`](../.claude/skills/bug-report-authoring/SKILL.md) | Turning a test failure, screenshot, log or error into a ready-to-file Jira bug | Mask personal data; never invent steps, versions or data (use `TBD`) |
| [`parkpermit-testing`](../.claude/skills/parkpermit-testing/SKILL.md) | Testing the allocation app: occupancy recount, Move, upload, filters, approval checklist | Read-only on production; Move and upload only on dev or staging |

### UI/UX and advanced front-end skills
These apply [UI_DESIGN.md](UI_DESIGN.md). Screens are generated with the prompts in [V0_PROMPTS.md](V0_PROMPTS.md).

| Skill | Use it when | Main guardrail |
|---|---|---|
| [`v0-to-vite`](../.claude/skills/v0-to-vite/SKILL.md) | Generating screens with Vercel v0, or porting v0 code into `client/` | No Next.js or TypeScript in the port; real API hooks replace mocks; existing tests stay green; synthetic mock data only |
| [`design-system`](../.claude/skills/design-system/SKILL.md) | Tokens, theming, dark mode, shadcn/ui primitives, component styling | Contrast measured and recorded; no hard-coded colours; status = icon + word |
| [`occupancy-dataviz`](../.claude/skills/occupancy-dataviz/SKILL.md) | Shift strips, before→after charts, KPI and accessible-bay meters | Axis never truncated; text alternative for every chart; past counts never on the same scale |
| [`motion-design`](../.claude/skills/motion-design/SKILL.md) | Transitions and micro-interactions (framer-motion) | Motion explains change only; `prefers-reduced-motion` disables it |
| [`3d-campus-view`](../.claude/skills/3d-campus-view/SKILL.md) | The optional 3D campus (three.js, React Three Fiber, drei) | Never the only view; HTML overlay, table toggle, 2D fallback; ≤ 250 kB chunk |
| [`e2e-a11y-testing`](../.claude/skills/e2e-a11y-testing/SKILL.md) | Playwright end-to-end flow, keyboard-only runs, axe scans, visual baselines | Zero axe violations without disabling rules; synthetic fixtures only |
| [`frontend-performance`](../.claude/skills/frontend-performance/SKILL.md) | Bundle budgets, code-splitting, preview latency, Lighthouse | Measure before and after; preview < 500 ms; 3D lazy-loaded |

### Delivery skills (CI/CD, AWS, releases)
See [CICD.md](CICD.md).

| Skill | Use it when | Main guardrail |
|---|---|---|
| [`ci-pipeline`](../.claude/skills/ci-pipeline/SKILL.md) | A check fails, adding or renaming a check, branch protection | Never weaken a check to get green; CI jobs never get AWS access |
| [`deploy-aws`](../.claude/skills/deploy-aws/SKILL.md) | AWS setup, deploys, infrastructure, secrets, rollback | Only `main` deploys (workflow, environment and IAM locks); no laptop deploys or long-lived keys |
| [`deploy-azure`](../.claude/skills/deploy-azure/SKILL.md) | Azure setup and deploys (App Service, Bicep, OIDC managed identity) | Same main-only locks; `DEPLOY_TARGET=azure` picks Azure; no stored credentials |
| [`release-notes`](../.claude/skills/release-notes/SKILL.md) | Release notes, versions, fixing a published release | Releases come only from `deploy.yml`; never hand-made `v*` tags |

`review-code` is named so that it does not shadow Claude Code's built-in `/code-review`. Use both: the built-in one hunts generic bugs, and this one checks ParkPermit's rules.

### Helper scripts used by the skills
- `scripts/check-data-manifest.js` (`npm run check:data`): real-data guard that fails on any file in `data/` that is not in `MANIFEST.json`, or whose hash no longer matches.
- `scripts/uat-coverage.js`: UAT-1..7 row counts, data-issue counts, and first-choice demand vs general capacity per window. Fails if a case is empty or no lot is oversubscribed.

### Optional, later
- `new-story` scaffolds a branch, test stub and PR template from a story ID in PRD.md.
- `explain-placement` produces an admin-friendly explanation of one applicant's outcome for appeals.
