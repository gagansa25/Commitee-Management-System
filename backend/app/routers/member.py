from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_member, get_current_user
from ..models import Contribution, Member, Notification, Payment, User, utcnow
from ..schemas import (
    ContributionOut,
    MemberDashboard,
    MemberOut,
    MemberProfileUpdate,
    MessageResponse,
    NotificationOut,
    PaymentOut,
)
from ..services.audit import record_audit
from ..services.contributions import (
    contribution_to_dict,
    get_or_create_contribution,
    member_summary,
    payment_to_dict,
)
from ..timeutils import local_today

router = APIRouter(prefix="/member", tags=["Member self-service"])


@router.get("/dashboard", response_model=MemberDashboard)
def dashboard(
    member: Member = Depends(get_current_member),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = local_today()
    get_or_create_contribution(db, member, today.year, today.month)
    db.flush()

    contributions = db.scalars(
        select(Contribution)
        .where(Contribution.member_id == member.id)
        .order_by(Contribution.year.desc(), Contribution.month.desc())
    ).all()
    payments = db.scalars(
        select(Payment)
        .where(Payment.member_id == member.id)
        .order_by(Payment.submitted_at.desc())
    ).all()
    unread = (
        db.scalar(
            select(Notification.id)
            .where(Notification.user_id == current_user.id, Notification.is_read.is_(False))
            .limit(1)
        )
        is not None
    )
    unread_count = len(
        db.scalars(
            select(Notification.id).where(
                Notification.user_id == current_user.id, Notification.is_read.is_(False)
            )
        ).all()
    )
    db.commit()

    return MemberDashboard(
        member=MemberOut.model_validate(member),
        summary=member_summary(db, member),
        contributions=[ContributionOut(**contribution_to_dict(c)) for c in contributions],
        payments=[PaymentOut(**payment_to_dict(p)) for p in payments],
        unread_notifications=unread_count,
    )


@router.get("/notifications", response_model=list[NotificationOut])
def notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    limit: int = 100,
):
    return db.scalars(
        select(Notification)
        .where(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(min(limit, 200))
    ).all()


@router.patch("/notifications/{notification_id}/read", response_model=MessageResponse)
def mark_notification_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notification = db.get(Notification, notification_id)
    if not notification or notification.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Notification not found.")
    notification.is_read = True
    notification.read_at = utcnow()
    db.commit()
    return MessageResponse(message="Notification marked as read.")


@router.post("/notifications/read-all", response_model=MessageResponse)
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    unread = db.scalars(
        select(Notification).where(
            Notification.user_id == current_user.id, Notification.is_read.is_(False)
        )
    ).all()
    now = utcnow()
    for notification in unread:
        notification.is_read = True
        notification.read_at = now
    db.commit()
    return MessageResponse(message=f"{len(unread)} notifications marked as read.")


@router.patch("/profile", response_model=MemberOut)
def update_profile(
    payload: MemberProfileUpdate,
    member: Member = Depends(get_current_member),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.phone is not None:
        member.phone = payload.phone.strip()
    if payload.address is not None:
        member.address = payload.address.strip()
        current_user.member.address = member.address
    record_audit(db, current_user, "member.profile_updated", "member", member.id)
    db.commit()
    db.refresh(member)
    return MemberOut.model_validate(member)
