# Deploying on Vercel (Services)

This project deploys as **one Vercel project with two services**:

```
Browser ──> Vercel CDN ──/api/*──────> FastAPI service (serverless function)
                     └──everything else──> Vite React service (static)
                                  │
                                  ├── Managed Postgres / MySQL
                                  └── Vercel Blob (payment receipts)
```

`vercel.json` at the repository root defines both services and the public
rewrites. Nothing needs to be split into separate Vercel projects.

> **Services are currently in Beta on Vercel.** If the `services` key is
> rejected for your account, use the VPS guide in `deploy/PRODUCTION.md` or
> ask Vercel support to enable Services for the project.

---

## What you need

- A Vercel account (Hobby is fine for testing; see the commercial-use note).
- A managed database. The easiest is **Neon Postgres** (free tier, works well
  with serverless). The app also supports managed MySQL.
- A **public** Vercel Blob store for payment receipts.
- Optional: a custom domain.

> **Why a managed database?** Vercel Functions are stateless and the filesystem
> is read-only. MySQL/Postgres must run outside the function. The in-process
> APScheduler also cannot run there, so `vercel.json` uses a daily Vercel Cron
> instead.
>
> **Do not use SQLite on Vercel.** `DATABASE_URL=sqlite:///./dev.db` works
> locally, but a function cannot persist or share that file, so logins and
> registrations will fail or vanish. Use managed Postgres/MySQL for the live
> site.

---

## 1. Create the database

### Option A — Neon Postgres (recommended)

1. Create a project at <https://neon.tech> (or use Vercel Storage → Postgres).
2. Copy the **pooled** connection string. It looks like:
   ```
   postgresql://USER:PASSWORD@ep-xxxx-pooler.REGION.aws.neon.tech/neondb?sslmode=require
   ```
3. Change the scheme for SQLAlchemy:
   ```
   postgresql+psycopg://USER:PASSWORD@ep-xxxx-pooler.REGION.aws.neon.tech/neondb?sslmode=require
   ```

### Option B — Managed MySQL

Use any managed MySQL (Railway, Aiven, etc.) and keep the URL as:
```
mysql+pymysql://USER:PASSWORD@HOST:3306/DATABASE?charset=utf8mb4
```

Keep the database in a region close to the Vercel function region
(`iad1` by default, or change the function region in project settings).

---

## 2. Create the Blob store

1. In the Vercel dashboard, open the project → **Storage** → **Create** → **Blob**.
2. Choose **Public** access. (The UI opens receipt links directly in a browser
   tab, so private blobs would require signed URLs.)
3. Connect the store to the project for **Production** and **Preview**.
4. Vercel injects `BLOB_STORE_ID` and `VERCEL_OIDC_TOKEN` automatically.
   You only need `BLOB_READ_WRITE_TOKEN` for running the backend outside Vercel.

The upload endpoint accepts JPG, PNG, WEBP, HEIC, and PDF up to **4 MB**.
Vercel Functions reject request bodies over 4.5 MB; the app enforces 4 MB with
a clear error.

---

## 3. Import the repository

1. Push this repository to GitHub/GitLab/Bitbucket.
2. In Vercel, **Add New → Project** and import the repository.
3. Leave **Root Directory** empty: `vercel.json` points each service at
   `frontend/` and `backend/`.
4. Vercel reads `vercel.json` and builds both services.
5. Do not set a framework preset at the project level; each service sets its
   own (`vite` and `fastapi`).

The first deployment will fail until the environment variables are set — that
is expected. Add them, then redeploy.

---

## 4. Environment variables

Set these in **Project → Settings → Environment Variables** for **Production**
(and Preview if you use it). Use `backend/.env.vercel.example` as the checklist.

Minimum:

| Variable | Value |
|---|---|
| `APP_ENV` | `production` |
| `FRONTEND_URL` | `https://your-project.vercel.app` (or custom domain) |
| `CORS_ORIGINS` | `https://your-project.vercel.app,https://your-domain.org` |
| `DATABASE_URL` | Pooled Postgres/MySQL URL from step 1 |
| `JWT_SECRET` | `python3 -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `SEED_ADMIN_EMAIL` | Your admin email |
| `SEED_ADMIN_PASSWORD` | A strong password |
| `SEED_ADMIN_NAME` | `Committee Administrator` |
| `UPI_ID` | `gagan.sa@ybl` |
| `UPI_PAYEE_NAME` | `Gagan Sa` |
| `PAYMENT_QR_URL` | `/payment-qr.png` |
| `SCHEDULER_ENABLED` | `false` |
| `AUTO_REMINDERS_ENABLED` | `true` |
| `TIMEZONE` | `Asia/Kolkata` |
| `CRON_SECRET` | Random string, 16+ chars |
| `BLOB_ACCESS` | `public` |
| `AUTO_CREATE_SCHEMA` | `true` for the first deploy |
| `RUN_STARTUP_BOOTSTRAP` | `true` for the first deploy |

`MONTHLY_CONTRIBUTION`, `DUE_DAY`, `REMINDER_DAY`, SMTP, and WhatsApp settings
are optional; see the template.

The custom UPI QR is already copied to `frontend/public/payment-qr.png` and is
served at `/payment-qr.png`. Replace that file if the committee changes its QR.

---

## 5. Deploy

Click **Deploy** (or push a commit). Then open:

```
https://your-project.vercel.app/api/public/health
```

Expect `{"status":"ok", ...}`. Also open the site itself.

### First-run schema and admin

The first request creates the tables, the initial administrator, and the
current month's contributions (because `AUTO_CREATE_SCHEMA` and
`RUN_STARTUP_BOOTSTRAP` are `true`). Sign in with `SEED_ADMIN_EMAIL` and
`SEED_ADMIN_PASSWORD`.

After that succeeds:

1. Set `AUTO_CREATE_SCHEMA=false` and `RUN_STARTUP_BOOTSTRAP=false`.
2. Redeploy. This removes schema checks from every cold start and leaves
   monthly generation to the cron job.
3. Change the admin password from **Profile**, then create the treasurer
   account in **Admin → Members**.
4. Rotate the treasurer password with the profile page or:
   ```bash
   # locally, pointed at the production database
   cd backend
   DATABASE_URL='postgresql+psycopg://...' python -m scripts.set_password treasurer@your-domain.org
   ```

If the first request times out on a very slow database, run the setup locally
instead and set both flags to `false` before deploying:

```bash
cd backend
DATABASE_URL='postgresql+psycopg://...' \
SEED_ADMIN_EMAIL='admin@example.org' \
SEED_ADMIN_PASSWORD='...' \
python -m scripts.init_db
```

---

## 6. Cron

`vercel.json` defines one daily cron:

```json
{ "path": "/api/internal/cron", "schedule": "0 3 * * *" }
```

`03:00 UTC` is `08:30 IST`. The endpoint:

- creates the current month's contribution rows (idempotent),
- sends due/overdue in-app reminders (and email/WhatsApp if configured).

Vercel sends `Authorization: Bearer $CRON_SECRET` automatically. The endpoint
returns 401 without it. Cron delivery is best-effort, so the job is safe to
re-run and safe to miss a day.

You can trigger it manually:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" \
  https://your-domain.org/api/internal/cron
```

View runs in **Observability → Schedules → Cron Jobs**.

---

## 7. Verify the money flow

1. Public home page loads over HTTPS.
2. Register a test member → the admin sees a pending request.
3. Admin approves → member can log in.
4. Member opens **Pay**, scans the UPI QR, uploads a receipt under 4 MB.
5. Receipt opens from the treasurer's review modal.
6. Treasurer verifies → contribution becomes paid and public totals update.
7. Reject a second test payment and confirm the member sees the reason.
8. Admin downloads a monthly PDF and Excel report.
9. Change a password from **Profile**.
10. `https://your-domain.org/docs` returns 404 (API docs are disabled in
    production).

---

## 8. Custom domain (optional)

Project → **Settings → Domains** → add `your-domain.org` and
`www.your-domain.org`, then create the DNS records Vercel shows. Update:

- `FRONTEND_URL=https://your-domain.org`
- `CORS_ORIGINS=https://your-domain.org,https://www.your-domain.org`

Redeploy. HTTPS is automatic.

---

## 9. Notes and limits

- **Commercial use:** Vercel's Hobby plan is for non-commercial projects. A
  committee collecting real contributions may need the Pro plan. Check
  Vercel's current terms before launch.
- **Receipt size:** 4 MB max on Vercel (function request limit 4.5 MB). On a
  VPS the app allows 10 MB.
- **Function region:** default `iad1`. Change it in project settings to sit
  near the database; keeping both in the same region avoids slow requests.
- **Cold starts:** Python functions take a moment on the first request after
  idle. Routine traffic keeps them warm.
- **Scheduler:** do not set `SCHEDULER_ENABLED=true` on Vercel; multiple
  function instances would duplicate reminders. The cron endpoint is the
  replacement.
- **Uploads:** files live in Vercel Blob, not on the function disk. Do not rely
  on the `uploads/` folder in the deployment.
- **Backups:** managed Postgres/MySQL providers offer automated backups. Enable
  them. Blob storage is durable, but export any receipts you must retain if you
  ever leave Vercel.
- **Razorpay:** the Checkout code is dormant. Leave the keys empty; the routes
  return 503. Manual UPI + treasurer verification is the live flow.

---

## Troubleshooting

| Symptom | Check |
|---|---|
| Build fails with “No entrypoint found” | `backend/app/main.py` must export `app`; `vercel.json` sets `entrypoint: app.main:app` |
| 500 on `/api/*`, logs say connection refused | `DATABASE_URL` is wrong, or the database only allows Vercel IPs; use the pooled URL |
| 502/504 on reports | Raise `maxDuration` in `vercel.json` (Hobby allows up to 300s) |
| Receipt upload says storage not configured | Create a **public** Blob store and connect it; redeploy |
| Receipt upload returns 413 | File is over 4 MB |
| Login works but API calls fail | `CORS_ORIGINS` / `FRONTEND_URL` must match the exact HTTPS origin |
| Cron returns 401 | `CRON_SECRET` is missing or the deployment predates the current value; redeploy |
| Monthly dues are missing | Trigger `/api/internal/cron`, or run `python -m scripts.init_db` against the DB |
| Deep links 404 | The frontend service rewrite to `/index.html` is missing or was edited |
| Table missing after deploy | Set `AUTO_CREATE_SCHEMA=true` once, redeploy, then set it back to `false` |
