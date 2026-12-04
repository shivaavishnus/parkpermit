# ParkPermit — Project Structure

npm workspaces monorepo (`client`, `server`). Node 20, ES modules.

```
parkpermit/
├── CLAUDE.md                     # rules and conventions for Claude Code and humans
├── README.md
├── package.json                  # workspaces, root scripts: lint, test, uat, gen:data
├── .nvmrc  .editorconfig  .prettierrc  eslint.config.js
├── .env.example
├── docker-compose.yml            # mongo:7 for local dev
├── .github/
│   ├── workflows/ci.yml          # every push except main; reused by deploy.yml
│   └── workflows/deploy.yml      # main only: CI → AWS deploy → GitHub Release
├── .claude/
│   └── skills/
│       ├── generate-synthetic-data/SKILL.md
│       ├── write-tests/SKILL.md
│       ├── review-code/SKILL.md
│       ├── ui-ux/SKILL.md
│       ├── write-user-stories/SKILL.md
│       ├── run-allocation/SKILL.md
│       ├── check-uat/SKILL.md
│       ├── v0-to-vite/SKILL.md
│       ├── design-system/SKILL.md
│       ├── occupancy-dataviz/SKILL.md
│       ├── motion-design/SKILL.md
│       ├── 3d-campus-view/SKILL.md
│       ├── e2e-a11y-testing/SKILL.md
│       ├── frontend-performance/SKILL.md
│       ├── ci-pipeline/SKILL.md
│       ├── deploy-aws/SKILL.md
│       └── release-notes/SKILL.md
├── infra/
│   ├── bootstrap.yml             # one-time AWS setup: OIDC, deploy + CFN roles, artifacts, secrets
│   └── app.yml                   # app stack: S3 + CloudFront, API Gateway HTTP API + Lambda
├── scripts/
│   ├── check-data-manifest.js    # real-data guard (npm run check:data)
│   ├── uat-coverage.js           # UAT coverage + oversubscription report
│   ├── build-lambda.js           # esbuild bundle of the API for Lambda (npm run build:lambda)
│   ├── smoke-lambda.js           # runs the bundle with API Gateway v2 events (npm run smoke:lambda)
│   ├── release-notes.js          # notes from Conventional Commits (npm run release-notes)
│   ├── lib/release-notes.js  __tests__/   # pure logic + tests (npm run test:scripts)
│   └── setup-github.sh           # production environment (main only), branch protection
│
├── client/                       # React + Vite
│   ├── index.html  vite.config.js  package.json
│   └── src/
│       ├── main.jsx  App.jsx  routes.jsx
│       ├── api/                  # fetch wrapper + hooks (TanStack Query)
│       │   ├── client.js  auth.js  terms.js  allocation.js  moves.js
│       ├── pages/
│       │   ├── LoginPage.jsx  DashboardPage.jsx  UploadPage.jsx
│       │   ├── LotDetailPage.jsx  DecisionsPage.jsx  AuditPage.jsx
│       ├── components/
│       │   ├── LotCard.jsx  OccupancyBars.jsx  AccessibilityPanel.jsx
│       │   ├── ApplicantTable.jsx  MoveDialog.jsx  FlagChip.jsx
│       │   ├── ReasonCell.jsx  ValidationReport.jsx  KpiStrip.jsx
│       ├── styles/
│       └── __tests__/
│
├── server/                       # Express API
│   ├── package.json  vitest.config.js
│   └── src/
│       ├── index.js  app.js      # app.js exports the express app for Supertest
│       ├── lambda.js             # AWS Lambda entry (secrets, Mongo connection, API Gateway v2)
│       ├── config/
│       │   ├── env.js
│       │   └── allocation.js     # shift windows, priority order, risk threshold
│       ├── middleware/
│       │   ├── requireAuth.js  validate.js  errorHandler.js  rateLimit.js
│       ├── routes/
│       │   ├── auth.js  terms.js  upload.js  allocation.js
│       │   ├── moves.js  decisions.js  approvals.js  export.js  audit.js
│       ├── services/
│       │   ├── ingestService.js  allocationService.js  moveService.js
│       │   ├── decisionService.js  approvalService.js  auditService.js
│       ├── ingest/
│       │   ├── parseCsv.js  normalise.js  index.js     # varies, same-lot, inactive, past occupancy
│       ├── engine/               # PURE: no I/O, no mongoose imports
│       │   ├── index.js          # allocate(): exclusions, accessibility pass, general pass, fallback, flags
│       │   ├── capacity.js       # BR-1 general/accessible capacity per lot and vehicle
│       │   ├── occupancy.js      # per-window load, peak %, OVERCROWDING_RISK flag
│       │   ├── reasons.js        # one-sentence outcome reasons and unmet-choice causes
│       │   ├── checks.js         # fits(), findViolations()/assertInvariants()
│       │   ├── moves.js          # previewMove(), applyMove(), restorePlacement()
│       │   ├── decisions.js      # resolveDecision() for the E5 decision list
│       │   ├── summary.js        # dashboard KPIs (choice rate, unplaced, decisions)
│       │   ├── sort.js           # priority comparator
│       │   ├── types.js          # JSDoc typedefs only
│       │   └── cli.js            # read-only CLI used by the run-allocation skill
│       ├── models/
│       │   ├── User.js  Term.js  Lot.js  Applicant.js  Allocation.js  AuditEvent.js
│       └── seed/seedAdmin.js
│   └── test/
│       ├── engine/               # one file per engine module + determinism + invariants
│       ├── ingest/
│       ├── api/                  # Supertest + mongodb-memory-server
│       └── uat/uat.test.js       # UAT-1..7 against data/fixtures/uat
│
├── data/                         # SYNTHETIC ONLY
│   ├── generator/
│   │   ├── generate.js           # seeded (default seed 42)
│   │   ├── scenarios.js          # UAT fixture rows
│   │   └── twoTerms.js           # two-term dataset (all brief data), uses synthetic-data-kit
│   ├── fixtures/uat/
│   │   ├── applications.csv  lots.csv  expected.json
│   ├── samples/                  # term-seed42 (demo) and two-terms (Autumn 2026 + Spring 2027)
│   └── MANIFEST.json             # hashes of generated files (real-data guard)
│
└── docs/
    ├── BRIEF.md  PRD.md  ARCHITECTURE.md  APP_FLOW.md
    ├── CICD.md  PROJECT_STRUCTURE.md  SKILLS.md
    ├── DECISIONS.md              # running log of what's built and why; read before starting a task
    └── backlog/                  # feature, epic, story, and task folders
```

Browse the [ParkPermit backlog](backlog/README.md) for the PRD stories and their implementation and verification tasks.

## Conventions
- `server/src/engine/**` must not import from `models`, `services`, `express` or `fs`. An ESLint `no-restricted-imports` rule enforces this.
- One test file per engine module (`*.test.js`) in `server/test/engine/`.
- Files: camelCase `.js`; React components PascalCase `.jsx`.
- Root scripts: `npm run dev` (concurrently client + server), `npm run gen:data`, `npm run uat`, `npm run lint`, `npm test`.
