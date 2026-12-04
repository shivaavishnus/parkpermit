# E9-S2 · Deploy main to the cloud

[E9 · CI/CD](../../README.md) · [PRD epic](../../../../../../../PRD.md#e9--cicd-8-sp)

As the team, every green push to `main` deploys to the chosen cloud (AWS or Azure) and is published with release notes, and nothing else can deploy.

**Story points** 5 · **UAT** —

## Acceptance criteria

- A push to `main` deploys only after every CI check passes: to AWS (client on S3 + CloudFront, API on API Gateway + Lambda) or to Azure (one App Service serving the API and client), chosen by the `DEPLOY_TARGET` repository variable.
- No other branch, tag or manual run can deploy: workflow guard, `production` environment restricted to `main`, and an AWS role or Azure managed identity that trusts only that environment.
- After each deploy, smoke checks confirm `/api/health` returns 200 and the sign-in page loads.
- Every push to `main` publishes a GitHub Release `vX.Y.Z` with notes generated from its commits; branch pushes get a notes preview.
- No long-lived cloud keys in GitHub (OIDC only); app secrets live in AWS Secrets Manager or the App Service settings.

## Tasks

- [E9-S2-T1 · Deploy green main builds](tasks/E9-S2-T1-deploy-green-main-builds.md)
- [E9-S2-T2 · Restrict deployment to main](tasks/E9-S2-T2-restrict-deployment-to-main.md)
- [E9-S2-T3 · Check deployed services](tasks/E9-S2-T3-check-deployed-services.md)
- [E9-S2-T4 · Publish release notes for every push](tasks/E9-S2-T4-publish-release-notes-for-every-push.md)
- [E9-S2-T5 · Add Azure as a deployment target](tasks/E9-S2-T5-add-azure-as-a-deployment-target.md)
