#!/usr/bin/env bash
# One-command setup for a fresh Ubuntu 24.04 VPS.
#
# Run as root from the extracted release directory:
#
#   sudo bash deploy/install-server.sh \
#       --domain committee.example.org \
#       --email you@example.org \
#       [--admin-email you@example.org] \
#       [--admin-name "Committee Administrator"] \
#       [--ssh-port 22] [--no-firewall]
#
# What it does:
#   - installs Python, MySQL, Nginx, certbot, rsync, ufw
#   - creates the database/user and a strong random password
#   - writes backend/.env with fresh secrets (kept on re-runs)
#   - installs Python dependencies and creates the schema
#   - deploys the built frontend to /var/www/msb
#   - obtains a Let's Encrypt certificate and enables HTTPS
#   - installs and starts the systemd service
#   - schedules nightly database + uploads backups
#   - prints the generated admin credentials (saved under /root)
#
# Requirements: DNS A record for the domain must already point at this server,
# and the release tarball must have been built with deploy/package.sh.

set -Eeuo pipefail
trap 'echo "ERROR: install failed on line $LINENO. Nothing was deleted; fix the cause and re-run." >&2' ERR

DOMAIN=""
EMAIL=""
ADMIN_EMAIL=""
ADMIN_NAME="${ADMIN_NAME:-Committee Administrator}"
SSH_PORT="${SSH_PORT:-22}"
UPI_ID="${UPI_ID:-gagan.sa@ybl}"
UPI_PAYEE_NAME="${UPI_PAYEE_NAME:-Gagan Sa}"
APP_DIR="${APP_DIR:-/opt/msb}"
WWW_DIR="${WWW_DIR:-/var/www/msb}"
DB_NAME="${DB_NAME:-maa_singha_bahini}"
DB_USER="${DB_USER:-msb_user}"
SKIP_FIREWALL=0

usage() {
    sed -n '2,35p' "$0" | sed 's/^# \{0,1\}//'
}

die() { echo "ERROR: $*" >&2; exit 1; }

while [ $# -gt 0 ]; do
    case "$1" in
        --domain) DOMAIN="${2:-}"; shift 2 ;;
        --email) EMAIL="${2:-}"; shift 2 ;;
        --admin-email) ADMIN_EMAIL="${2:-}"; shift 2 ;;
        --admin-name) ADMIN_NAME="${2:-}"; shift 2 ;;
        --ssh-port) SSH_PORT="${2:-}"; shift 2 ;;
        --no-firewall) SKIP_FIREWALL=1; shift ;;
        -h|--help) usage; exit 0 ;;
        *) die "Unknown option: $1 (use --help)" ;;
    esac
done

[ "$(id -u)" -eq 0 ] || die "Run this script with sudo."
[ -n "$DOMAIN" ] || die "--domain is required"
[ -n "$EMAIL" ] || die "--email is required (used for Let's Encrypt)"
[[ "$DOMAIN" =~ ^[A-Za-z0-9.-]+$ ]] || die "Invalid domain: $DOMAIN"
[ -n "$ADMIN_EMAIL" ] || ADMIN_EMAIL="admin@$DOMAIN"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
[ -d "$SOURCE_ROOT/backend" ] || die "backend/ not found next to deploy/. Extract the release tarball first."
[ -d "$SOURCE_ROOT/frontend/dist" ] || die "frontend/dist is missing. Build the release with deploy/package.sh."
command -v apt-get >/dev/null 2>&1 || die "This script supports Ubuntu/Debian only."

echo "==> Installing system packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y \
    python3-venv python3-pip mysql-server nginx certbot python3-certbot-nginx \
    rsync ufw openssl curl ca-certificates

systemctl enable --now mysql
systemctl enable --now nginx

echo "==> Creating service user and directories"
if ! id msb >/dev/null 2>&1; then
    adduser --system --group --home "$APP_DIR" msb
fi
install -d -o msb -g msb "$APP_DIR"
install -d -o www-data -g www-data "$WWW_DIR"
install -d /var/www/certbot /var/backups/msb

echo "==> Copying application files"
rsync -a --delete \
    --exclude '.env' \
    --exclude '.venv' \
    --exclude '__pycache__' \
    --exclude '*.pyc' \
    --exclude 'uploads/*' \
    "$SOURCE_ROOT/backend/" "$APP_DIR/backend/"
install -d -o msb -g msb "$APP_DIR/backend/uploads"

PAYMENT_QR_URL=""
if [ -f "$SOURCE_ROOT/backend/uploads/payment-qr.png" ]; then
    install -m 0644 -o msb -g msb \
        "$SOURCE_ROOT/backend/uploads/payment-qr.png" \
        "$APP_DIR/backend/uploads/payment-qr.png"
    PAYMENT_QR_URL="/uploads/payment-qr.png"
fi

rsync -a --delete "$SOURCE_ROOT/deploy/" "$APP_DIR/deploy/"
rsync -a --delete "$SOURCE_ROOT/frontend/dist/" "$WWW_DIR/"
chown -R msb:msb "$APP_DIR"
chown -R www-data:www-data "$WWW_DIR"

echo "==> Configuring MySQL"
mysql -e "SELECT 1" >/dev/null 2>&1 || die "Cannot access MySQL as root. Configure root socket access and re-run."

NEW_INSTALL=0
if [ ! -f "$APP_DIR/backend/.env" ]; then
    NEW_INSTALL=1
fi

if [ "$NEW_INSTALL" -eq 1 ]; then
    JWT_SECRET="$(openssl rand -hex 48)"
    DB_PASSWORD="$(openssl rand -hex 24)"
    ADMIN_PASSWORD="Msb-$(openssl rand -hex 8)-7"

    mysql <<SQL
CREATE DATABASE IF NOT EXISTS \`$DB_NAME\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '$DB_USER'@'localhost' IDENTIFIED BY '$DB_PASSWORD';
ALTER USER '$DB_USER'@'localhost' IDENTIFIED BY '$DB_PASSWORD';
CREATE USER IF NOT EXISTS '$DB_USER'@'127.0.0.1' IDENTIFIED BY '$DB_PASSWORD';
ALTER USER '$DB_USER'@'127.0.0.1' IDENTIFIED BY '$DB_PASSWORD';
GRANT ALL PRIVILEGES ON \`$DB_NAME\`.* TO '$DB_USER'@'localhost';
GRANT ALL PRIVILEGES ON \`$DB_NAME\`.* TO '$DB_USER'@'127.0.0.1';
FLUSH PRIVILEGES;
SQL

    echo "==> Writing backend/.env"
    cat > "$APP_DIR/backend/.env" <<EOF
APP_NAME=Maa Singha Bahini Committee, Dulhapali
APP_ENV=production
API_PREFIX=/api
FRONTEND_URL=https://$DOMAIN
CORS_ORIGINS=https://$DOMAIN
DATABASE_URL=mysql+pymysql://$DB_USER:$DB_PASSWORD@127.0.0.1:3306/$DB_NAME?charset=utf8mb4
JWT_SECRET=$JWT_SECRET
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=1440
SEED_ADMIN_EMAIL=$ADMIN_EMAIL
SEED_ADMIN_NAME=$ADMIN_NAME
SEED_ADMIN_PASSWORD=$ADMIN_PASSWORD
MONTHLY_CONTRIBUTION=100.00
DUE_DAY=10
REMINDER_DAY=5
UPI_ID=$UPI_ID
UPI_PAYEE_NAME=$UPI_PAYEE_NAME
PAYMENT_QR_URL=$PAYMENT_QR_URL
SCHEDULER_ENABLED=true
AUTO_REMINDERS_ENABLED=true
TIMEZONE=Asia/Kolkata
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASSWORD=
SMTP_FROM=notifications@$DOMAIN
SMTP_USE_TLS=true
WHATSAPP_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_API_VERSION=v22.0
EOF
    chown msb:msb "$APP_DIR/backend/.env"
    chmod 600 "$APP_DIR/backend/.env"
else
    echo "==> Keeping existing backend/.env"
    DB_PASSWORD="$(sed -n 's#^DATABASE_URL=.*://[^:]*:\([^@]*\)@.*#\1#p' \
        "$APP_DIR/backend/.env" | head -1)"
fi

echo "==> Installing Python dependencies"
sudo -u msb bash -c "cd '$APP_DIR/backend' && python3 -m venv .venv && .venv/bin/pip install --upgrade pip && .venv/bin/pip install -r requirements.txt"

echo "==> Creating database schema"
sudo -u msb bash -c "cd '$APP_DIR/backend' && .venv/bin/python -c 'from app.database import Base, engine; Base.metadata.create_all(engine)'"

echo "==> Requesting HTTPS certificate"
cat > /etc/nginx/sites-available/msb <<EOF
server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN;
    location /.well-known/acme-challenge/ { root /var/www/certbot; }
    location / { return 200 "ok"; }
}
EOF
ln -sfn /etc/nginx/sites-available/msb /etc/nginx/sites-enabled/msb
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

if [ ! -f "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" ]; then
    certbot certonly --webroot -w /var/www/certbot -d "$DOMAIN" \
        --email "$EMAIL" --agree-tos --no-eff-email --non-interactive
fi

echo "==> Enabling the final Nginx configuration"
sed -e "s/committee\.example\.org www\.committee\.example\.org/$DOMAIN/g" \
    -e "s/committee\.example\.org/$DOMAIN/g" \
    "$APP_DIR/deploy/nginx.conf.example" > /etc/nginx/sites-available/msb
nginx -t
systemctl reload nginx

echo "==> Installing the API service"
install -m 0644 "$APP_DIR/deploy/msb-api.service" /etc/systemd/system/msb-api.service
systemctl daemon-reload
systemctl enable --now msb-api
sleep 2
if ! systemctl is-active --quiet msb-api; then
    journalctl -u msb-api -n 80 --no-pager || true
    die "The API service did not start."
fi

if [ "$SKIP_FIREWALL" -eq 0 ]; then
    echo "==> Enabling firewall"
    ufw allow "${SSH_PORT}/tcp" >/dev/null
    ufw allow 'Nginx Full' >/dev/null
    ufw --force enable >/dev/null
fi

echo "==> Scheduling nightly backups"
install -m 0755 "$APP_DIR/deploy/backup-mysql.sh" /usr/local/bin/msb-backup
if [ -n "$DB_PASSWORD" ]; then
    cat > /etc/msb-backup.env <<EOF
DB_PASSWORD=$DB_PASSWORD
EOF
    chmod 600 /etc/msb-backup.env
    cat > /etc/cron.d/msb-backup <<'EOF'
30 1 * * * root set -a; . /etc/msb-backup.env; set +a; /usr/local/bin/msb-backup >> /var/log/msb-backup.log 2>&1
EOF
    chmod 644 /etc/cron.d/msb-backup
else
    echo "WARNING: could not read the database password; backups were not scheduled." >&2
fi

CRED_FILE=/root/msb-credentials.txt
if [ "$NEW_INSTALL" -eq 1 ]; then
    umask 077
    cat > "$CRED_FILE" <<EOF
Maa Singha Bahini — launch credentials
Site:            https://$DOMAIN
Admin email:     $ADMIN_EMAIL
Admin password:  $ADMIN_PASSWORD
Database name:   $DB_NAME
Database user:   $DB_USER
Database pass:   $DB_PASSWORD
Generated:       $(date -Is)

Save these in your password manager and delete this file:
  shred -u $CRED_FILE
EOF
    chmod 600 "$CRED_FILE"
fi

echo "==> Running production readiness check"
sudo -u msb bash -c "cd '$APP_DIR/backend' && .venv/bin/python -m scripts.production_check" || true

echo
echo "============================================================"
echo " Site:          https://$DOMAIN"
echo " Admin login:   $ADMIN_EMAIL"
if [ "$NEW_INSTALL" -eq 1 ]; then
    echo " Admin password saved in: $CRED_FILE"
else
    echo " Existing .env kept; passwords were not changed."
fi
echo
echo " Next:"
echo "   1. Save the credentials, then delete $CRED_FILE"
echo "   2. Log in and change the admin password from the Profile page"
echo "   3. Create a treasurer account (Admin -> Members) and set its password:"
echo "      sudo -u msb bash -lc 'cd $APP_DIR/backend && .venv/bin/python -m scripts.set_password treasurer@$DOMAIN'"
echo "   4. Add real members, events, and expenses"
echo "============================================================"
