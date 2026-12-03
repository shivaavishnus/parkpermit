#!/usr/bin/env bash
# Configure GitHub for ParkPermit's deploy guard rails (needs repo admin; uses the gh CLI).
#
#   scripts/setup-github.sh environment   # "production" environment, deployable from main only
#   scripts/setup-github.sh protect       # main: required CI checks before merge (after ci.yml is on main)
#   scripts/setup-github.sh variables     # print the repo variables deploy.yml needs
set -euo pipefail

REPO="${REPO:-$(gh repo view --json nameWithOwner -q .nameWithOwner)}"

environment() {
  gh api -X PUT "repos/${REPO}/environments/production" --silent \
    -F "deployment_branch_policy[protected_branches]=false" \
    -F "deployment_branch_policy[custom_branch_policies]=true"
  existing=$(gh api "repos/${REPO}/environments/production/deployment-branch-policies" \
    -q '.branch_policies[] | select(.name=="main" and .type=="branch") | .id')
  if [ -z "$existing" ]; then
    gh api -X POST "repos/${REPO}/environments/production/deployment-branch-policies" --silent \
      -f name=main -f type=branch
  fi
  echo "production environment: deployments allowed from branch 'main' only."
  gh api "repos/${REPO}/environments/production/deployment-branch-policies" \
    -q '.branch_policies[] | "  - \(.type): \(.name)"'
}

protect() {
  # Required checks are the ci.yml job names. No required reviews: a solo admin can still merge
  # their own PRs; admins may bypass in an emergency (enforce_admins=false).
  gh api -X PUT "repos/${REPO}/branches/main/protection" --silent --input - <<'JSON'
{
  "required_status_checks": {
    "strict": false,
    "contexts": ["Lint", "Server tests", "Client tests", "Build", "Secret scan"]
  },
  "enforce_admins": false,
  "required_pull_request_reviews": null,
  "restrictions": null,
  "required_linear_history": true,
  "allow_force_pushes": false,
  "allow_deletions": false
}
JSON
  echo "main protected: CI checks required, linear history, no force pushes or deletion."
}

variables() {
  cat <<'TXT'
Set these repository variables (Settings → Secrets and variables → Actions → Variables)
from the outputs of the bootstrap stack (infra/bootstrap.yml):

  AWS_REGION              e.g. us-east-1
  AWS_DEPLOY_ROLE_ARN     DeployRoleArn
  AWS_CFN_EXEC_ROLE_ARN   CfnExecutionRoleArn
  AWS_ARTIFACT_BUCKET     ArtifactBucketName
  AWS_APP_SECRET_ARN      AppSecretArn
  AWS_ORIGIN_SECRET_ARN   OriginSecretArn

Or with gh:  gh variable set AWS_REGION --body us-east-1   (and so on)
Until AWS_DEPLOY_ROLE_ARN is set, deploy.yml skips the AWS job and still publishes release notes.
TXT
}

case "${1:-}" in
  environment) environment ;;
  protect) protect ;;
  variables) variables ;;
  *) echo "usage: $0 environment|protect|variables" >&2; exit 2 ;;
esac
