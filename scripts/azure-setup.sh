#!/usr/bin/env bash
# One-time Azure setup for ParkPermit (run with your own `az login`):
#   1. resource group + infra/azure/main.bicep (App Service, deploy identity with GitHub OIDC)
#   2. a dedicated Atlas database user for Azure; its connection string goes straight into the
#      App Service settings (never printed or saved)
#   3. GitHub repository variables, and DEPLOY_TARGET=azure so main deploys to Azure
#
#   scripts/azure-setup.sh                       # asks before creating anything
#   scripts/azure-setup.sh --yes                 # no confirmation prompt
#   LOCATION=westeurope SKU=F1 scripts/azure-setup.sh
#
# Least access needed: Contributor plus Role Based Access Control Administrator (or User Access
# Administrator) on the resource group, with Microsoft.Web and Microsoft.ManagedIdentity registered
# in the subscription. An admin can pre-create the group (RESOURCE_GROUP=…) and grant just that.
#
# Re-running is safe: it updates the same resources and rotates the Azure database password and
# the JWT secret (signed-in users sign in again). Needs: az, gh, atlas, jq, openssl, node.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LOCATION="${LOCATION:-eastus}"
RG="${RESOURCE_GROUP:-rg-parkpermit-production}"
SKU="${SKU:-B1}"
ATLAS_PROJECT_NAME="${ATLAS_PROJECT_NAME:-parkpermit}"
ATLAS_CLUSTER="${ATLAS_CLUSTER:-parkpermit}"
DB_USER="parkpermit-azure"
DB_NAME="parkpermit"

for tool in az gh atlas jq openssl node; do
  command -v "$tool" >/dev/null || { echo "Missing $tool." >&2; exit 1; }
done
az account show >/dev/null 2>&1 || { echo "Run 'az login' first." >&2; exit 1; }
export AZURE_DEFAULTS_GROUP="" # ignore any `az configure` default group
atlas auth whoami >/dev/null 2>&1 || atlas auth login

SUB_NAME="$(az account show --query name -o tsv)"
SUB_ID="$(az account show --query id -o tsv)"
OWNER="$(gh repo view --json owner -q .owner.login)"
REPO="$(gh repo view --json name -q .name)"
OWNER_ID="$(gh api "repos/${OWNER}/${REPO}" -q .owner.id)"
REPO_ID="$(gh api "repos/${OWNER}/${REPO}" -q .id)"

echo "Azure subscription: ${SUB_NAME} (${SUB_ID})"
echo "Resource group:     ${RG} in ${LOCATION}, App Service plan ${SKU}"
echo "GitHub repo:        ${OWNER}/${REPO}"
if [ "${1:-}" != "--yes" ]; then
  read -r -p "Create or update ParkPermit's Azure resources here? [y/N] " ok
  case "$ok" in y | Y | yes) ;; *) echo "Stopped."; exit 1 ;; esac
fi

# Subscription-level steps run only when needed, so a user with rights on a pre-created
# resource group (no subscription-wide rights) can still run this script.
for ns in Microsoft.Web Microsoft.ManagedIdentity; do
  if [ "$(az provider show --namespace "$ns" --query registrationState -o tsv)" != "Registered" ]; then
    az provider register --namespace "$ns" --wait >/dev/null
  fi
done
if [ "$(az group exists --name "$RG")" != "true" ]; then
  az group create --name "$RG" --location "$LOCATION" --tags app=parkpermit env=production -o none
fi

# Atlas: a database user just for Azure (the AWS deployment keeps its own).
PROJECT_ID="$(atlas projects list --output json |
  jq -r --arg n "$ATLAS_PROJECT_NAME" '.results[]? | select(.name == $n) | .id' | head -1)"
[ -n "$PROJECT_ID" ] || { echo "Atlas project ${ATLAS_PROJECT_NAME} not found: run scripts/atlas-setup.sh first." >&2; exit 1; }
DB_PASS="$(openssl rand -hex 24)"
if atlas dbusers describe "$DB_USER" --projectId "$PROJECT_ID" >/dev/null 2>&1; then
  atlas dbusers update "$DB_USER" --password "$DB_PASS" --projectId "$PROJECT_ID" >/dev/null
else
  atlas dbusers create --username "$DB_USER" --password "$DB_PASS" \
    --role "readWrite@${DB_NAME}" --projectId "$PROJECT_ID" >/dev/null
fi
SRV="$(atlas clusters connectionStrings describe "$ATLAS_CLUSTER" --projectId "$PROJECT_ID" --output json | jq -r .standardSrv)"
export MONGODB_URI="mongodb+srv://${DB_USER}:${DB_PASS}@${SRV#mongodb+srv://}/${DB_NAME}?retryWrites=true&w=majority&appName=parkpermit-azure"
export JWT_SECRET="$(openssl rand -hex 32)"
unset DB_PASS

PARAMS="$(mktemp)"
chmod 600 "$PARAMS"
trap 'rm -f "$PARAMS"' EXIT
node -e '
  const p = (v) => ({ value: v });
  process.stdout.write(JSON.stringify({
    $schema: "https://schema.management.azure.com/schemas/2019-04-01/deploymentParameters.json#",
    contentVersion: "1.0.0.0",
    parameters: { mongodbUri: p(process.env.MONGODB_URI), jwtSecret: p(process.env.JWT_SECRET) },
  }));
' >"$PARAMS"
unset MONGODB_URI JWT_SECRET

echo "Deploying infra/azure/main.bicep (a few minutes)…"
OUT="$(az deployment group create --resource-group "$RG" --name parkpermit \
  --template-file "$ROOT/infra/azure/main.bicep" \
  --parameters "@$PARAMS" location="$LOCATION" skuName="$SKU" \
    githubOwner="$OWNER" githubRepo="$REPO" githubOwnerId="$OWNER_ID" githubRepoId="$REPO_ID" \
  --query properties.outputs -o json)"
rm -f "$PARAMS"
val() { echo "$OUT" | jq -r ".$1.value"; }

gh variable set AZURE_CLIENT_ID --body "$(val deployClientId)"
gh variable set AZURE_TENANT_ID --body "$(val tenantId)"
gh variable set AZURE_SUBSCRIPTION_ID --body "$(val subscriptionId)"
gh variable set AZURE_WEBAPP_NAME --body "$(val webAppName)"
gh variable set AZURE_SITE_URL --body "$(val siteUrl)"
gh variable set DEPLOY_TARGET --body azure

cat <<TXT

Azure is ready (main now deploys to Azure; the AWS deploy job is skipped).
  Web app:  $(val webAppName)
  URL:      $(val siteUrl)

Deploy: push to main, or run  gh workflow run deploy --ref main
The admin account lives in the shared Atlas database (already created for AWS).
TXT
