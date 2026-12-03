#!/usr/bin/env bash
# Set (or reset) the ParkPermit admin account: prompts for the email and a new password (hidden),
# stores the bcrypt hash in the AWS app secret and upserts the admin user in MongoDB. Reads
# MONGODB_URI from the secret, so nothing needs to be pasted. Nothing secret is printed.
#
#   AWS_PROFILE=parkpermit scripts/set-admin.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_PROFILE="${AWS_PROFILE:-parkpermit}"
export AWS_REGION="${AWS_REGION:-$(aws configure get region 2>/dev/null || echo us-east-1)}"
[ -d "$ROOT/node_modules/bcryptjs" ] || (cd "$ROOT" && npm ci)

APP_SECRET="$(aws cloudformation describe-stacks --stack-name parkpermit-bootstrap --output text \
  --query "Stacks[0].Outputs[?OutputKey=='AppSecretArn'].OutputValue")"
CURRENT="$(aws secretsmanager get-secret-value --secret-id "$APP_SECRET" --query SecretString --output text)"
DEFAULT_EMAIL="$(CURRENT="$CURRENT" node -e 'console.log(JSON.parse(process.env.CURRENT).ADMIN_EMAIL || "")')"

read -r -p "Admin email [${DEFAULT_EMAIL}]: " ADMIN_EMAIL
ADMIN_EMAIL="${ADMIN_EMAIL:-$DEFAULT_EMAIL}"
read -r -s -p "New admin password (12+ characters; hidden): " P1; echo
read -r -s -p "Repeat it: " P2; echo
[ "$P1" = "$P2" ] || { echo "Passwords do not match." >&2; exit 1; }
[ "${#P1}" -ge 12 ] || { echo "Use at least 12 characters." >&2; exit 1; }

export ADMIN_EMAIL ADMIN_PASSWORD_HASH
ADMIN_PASSWORD_HASH="$(cd "$ROOT" && P="$P1" node --input-type=module \
  -e "import b from 'bcryptjs'; console.log(b.hashSync(process.env.P, 10));")"
unset P1 P2

TMP="$(mktemp)"
chmod 600 "$TMP"
trap 'rm -f "$TMP"' EXIT
CURRENT="$CURRENT" node -e '
  const s = JSON.parse(process.env.CURRENT);
  s.ADMIN_EMAIL = process.env.ADMIN_EMAIL.toLowerCase();
  s.ADMIN_PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH;
  process.stdout.write(JSON.stringify(s));
' >"$TMP"
aws secretsmanager put-secret-value --secret-id "$APP_SECRET" --secret-string "file://$TMP" >/dev/null

MONGODB_URI="$(CURRENT="$CURRENT" node -e 'console.log(JSON.parse(process.env.CURRENT).MONGODB_URI)')"
(cd "$ROOT" && MONGODB_URI="$MONGODB_URI" node server/src/seed/seedAdmin.js)
echo "Admin ${ADMIN_EMAIL} is set. Sign in with the password you just chose."
