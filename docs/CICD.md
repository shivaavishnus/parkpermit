# ParkPermit — CI/CD

GitHub Actions builds and tests every push, deploys **only `main`** to AWS, and publishes
release notes for every push to `main`. Skills: `ci-pipeline`, `deploy-aws`, `release-notes`.

```mermaid
flowchart LR
  B[Push to a branch] --> CI1["ci.yml<br/>lint · tests · UAT · build · smoke · secret scan · notes preview"]
  CI1 --> PR[Pull request<br/>required checks]
  PR -->|squash merge| M[Push to main]
  M --> G{Main only?}
  G -->|no| X[Fail, nothing deployed]
  G -->|yes| CI2[ci.yml via workflow_call]
  CI2 --> D["Deploy job<br/>environment: production<br/>OIDC → AWS"]
  D --> S[Smoke test live site]
  S --> R[GitHub Release vX.Y.Z<br/>with generated notes]
```

## 1. Branch strategy

| Branch | Purpose | Rules |
| --- | --- | --- |
| `main` | Always deployable; **the only branch that deploys** | PR only (squash), required checks, linear history, no force pushes |
| `feat/E<epic>-S<story>-<slug>` | Story work, e.g. `feat/E7-S1-approve-lot` | Short-lived; rebased on `main` |
| `fix/<slug>`, `chore/<slug>`, `docs/<slug>`, `ci/<slug>` | Fixes, tooling, docs | Same checks |
| Tags `v*` | Created by CI after each successful `main` deploy | Never created by hand |

Commits and PR titles follow Conventional Commits (`feat(engine): shift-window fit check`) and
name the story ID, because release notes are generated from them.

## 2. Checks on every push (`.github/workflows/ci.yml`)

| Check | Command | Fails when |
| --- | --- | --- |
| Lint | `npm run lint` | ESLint error or Prettier difference |
| Server tests | engine coverage, `npm test -w server`, `npm run uat`, `npm run check:data`, `npm run test:scripts` | test failure, engine coverage < 90%, UAT-1..7 failure, unknown file in `data/` |
| Client tests | `npm test -w client` | test failure |
| Build | client build with `VITE_API_URL=/api`, `npm run build:lambda`, `npm run smoke:lambda` | build error, or the bundled Lambda fails the smoke test (health, origin check, login cookie, CSV upload, allocation of the UAT fixture) |
| Secret scan | gitleaks (full history) | a secret is detected |
| Release notes | `scripts/release-notes.js --preview` into the run summary | script error |

Required for merging into `main` (`scripts/setup-github.sh protect`): Lint, Server tests,
Client tests, Build, Secret scan.

## 3. Deploy (`.github/workflows/deploy.yml`)

Runs on push to `main` (and manual re-runs, which the guard refuses on any other ref):

1. **Main only:** guard job fails unless `github.ref == refs/heads/main`.
2. **CI:** the full `ci.yml` via `workflow_call`.
3. **Deploy to AWS** (environment `production`, OIDC, no stored AWS keys): upload the Lambda zip →
   `cloudformation deploy` `infra/app.yml` → sync the client to S3 (hashed assets immutable,
   `index.html` no-cache) → invalidate `/index.html` → smoke test `/api/health` and `/`.
   Skipped, not failed, until the repository variables exist.
4. **Release notes:** tag `vX.Y.Z` and publish a GitHub Release with the generated notes and the
   deployment result. Runs only if CI passed and the deploy succeeded (or was skipped because AWS
   is not configured yet). One release per commit.

Deploys never overlap (`concurrency: deploy-production`).

### Only main can deploy: three locks

| Layer | Lock |
| --- | --- |
| Workflow | `on: push: branches: [main]` plus the **Main only** guard job |
| GitHub | Environment `production` with deployment branch policy `main` only |
| AWS | Deploy role trust policy accepts only `repo:<owner>/parkpermit:environment:production` tokens |

## 4. AWS architecture (`infra/`)

```mermaid
flowchart LR
  U[Admin browser] -->|HTTPS| CF[CloudFront]
  CF -->|"/ (OAC)"| S3[(S3 site bucket<br/>private)]
  CF -->|"/api/* + X-Origin-Verify"| API[API Gateway HTTP API]
  API --> L[Lambda: Express API<br/>Node 22 arm64]
  L --> SM[Secrets Manager]
  L --> DB[(MongoDB Atlas)]
```

- **One domain** (the CloudFront URL) for the site and `/api`, so the httpOnly
  `SameSite=Strict` session cookie works with no CORS.
- **Origin check:** CloudFront adds `X-Origin-Verify`; the API rejects requests without it.
- **Secrets:** `parkpermit/production/app` (MongoDB URI, JWT secret, admin email and password hash)
  and `parkpermit/production/origin`, read by Lambda at cold start. Nothing secret in GitHub.
- **Least privilege:** CI's role can only update the `parkpermit-production` stack through a
  CloudFormation execution role scoped to `parkpermit-production-*` resources, upload bundles,
  publish the site and invalidate the cache.

| File | Deployed by | Contents |
| --- | --- | --- |
| `infra/bootstrap.yml` | An AWS admin, once | GitHub OIDC provider, deploy role, CloudFormation execution role, artifact bucket, secrets |
| `infra/app.yml` | `deploy.yml` on every `main` push | S3 site bucket, CloudFront (OAC, SPA rewrite function, `/api/*` behaviour), HTTP API, Lambda, log group |

## 5. One-time AWS setup

1. MongoDB Atlas cluster and database user; copy the `mongodb+srv://` URI.
2. `aws cloudformation deploy --stack-name parkpermit-bootstrap --template-file infra/bootstrap.yml --capabilities CAPABILITY_NAMED_IAM --region <region>`
3. Put `MONGODB_URI`, `ADMIN_EMAIL` and `ADMIN_PASSWORD_HASH` into the `parkpermit/production/app` secret.
4. Seed the admin once: `MONGODB_URI=… ADMIN_EMAIL=… ADMIN_PASSWORD_HASH=… npm run seed:admin -w server`.
5. Repository variables from the bootstrap outputs: `AWS_REGION`, `AWS_DEPLOY_ROLE_ARN`,
   `AWS_CFN_EXEC_ROLE_ARN`, `AWS_ARTIFACT_BUCKET`, `AWS_APP_SECRET_ARN`, `AWS_ORIGIN_SECRET_ARN`
   (`scripts/setup-github.sh variables`).
6. `scripts/setup-github.sh environment` (done) and, once `ci.yml` is on `main`,
   `scripts/setup-github.sh protect`.
7. Re-run `deploy` on `main`; the URL appears on the **production** environment.

## 6. Release notes

Generated from Conventional Commits by `scripts/release-notes.js` on every push: a preview on
branches, a published GitHub Release (`vX.Y.Z`) on `main` after deploy. Sections: breaking
changes, features, fixes, docs, CI, maintenance; PR links; backlog story IDs. Versioning: first
release `v0.1.0`; before 1.0 features and breaking changes bump minor, others patch. Details in
the `release-notes` skill.

## 7. Rollback

Revert the change on `main` through a PR; the pipeline redeploys the previous code and releases
it. Lambda bundles are kept in the artifact bucket for 90 days.

## 8. Definition of done (per story)

- Acceptance criteria met and demonstrated on the deployed site.
- Engine changes: unit tests added and UAT fixture still green.
- All checks pass; reviewed and squash-merged; release notes read correctly.
- Docs updated if behaviour, API, infrastructure or the data model changed.
