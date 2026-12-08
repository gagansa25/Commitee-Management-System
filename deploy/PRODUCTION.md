# Going live — production guide

This guide assumes a single Ubuntu 24.04 VPS running MySQL, FastAPI, and Nginx.
It is the simplest reliable setup for this app because the reminder scheduler runs
inside the API process and MySQL stays private on the same machine.

**Recommended size:** 2 vCPU / 2 GB RAM / 40 GB SSD. A domain is required for HTTPS.

```
Browser ──HTTPS──> Nginx ──/api,/uploads──> FastAPI (127.0.0.1:8000)
                     │                          │
                     └── static React build     └── MySQL (127.0.0.1:3306)
```

> If you prefer a managed platform (Render/Railway + Vercel), the app still works,
> but the scheduler needs a paid always-on instance and `SCHEDULER_ENABLED` must
> be true on exactly one process.

---

## Fast path (automated)

If DNS for your domain already points at a fresh Ubuntu 24.04 VPS:

**On your computer**

```bash
./deploy/package.sh
```

**Upload the release**

```bash
scp release/msb-release-*.tar.gz root@YOUR_SERVER_IP:/root/
```

**On the server**

```bash
mkdir -p /root/msb-release
tar -xzf /root/msb-release-*.tar.gz -C /root/msb-release
cd /root/msb-release
sudo bash deploy/install-server.sh --domain your-domain.org --email you@example.org
```

The installer will:

- install Python, MySQL, Nginx, certbot, and UFW
- create the database and a random strong password
- write `backend/.env` with fresh secrets
- install dependencies and create the schema
- deploy the frontend, obtain HTTPS, and start the systemd service
- enable the firewall and nightly backups
- save generated admin credentials to `/root/msb-credentials.txt`

When it finishes, open `https://your-domain.org`, sign in with the admin email
and the password from that file, then delete the file.

The manual walkthrough below is the same process step by step — use it if you
want to understand or customize each part.

---

## 0. Before you start

- [ ] Domain pointed at the server (A record for `@` and `www`).
- [ ] Committee's real **UPI ID / payee name** (not a personal test account).
- [ ] Strong passwords ready for MySQL, admin, and treasurer.
- [ ] A copy of `backend/uploads/payment-qr.png` if you use a custom QR.
- [ ] Git repository (recommended) or a full backup of the project folder.

---

## 1. Server packages

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y python3-venv python3-pip mysql-server nginx certbot python3-certbot-nginx git rsync
sudo adduser --system --group --home /opt/msb msb
sudo mkdir -p /opt/msb /var/www/msb /var/www/certbot
sudo chown -R msb:msb /opt/msb
```

Optional: set the server timezone to IST (the app itself uses `Asia/Kolkata`):

```bash
sudo timedatectl set-timezone Asia/Kolkata
```

---

## 2. MySQL

```bash
sudo mysql
```

```sql
CREATE DATABASE maa_singha_bahini CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'msb_user'@'localhost' IDENTIFIED BY 'REPLACE_WITH_STRONG_PASSWORD';
CREATE USER 'msb_user'@'127.0.0.1' IDENTIFIED BY 'REPLACE_WITH_STRONG_PASSWORD';
GRANT ALL PRIVILEGES ON maa_singha_bahini.* TO 'msb_user'@'localhost';
GRANT ALL PRIVILEGES ON maa_singha_bahini.* TO 'msb_user'@'127.0.0.1';
FLUSH PRIVILEGES;
EXIT;
```

Confirm MySQL listens only on loopback:

```bash
sudo ss -lntp | grep 3306     # expect 127.0.0.1:3306
```

---

## 3. Backend

Upload or clone the project into `/opt/msb`:

```bash
sudo rsync -a --exclude node_modules --exclude .venv ./backend/ /opt/msb/backend/
sudo chown -R msb:msb /opt/msb
```

Create the environment file:

```bash
sudo -u msb cp /opt/msb/backend/.env.production.example /opt/msb/backend/.env
sudo -u msb nano /opt/msb/backend/.env
```

Fill in every placeholder. Minimum for launch:

- `APP_ENV=production`
- `FRONTEND_URL=https://your-domain`
- `CORS_ORIGINS=https://your-domain`
- `DATABASE_URL` with the new strong MySQL password
- `JWT_SECRET` — generate with `python3 -c "import secrets; print(secrets.token_urlsafe(48))"`
- `SEED_ADMIN_*` for the first admin
- `UPI_ID`, `UPI_PAYEE_NAME`, optional `PAYMENT_QR_URL=/uploads/payment-qr.png`

Install dependencies and create the schema:

```bash
sudo -u msb bash -lc '
  cd /opt/msb/backend
  python3 -m venv .venv
  .venv/bin/pip install --upgrade pip
  .venv/bin/pip install -r requirements.txt
  .venv/bin/python -c "from app.database import Base, engine; Base.metadata.create_all(engine)"
'
```

Copy the custom QR (if used) so it is served from `/uploads`:

```bash
sudo -u msb cp payment-qr.png /opt/msb/backend/uploads/payment-qr.png
```

Start the service once, then set real passwords for every staff account:

```bash
sudo -u msb bash -lc 'cd /opt/msb/backend && .venv/bin/python -m scripts.set_password admin@your-domain'
sudo -u msb bash -lc 'cd /opt/msb/backend && .venv/bin/python -m scripts.set_password treasurer@your-domain'
```

Run the readiness check (see §9 for the expected result):

```bash
sudo -u msb bash -lc 'cd /opt/msb/backend && .venv/bin/python -m scripts.production_check'
```

### systemd service

```bash
sudo cp /opt/msb/deploy/msb-api.service /etc/systemd/system/msb-api.service
sudo systemctl daemon-reload
sudo systemctl enable --now msb-api
sudo systemctl status msb-api
```

> **Important:** keep `--workers 1`. The reminder scheduler runs inside the API
> process; running multiple workers would create duplicate reminder jobs.

Logs:

```bash
sudo journalctl -u msb-api -f
```

---

## 4. Frontend build

Build on your development machine (no Node needed on the server):

```bash
cd frontend
npm ci
# Leave VITE_API_URL empty so the app calls the same domain through Nginx.
printf 'VITE_API_URL=\n' > .env.production
npm run build
rsync -a --delete dist/ user@server:/tmp/msb-dist/
```

On the server:

```bash
sudo rsync -a --delete /tmp/msb-dist/ /var/www/msb/
sudo chown -R www-data:www-data /var/www/msb
```

If you prefer building on the server, install Node 20+ and run the same commands.

---

## 5. Nginx + HTTPS

1. Put a temporary HTTP-only config in place so certbot can issue a certificate:

```bash
sudo tee /etc/nginx/sites-available/msb >/dev/null <<'EOF'
server {
    listen 80;
    server_name committee.example.org www.committee.example.org;
    location /.well-known/acme-challenge/ { root /var/www/certbot; }
    location / { return 200 "ok"; }
}
EOF
sudo ln -sf /etc/nginx/sites-available/msb /etc/nginx/sites-enabled/msb
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

2. Issue the certificate:

```bash
sudo certbot certonly --webroot -w /var/www/certbot \
  -d committee.example.org -d www.committee.example.org \
  --email you@example.org --agree-tos --no-eff-email
```

3. Replace the temporary config with the hardened one and set your domain:

```bash
sudo cp deploy/nginx.conf.example /etc/nginx/sites-available/msb
sudo sed -i 's/committee.example.org/your-real-domain/g' /etc/nginx/sites-available/msb
sudo nginx -t && sudo systemctl reload nginx
```

Certbot installs a renewal timer automatically. Verify with
`sudo systemctl list-timers | grep certbot` and `sudo certbot renew --dry-run`.

---

## 6. Firewall

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
sudo ufw status
```

Only ports 22, 80, and 443 should be public. MySQL (3306) and FastAPI (8000)
stay on loopback.

---

## 7. Backups

```bash
sudo install -m 0755 deploy/backup-mysql.sh /usr/local/bin/msb-backup
sudo install -d -m 0700 /var/backups/msb
sudo install -m 0600 /dev/null /etc/msb-backup.env
```

Put the database password in `/etc/msb-backup.env`:

```env
DB_PASSWORD=REPLACE_WITH_STRONG_PASSWORD
```

Add a daily cron job (root):

```bash
sudo crontab -e
```

```cron
30 1 * * * set -a; . /etc/msb-backup.env; set +a; /usr/local/bin/msb-backup >> /var/log/msb-backup.log 2>&1
```

Copy backups off the server (rclone, S3, or another machine). A backup that only
lives on the same disk is not a backup.

Test a restore once on a staging database before launch.

---

## 8. Data checklist for launch

- [ ] Admin and treasurer passwords changed from every default.
- [ ] Test/demo members and payments removed or clearly marked.
- [ ] Real member list added, or registration shared and pending members approved.
- [ ] Public events and expenses entered (the public site looks empty without them).
- [ ] UPI ID, payee name, and QR confirmed with the committee.
- [ ] SMS/email/WhatsApp notifications configured, or the committee accepts
      in-app-only reminders.
- [ ] `MONTHLY_CONTRIBUTION` and `DUE_DAY` confirmed.
- [ ] Privacy/contact wording on the public site reviewed.

---

## 9. Go-live verification

```bash
curl -fsS https://your-domain/api/public/health
curl -fsS https://your-domain/api/public/payment-info
```

Then in a browser:

1. Public home page loads over HTTPS with no mixed-content warnings.
2. Register a test member → appears as pending for the admin.
3. Admin approves the member → member can log in.
4. Member submits a manual payment with a receipt → appears in the pending queue.
5. Treasurer verifies → contribution becomes paid and public totals update.
6. Member changes password from the profile page.
7. Admin downloads a monthly PDF and Excel report.
8. Uploaded receipt opens from the admin review modal.
9. Browser console has no CORS or 401 loops.

Run the readiness check one final time:

```bash
sudo -u msb bash -lc 'cd /opt/msb/backend && .venv/bin/python -m scripts.production_check'
```

It must report **0 blockers**. Warnings are items to decide on.

Also confirm:

- [ ] `https://your-domain/docs` returns 404 in production (API docs disabled).
- [ ] Security headers are present:
      `curl -sI https://your-domain | grep -Ei 'strict-transport|x-frame|x-content'`.
- [ ] `sudo reboot` then everything comes back automatically
      (`systemctl status msb-api`, `systemctl status nginx`, `mysqladmin ping`).

---

## 10. Updating the site later

```bash
# 1. Back up first
sudo bash -c 'set -a; . /etc/msb-backup.env; set +a; /usr/local/bin/msb-backup'

# 2. Update code (git pull or rsync)
sudo rsync -a --exclude .venv --exclude .env ./backend/ /opt/msb/backend/
sudo chown -R msb:msb /opt/msb/backend

# 3. Install new Python dependencies
sudo -u msb /opt/msb/backend/.venv/bin/pip install -r /opt/msb/backend/requirements.txt

# 4. Run any schema migration script shipped with the release, then:
sudo systemctl restart msb-api

# 5. Ship the new frontend build
sudo rsync -a --delete /tmp/msb-dist/ /var/www/msb/

# 6. Verify
curl -fsS https://your-domain/api/public/health
sudo journalctl -u msb-api -n 50 --no-pager
```

`Base.metadata.create_all()` creates missing tables but **does not alter existing
ones**. If a release changes columns or constraints, run its migration script
(for example `backend/scripts/migrate_razorpay.py`) before restarting.

---

## Troubleshooting

| Symptom | Check |
|---|---|
| 502 from Nginx | `sudo systemctl status msb-api`, then `journalctl -u msb-api` |
| `Access denied` from MySQL | `DATABASE_URL` password and the `'msb_user'@'127.0.0.1'` grant |
| CORS error in browser | `CORS_ORIGINS` must exactly match the HTTPS origin |
| Login says invalid | Passwords were reset with `scripts.set_password`; check caps lock |
| Reminders not created | `SCHEDULER_ENABLED=true` and only one API worker |
| Uploads 404 | `uploads/` must exist under `/opt/msb/backend` and be writable by `msb` |
| Certificate renewal fails | Port 80 reachable and `/var/www/certbot` exists |
