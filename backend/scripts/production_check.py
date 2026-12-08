"""Production readiness check.

Run from the backend directory before going live:

    python -m scripts.production_check

For a Vercel deployment, run it locally with the same environment values
(especially DATABASE_URL) if you want an offline audit, or rely on the
post-deploy smoke tests in deploy/VERCEL.md.

Exit code 0 means no blockers were found. Warnings should still be reviewed.
"""

from __future__ import annotations

import sys
from pathlib import Path

from sqlalchemy import select, text

from app.config import settings
from app.database import SessionLocal, engine
from app.models import User
from app.security import verify_password

FAIL = 0
WARN = 0


def fail(message: str) -> None:
    global FAIL
    FAIL += 1
    print(f"  FAIL  {message}")


def warn(message: str) -> None:
    global WARN
    WARN += 1
    print(f"  WARN  {message}")


def ok(message: str) -> None:
    print(f"  OK    {message}")


def check_environment() -> None:
    print("\nEnvironment")
    if settings.app_env.lower() == "production":
        ok("APP_ENV is production")
    else:
        fail(f"APP_ENV is '{settings.app_env}', expected 'production'")

    if settings.is_serverless:
        ok("Running in serverless (Vercel) mode")
        if not Path(".env").exists():
            ok("Using Vercel environment variables (no .env file required)")
        else:
            ok("backend/.env also exists")
    elif not Path(".env").exists():
        fail("backend/.env is missing")
    else:
        ok("backend/.env exists")

    if len(settings.jwt_secret) >= 32 and not settings.jwt_secret.startswith("change-this"):
        ok("JWT_SECRET looks strong")
    else:
        fail("JWT_SECRET is the development default or shorter than 32 characters")

    if settings.frontend_url.startswith("https://"):
        ok(f"FRONTEND_URL is HTTPS ({settings.frontend_url})")
    else:
        fail("FRONTEND_URL must be the public HTTPS URL")

    origins = settings.cors_origin_list
    if not origins:
        fail("CORS_ORIGINS is empty")
    elif any("localhost" in origin or "127.0.0.1" in origin for origin in origins):
        fail("CORS_ORIGINS still contains localhost/127.0.0.1")
    elif settings.frontend_url not in origins:
        warn("CORS_ORIGINS does not include FRONTEND_URL")
    else:
        ok("CORS_ORIGINS is set to production origin(s)")

    if "msb_password" in settings.database_url:
        fail("DATABASE_URL still uses the sample msb_password")
    else:
        ok("DATABASE_URL does not use the sample password")

    if settings.seed_admin_password in {"ChangeMe@2026", "changeme", ""}:
        warn("SEED_ADMIN_PASSWORD is still a default; it only matters on first install")
    else:
        ok("SEED_ADMIN_PASSWORD is not the default")

    if settings.is_serverless:
        if settings.scheduler_enabled:
            fail("SCHEDULER_ENABLED must be false on Vercel; use the cron endpoint")
        else:
            ok("In-process scheduler is off (Vercel Cron will run the jobs)")
        if len(settings.cron_secret) < 16:
            fail("CRON_SECRET must be set to a random string of at least 16 characters")
        else:
            ok("CRON_SECRET is set")
        if settings.auto_create_schema or settings.run_startup_bootstrap:
            warn(
                "AUTO_CREATE_SCHEMA / RUN_STARTUP_BOOTSTRAP are still true; "
                "set both to false after the first successful deployment"
            )
        else:
            ok("Startup schema/bootstrap work is disabled")
    else:
        if settings.scheduler_enabled:
            ok("Scheduler is enabled")
        else:
            warn("SCHEDULER_ENABLED is false; monthly dues and reminders will not run")

    print("\nPayment settings")
    ok(f"UPI_ID = {settings.upi_id}")
    ok(f"UPI payee = {settings.upi_payee_name}")
    ok(f"Monthly contribution = {settings.monthly_contribution}")
    if settings.upi_id == "maasinghabahini@upi":
        warn("UPI_ID is still the sample value")

    qr = settings.payment_qr_url
    if qr.startswith("/uploads/"):
        local = Path("uploads") / qr.removeprefix("/uploads/")
        public = Path("../frontend/public") / qr.removeprefix("/uploads/")
        if local.exists() or public.exists():
            ok(f"Custom QR image exists ({local if local.exists() else public})")
        else:
            fail(f"PAYMENT_QR_URL points to a missing file ({qr})")
    elif qr.startswith("/"):
        public = Path("../frontend/public") / qr.lstrip("/")
        if public.exists():
            ok(f"Custom QR image exists in the frontend build ({public})")
        elif settings.is_serverless:
            fail(f"PAYMENT_QR_URL points to a missing frontend file ({public})")
        else:
            ok(f"Custom QR URL is served by the frontend ({qr})")
    elif qr:
        ok(f"PAYMENT_QR_URL is external ({qr})")
    else:
        detected = next(
            (
                path
                for path in (
                    Path("uploads/payment-qr.png"),
                    Path("uploads/payment-qr.jpg"),
                    Path("uploads/payment-qr.jpeg"),
                    Path("uploads/payment-qr.webp"),
                )
                if path.exists()
            ),
            None,
        )
        if detected:
            ok(f"Auto-detected custom QR image ({detected})")
        else:
            ok("No custom QR file; the auto-generated UPI QR will be used")


def check_database() -> None:
    print("\nDatabase")
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        ok("Database connection works")
    except Exception as exc:  # pragma: no cover - operator feedback
        fail(f"Cannot connect to the database: {exc}")
        return

    db = SessionLocal()
    try:
        admins = db.scalars(
            select(User).where(User.role == "admin", User.is_active.is_(True))
        ).all()
        if admins:
            ok(f"{len(admins)} active administrator account(s)")
        else:
            fail("No active administrator account")

        treasurer = db.scalar(select(User).where(User.role == "treasurer"))
        if not treasurer:
            warn("No treasurer account exists; create one before launch")

        default_admins = [
            user for user in admins if verify_password("ChangeMe@2026", user.password_hash)
        ]
        if default_admins:
            fail(
                "An admin account still uses ChangeMe@2026 — change it with "
                "`python -m scripts.set_password <email>`"
            )
        else:
            ok("No admin uses the default seed password")

        if treasurer and verify_password("Treasurer@2026", treasurer.password_hash):
            fail("The treasurer account still uses Treasurer@2026 — change it")

        demo_users = db.scalars(select(User).where(User.email.like("%@example.com"))).all()
        if demo_users:
            warn(f"{len(demo_users)} demo @example.com account(s) still exist")

        members = db.execute(text("SELECT COUNT(*) FROM members")).scalar() or 0
        if members:
            ok(f"{members} member record(s) in the database")
        else:
            warn("No members yet; add members or share the registration page")

        payments = db.execute(text("SELECT COUNT(*) FROM payments")).scalar() or 0
        if payments:
            warn(f"{payments} payment row(s) exist — confirm they are real, not test data")
    finally:
        db.close()


def check_storage() -> None:
    print("\nFiles")
    if settings.blob_enabled:
        if settings.blob_access == "public":
            ok("Vercel Blob is configured with public access")
        else:
            fail("BLOB_ACCESS must be 'public' for the receipt links used by the UI")
        return

    if settings.is_serverless:
        fail(
            "No Blob store is connected. Create a public Blob store in Vercel "
            "Storage, then redeploy so BLOB_STORE_ID is injected."
        )
        return

    upload_dir = Path("uploads")
    try:
        upload_dir.mkdir(exist_ok=True)
        probe = upload_dir / ".write-test"
        probe.write_text("ok", encoding="utf-8")
        probe.unlink()
        ok("uploads/ is writable (local disk storage)")
    except OSError as exc:
        fail(f"uploads/ is not writable: {exc}")

    if not Path("frontend").exists() and not Path("../frontend").exists():
        warn("Frontend folder not found next to the backend (expected during deployment)")


def main() -> int:
    print("Maa Singha Bahini — production readiness check")
    check_environment()
    check_database()
    check_storage()

    print(f"\nResult: {FAIL} blocker(s), {WARN} warning(s)")
    if FAIL:
        print("Fix the blockers above before going live.")
        return 1
    print("No blockers found. Review the warnings, then launch.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
