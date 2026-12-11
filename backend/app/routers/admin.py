from datetime import datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from ..config import settings
from ..database import get_db
from ..deps import get_current_user, require_admin, require_staff
from ..models import (
    AuditLog,
    Contribution,
    Expense,
    Member,
    Notification,
    Payment,
    User,
)
from ..schemas import (
    AdminMemberCreate,
    AdminMemberUpdate,
    AdminOverview,
    AdminPaymentCreate,
    AnnouncementCreate,
    AuditLogOut,
    ExpenseOut,
    MemberWithEmail,
    MessageResponse,
    MonthlyTotal,
    PaymentOut,
    ReminderRunResult,
)
from ..services.audit import record_audit
from ..services.contributions import (
    ensure_month_contributions,
    get_or_create_contribution,
    payment_to_dict,
)
from ..services.finance import get_financial_totals, get_monthly_trend
from ..services.notifications import create_notification
from ..services.reminders import run_reminders
from ..security import hash_password
from ..timeutils import local_today

router = APIRouter(prefix="/admin", tags=["Administration"])


def _member_with_email(member: Member) -> MemberWithEmail:
    return MemberWithEmail(
        id=member.id,
        user_id=member.user_id,
        member_code=member.member_code,
        full_name=member.full_name,
        email=member.user.email,
        role=member.user.role,
        phone=member.phone,
        address=member.address,
        join_date=member.join_date,
        status=member.status,
        monthly_contribution=member.monthly_contribution,
        created_at=member.created_at,
    )


@router.get("/overview", response_model=AdminOverview)
def overview(_: User = Depends(require_staff), db: Session = Depends(get_db)):
    today = local_today()
    totals = get_financial_totals(db)
    total_income = totals["total_income"]
    total_expenses = totals["total_expenses"]
    available_balance = totals["available_balance"]
    total_members = db.scalar(select(func.count(Member.id))) or 0
    active_members = (
        db.scalar(select(func.count(Member.id)).where(Member.status == "active")) or 0
    )
    pending_payments = (
        db.scalar(select(func.count(Payment.id)).where(Payment.status == "pending")) or 0
    )
    pending_amount = db.scalar(
        select(func.coalesce(func.sum(Payment.amount), 0)).where(
            Payment.status == "pending"
        )
    ) or Decimal("0.00")
    overdue_count = (
        db.scalar(
            select(func.count(Contribution.id)).where(
                Contribution.status == "pending", Contribution.due_date < today
            )
        )
        or 0
    )
    expected_current = db.scalar(
        select(func.coalesce(func.sum(Member.monthly_contribution), 0)).where(
            Member.status == "active"
        )
    ) or Decimal("0.00")
    current_collected = db.scalar(
        select(func.coalesce(func.sum(Contribution.amount_due), 0)).where(
            Contribution.year == today.year,
            Contribution.month == today.month,
            Contribution.status == "paid",
        )
    ) or Decimal("0.00")
    collection_rate = (
        float((Decimal(current_collected) / Decimal(expected_current)) * 100)
        if expected_current
        else 0.0
    )

    recent_payments = db.scalars(
        select(Payment)
        .options(
            joinedload(Payment.member),
            joinedload(Payment.contribution),
            joinedload(Payment.verifier),
        )
        .order_by(Payment.submitted_at.desc())
        .limit(8)
    ).unique().all()
    recent_expenses = db.scalars(
        select(Expense).order_by(Expense.expense_date.desc()).limit(6)
    ).all()

    trend = get_monthly_trend(db, 6)

    return AdminOverview(
        total_income=total_income,
        total_expenses=total_expenses,
        available_balance=available_balance,
        total_members=total_members,
        active_members=active_members,
        pending_payments=pending_payments,
        pending_amount=Decimal(pending_amount),
        overdue_count=overdue_count,
        current_month_collected=Decimal(current_collected),
        current_month_expected=Decimal(expected_current),
        current_month_collection_rate=round(min(collection_rate, 100.0), 1),
        recent_payments=[PaymentOut(**payment_to_dict(p)) for p in recent_payments],
        recent_expenses=[ExpenseOut.model_validate(e) for e in recent_expenses],
        monthly_trend=trend,
    )


@router.get("/members", response_model=list[MemberWithEmail])
def list_members(
    search: str | None = None,
    member_status: str | None = Query(default=None, alias="status"),
    _: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    query = (
        select(Member)
        .options(joinedload(Member.user))
        .join(Member.user)
        .order_by(Member.created_at.desc())
    )
    if search:
        term = f"%{search.strip()}%"
        query = query.where(
            or_(
                Member.full_name.ilike(term),
                Member.member_code.ilike(term),
                Member.phone.ilike(term),
                User.email.ilike(term),
            )
        )
    if member_status:
        query = query.where(Member.status == member_status)
    members = db.scalars(query).unique().all()
    return [_member_with_email(member) for member in members]


@router.post("/payments", response_model=PaymentOut, status_code=201)
def record_member_payment(
    payload: AdminPaymentCreate,
    request: Request,
    staff: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    """Record a monthly payment on behalf of a member.

    The payment enters the normal verification queue so the treasurer can
    confirm it like any member-submitted payment. This is useful for cash
    collected in person or an administrative adjustment.
    """
    member = db.scalar(
        select(Member)
        .options(joinedload(Member.user))
        .where(Member.id == payload.member_id)
    )
    if not member:
        raise HTTPException(status_code=404, detail="Member not found.")
    if member.status != "active":
        raise HTTPException(
            status_code=409, detail="Payments can only be recorded for active members."
        )

    today = local_today()
    if (payload.year, payload.month) > (today.year, today.month):
        raise HTTPException(status_code=422, detail="Future month payments cannot be recorded.")
    if (payload.year, payload.month) < (member.join_date.year, member.join_date.month):
        raise HTTPException(
            status_code=422, detail="The contribution month predates membership."
        )

    contribution = get_or_create_contribution(db, member, payload.year, payload.month)
    if contribution.status == "paid":
        raise HTTPException(status_code=409, detail="This month's contribution is already paid.")
    if contribution.status == "waived":
        raise HTTPException(status_code=409, detail="This contribution has been waived.")

    amount = payload.amount if payload.amount is not None else contribution.amount_due
    if amount < contribution.amount_due:
        raise HTTPException(
            status_code=422,
            detail=f"Payment must be at least INR {contribution.amount_due:.2f}.",
        )

    transaction_id = payload.transaction_id.strip() if payload.transaction_id else None
    if payload.method in ("upi", "bank_transfer") and not transaction_id:
        raise HTTPException(
            status_code=422,
            detail="A transaction ID is required for UPI or bank transfers.",
        )

    pending = db.scalar(
        select(Payment.id).where(
            Payment.contribution_id == contribution.id, Payment.status == "pending"
        )
    )
    if pending:
        raise HTTPException(
            status_code=409,
            detail="A payment for this month is already awaiting treasurer verification.",
        )
    if transaction_id:
        existing = db.scalar(select(Payment.id).where(Payment.transaction_id == transaction_id))
        if existing:
            raise HTTPException(
                status_code=409, detail="This transaction ID has already been submitted."
            )

    payment = Payment(
        member_id=member.id,
        contribution_id=contribution.id,
        amount=amount,
        method=payload.method,
        transaction_id=transaction_id,
        screenshot_url=payload.screenshot_url,
        notes=payload.notes,
        status="pending",
    )
    db.add(payment)
    db.flush()

    if member.user:
        create_notification(
            db,
            member.user,
            title_en="Payment recorded by the committee",
            title_or="କମିଟି ଦ୍ୱାରା ଦେୟ ରେକର୍ଡ ହୋଇଛି",
            message_en=(
                f"A payment of INR {payment.amount:.2f} for "
                f"{payload.month:02d}/{payload.year} was recorded by the committee office. "
                "It is awaiting treasurer verification."
            ),
            message_or=(
                f"{payload.month:02d}/{payload.year} ମାସର ₹{payment.amount:.2f} ଦେୟ "
                "କମିଟି କାର୍ଯ୍ୟାଲୟ ଦ୍ୱାରା ରେକର୍ଡ ହୋଇଛି। ଏହା କୋଷାଧ୍ୟକ୍ଷ ଯାଞ୍ଚ ଅପେକ୍ଷାରେ ଅଛି।"
            ),
            notification_type="announcement",
            action_url="/member",
        )

    record_audit(
        db,
        staff,
        "payment.recorded",
        "payment",
        payment.id,
        {
            "member_code": member.member_code,
            "month": payload.month,
            "year": payload.year,
            "amount": str(payment.amount),
            "method": payment.method,
        },
        request.client.host if request.client else None,
    )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409, detail="This payment could not be recorded. Please try again."
        )
    db.refresh(payment)
    return PaymentOut(**payment_to_dict(payment))


@router.post("/members", response_model=MemberWithEmail, status_code=201)
def create_member(
    payload: AdminMemberCreate,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    email = payload.email.lower().strip()
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(status_code=409, detail="An account with this email already exists.")
    join_date = payload.join_date or local_today()
    user = User(
        email=email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        role=payload.role,
        is_active=True,
    )
    db.add(user)
    db.flush()
    member = Member(
        user_id=user.id,
        member_code=f"MSB-{join_date.year}-{user.id:05d}",
        full_name=payload.full_name.strip(),
        phone=payload.phone.strip(),
        address=payload.address.strip() if payload.address else None,
        join_date=join_date,
        status="active",
        monthly_contribution=payload.monthly_contribution,
    )
    db.add(member)
    db.flush()
    if join_date <= local_today():
        get_or_create_contribution(db, member, local_today().year, local_today().month)
    record_audit(
        db,
        admin,
        "member.created",
        "member",
        member.id,
        {"member_code": member.member_code, "role": payload.role},
        request.client.host if request.client else None,
    )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="A member with these details already exists.")
    reloaded = db.scalar(
        select(Member).options(joinedload(Member.user)).where(Member.id == member.id)
    )
    return _member_with_email(reloaded)


@router.patch("/members/{member_id}", response_model=MemberWithEmail)
def update_member(
    member_id: int,
    payload: AdminMemberUpdate,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    member = db.scalar(
        select(Member).options(joinedload(Member.user)).where(Member.id == member_id)
    )
    if not member:
        raise HTTPException(status_code=404, detail="Member not found.")
    user = member.user

    if payload.email and payload.email.lower().strip() != user.email:
        new_email = payload.email.lower().strip()
        if db.scalar(select(User.id).where(User.email == new_email, User.id != user.id)):
            raise HTTPException(status_code=409, detail="That email is already in use.")
        user.email = new_email
    if payload.full_name:
        user.full_name = payload.full_name.strip()
        member.full_name = payload.full_name.strip()
    if payload.phone is not None:
        member.phone = payload.phone.strip()
    if payload.address is not None:
        member.address = payload.address.strip()
    if payload.monthly_contribution is not None:
        member.monthly_contribution = payload.monthly_contribution
    if payload.role is not None:
        if user.role == "admin" and payload.role != "admin":
            other_admins = db.scalar(
                select(func.count(User.id)).where(User.role == "admin", User.id != user.id)
            )
            if not other_admins:
                raise HTTPException(status_code=409, detail="At least one administrator is required.")
        user.role = payload.role
    if payload.status is not None:
        became_active = payload.status == "active" and member.status != "active"
        member.status = payload.status
        user.is_active = payload.status == "active"
        if became_active and member.join_date <= local_today():
            get_or_create_contribution(db, member, local_today().year, local_today().month)
    if payload.new_password:
        user.password_hash = hash_password(payload.new_password)

    record_audit(
        db,
        admin,
        "member.updated",
        "member",
        member.id,
        {"member_code": member.member_code, "status": member.status, "role": user.role},
        request.client.host if request.client else None,
    )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Those member details are already in use.")
    reloaded = db.scalar(
        select(Member).options(joinedload(Member.user)).where(Member.id == member.id)
    )
    return _member_with_email(reloaded)


@router.post("/members/{member_id}/approve", response_model=MemberWithEmail)
def approve_member(
    member_id: int,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    member = db.scalar(
        select(Member).options(joinedload(Member.user)).where(Member.id == member_id)
    )
    if not member:
        raise HTTPException(status_code=404, detail="Member not found.")
    if member.status != "pending":
        raise HTTPException(status_code=409, detail="This registration is not awaiting approval.")
    member.status = "active"
    member.user.is_active = True
    if member.join_date <= local_today():
        get_or_create_contribution(db, member, local_today().year, local_today().month)
    create_notification(
        db,
        member.user,
        title_en="Registration approved",
        title_or="ପଞ୍ଜୀକରଣ ଅନୁମୋଦିତ",
        message_en="Your committee membership has been approved. You can now sign in.",
        message_or="ଆପଣଙ୍କ କମିଟି ସଦସ୍ୟତା ଅନୁମୋଦିତ ହୋଇଛି। ଆପଣ ଏବେ ସାଇନ୍ ଇନ୍ କରିପାରିବେ।",
        notification_type="announcement",
        action_url="/login",
        member=member,
    )
    record_audit(
        db,
        admin,
        "member.approved",
        "member",
        member.id,
        {"member_code": member.member_code},
        request.client.host if request.client else None,
    )
    db.commit()
    reloaded = db.scalar(
        select(Member).options(joinedload(Member.user)).where(Member.id == member.id)
    )
    return _member_with_email(reloaded)


@router.post("/members/{member_id}/reject", response_model=MessageResponse)
def reject_member(
    member_id: int,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    member = db.scalar(
        select(Member).options(joinedload(Member.user)).where(Member.id == member_id)
    )
    if not member:
        raise HTTPException(status_code=404, detail="Member not found.")
    if member.status != "pending":
        raise HTTPException(status_code=409, detail="This registration is not awaiting approval.")
    member_code = member.member_code
    record_audit(
        db,
        admin,
        "member.rejected",
        "member",
        member.id,
        {"member_code": member_code},
        request.client.host if request.client else None,
    )
    db.delete(member.user)
    db.commit()
    return MessageResponse(message=f"Registration {member_code} was rejected and removed.")


@router.delete("/members/{member_id}", response_model=MessageResponse)
def delete_member(
    member_id: int,
    request: Request,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Remove a member from the register.

    Members with accepted payments or paid contributions keep their financial
    history, so they can only be deactivated. Clean records are deleted together
    with the linked user account, notifications, and unpaid dues.
    """
    member = db.scalar(
        select(Member).options(joinedload(Member.user)).where(Member.id == member_id)
    )
    if not member:
        raise HTTPException(status_code=404, detail="Member not found.")
    if member.user_id == admin.id:
        raise HTTPException(status_code=409, detail="You cannot remove your own account.")
    if member.user.role == "admin":
        other_admins = db.scalar(
            select(func.count(User.id)).where(User.role == "admin", User.id != member.user_id)
        )
        if not other_admins:
            raise HTTPException(status_code=409, detail="At least one administrator is required.")

    payment_count = db.scalar(
        select(func.count(Payment.id)).where(Payment.member_id == member.id)
    )
    paid_count = db.scalar(
        select(func.count(Contribution.id)).where(
            Contribution.member_id == member.id, Contribution.status == "paid"
        )
    )
    if payment_count or paid_count:
        raise HTTPException(
            status_code=409,
            detail=(
                "This member has payment history and cannot be deleted. "
                "Set the member status to inactive instead to keep the records."
            ),
        )

    member_code = member.member_code
    record_audit(
        db,
        admin,
        "member.deleted",
        "member",
        member.id,
        {"member_code": member_code, "email": member.user.email},
        request.client.host if request.client else None,
    )
    db.delete(member.user)
    db.commit()
    return MessageResponse(message=f"Member {member_code} was removed from the register.")


@router.post("/contributions/generate", response_model=MessageResponse)
def generate_contributions(
    year: int = Query(ge=2020, le=2100),
    month: int = Query(ge=1, le=12),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    created = ensure_month_contributions(db, year, month)
    record_audit(
        db,
        admin,
        "contributions.generated",
        "contribution",
        None,
        {"year": year, "month": month, "created": created},
    )
    db.commit()
    return MessageResponse(
        message=f"Generated {created} contribution record(s) for {month:02d}/{year}."
    )


@router.get("/audit-logs", response_model=list[AuditLogOut])
def audit_logs(
    limit: int = Query(default=100, ge=1, le=500),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    logs = db.scalars(
        select(AuditLog)
        .options(joinedload(AuditLog.user))
        .order_by(AuditLog.created_at.desc())
        .limit(limit)
    ).unique().all()
    return [
        AuditLogOut(
            id=log.id,
            user_id=log.user_id,
            action=log.action,
            entity_type=log.entity_type,
            entity_id=log.entity_id,
            details=log.details,
            ip_address=log.ip_address,
            created_at=log.created_at,
            user_name=log.user.full_name if log.user else "System",
        )
        for log in logs
    ]


@router.post("/reminders/run", response_model=ReminderRunResult)
def trigger_reminders(
    admin: User = Depends(require_staff), db: Session = Depends(get_db)
):
    result = run_reminders(db, force=True)
    record_audit(db, admin, "reminders.run", "notification", None, result)
    db.commit()
    return ReminderRunResult(**result)


@router.post("/announcements", response_model=MessageResponse)
def send_announcement(
    payload: AnnouncementCreate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    query = select(User).where(User.is_active.is_(True))
    if payload.audience == "members":
        query = query.where(User.role == "member")
    elif payload.audience == "staff":
        query = query.where(User.role.in_(["admin", "treasurer"]))
    users = db.scalars(query).all()
    for user in users:
        member = db.scalar(select(Member).where(Member.user_id == user.id))
        create_notification(
            db,
            user,
            title_en=payload.title_en,
            title_or=payload.title_or,
            message_en=payload.message_en,
            message_or=payload.message_or,
            notification_type="announcement",
            action_url="/member" if user.role == "member" else "/admin",
            member=member,
        )
    record_audit(
        db,
        admin,
        "announcement.sent",
        "notification",
        None,
        {"audience": payload.audience, "recipients": len(users)},
    )
    db.commit()
    return MessageResponse(message=f"Announcement sent to {len(users)} user(s).")
