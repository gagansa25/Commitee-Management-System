from calendar import monthrange
from datetime import date, datetime
from decimal import Decimal
from io import BytesIO
from pathlib import Path
from urllib.parse import urlencode

import qrcode
from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..models import Contribution, Event, Expense, Member, Payment, utcnow
from ..schemas import (
    ExpenseBreakdown,
    MonthlyTotal,
    PublicDashboard,
    PublicEvent,
    UpiInfo,
)
from ..timeutils import local_today

router = APIRouter(prefix="/public", tags=["Public transparency"])


def _month_sequence(count: int = 6) -> list[tuple[int, int]]:
    today = local_today()
    months: list[tuple[int, int]] = []
    for offset in range(count - 1, -1, -1):
        month = today.month - offset
        year = today.year
        while month <= 0:
            month += 12
            year -= 1
        months.append((year, month))
    return months


@router.get("/dashboard", response_model=PublicDashboard)
def public_dashboard(db: Session = Depends(get_db)):
    total_income = db.scalar(
        select(func.coalesce(func.sum(Payment.amount), 0)).where(
            Payment.status == "verified"
        )
    ) or Decimal("0.00")
    total_expenses = db.scalar(select(func.coalesce(func.sum(Expense.amount), 0))) or Decimal(
        "0.00"
    )
    total_members = db.scalar(select(func.count(Member.id))) or 0
    active_members = (
        db.scalar(select(func.count(Member.id)).where(Member.status == "active")) or 0
    )
    verified_payment_count = (
        db.scalar(select(func.count(Payment.id)).where(Payment.status == "verified")) or 0
    )

    today = local_today()
    month_end = date(today.year, today.month, monthrange(today.year, today.month)[1])
    expected_current = db.scalar(
        select(func.coalesce(func.sum(Member.monthly_contribution), 0)).where(
            Member.status == "active", Member.join_date <= month_end
        )
    ) or Decimal("0.00")
    current_paid = db.scalar(
        select(func.coalesce(func.sum(Contribution.amount_due), 0)).where(
            Contribution.year == today.year,
            Contribution.month == today.month,
            Contribution.status == "paid",
        )
    ) or Decimal("0.00")
    collection_rate = (
        float((Decimal(current_paid) / expected_current) * 100) if expected_current else 0.0
    )

    trend: list[MonthlyTotal] = []
    for year, month in _month_sequence(6):
        start = datetime(year, month, 1)
        next_month = month + 1
        next_year = year
        if next_month > 12:
            next_month = 1
            next_year += 1
        end = datetime(next_year, next_month, 1)
        income = db.scalar(
            select(func.coalesce(func.sum(Payment.amount), 0)).where(
                Payment.status == "verified",
                Payment.verified_at >= start,
                Payment.verified_at < end,
            )
        ) or Decimal("0.00")
        expense = db.scalar(
            select(func.coalesce(func.sum(Expense.amount), 0)).where(
                Expense.expense_date >= start.date(), Expense.expense_date < end.date()
            )
        ) or Decimal("0.00")
        trend.append(
            MonthlyTotal(
                label=start.strftime("%b %Y"),
                year=year,
                month=month,
                income=Decimal(income),
                expenses=Decimal(expense),
            )
        )

    breakdown = db.execute(
        select(Expense.category, func.sum(Expense.amount).label("total"))
        .group_by(Expense.category)
        .order_by(func.sum(Expense.amount).desc())
    ).all()
    expense_breakdown = [
        ExpenseBreakdown(category=row.category, amount=Decimal(row.total)) for row in breakdown
    ]

    events = db.scalars(
        select(Event)
        .where(Event.is_published.is_(True))
        .order_by(Event.event_date.desc())
        .limit(3)
    ).all()
    recent_events = [
        PublicEvent(
            id=event.id,
            title=event.title,
            title_or=event.title_or,
            description=event.description,
            description_or=event.description_or,
            event_date=event.event_date,
            location=event.location,
            image_url=event.image_url,
        )
        for event in events
    ]

    return PublicDashboard(
        total_fund=Decimal(total_income),
        total_income=Decimal(total_income),
        total_expenses=Decimal(total_expenses),
        available_balance=Decimal(total_income) - Decimal(total_expenses),
        total_members=total_members,
        active_members=active_members,
        verified_payments=verified_payment_count,
        collection_rate=round(min(collection_rate, 100.0), 1),
        monthly_contribution=settings.monthly_contribution,
        monthly_trend=trend,
        expense_breakdown=expense_breakdown,
        recent_events=recent_events,
        last_updated=utcnow(),
    )


@router.get("/events", response_model=list[PublicEvent])
def public_events(
    limit: int = Query(default=20, ge=1, le=100), db: Session = Depends(get_db)
):
    events = db.scalars(
        select(Event)
        .where(Event.is_published.is_(True))
        .order_by(Event.event_date.desc())
        .limit(limit)
    ).all()
    return [
        PublicEvent(
            id=event.id,
            title=event.title,
            title_or=event.title_or,
            description=event.description,
            description_or=event.description_or,
            event_date=event.event_date,
            location=event.location,
            image_url=event.image_url,
        )
        for event in events
    ]


def _custom_qr_url() -> str | None:
    """Use the committee's own uploaded QR image when one is available."""
    if settings.payment_qr_url.strip():
        return settings.payment_qr_url.strip()
    if settings.is_serverless:
        # The built frontend serves /payment-qr.png; the backend filesystem is
        # read-only on Vercel, so do not probe uploads/ there.
        return None
    for extension in (".png", ".jpg", ".jpeg", ".webp"):
        candidate = Path("uploads") / f"payment-qr{extension}"
        if candidate.is_file():
            return f"/uploads/{candidate.name}"
    return None


@router.get("/payment-info", response_model=UpiInfo)
def payment_info():
    return UpiInfo(
        upi_id=settings.upi_id,
        payee_name=settings.upi_payee_name,
        monthly_contribution=settings.monthly_contribution,
        qr_url=_custom_qr_url() or "/api/public/upi-qr",
        razorpay_enabled=settings.razorpay_enabled,
    )


@router.get("/upi-qr", response_class=StreamingResponse)
def upi_qr(amount: Decimal | None = Query(default=None, gt=0)):
    payment_amount = amount or settings.monthly_contribution
    query = urlencode(
        {
            "pa": settings.upi_id,
            "pn": settings.upi_payee_name,
            "am": f"{payment_amount:.2f}",
            "cu": "INR",
            "tn": "Monthly contribution - Maa Singha Bahini Committee",
        }
    )
    qr = qrcode.QRCode(
        version=1,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=12,
        border=3,
    )
    qr.add_data(f"upi://pay?{query}")
    qr.make(fit=True)
    image = qr.make_image(fill_color="#5c1717", back_color="#fffdf8")
    buffer = BytesIO()
    image.save(buffer, format="PNG")
    buffer.seek(0)
    return StreamingResponse(
        buffer,
        media_type="image/png",
        headers={"Cache-Control": "public, max-age=300"},
    )


@router.get("/health")
def health():
    return {"status": "ok", "service": settings.app_name}
