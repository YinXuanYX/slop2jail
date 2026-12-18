#!/usr/bin/env bash
set -euo pipefail

cd /workspaces/slop2jail
chmod +x deploy/backup.sh deploy/restore.sh scripts/gen_icons.py scripts/perf_bench.py

echo "=== 1. Frontend typecheck, lint & production build ==="
(cd web && npm run typecheck && npm run lint && npm run build)

echo "=== 2. Go vet, unit/API integration tests & embedded binary build ==="
go mod tidy
go vet ./...
go test -v -count=1 ./...
CGO_ENABLED=0 go build -trimpath -ldflags='-s -w' -o /tmp/facet ./cmd/facet
ls -lh /tmp/facet

echo "=== 3. Cross-compile Raspberry Pi binaries (CGO_ENABLED=0) ==="
mkdir -p /tmp/facet-dist
CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -trimpath -ldflags='-s -w' -o /tmp/facet-dist/facet-linux-arm64 ./cmd/facet
CGO_ENABLED=0 GOOS=linux GOARCH=arm GOARM=7 go build -trimpath -ldflags='-s -w' -o /tmp/facet-dist/facet-linux-armv7 ./cmd/facet
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags='-s -w' -o /tmp/facet-dist/facet-linux-amd64 ./cmd/facet
ls -lh /tmp/facet-dist

echo "=== 4. Test encrypted backup & restore into an empty directory ==="
BR_TMP="$(mktemp -d)"
trap 'rm -rf "$BR_TMP"' EXIT
mkdir -p "$BR_TMP/live/data" "$BR_TMP/live/uploads/profiles" "$BR_TMP/live/backups" "$BR_TMP/empty_restore"
openssl rand -base64 32 > "$BR_TMP/backup.key"
chmod 600 "$BR_TMP/backup.key"
FACET_DB_PATH="$BR_TMP/live/data/facet.db" /tmp/facet seed-demo >/dev/null
printf "dummy-upload-marker" > "$BR_TMP/live/uploads/profiles/test_marker.txt"

FACET_BIN=/tmp/facet \
FACET_DB_PATH="$BR_TMP/live/data/facet.db" \
FACET_UPLOADS_DIR="$BR_TMP/live/uploads/profiles" \
FACET_BACKUP_DIR="$BR_TMP/live/backups" \
FACET_BACKUP_KEY_FILE="$BR_TMP/backup.key" \
  ./deploy/backup.sh

ARCHIVE="$(ls -1t "$BR_TMP/live/backups"/facet-backup-*.tar.gz.enc | head -n 1)"
./deploy/restore.sh "$ARCHIVE" "$BR_TMP/backup.key" "$BR_TMP/empty_restore"
RESTORED_COUNT="$(sqlite3 "$BR_TMP/empty_restore/data/facet.db" 'SELECT COUNT(*) FROM profiles WHERE deleted_at IS NULL;')"
echo "Restored active profiles count: $RESTORED_COUNT"
test "$RESTORED_COUNT" -ge 12
test -f "$BR_TMP/empty_restore/uploads/profiles/test_marker.txt"
echo "BACKUP_RESTORE_VERIFIED_OK"

echo "=== 5. Run 5,000-profile + 9 concurrent sessions benchmark ==="
FACET_BIN=/tmp/facet python3 scripts/perf_bench.py
echo "VERIFY_STAGES_1_TO_5_PASSED"
