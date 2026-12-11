from calendar import monthrange
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import Contribution, Member, Payment, User
from ..timeutils import local_today


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def due_date_for(year: int, month: int) -> date:
    day = min(settings.due_day, monthrange(year, month)[1])
    return date(year, month, day)


def ensure_month_contributions(db: Session, year: int, month: int) -> int:
    """Create the month's obligation for every active member who has joined.

    The database unique constraint on (member_id, year, month) is the final
    guard against duplicate monthly contributions.
    """
    created = 0
    last_day = monthrange(year, month)[1]
    month_end = date(year, month, last_day)
    members = db.scalars(
        select(Member).where(Member.status == "active", Member.join_date <= month_end)
    ).all()

    existing = set(
        db.execute(
            select(Contribution.member_id).where(
                Contribution.year == year, Contribution.month == month
            )
        ).scalars()
    )

    for member in members:
        if member.id in existing:
            continue
        db.add(
            Contribution(
                member_id=member.id,
                year=year,
                month=month,
                amount_due=member.monthly_contribution or settings.monthly_contribution,
                due_date=due_date_for(year, month),
                status="pending",
            )
        )
        created += 1
    return created


def ensure_member_profile(db: Session, user: User) -> Member:
    """Return the user's member profile, creating one for staff on first use.

    Administrators and treasurers are also committee members. Their bootstrap
    accounts may not have a member profile yet, so the personal contribution
    dashboard creates one lazily when they first open it.
    """
    member = db.scalar(select(Member).where(Member.user_id == user.id))
    if member:
        return member

    today = local_today()
    member = Member(
        user_id=user.id,
        member_code=f"MSB-{today.year}-{user.id:05d}",
        full_name=user.full_name,
        # Staff accounts have no phone stored on the user record. A neutral
        # placeholder keeps the existing profile validators happy until the
        # member updates their contact details.
        phone="0000000000",
        join_date=today,
        status="active",
        monthly_contribution=settings.monthly_contribution,
    )
    db.add(member)
    db.flush()
    return member


def get_or_create_contribution(
    db: Session, member: Member, year: int, month: int
) -> Contribution:
    contribution = db.scalar(
        select(Contribution).where(
            Contribution.member_id == member.id,
            Contribution.year == year,
            Contribution.month == month,
        )
    )
    if contribution:
        return contribution

    contribution = Contribution(
        member_id=member.id,
        year=year,
        month=month,
        amount_due=member.monthly_contribution or settings.monthly_contribution,
        due_date=due_date_for(year, month),
        status="pending",
    )
    db.add(contribution)
    db.flush()
    return contribution


def contribution_to_dict(contribution: Contribution) -> dict:
    return {
        "id": contribution.id,
        "member_id": contribution.member_id,
        "year": contribution.year,
        "month": contribution.month,
        "amount_due": contribution.amount_due,
        "due_date": contribution.due_date,
        "status": contribution.status,
        "paid_at": contribution.paid_at,
        "is_overdue": (
            contribution.status == "pending" and contribution.due_date < local_today()
        ),
    }


def payment_to_dict(payment: Payment) -> dict:
    return {
        "id": payment.id,
        "member_id": payment.member_id,
        "contribution_id": payment.contribution_id,
        "amount": payment.amount,
        "method": payment.method,
        "provider": payment.provider,
        "transaction_id": payment.transaction_id,
        "razorpay_order_id": payment.razorpay_order_id,
        "razorpay_payment_id": payment.razorpay_payment_id,
        "method_detail": payment.method_detail,
        "screenshot_url": payment.screenshot_url,
        "status": payment.status,
        "notes": payment.notes,
        "rejection_reason": payment.rejection_reason,
        "submitted_at": payment.submitted_at,
        "verified_at": payment.verified_at,
        "member_name": payment.member.full_name if payment.member else None,
        "member_code": payment.member.member_code if payment.member else None,
        "year": payment.contribution.year if payment.contribution else None,
        "month": payment.contribution.month if payment.contribution else None,
        "verifier_name": payment.verifier.full_name if payment.verifier else None,
    }


def member_summary(db: Session, member: Member) -> dict:
    today = local_today()
    contributions = db.scalars(
        select(Contribution)
        .where(Contribution.member_id == member.id)
        .order_by(Contribution.year.desc(), Contribution.month.desc())
    ).all()
    verified_payments = db.scalars(
        select(Payment).where(
            Payment.member_id == member.id, Payment.status == "verified"
        )
    ).all()
    pending = [c for c in contributions if c.status == "pending"]
    paid = [c for c in contributions if c.status == "paid"]
    current_paid = any(
        c.year == today.year and c.month == today.month and c.status == "paid"
        for c in contributions
    )
    return {
        "total_paid": sum((p.amount for p in verified_payments), Decimal("0.00")),
        "pending_dues": len(pending),
        "paid_months": len(paid),
        "pending_amount": sum((c.amount_due for c in pending), Decimal("0.00")),
        "current_month_paid": current_paid,
        "current_year": today.year,
        "current_month": today.month,
    }
