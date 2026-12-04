#!/usr/bin/env bash
# ==========================================================
# Learn AI — Automated Nightly PostgreSQL Backup Script
# Usage:
#   chmod +x deploy/scripts/backup-db.sh
#   Add SUPABASE_DB_URL="postgresql://..." to /root/.learnai-backup.env
#   Cron (2:00 AM daily):
#     0 2 * * * /opt/learn-ai/deploy/scripts/backup-db.sh >> /var/log/learnai-backup.log 2>&1
# ==========================================================

set -euo pipefail

ENV_FILE="${BACKUP_ENV_FILE:-/root/.learnai-backup.env}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/learn-ai}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date +%Y-%m-%d_%H-%M-%S)"
OUTPUT_FILE="${BACKUP_DIR}/learnai_db_${TIMESTAMP}.sql.gz"

if [[ -f "$ENV_FILE" ]]; then
  # shellcheck disable=SC1090
  source "$ENV_FILE"
fi

if [[ -z "${SUPABASE_DB_URL:-}" ]]; then
  echo "[$(date -Iseconds)] ERROR: Missing SUPABASE_DB_URL in $ENV_FILE"
  exit 1
fi

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

echo "[$(date -Iseconds)] Starting PostgreSQL backup -> $OUTPUT_FILE"
pg_dump "$SUPABASE_DB_URL" --no-owner --no-acl --clean --if-exists | gzip -9 > "$OUTPUT_FILE"

# Verify backup file is non-empty (> 1 KB)
FILE_SIZE="$(stat -c%s "$OUTPUT_FILE")"
if [[ "$FILE_SIZE" -lt 1024 ]]; then
  echo "[$(date -Iseconds)] ERROR: Backup file too small (${FILE_SIZE} bytes), removing corrupt archive."
  rm -f "$OUTPUT_FILE"
  exit 1
fi

chmod 600 "$OUTPUT_FILE"
echo "[$(date -Iseconds)] Backup completed successfully (${FILE_SIZE} bytes)."

# Prune backups older than RETENTION_DAYS
find "$BACKUP_DIR" -name "learnai_db_*.sql.gz" -type f -mtime +"$RETENTION_DAYS" -delete
echo "[$(date -Iseconds)] Old backups (> ${RETENTION_DAYS} days) cleaned up."
