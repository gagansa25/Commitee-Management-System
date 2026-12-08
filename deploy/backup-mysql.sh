#!/usr/bin/env bash
# MySQL + uploads backup for Maa Singha Bahini.
#
# Install:
#   sudo install -m 0755 deploy/backup-mysql.sh /usr/local/bin/msb-backup
#   sudo install -d -m 0700 /var/backups/msb
#
# Run manually:
#   sudo DB_PASSWORD='...' /usr/local/bin/msb-backup
#
# Cron (daily at 01:30), stored in root's crontab:
#   30 1 * * * DB_PASSWORD='...' /usr/local/bin/msb-backup >> /var/log/msb-backup.log 2>&1
#
# Restore:
#   gunzip -c /var/backups/msb/db-YYYYmmdd-HHMMSS.sql.gz | mysql -u msb_user -p maa_singha_bahini
#   tar -xzf /var/backups/msb/uploads-YYYYmmdd-HHMMSS.tar.gz -C /opt/msb/backend

set -euo pipefail

DB_NAME="${DB_NAME:-maa_singha_bahini}"
DB_USER="${DB_USER:-msb_user}"
DB_HOST="${DB_HOST:-127.0.0.1}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/msb}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
UPLOADS_DIR="${UPLOADS_DIR:-/opt/msb/backend/uploads}"

: "${DB_PASSWORD:?Set DB_PASSWORD (the database password from backend/.env)}"

umask 077
mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"

CNF="$(mktemp)"
trap 'rm -f "$CNF"' EXIT
cat > "$CNF" <<EOF
[client]
host=$DB_HOST
user=$DB_USER
password=$DB_PASSWORD
EOF

echo "[$(date -Is)] dumping database $DB_NAME"
mysqldump --defaults-extra-file="$CNF" \
    --single-transaction --quick --routines --triggers \
    "$DB_NAME" | gzip > "$BACKUP_DIR/db-$STAMP.sql.gz"

if [ -d "$UPLOADS_DIR" ]; then
    echo "[$(date -Is)] archiving uploads"
    tar -czf "$BACKUP_DIR/uploads-$STAMP.tar.gz" -C "$(dirname "$UPLOADS_DIR")" "$(basename "$UPLOADS_DIR")"
fi

find "$BACKUP_DIR" -maxdepth 1 -type f -name '*.gz' -mtime +"$RETENTION_DAYS" -delete
echo "[$(date -Is)] backup complete: $BACKUP_DIR/*-$STAMP.*"

# Optional: copy off-server, e.g.
#   rclone copy "$BACKUP_DIR" remote:msb-backups
