---
name: ci-pipeline
description: Understand, debug or change ParkPermit's GitHub Actions pipeline — the ci.yml checks run on every push (lint, server/client/script tests, UAT, data guard, build, Lambda smoke test, secret scan, release-notes preview), how deploy.yml reuses them for main, required status checks and branch protection. Use when a check fails, when adding or renaming a check, or when asked about CI, GitHub Actions or merge requirements.
---

# CI pipeline

`.github/workflows/ci.yml` runs on **every push to every branch except main**; `deploy.yml`
calls the same file for `main` (`workflow_call`), so `main` is built once and deployed only if
every job passes. See `docs/CICD.md` for the full picture and the `deploy-aws` skill for AWS.

| Job (check name)  | Runs                                                                                                                                | Fails when                                                                      |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| **Lint**          | `npm run lint` (ESLint + Prettier)                                                                                                  | any error or unformatted file                                                   |
| **Server tests**  | engine coverage, `npm test -w server` (API with mongodb-memory-server), `npm run uat`, `npm run check:data`, `npm run test:scripts` | a test fails, engine coverage < 90%, UAT-1..7 fails, an unknown file in `data/` |
| **Client tests**  | `npm test -w client`                                                                                                                | a test fails                                                                    |
| **Build**         | client build (`VITE_API_URL=/api`), `npm run build:lambda`, `npm run smoke:lambda`                                                  | the bundle does not build or the Lambda smoke test fails                        |
| **Secret scan**   | gitleaks over full history                                                                                                          | a secret pattern is found                                                       |
| **Release notes** | preview of unreleased changes into the run summary                                                                                  | the script crashes                                                              |

Branch protection on `main` (`scripts/setup-github.sh protect`) requires Lint, Server tests,
Client tests, Build and Secret scan. If you rename a job, update that script and re-run it in
the same PR, or merges will wait for a check that no longer exists.

## Reproduce a failure locally

```bash
npm ci
npm run lint
npm run test:engine -w server -- --coverage && npm test -w server && npm run uat && npm run check:data
npm run test:scripts
npm test -w client
VITE_API_URL=/api npm run build -w client && npm run build:lambda && npm run smoke:lambda
```

Use Node 22 (`.nvmrc`). Read the failing step's log with `gh run view <id> --log-failed`.

## Changing the pipeline

- Keep jobs independent and fast; cache with `actions/setup-node` (`cache: npm`) and the
  mongodb-binaries cache already present.
- New tool versions: pin actions to a major version; prefer first-party (`actions/*`,
  `aws-actions/*`).
- Never add `pull_request_target`, never expose secrets to branch builds, and never give CI jobs
  AWS access: only the deploy job in `deploy.yml` assumes the AWS role.
- Do not skip or weaken a check to get green (`--passWithNoTests`, lowering coverage, deleting a
  UAT assertion, editing `expected.json`). Fix the cause or ask.
- After changing workflows, push a branch and confirm the checks with `gh pr checks`.
