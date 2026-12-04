#!/usr/bin/env bash
# One-time AWS setup for ParkPermit, run by you with your own AWS profile:
#   1. deploys infra/bootstrap.yml (GitHub OIDC, deploy + CloudFormation roles, artifact bucket, secrets)
#   2. stores MONGODB_URI and the admin account in the app secret (prompts, input hidden)
#   3. seeds the admin user into MongoDB
#   4. sets the GitHub repository variables deploy.yml needs
# Secrets are typed at hidden prompts and sent to AWS Secrets Manager; they are never printed,
# written to the repo, or passed on a command line.
#
#   AWS_PROFILE=parkpermit scripts/aws-setup.sh
#   AWS_PROFILE=parkpermit AWS_REGION=eu-west-1 scripts/aws-setup.sh
#
# Needs: aws CLI v2, gh (signed in to GitHub), node 22, npm ci already run.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_PROFILE="${AWS_PROFILE:-parkpermit}"
export AWS_REGION="${AWS_REGION:-$(aws configure get region 2>/dev/null || true)}"
export AWS_REGION="${AWS_REGION:-us-east-1}"
STACK="parkpermit-bootstrap"

need() { command -v "$1" >/dev/null || { echo "Missing $1." >&2; exit 1; }; }
need aws; need gh; need node
[ -d "$ROOT/node_modules/bcryptjs" ] || (cd "$ROOT" && npm ci)

echo "AWS profile: ${AWS_PROFILE}   region: ${AWS_REGION}"
aws sts get-caller-identity --query '[Account, Arn]' --output text
REPO_OWNER="$(gh repo view --json owner -q .owner.login)"
REPO_NAME="$(gh repo view --json name -q .name)"
REPO_OWNER_ID="$(gh api "repos/${REPO_OWNER}/${REPO_NAME}" -q .owner.id)"
REPO_ID="$(gh api "repos/${REPO_OWNER}/${REPO_NAME}" -q .id)"
echo "GitHub repo: ${REPO_OWNER}/${REPO_NAME}"
read -r -p "Create ParkPermit's bootstrap stack in this AWS account and region? [y/N] " ok
case "$ok" in y | Y | yes) ;; *) echo "Stopped."; exit 1 ;; esac

# 1. Bootstrap stack (reuse the account's GitHub OIDC provider if it already exists).
if [ -n "$(aws iam list-open-id-connect-providers --output text \
  --query "OpenIDConnectProviderList[?contains(Arn, 'token.actions.githubusercontent.com')].Arn")" ]; then
  CREATE_OIDC=false
else
  CREATE_OIDC=true
fi
echo "Deploying ${STACK} (GitHub OIDC provider: create=${CREATE_OIDC})…"
aws cloudformation deploy \
  --stack-name "$STACK" \
  --template-file "$ROOT/infra/bootstrap.yml" \
  --capabilities CAPABILITY_NAMED_IAM \
  --no-fail-on-empty-changeset \
  --parameter-overrides CreateOidcProvider="$CREATE_OIDC" GitHubOwner="$REPO_OWNER" GitHubRepo="$REPO_NAME" \
  GitHubOwnerId="$REPO_OWNER_ID" GitHubRepoId="$REPO_ID" \
  --tags app=parkpermit

out() {
  aws cloudformation describe-stacks --stack-name "$STACK" --output text \
    --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue"
}
DEPLOY_ROLE="$(out DeployRoleArn)"
CFN_ROLE="$(out CfnExecutionRoleArn)"
ARTIFACTS="$(out ArtifactBucketName)"
APP_SECRET="$(out AppSecretArn)"
ORIGIN_SECRET="$(out OriginSecretArn)"

# 2. App secret: keep the generated JWT_SECRET, add the database and admin account.
echo
read -r -s -p "Paste MONGODB_URI (from scripts/atlas-setup.sh; hidden): " MONGODB_URI; echo
case "$MONGODB_URI" in mongodb://* | mongodb+srv://*) ;; *) echo "That is not a MongoDB URI." >&2; exit 1 ;; esac
read -r -p "Admin email [admin@parkpermit.test]: " ADMIN_EMAIL
ADMIN_EMAIL="${ADMIN_EMAIL:-admin@parkpermit.test}"
read -r -s -p "Choose the admin password (12+ characters; hidden): " P1; echo
read -r -s -p "Repeat the admin password: " P2; echo
[ "$P1" = "$P2" ] || { echo "Passwords do not match." >&2; exit 1; }
[ "${#P1}" -ge 12 ] || { echo "Use at least 12 characters." >&2; exit 1; }

export ADMIN_PASSWORD_HASH
ADMIN_PASSWORD_HASH="$(cd "$ROOT" && P="$P1" node --input-type=module \
  -e "import b from 'bcryptjs'; console.log(b.hashSync(process.env.P, 10));")"
unset P1 P2

TMP="$(mktemp)"
chmod 600 "$TMP"
trap 'rm -f "$TMP"' EXIT
CURRENT="$(aws secretsmanager get-secret-value --secret-id "$APP_SECRET" --query SecretString --output text)"
CURRENT="$CURRENT" MONGODB_URI="$MONGODB_URI" ADMIN_EMAIL="$ADMIN_EMAIL" node -e '
  const s = JSON.parse(process.env.CURRENT || "{}");
  Object.assign(s, {
    MONGODB_URI: process.env.MONGODB_URI,
    ADMIN_EMAIL: process.env.ADMIN_EMAIL.toLowerCase(),
    ADMIN_PASSWORD_HASH: process.env.ADMIN_PASSWORD_HASH,
  });
  if (!s.JWT_SECRET) throw new Error("JWT_SECRET missing from the generated secret");
  process.stdout.write(JSON.stringify(s));
' >"$TMP"
aws secretsmanager put-secret-value --secret-id "$APP_SECRET" --secret-string "file://$TMP" >/dev/null
rm -f "$TMP"
echo "App secret updated (MONGODB_URI, ADMIN_EMAIL, ADMIN_PASSWORD_HASH; JWT_SECRET kept)."

# 3. Seed the admin user directly into the database.
echo "Seeding the admin user into MongoDB…"
(cd "$ROOT" && MONGODB_URI="$MONGODB_URI" ADMIN_EMAIL="$ADMIN_EMAIL" \
  ADMIN_PASSWORD_HASH="$ADMIN_PASSWORD_HASH" node server/src/seed/seedAdmin.js)
unset MONGODB_URI ADMIN_PASSWORD_HASH

# 4. GitHub repository variables (not secrets: ARNs and names only).
gh variable set AWS_REGION --body "$AWS_REGION"
gh variable set AWS_DEPLOY_ROLE_ARN --body "$DEPLOY_ROLE"
gh variable set AWS_CFN_EXEC_ROLE_ARN --body "$CFN_ROLE"
gh variable set AWS_ARTIFACT_BUCKET --body "$ARTIFACTS"
gh variable set AWS_APP_SECRET_ARN --body "$APP_SECRET"
gh variable set AWS_ORIGIN_SECRET_ARN --body "$ORIGIN_SECRET"

cat <<TXT

Done. GitHub variables set:
  AWS_REGION             ${AWS_REGION}
  AWS_DEPLOY_ROLE_ARN    ${DEPLOY_ROLE}
  AWS_CFN_EXEC_ROLE_ARN  ${CFN_ROLE}
  AWS_ARTIFACT_BUCKET    ${ARTIFACTS}
  AWS_APP_SECRET_ARN     ${APP_SECRET}
  AWS_ORIGIN_SECRET_ARN  ${ORIGIN_SECRET}

Next: merge the CI/CD PR (or re-run the "deploy" workflow on main). The deploy job prints the
site URL; sign in with ${ADMIN_EMAIL} and the password you just chose.
TXT
