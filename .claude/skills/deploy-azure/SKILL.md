---
name: deploy-azure
description: Set up, run, troubleshoot or roll back ParkPermit's Azure deployment — one Linux App Service (Node 22) serving the API and React build from one origin, MongoDB Atlas, GitHub OIDC to a managed identity, infra/azure/main.bicep, scripts/azure-setup.sh and the DEPLOY_TARGET switch in the main-only deploy workflow. Use for anything about Azure, App Service, Bicep, or "deploy to Azure".
---

# Deploy to Azure

```
browser ── https ──▶ App Service (Linux, Node 22): node server.mjs
                       ├── /api/*  Express API ──▶ MongoDB Atlas (user parkpermit-azure)
                       └── /*      React build (CLIENT_DIR=public, SPA fallback)
GitHub Actions (main, environment production) ── OIDC ──▶ managed identity (Website Contributor on this app only)
```

One origin, so the httpOnly `SameSite=Strict` cookie works without CORS. No CloudFront, so the
origin-verify header is off (`ORIGIN_VERIFY_SECRET` empty).

## Which cloud deploys

Repository variable `DEPLOY_TARGET`: `azure` runs the **Deploy to Azure** job and skips AWS;
anything else (or unset) uses AWS when its variables exist. Only `main` deploys either way: the
guard job, the `production` environment (main only) and the identity's federated credentials,
which match only this repo's `production` environment (classic and immutable subject formats).

## One-time setup (you run it, with your own `az login`)

```bash
az login
scripts/azure-setup.sh            # resource group, Bicep, Atlas user, GitHub variables, DEPLOY_TARGET=azure
gh workflow run deploy --ref main
```

Defaults: `LOCATION=eastus`, `RESOURCE_GROUP=rg-parkpermit-production`, `SKU=B1` (about $13/month;
`F1` is free but sleeps and has daily CPU limits). Re-running rotates the Azure DB password and the
JWT secret (users sign in again).

## What a deploy does

CI (including `npm run build:azure` + `npm run smoke:azure`) → `azure/login` (OIDC, no secrets) →
`azure/webapps-deploy` of `build/azure.zip` (run from package) → smoke test `/api/health` and `/`
→ GitHub Release noting "Production (Azure)".

## Troubleshooting

| Symptom                                                        | Check                                                                                                                                                                                                                                                                          |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `AADSTS70021: No matching federated identity record`           | Token subject vs the credentials on `parkpermit-production-github-deploy`; job must use environment `production`                                                                                                                                                               |
| `AuthorizationFailed` creating the resource group or resources | The signed-in account lacks rights (e.g. only a reader-style role). Ask an admin to create `rg-parkpermit-production` and grant **Contributor** + **Role Based Access Control Administrator** on it, then run `RESOURCE_GROUP=rg-parkpermit-production scripts/azure-setup.sh` |
| Deploy job skipped                                             | `DEPLOY_TARGET` is not `azure`, or `AZURE_CLIENT_ID` is unset                                                                                                                                                                                                                  |
| `RequestDisallowedByPolicy` during setup                       | An Azure Policy in the subscription blocks a setting (region, SKU, public access, tags): read the policy name in the error and adjust parameters, or ask the subscription owner                                                                                                |
| 503 / app not starting                                         | Log stream: `az webapp log tail -n <app> -g rg-parkpermit-production`; usually MONGODB_URI or Atlas network access                                                                                                                                                             |
| Site loads but `/api` 404s HTML                                | `CLIENT_DIR` wrong or the API crashed: check `/api/health` and the log stream                                                                                                                                                                                                  |

## Rollback

Revert the change on `main` through a PR; the pipeline redeploys. App Service also keeps the
previous package until the next deploy.
