"""Endpoints invoked by Vercel Cron instead of the in-process scheduler."""

import hmac

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..services.contributions import ensure_month_contributions
from ..services.reminders import run_reminders
from ..timeutils import local_today

router = APIRouter(prefix="/internal", tags=["Internal"])


@router.get("/cron")
def run_scheduled_jobs(request: Request, db: Session = Depends(get_db)):
    """Create the current month's dues and send due/overdue reminders.

    Vercel sends ``Authorization: Bearer $CRON_SECRET`` automatically. The
    endpoint is idempotent: it can run daily and safely re-run after a missed
    or duplicated invocation.
    """
    if not settings.cron_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="CRON_SECRET is not configured.",
        )

    provided = request.headers.get("authorization", "")
    expected = f"Bearer {settings.cron_secret}"
    if not hmac.compare_digest(provided, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid cron authorization.",
        )

    today = local_today()
    created = ensure_month_contributions(db, today.year, today.month)
    db.commit()

    result = run_reminders(db)
    return {
        "ok": True,
        "month": f"{today.year}-{today.month:02d}",
        "contributions_created": created,
        **result,
    }
