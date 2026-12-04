#!/usr/bin/env bash
# Create ParkPermit's MongoDB Atlas database: a free M0 cluster on AWS, an app user limited to
# the "parkpermit" database, and network access for Lambda. Prints MONGODB_URI to paste into
# scripts/aws-setup.sh. Nothing is written to disk.
#
#   scripts/atlas-setup.sh                 # uses/creates Atlas project "parkpermit", region US_EAST_1
#   ATLAS_REGION=EU_WEST_1 scripts/atlas-setup.sh
#
# Needs: Atlas CLI (brew install mongodb-atlas-cli), jq, openssl. Re-running rotates the
# app user's password and prints a fresh URI (update the AWS secret afterwards).
set -euo pipefail

PROJECT_NAME="${ATLAS_PROJECT_NAME:-parkpermit}"
CLUSTER="${ATLAS_CLUSTER:-parkpermit}"
REGION="${ATLAS_REGION:-US_EAST_1}"
DB_NAME="parkpermit"
DB_USER="parkpermit-app"

need() { command -v "$1" >/dev/null || { echo "Missing $1. $2" >&2; exit 1; }; }
need atlas "Install: brew install mongodb-atlas-cli"
need jq "Install: brew install jq"
need openssl ""

if ! atlas auth whoami >/dev/null 2>&1; then
  echo "Sign in to MongoDB Atlas in the browser window that opens…"
  atlas auth login
fi

PROJECT_ID="${ATLAS_PROJECT_ID:-$(atlas projects list --output json |
  jq -r --arg n "$PROJECT_NAME" '.results[]? | select(.name == $n) | .id' | head -1)}"
if [ -z "$PROJECT_ID" ]; then
  echo "Creating Atlas project ${PROJECT_NAME}…"
  PROJECT_ID="$(atlas projects create "$PROJECT_NAME" --output json | jq -r .id)"
fi
echo "Atlas project: ${PROJECT_NAME} (${PROJECT_ID})"

if ! atlas clusters describe "$CLUSTER" --projectId "$PROJECT_ID" >/dev/null 2>&1; then
  echo "Creating free M0 cluster ${CLUSTER} on AWS ${REGION}…"
  atlas clusters create "$CLUSTER" --projectId "$PROJECT_ID" \
    --provider AWS --region "$REGION" --tier M0 --tag app=parkpermit
fi
echo "Waiting for the cluster to be ready (a few minutes the first time)…"
atlas clusters watch "$CLUSTER" --projectId "$PROJECT_ID"

# Hex password: strong and URL-safe, so it can sit inside the connection string unescaped.
DB_PASS="$(openssl rand -hex 24)"
if atlas dbusers describe "$DB_USER" --projectId "$PROJECT_ID" >/dev/null 2>&1; then
  echo "Rotating the password of database user ${DB_USER}…"
  atlas dbusers update "$DB_USER" --password "$DB_PASS" --projectId "$PROJECT_ID" >/dev/null
else
  echo "Creating database user ${DB_USER} (readWrite on ${DB_NAME} only)…"
  atlas dbusers create --username "$DB_USER" --password "$DB_PASS" \
    --role "readWrite@${DB_NAME}" --projectId "$PROJECT_ID" >/dev/null
fi

# Lambda outside a VPC has no fixed outbound IP, so Atlas must accept any address; the
# database user and its long random password are the protection. Tighten later with a VPC +
# NAT (fixed IP) or Atlas private endpoints.
atlas accessLists create 0.0.0.0/0 --type cidrBlock \
  --comment "ParkPermit Lambda (no fixed egress IP)" --projectId "$PROJECT_ID" >/dev/null 2>&1 || true

SRV="$(atlas clusters connectionStrings describe "$CLUSTER" --projectId "$PROJECT_ID" --output json |
  jq -r .standardSrv)"
HOST="${SRV#mongodb+srv://}"
URI="mongodb+srv://${DB_USER}:${DB_PASS}@${HOST}/${DB_NAME}?retryWrites=true&w=majority&appName=parkpermit"

cat <<TXT

Atlas is ready.

MONGODB_URI (copy it now; it is not saved anywhere. Paste it when scripts/aws-setup.sh asks):

${URI}

TXT
