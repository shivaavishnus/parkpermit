---
name: deploy-aws
description: Set up, run, troubleshoot or roll back ParkPermit's AWS deployment — CloudFront + S3 for the React client, API Gateway HTTP API + Lambda for the Express API, MongoDB Atlas, Secrets Manager, GitHub OIDC, the one-time bootstrap stack and the main-only deploy workflow. Use for anything about AWS, deploying, the live site, infrastructure (infra/*.yml), secrets, or "why didn't it deploy".
---

# Deploy to AWS

Full reference: `docs/CICD.md`. Templates: `infra/bootstrap.yml` (one-time, admin) and
`infra/app.yml` (deployed by CI). Workflow: `.github/workflows/deploy.yml`.

```
browser ── https ──▶ CloudFront ──▶ S3 (private, OAC)          React build
                         └── /api/* ──▶ API Gateway HTTP API ──▶ Lambda (Express, Node 22, arm64)
                                         X-Origin-Verify header      └──▶ MongoDB Atlas
                                                                     └──▶ Secrets Manager
```

One domain, so the httpOnly `SameSite=Strict` session cookie works without CORS. The API
rejects calls that bypass CloudFront (`server/src/middleware/originVerify.js`).

## Non-negotiable: only main deploys

Three independent locks; never weaken one to "make a deploy work":

1. `deploy.yml` triggers on `push` to `main`; the **Main only** guard job fails any other ref
   (including `workflow_dispatch` from a branch).
2. The deploy job runs in the GitHub environment **production**, which accepts only the `main`
   branch (`scripts/setup-github.sh environment`).
3. The AWS deploy role trusts only OIDC tokens for `repo:<owner>/parkpermit:environment:production`.

Never deploy from a laptop, never add long-lived AWS keys to GitHub, never point a branch at
the production stack. A hotfix goes through a PR to `main` like everything else.

## One-time setup (AWS admin)

1. MongoDB Atlas: create a cluster and a database user; allow access from anywhere
   (`0.0.0.0/0`) or use Atlas private networking later; copy the `mongodb+srv://` URI.
2. `aws cloudformation deploy --stack-name parkpermit-bootstrap --template-file infra/bootstrap.yml --capabilities CAPABILITY_NAMED_IAM`
   (add `--parameter-overrides CreateOidcProvider=false` if the account already has the GitHub OIDC provider).
3. Fill the app secret (`parkpermit/production/app`): `MONGODB_URI`, `ADMIN_EMAIL`,
   `ADMIN_PASSWORD_HASH` (`npm run hash-password -w server -- '<password>'`). `JWT_SECRET` and the
   origin secret are generated.
4. Seed the admin user once against Atlas:
   `MONGODB_URI=… ADMIN_EMAIL=… ADMIN_PASSWORD_HASH=… npm run seed:admin -w server`.
5. Set the repository variables from the bootstrap outputs (`scripts/setup-github.sh variables`).
6. Push or re-run `deploy` on `main`. The job summary and the **production** environment show the URL.

## What a deploy does

CI (lint, tests, UAT, build, Lambda smoke test, secret scan) → upload `lambda/<sha>.zip` →
`cloudformation deploy` of `parkpermit-production` (via the CloudFormation execution role) →
`s3 sync` the client (hashed assets immutable, `index.html` no-cache) → invalidate
`/index.html` → smoke test `/api/health` and `/` → GitHub Release with notes.

## Troubleshooting

| Symptom                                                   | Check                                                                                                                 |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Deploy job skipped                                        | `AWS_DEPLOY_ROLE_ARN` variable not set (expected before setup)                                                        |
| `Not authorized to perform sts:AssumeRoleWithWebIdentity` | Job not in environment `production`, branch not `main`, or wrong repo owner in the bootstrap parameters               |
| Stack fails on IAM/S3 names                               | Resources must start with `parkpermit-production-`; the execution role is scoped to that prefix                       |
| 403 `Requests must come through the site.`                | Calling the API Gateway URL directly, or the origin secret changed without redeploying the stack                      |
| 502 / timeout on `/api/*`                                 | Lambda logs `/aws/lambda/parkpermit-production-api`: usually Atlas network access or a bad `MONGODB_URI`              |
| Sign-in works locally, not in AWS                         | Cookie must come back in the v2 `cookies` array; `npm run build:lambda && npm run smoke:lambda` reproduces it locally |
| Old UI after deploy                                       | `index.html` cached: confirm the invalidation ran; assets are content-hashed                                          |

## Rollback

Revert the PR on `main` (`gh pr revert <n>` or a revert commit through a PR). The pipeline
redeploys the previous code and publishes a release noting the revert. Lambda bundles stay in
the artifact bucket for 90 days if a manual stack update to an older `ArtifactKey` is ever needed
(through a reviewed change, not ad hoc).

## Local checks before touching infra

```bash
npm run build:lambda && npm run smoke:lambda     # the exact bundle Lambda runs, against in-memory Mongo
cfn-lint infra/bootstrap.yml infra/app.yml      # if cfn-lint is installed
```

Cost is small (CloudFront, Lambda, HTTP API on free-tier-sized traffic; two Secrets Manager
secrets about $0.80/month; Atlas M0 free).
