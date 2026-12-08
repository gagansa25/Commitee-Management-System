#!/usr/bin/env bash
# Build a deployable release tarball for the Ubuntu VPS.
#
#   ./deploy/package.sh
#
# Output: release/msb-release-YYYYmmdd-HHMM.tar.gz (+ .sha256)
# Upload it to the server, extract, and run deploy/install-server.sh there.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

command -v npm >/dev/null 2>&1 || { echo "npm is required to build the frontend." >&2; exit 1; }
command -v rsync >/dev/null 2>&1 || { echo "rsync is required." >&2; exit 1; }

echo "==> Building frontend (same-origin /api)"
if [ ! -d frontend/node_modules ]; then
    (cd frontend && npm ci)
fi
(cd frontend && VITE_API_URL= npm run build)

STAMP="$(date +%Y%m%d-%H%M)"
OUT_DIR="$ROOT/release"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

mkdir -p "$STAGE/backend" "$STAGE/deploy" "$STAGE/frontend" "$OUT_DIR"

echo "==> Staging backend"
rsync -a \
    --exclude '.env' \
    --exclude '.venv' \
    --exclude '__pycache__' \
    --exclude '*.pyc' \
    --exclude '.DS_Store' \
    --exclude 'uploads/*' \
    backend/ "$STAGE/backend/"

mkdir -p "$STAGE/backend/uploads"
if [ -f backend/uploads/payment-qr.png ]; then
    cp backend/uploads/payment-qr.png "$STAGE/backend/uploads/"
fi

echo "==> Staging deploy files"
rsync -a --exclude '.DS_Store' deploy/ "$STAGE/deploy/"

echo "==> Staging frontend build"
rsync -a --exclude '.DS_Store' frontend/dist/ "$STAGE/frontend/dist/"

cp README.md "$STAGE/"

ARCHIVE="$OUT_DIR/msb-release-$STAMP.tar.gz"
tar -czf "$ARCHIVE" -C "$STAGE" .
if command -v shasum >/dev/null 2>&1; then
    (cd "$OUT_DIR" && shasum -a 256 "msb-release-$STAMP.tar.gz" > "msb-release-$STAMP.tar.gz.sha256")
else
    (cd "$OUT_DIR" && sha256sum "msb-release-$STAMP.tar.gz" > "msb-release-$STAMP.tar.gz.sha256")
fi

echo
echo "Release ready:"
echo "  $ARCHIVE"
echo "  $ARCHIVE.sha256"
echo
echo "Next, from your computer:"
echo "  scp \"$ARCHIVE\" root@YOUR_SERVER_IP:/root/"
echo
echo "Then on the server:"
echo "  mkdir -p /root/msb-release"
echo "  tar -xzf $(basename "$ARCHIVE") -C /root/msb-release"
echo "  cd /root/msb-release && sudo bash deploy/install-server.sh --domain YOUR_DOMAIN --email YOU@EXAMPLE.COM"
