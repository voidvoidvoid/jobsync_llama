#!/usr/bin/env bash
# Signs the JobSync Autofill Firefox extension with Mozilla as an unlisted
# (self-distributed) add-on, so regular Firefox installs it permanently.
# Mozilla signs it without publishing it anywhere.
#
# Runs anywhere with Docker (UnRAID included); no Node needed on the host.
#
#   AMO_API_KEY='user:12345:678' AMO_API_SECRET='...' bash sign-extension.sh
#
# Optional:
#   JOBSYNC_URL  where JobSync is reachable from this machine
#                (default http://localhost:3737)
#   OUT_DIR      where the signed .xpi is saved
#                (default /mnt/user/appdata/jobsync/extension, else ./signed)
#
# Get the key and secret at https://addons.mozilla.org/developers/addon/api/key/
# ("JWT issuer" is the key, "JWT secret" is the secret).
set -euo pipefail

: "${AMO_API_KEY:?Set AMO_API_KEY (the JWT issuer from addons.mozilla.org)}"
: "${AMO_API_SECRET:?Set AMO_API_SECRET (the JWT secret from addons.mozilla.org)}"
JOBSYNC_URL="${JOBSYNC_URL:-http://localhost:3737}"
JOBSYNC_URL="${JOBSYNC_URL%/}"
if [[ -z "${OUT_DIR:-}" ]]; then
  if [[ -d /mnt/user/appdata ]]; then
    OUT_DIR=/mnt/user/appdata/jobsync/extension
  else
    OUT_DIR="$PWD/signed"
  fi
fi
mkdir -p "$OUT_DIR"

echo "Signing the extension served by $JOBSYNC_URL"
echo "The signed file goes to $OUT_DIR"

# --network host lets the container reach JobSync on localhost
docker run --rm --network host \
  -e AMO_API_KEY -e AMO_API_SECRET -e JOBSYNC_URL \
  -v "$OUT_DIR:/out" \
  node:24-alpine sh -euc '
    mkdir -p /work/src && cd /work
    wget -q -O ext.xpi "$JOBSYNC_URL/extension/jobsync-autofill.xpi" \
      || { echo "Could not download $JOBSYNC_URL/extension/jobsync-autofill.xpi. Is JobSync running and up to date?"; exit 1; }
    unzip -q ext.xpi -d src
    VERSION=$(node -p "require(\"/work/src/manifest.json\").version")
    echo "Extension version $VERSION: uploading to Mozilla for signing (usually a few minutes)..."
    npx -y web-ext@8 sign \
      --source-dir src \
      --artifacts-dir /out \
      --channel unlisted \
      --api-key "$AMO_API_KEY" \
      --api-secret "$AMO_API_SECRET" \
      --timeout 900000 \
      --no-config-discovery
  '

echo
echo "Done. Signed file(s) in $OUT_DIR:"
ls -1 "$OUT_DIR"/*.xpi
echo "Open the .xpi in Firefox (drag it onto a Firefox window) to install it."
