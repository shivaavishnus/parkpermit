# E9-S2 · Deploy main to AWS

[E9 · CI/CD](../../README.md) · [PRD epic](../../../../../../../PRD.md#e9--cicd-8-sp)

As the team, every green push to `main` deploys to AWS and is published with release notes, and nothing else can deploy.

**Story points** 5 · **UAT** —

## Acceptance criteria

- A push to `main` deploys the client (S3 + CloudFront) and the API (API Gateway + Lambda) only after every CI check passes.
- No other branch, tag or manual run can deploy: workflow guard, `production` environment restricted to `main`, and an AWS role that trusts only that environment.
- After each deploy, smoke checks confirm `/api/health` returns 200 and the sign-in page loads.
- Every push to `main` publishes a GitHub Release `vX.Y.Z` with notes generated from its commits; branch pushes get a notes preview.
- No long-lived AWS keys in GitHub; app secrets live in AWS Secrets Manager.

## Tasks

- [E9-S2-T1 · Deploy green main builds to AWS](tasks/E9-S2-T1-deploy-green-main-builds-to-aws.md)
- [E9-S2-T2 · Restrict deployment to main](tasks/E9-S2-T2-restrict-deployment-to-main.md)
- [E9-S2-T3 · Check deployed services](tasks/E9-S2-T3-check-deployed-services.md)
- [E9-S2-T4 · Publish release notes for every push](tasks/E9-S2-T4-publish-release-notes-for-every-push.md)
