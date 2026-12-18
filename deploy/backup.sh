#!/usr/bin/env bash
set -euo pipefail

# FACET consistent encrypted backup script (SQLite VACUUM INTO + uploads/)
FACET_BIN="${FACET_BIN:-./facet}"
FACET_DB_PATH="${FACET_DB_PATH:-./data/facet.db}"
FACET_UPLOADS_DIR="${FACET_UPLOADS_DIR:-./uploads/profiles}"
FACET_BACKUP_DIR="${FACET_BACKUP_DIR:-./backups}"
FACET_BACKUP_KEY_FILE="${FACET_BACKUP_KEY_FILE:-}"
FACET_BACKUP_RETENTION_DAYS="${FACET_BACKUP_RETENTION_DAYS:-14}"
FACET_BACKUP_REMOTE="${FACET_BACKUP_REMOTE:-}"

if [ -z "$FACET_BACKUP_KEY_FILE" ] || [ ! -f "$FACET_BACKUP_KEY_FILE" ]; then
  echo "ERROR: FACET_BACKUP_KEY_FILE must point to a readable passphrase file." >&2
  exit 1
fi

STAMP="$(date -u +%Y%m%d-%H%M%S)"
STAGE_DIR="$(mktemp -d)"
trap 'rm -rf "$STAGE_DIR"' EXIT

mkdir -p "$FACET_BACKUP_DIR"

# 1. SQLite-consistent online snapshot using VACUUM INTO
FACET_DB_PATH="$FACET_DB_PATH" "$FACET_BIN" backup --out "$STAGE_DIR/facet.db"

# 2. Include private uploads directory if present
mkdir -p "$STAGE_DIR/uploads/profiles"
if [ -d "$FACET_UPLOADS_DIR" ]; then
  cp -a "$FACET_UPLOADS_DIR/." "$STAGE_DIR/uploads/profiles/" 2>/dev/null || true
fi

# 3. Tar + gzip + encrypt with OpenSSL AES-256-CBC PBKDF2
OUT_FILE="$FACET_BACKUP_DIR/facet-backup-$STAMP.tar.gz.enc"
tar -czf - -C "$STAGE_DIR" facet.db uploads \
  | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass "file:$FACET_BACKUP_KEY_FILE" -out "$OUT_FILE"
chmod 600 "$OUT_FILE"

echo "Encrypted backup written to $OUT_FILE"

# 4. Prune old local backups
find "$FACET_BACKUP_DIR" -maxdepth 1 -name 'facet-backup-*.tar.gz.enc' -mtime +"$FACET_BACKUP_RETENTION_DAYS" -delete || true

# 5. Optional off-Pi copy (supports rsync destination or rclone remote with 'rclone:' prefix)
if [ -n "$FACET_BACKUP_REMOTE" ]; then
  if [[ "$FACET_BACKUP_REMOTE" == rclone:* ]]; then
    DEST="${FACET_BACKUP_REMOTE#rclone:}"
    rclone copy "$OUT_FILE" "$DEST"
  else
    rsync -az "$OUT_FILE" "$FACET_BACKUP_REMOTE"
  fi
  echo "Copied backup to off-Pi destination."
fi
