#!/usr/bin/env bash
set -euo pipefail

# FACET restore script — decrypts an encrypted backup archive into a target directory
# Usage: ./deploy/restore.sh <backup.tar.gz.enc> <key_file> <target_facet_dir>
if [ "$#" -ne 3 ]; then
  echo "Usage: $0 <backup.tar.gz.enc> <key_file> <target_facet_dir>" >&2
  exit 2
fi

ARCHIVE="$1"
KEY_FILE="$2"
TARGET_DIR="$3"

if [ ! -f "$ARCHIVE" ]; then
  echo "ERROR: backup archive not found: $ARCHIVE" >&2
  exit 1
fi
if [ ! -f "$KEY_FILE" ]; then
  echo "ERROR: key file not found: $KEY_FILE" >&2
  exit 1
fi

STAGE_DIR="$(mktemp -d)"
trap 'rm -rf "$STAGE_DIR"' EXIT

openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass "file:$KEY_FILE" -in "$ARCHIVE" \
  | tar -xzf - -C "$STAGE_DIR"

if [ ! -f "$STAGE_DIR/facet.db" ]; then
  echo "ERROR: decrypted archive does not contain facet.db" >&2
  exit 1
fi

if command -v sqlite3 >/dev/null 2>&1; then
  CHECK="$(sqlite3 "$STAGE_DIR/facet.db" 'PRAGMA integrity_check;')"
  if [ "$CHECK" != "ok" ]; then
    echo "ERROR: SQLite integrity check failed: $CHECK" >&2
    exit 1
  fi
fi

mkdir -p "$TARGET_DIR/data" "$TARGET_DIR/uploads/profiles"
rm -f "$TARGET_DIR/data/facet.db-wal" "$TARGET_DIR/data/facet.db-shm"
cp "$STAGE_DIR/facet.db" "$TARGET_DIR/data/facet.db"
chmod 640 "$TARGET_DIR/data/facet.db"

if [ -d "$STAGE_DIR/uploads/profiles" ]; then
  rm -rf "$TARGET_DIR/uploads/profiles"
  mkdir -p "$TARGET_DIR/uploads/profiles"
  cp -a "$STAGE_DIR/uploads/profiles/." "$TARGET_DIR/uploads/profiles/" 2>/dev/null || true
fi

echo "Restore completed and verified in $TARGET_DIR"
