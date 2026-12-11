# Maa Singha Bahini Committee, Dulhapali

A complete, production-minded committee management website for monthly contributions, payment verification, expenses, events, and financial transparency.

**Stack:** React + Vite + TypeScript + Tailwind CSS · FastAPI · SQLite (development) / MySQL or PostgreSQL (production) · SQLAlchemy · JWT + Argon2id

The public site shows verified financial totals while keeping personal member data private. Members get their own dashboard, UPI payment flow, payment history, dues ledger, bilingual notifications, and reminders. Administrators and the treasurer get role-protected management tools and PDF/Excel reports.

---

## Quick start

### 1. Requirements

- Python 3.11+ (tested with 3.13)
- Node.js 18+ (tested with Node 22)
- A UPI ID for the committee (or use the sample UPI ID while developing)

Local development uses **SQLite**, so you do **not** need MySQL to run the app. Your data lives in `backend/dev.db` — a single file you can open with any SQLite viewer or inspect with `python -m scripts.list_members`.

### 2. Database

**Local development (default):** nothing to install. `backend/.env` uses:

```env
DATABASE_URL=sqlite:///./dev.db
```

The file `backend/dev.db` is created automatically the first time you start the backend.

**MySQL (optional, for local parity with an older install):**

Open **MySQL Workbench** and run [`backend/scripts/init_mysql.sql`](backend/scripts/init_mysql.sql), or run:

```bash
cd "backend"
mysql -u root -p < scripts/init_mysql.sql
```

That creates the `maa_singha_bahini` database and the `msb_user` user. Then set `DATABASE_URL=mysql+pymysql://msb_user:msb_password@127.0.0.1:3306/maa_singha_bahini?charset=utf8mb4`.

**Move existing MySQL data into SQLite:**

```bash
cd backend
SOURCE_DATABASE_URL='mysql+pymysql://msb_user:msb_password@127.0.0.1:3306/maa_singha_bahini?charset=utf8mb4' \
  python -m scripts.migrate_to_sqlite
```

SQLAlchemy creates all tables, indexes, foreign keys, and unique constraints automatically. **On Vercel, use managed Postgres or MySQL** — SQLite files are not persistent there (see [`deploy/VERCEL.md`](deploy/VERCEL.md)).

### 3. Configure and run the backend

```bash
cd backend
cp .env.example .env
```

Open `backend/.env` and set at least:

```env
DATABASE_URL=sqlite:///./dev.db
JWT_SECRET=replace-with-a-long-random-secret
SEED_ADMIN_EMAIL=admin@maasinghabahini.org
SEED_ADMIN_PASSWORD=ChangeMe@2026
UPI_ID=gagan.sa@ybl
UPI_PAYEE_NAME=Gagan Sa
```

Generate a strong JWT secret:

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(48))"
```

Install dependencies and prepare the database:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Creates tables + first administrator. Add --demo for sample members,
# paid contributions, expenses, and events.
python -m app.seed --demo
```

Start the API:

```bash
uvicorn app.main:app --reload --port 8000
```

- API docs: <http://127.0.0.1:8000/docs>
- Health check: <http://127.0.0.1:8000/api/public/health>

### Inspect registered members

With SQLite, you can see who has registered at any time:

```bash
cd backend
python -m scripts.list_members
```

It prints each member's code, name, email, status (`pending`, `active`, `inactive`), join date, and the staff accounts. Pending registrations are the ones waiting for admin approval. The same list is available in the app under **Admin → Members**.

The raw file is `backend/dev.db`. Open it with a SQLite viewer (for example DB Browser for SQLite) if you prefer a GUI. The file is gitignored, so your local data is never committed.

### 4. Configure and run the frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Open <http://localhost:5173>.

For development, Vite proxies `/api` and `/uploads` to `http://127.0.0.1:8000`. To point at a deployed API, set `VITE_API_URL` in `frontend/.env`.

### Demo accounts (only after `python -m app.seed --demo`)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@maasinghabahini.org` | Value of `SEED_ADMIN_PASSWORD` (`ChangeMe@2026` in `.env.example`) |
| Treasurer | `treasurer@maasinghabahini.org` | `Treasurer@2026` |
| Member | `ramesh@example.com` | `Member@2026` |
| Member | `mamata@example.com` | `Member@2026` |

Change every demo password before using real member data.

---

## MySQL Workbench

Create a connection using:

| Setting | Value |
|---|---|
| Hostname | `127.0.0.1` |
| Port | `3306` |
| Username | `msb_user` |
| Password | `msb_password` (or your changed password) |
| Default schema | `maa_singha_bahini` |

Key tables:

| Table | Purpose |
|---|---|
| `users` | Login identities, roles, Argon2id password hashes, active status |
| `members` | Member IDs, contact details, join date, contribution amount |
| `contributions` | One monthly obligation per member, with unique `(member_id, year, month)` |
| `payments` | Submitted UPI/cash/bank payments and treasurer verification state |
| `expenses` | Committee expenses used in public and downloadable reports |
| `events` | Public bilingual community events |
| `notifications` | In-app reminders, confirmations, announcements, delivery flags |
| `audit_logs` | Security-relevant actions with actor, entity, details, IP, and timestamp |

Useful queries in Workbench:

```sql
SELECT member_code, full_name, status FROM members ORDER BY id;
SELECT year, month, COUNT(*) AS members, SUM(amount_due) AS expected
FROM contributions GROUP BY year, month ORDER BY year DESC, month DESC;
SELECT status, COUNT(*), SUM(amount) FROM payments GROUP BY status;
SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 50;
```

Foreign keys protect the relationships, and the unique key on `contributions(member_id, year, month)` prevents a duplicate monthly contribution at the database level. Payment submission also blocks duplicate pending/paid months in the service layer.

---

## Roles and permissions

| Capability | Member | Treasurer | Admin |
|---|:---:|:---:|:---:|
| Public dashboard / events | ✓ | ✓ | ✓ |
| Personal dashboard, payments, notifications | ✓ | ✓ | ✓ |
| Record a member payment (cash / UPI / bank / administrative) |  | ✓ | ✓ |
| Verify / reject member payments |  | ✓ | ✓ |
| Record and edit expenses |  | ✓ | ✓ |
| View/download reports |  | ✓ | ✓ |
| Manage members, roles, contributions |  |  | ✓ |
| Manage events and announcements |  |  | ✓ |
| Delete expenses / audit log |  |  | ✓ |

Member contact details are only exposed to authenticated committee staff. Public totals use only treasurer-verified payments and include no individual member information.

---

## Contribution and payment flow

1. Registration creates a unique Member ID such as `MSB-2026-00015`, a member profile, and the current month’s ₹100 obligation.
2. The member dashboard shows paid months, pending dues, outstanding amount, and payment history.
3. The member scans the committee UPI QR code and submits the UPI transaction ID (or records cash/bank details).
4. The payment enters the treasurer queue as `pending`.
5. Treasurer/admin verification:
   - marks the payment `verified`
   - marks the contribution `paid`
   - creates an in-app confirmation (and email/WhatsApp if configured)
   - writes an audit log entry
   - automatically updates public verified totals
6. Rejection stores the reason, notifies the member, and keeps the contribution pending so it can be resubmitted.

Administrators and treasurers can also record a monthly payment on a member’s behalf from **Admin → Payments**. The payment uses `cash`, `upi`, `bank_transfer`, or the `administrative` method and enters the normal verification queue. Staff can open **My contribution** to pay their own monthly dues.

Databases created before the administrative method was added need a one-off migration:

```bash
cd backend
python -m scripts.migrate_payment_methods
```

UPI settings come from `.env`:

```env
UPI_ID=maasinghabahini@upi
UPI_PAYEE_NAME=Maa Singha Bahini Committee
MONTHLY_CONTRIBUTION=100.00
```

The QR endpoint is `GET /api/public/upi-qr` and encodes a standards-compliant `upi://pay?...` URI.

---

## Automatic reminders

On a VPS, APScheduler runs inside the FastAPI process (Asia/Kolkata by default):

- **1st of each month at 00:05** — creates monthly contribution obligations for active members.
- **Daily at 09:00** — creates reminders for unpaid current-month dues and overdue reminders after the due date.

On Vercel there is no long-lived process. Set `SCHEDULER_ENABLED=false` and let the daily Vercel Cron entry in `vercel.json` call `/api/internal/cron`, which runs the same idempotent jobs. See [`deploy/VERCEL.md`](deploy/VERCEL.md).

Reminder notifications are deduplicated per member/month/type. In-app notifications are always created. Optional channels:

### Email (SMTP)

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-account@gmail.com
SMTP_PASSWORD=app-password
SMTP_FROM=notifications@maasinghabahini.org
SMTP_USE_TLS=true
```

### WhatsApp Cloud API

```env
WHATSAPP_TOKEN=your-meta-cloud-api-token
WHATSAPP_PHONE_NUMBER_ID=123456789012345
WHATSAPP_API_VERSION=v22.0
```

If credentials are absent, the app sends in-app notifications and leaves external flags false. Admins can also trigger a reminder run immediately from the dashboard (`POST /api/admin/reminders/run`). Disable scheduled jobs with `SCHEDULER_ENABLED=false` (for example, when running multiple API workers without a shared scheduler).

---

## Reports

Treasurer/admin can download, for any month or year:

- **PDF** — branded summary, verified contributions table, expense table, totals, page numbers
- **Excel** — Summary, Contributions, and Expenses sheets with formatting and filters

API endpoints:

```text
GET /api/reports/monthly?year=2026&month=12&format=pdf
GET /api/reports/monthly?year=2026&month=12&format=xlsx
GET /api/reports/yearly?year=2026&format=pdf
GET /api/reports/summary?year=2026&month=12
```

Reports are generated from database records only and are protected by role checks.

---

## Language and design

- English and Odia UI switch persisted in the browser.
- Odia-first typography using Noto Sans Oriya, with bilingual notification and event content.
- Responsive public site, member portal, and admin workspace.
- Odia cultural visual language: maroon and saffron palette, lotus-inspired emblem, subtle jhoti-style patterns, and editorial serif headings.

---

## Project structure

```text
.
├── backend/
│   ├── app/
│   │   ├── main.py              FastAPI application + lifespan
│   │   ├── config.py            Environment settings
│   │   ├── database.py          SQLAlchemy engine/session
│   │   ├── models.py            MySQL tables and constraints
│   │   ├── schemas.py           Request/response validation
│   │   ├── security.py          Argon2id + JWT
│   │   ├── deps.py              Auth and role dependencies
│   │   ├── scheduler.py         Monthly dues + reminder jobs (VPS)
│   │   ├── timeutils.py         Date logic in the committee timezone
│   │   ├── bootstrap.py         First-run admin setup
│   │   ├── seed.py              Idempotent demo data
│   │   ├── routers/             Public, auth, member, admin, payments,
│   │   │                        expenses, events, reports, uploads, internal
│   │   └── services/            Ledger, notifications, reminders, reports, storage
│   ├── scripts/init_mysql.sql   Database/user bootstrap (optional MySQL)
│   ├── scripts/init_db.py       Schema + admin against a managed database
│   ├── scripts/migrate_to_sqlite.py  Copy an existing DB into dev.db
│   ├── scripts/list_members.py  Print members and registration status
│   ├── requirements.txt
│   └── .env.example
├── deploy/
│   ├── VERCEL.md                Vercel Services deployment guide
│   └── PRODUCTION.md            Ubuntu VPS deployment guide
├── vercel.json                  Frontend + backend services and cron
├── frontend/
│   ├── src/
│   │   ├── pages/               Public, auth, member, admin screens
│   │   ├── components/          Layouts, UI, charts, emblem
│   │   ├── contexts/            Auth, language, toasts
│   │   ├── lib/                 API client, types, i18n
│   │   └── types.ts
│   └── vite.config.ts
└── README.md
```

---

## Deploy

### Vercel (one project, two services)

`vercel.json` deploys the React frontend and the FastAPI backend together as a
single Vercel project using **Vercel Services**. You need a managed
Postgres/MySQL database and a **public** Vercel Blob store for receipts. The
in-process scheduler is replaced by a daily Vercel Cron job.

See [`deploy/VERCEL.md`](deploy/VERCEL.md) for the full step-by-step guide,
environment variables, first-run setup, cron verification, and limits.

### Ubuntu VPS

A single VPS running Nginx, systemd, MySQL, and Let's Encrypt is covered in
[`deploy/PRODUCTION.md`](deploy/PRODUCTION.md). This path keeps the in-process
scheduler and local-disk uploads.

---

## Production checklist

1. Change `SEED_ADMIN_PASSWORD`, demo member passwords, database password, and `JWT_SECRET`.
2. Set `APP_ENV=production`; use HTTPS and restrictive `CORS_ORIGINS` and `FRONTEND_URL`.
3. Run the API behind a reverse proxy. Use a single scheduler instance, or move jobs to a dedicated worker.
4. Back up MySQL regularly (`mysqldump`) and restrict access to the database port.
5. Store email/WhatsApp credentials in a secrets manager, never in source control.
6. Review the `audit_logs` table periodically.
7. Set a real committee UPI ID and confirm the payee name before accepting live payments.

### Ready-to-deploy files

- [`deploy/VERCEL.md`](deploy/VERCEL.md) — Vercel Services guide (managed DB, Blob, cron)
- [`vercel.json`](vercel.json) — frontend + backend services, rewrites, daily cron
- [`deploy/PRODUCTION.md`](deploy/PRODUCTION.md) — single Ubuntu VPS guide
- `deploy/nginx.conf.example` — HTTPS reverse proxy, SPA fallback, uploads, login rate limit
- `deploy/msb-api.service` — systemd unit (single worker for the scheduler)
- `deploy/backup-mysql.sh` — nightly database + uploads backup
- `backend/.env.production.example` — VPS environment template
- `backend/.env.vercel.example` — Vercel environment checklist
- `backend/scripts/production_check.py` — pre-launch security/data audit
- `backend/scripts/set_password.py` — rotate staff passwords
- `backend/scripts/init_db.py` — create the schema and first admin against a managed database

Before launch, run:

```bash
cd backend
python -m scripts.production_check
```

## Troubleshooting

- **`Access denied` from MySQL**: rerun `init_mysql.sql` as a user with CREATE privileges, then confirm `.env`.
- **`cryptography is required`**: install backend requirements again (`pip install -r requirements.txt`).
- **CORS / network error in the browser**: ensure FastAPI is running on port 8000 and that `CORS_ORIGINS` contains the frontend origin.
- **Reminders not appearing**: run the admin reminder action, check `SCHEDULER_ENABLED`, and confirm notification rows in MySQL Workbench.
- **QR code shows sample UPI**: update `UPI_ID` and `UPI_PAYEE_NAME` in `backend/.env` and restart the API.
