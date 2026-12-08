import json
import logging
from decimal import Decimal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from ..config import settings
from ..database import get_db
from ..deps import get_current_member, get_current_user, require_staff
from ..models import Contribution, Member, Payment, User, utcnow
from ..schemas import (
    PaymentCreate,
    PaymentOut,
    PaymentRejectRequest,
    PaymentVerifyRequest,
    RazorpayOrderCreate,
    RazorpayOrderOut,
    RazorpayVerifyRequest,
)
from ..services import razorpay_gateway as razorpay
from ..services.audit import record_audit
from ..services.contributions import (
    get_or_create_contribution,
    payment_to_dict,
)
from ..services.notifications import create_notification
from ..timeutils import local_today

router = APIRouter(prefix="/payments", tags=["Payments"])
logger = logging.getLogger(__name__)


def _razorpay_order_response(
    payment: Payment, member: Member, user: User
) -> RazorpayOrderOut:
    contribution = payment.contribution
    return RazorpayOrderOut(
        key_id=settings.razorpay_key_id,
        order_id=payment.razorpay_order_id or "",
        payment_id=payment.id,
        amount=razorpay.amount_in_paise(payment.amount),
        currency="INR",
        name=settings.app_name,
        description=(
            f"Monthly contribution {contribution.month:02d}/{contribution.year}"
            if contribution
            else "Monthly contribution"
        ),
        prefill_name=member.full_name,
        prefill_email=user.email,
        prefill_contact=member.phone,
        contribution_id=payment.contribution_id,
        year=contribution.year if contribution else 0,
        month=contribution.month if contribution else 0,
    )


@router.post("", response_model=PaymentOut, status_code=status.HTTP_201_CREATED)
def submit_payment(
    payload: PaymentCreate,
    request: Request,
    member: Member = Depends(get_current_member),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = local_today()
    if (payload.year, payload.month) > (today.year, today.month):
        raise HTTPException(status_code=422, detail="Future month payments cannot be submitted.")
    if (payload.year, payload.month) < (member.join_date.year, member.join_date.month):
        raise HTTPException(status_code=422, detail="The contribution month predates membership.")

    contribution = get_or_create_contribution(db, member, payload.year, payload.month)
    if contribution.status == "paid":
        raise HTTPException(status_code=409, detail="This month's contribution is already paid.")
    if contribution.status == "waived":
        raise HTTPException(status_code=409, detail="This contribution has been waived.")
    if payload.amount < contribution.amount_due:
        raise HTTPException(
            status_code=422,
            detail=f"Payment must be at least INR {contribution.amount_due:.2f}.",
        )
    if payload.method in ("upi", "bank_transfer") and not (payload.transaction_id or "").strip():
        raise HTTPException(
            status_code=422, detail="A transaction ID is required for UPI or bank transfers."
        )

    pending = db.scalars(
        select(Payment).where(
            Payment.contribution_id == contribution.id, Payment.status == "pending"
        )
    ).all()
    for existing in pending:
        # A member may have opened Razorpay Checkout and then chosen a manual
        # transfer instead. Only discard the online attempt once Razorpay
        # confirms that no money was captured for that order.
        if (
            existing.provider == "razorpay"
            and existing.razorpay_order_id
            and not existing.razorpay_payment_id
            and settings.razorpay_enabled
        ):
            try:
                order = razorpay.fetch_order(existing.razorpay_order_id)
            except razorpay.RazorpayError:
                order = None
            if order and order.get("status") in {"created", "attempted"}:
                db.delete(existing)
                continue
            raise HTTPException(
                status_code=409,
                detail=(
                    "An online payment for this month is already in progress. "
                    "Please complete it or try again shortly."
                ),
            )
        raise HTTPException(
            status_code=409,
            detail="A payment for this month is already awaiting treasurer verification.",
        )
    db.flush()
    transaction_id = payload.transaction_id.strip() if payload.transaction_id else None
    if transaction_id:
        existing = db.scalar(select(Payment.id).where(Payment.transaction_id == transaction_id))
        if existing:
            raise HTTPException(
                status_code=409, detail="This transaction ID has already been submitted."
            )

    payment = Payment(
        member_id=member.id,
        contribution_id=contribution.id,
        amount=payload.amount,
        method=payload.method,
        transaction_id=transaction_id,
        screenshot_url=payload.screenshot_url,
        notes=payload.notes,
        status="pending",
    )
    db.add(payment)
    db.flush()
    create_notification(
        db,
        current_user,
        title_en="Payment submitted for verification",
        title_or="ଦେୟ ଯାଞ୍ଚ ପାଇଁ ଦାଖଲ ହୋଇଛି",
        message_en=(
            f"Your payment of INR {payment.amount:.2f} for "
            f"{payload.month:02d}/{payload.year} was submitted. The treasurer will "
            "verify it shortly."
        ),
        message_or=(
            f"{payload.month:02d}/{payload.year} ମାସର ₹{payment.amount:.2f} ଦେୟ "
            "ଦାଖଲ ହୋଇଛି। କୋଷାଧ୍ୟକ୍ଷ ଶୀଘ୍ର ଯାଞ୍ଚ କରିବେ।"
        ),
        notification_type="announcement",
        action_url="/member",
    )
    record_audit(
        db,
        current_user,
        "payment.submitted",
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
            status_code=409, detail="This transaction or month has already been submitted."
        )
    db.refresh(payment)
    return PaymentOut(**payment_to_dict(payment))


@router.get("", response_model=list[PaymentOut])
def list_payments(
    payment_status: str | None = Query(default=None, alias="status"),
    search: str | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    _: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    query = (
        select(Payment)
        .options(
            joinedload(Payment.member),
            joinedload(Payment.contribution),
            joinedload(Payment.verifier),
        )
        .order_by(Payment.submitted_at.desc())
    )
    if payment_status:
        query = query.where(Payment.status == payment_status)
    if search:
        term = f"%{search.strip()}%"
        query = query.join(Payment.member).where(
            Member.full_name.ilike(term) | Member.member_code.ilike(term)
        )
    payments = db.scalars(query.limit(limit)).unique().all()
    return [PaymentOut(**payment_to_dict(p)) for p in payments]


@router.post(
    "/razorpay/order",
    response_model=RazorpayOrderOut,
    status_code=status.HTTP_201_CREATED,
)
def create_razorpay_order(
    payload: RazorpayOrderCreate,
    request: Request,
    member: Member = Depends(get_current_member),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not settings.razorpay_enabled:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Razorpay Checkout is not configured yet. Add RAZORPAY_KEY_ID and "
                "RAZORPAY_KEY_SECRET to the backend environment."
            ),
        )

    today = local_today()
    if (payload.year, payload.month) > (today.year, today.month):
        raise HTTPException(status_code=422, detail="Future month payments cannot be submitted.")
    if (payload.year, payload.month) < (member.join_date.year, member.join_date.month):
        raise HTTPException(status_code=422, detail="The contribution month predates membership.")

    contribution = get_or_create_contribution(db, member, payload.year, payload.month)
    if contribution.status == "paid":
        raise HTTPException(status_code=409, detail="This month's contribution is already paid.")
    if contribution.status == "waived":
        raise HTTPException(status_code=409, detail="This contribution has been waived.")

    pending = db.scalars(
        select(Payment)
        .options(joinedload(Payment.contribution))
        .where(
            Payment.contribution_id == contribution.id,
            Payment.status == "pending",
        )
    ).all()
    for existing in pending:
        if existing.provider != "razorpay":
            raise HTTPException(
                status_code=409,
                detail="A payment for this month is already awaiting treasurer verification.",
            )
        if existing.razorpay_order_id and not existing.razorpay_payment_id:
            # Reuse an open Razorpay order so the member can retry checkout.
            return _razorpay_order_response(existing, member, current_user)

    amount_paise = razorpay.amount_in_paise(contribution.amount_due)
    if amount_paise <= 0:
        raise HTTPException(status_code=422, detail="The contribution amount is invalid.")

    try:
        order = razorpay.create_order(
            amount_paise=amount_paise,
            receipt=f"msb-{member.id}-{payload.year}{payload.month:02d}-{uuid4().hex[:8]}",
            notes={
                "member_id": str(member.id),
                "member_code": member.member_code,
                "contribution_id": str(contribution.id),
                "year": str(payload.year),
                "month": str(payload.month),
            },
        )
    except razorpay.RazorpayError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc))

    payment = Payment(
        member_id=member.id,
        contribution_id=contribution.id,
        amount=contribution.amount_due,
        method="razorpay",
        provider="razorpay",
        razorpay_order_id=order["id"],
        status="pending",
        notes="Razorpay Checkout",
    )
    db.add(payment)
    db.flush()
    record_audit(
        db,
        current_user,
        "payment.razorpay_order_created",
        "payment",
        payment.id,
        {
            "member_code": member.member_code,
            "razorpay_order_id": payment.razorpay_order_id,
            "amount": str(payment.amount),
            "month": payload.month,
            "year": payload.year,
        },
        request.client.host if request.client else None,
    )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409, detail="This payment could not be started. Please try again."
        )
    db.refresh(payment)
    return _razorpay_order_response(payment, member, current_user)


@router.post("/razorpay/verify", response_model=PaymentOut)
def verify_razorpay_payment(
    payload: RazorpayVerifyRequest,
    request: Request,
    member: Member = Depends(get_current_member),
    db: Session = Depends(get_db),
):
    if not settings.razorpay_enabled:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Razorpay Checkout is not configured yet.",
        )

    payment = db.scalar(
        select(Payment)
        .options(
            joinedload(Payment.member).joinedload(Member.user),
            joinedload(Payment.contribution),
            joinedload(Payment.verifier),
        )
        .where(
            Payment.razorpay_order_id == payload.razorpay_order_id,
            Payment.member_id == member.id,
        )
    )
    if not payment:
        raise HTTPException(status_code=404, detail="Razorpay order not found.")

    if payment.status == "verified":
        return PaymentOut(**payment_to_dict(payment))

    if not razorpay.verify_checkout_signature(
        payload.razorpay_order_id,
        payload.razorpay_payment_id,
        payload.razorpay_signature,
    ):
        raise HTTPException(
            status_code=400, detail="Razorpay payment signature verification failed."
        )

    payment_entity: dict | None = None
    try:
        payment_entity = razorpay.fetch_payment(payload.razorpay_payment_id)
    except razorpay.RazorpayError as exc:
        # A valid signature is already strong proof. The webhook will also confirm.
        logger.warning("Could not fetch Razorpay payment %s: %s", payload.razorpay_payment_id, exc)

    if payment_entity:
        razorpay.validate_payment_entity(payment, payment_entity)
        if (
            payment_entity.get("status") == "authorized"
            and not payment_entity.get("captured")
        ):
            try:
                captured = razorpay.capture_payment(
                    payload.razorpay_payment_id,
                    razorpay.amount_in_paise(payment.amount),
                )
                if captured:
                    payment_entity = captured
            except razorpay.RazorpayError as exc:
                logger.warning(
                    "Could not capture Razorpay payment %s: %s",
                    payload.razorpay_payment_id,
                    exc,
                )

    try:
        razorpay.mark_payment_verified(
            db,
            payment,
            payload.razorpay_payment_id,
            signature=payload.razorpay_signature,
            payment_entity=payment_entity,
            actor=None,
            ip_address=request.client.host if request.client else None,
            source="checkout",
        )
        db.commit()
    except razorpay.RazorpayError as exc:
        db.rollback()
        raise HTTPException(status_code=exc.status_code, detail=str(exc))

    db.refresh(payment)
    return PaymentOut(**payment_to_dict(payment))


@router.post("/razorpay/webhook")
async def razorpay_webhook(request: Request, db: Session = Depends(get_db)):
    """Independently confirm Razorpay payments even if the browser closes."""
    if not settings.razorpay_webhook_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="RAZORPAY_WEBHOOK_SECRET is not configured.",
        )

    raw_body = await request.body()
    signature = request.headers.get("X-Razorpay-Signature")
    if not razorpay.verify_webhook_signature(raw_body, signature):
        raise HTTPException(status_code=400, detail="Invalid Razorpay webhook signature.")

    try:
        event = json.loads(raw_body)
    except json.JSONDecodeError:
        raise HTTPException(status_code=400, detail="Invalid Razorpay webhook payload.")

    event_name = event.get("event")
    if event_name not in {"payment.captured", "payment.authorized"}:
        return {"status": "ignored", "event": event_name}

    entity = (
        (event.get("payload") or {}).get("payment", {}).get("entity") or {}
    )
    order_id = entity.get("order_id")
    razorpay_payment_id = entity.get("id")
    if not order_id or not razorpay_payment_id:
        return {"status": "ignored", "reason": "missing payment entity"}

    payment = db.scalar(
        select(Payment)
        .options(
            joinedload(Payment.member).joinedload(Member.user),
            joinedload(Payment.contribution),
        )
        .where(Payment.razorpay_order_id == order_id)
    )
    if not payment:
        logger.warning("Razorpay webhook for unknown order %s", order_id)
        return {"status": "ignored", "reason": "order not found"}

    try:
        razorpay.validate_payment_entity(payment, entity)
        if not entity.get("captured") and entity.get("status") == "authorized":
            try:
                captured = razorpay.capture_payment(
                    razorpay_payment_id, razorpay.amount_in_paise(payment.amount)
                )
                if captured:
                    entity = captured
            except razorpay.RazorpayError as exc:
                logger.warning(
                    "Could not capture Razorpay payment %s from webhook: %s",
                    razorpay_payment_id,
                    exc,
                )
        razorpay.mark_payment_verified(
            db,
            payment,
            razorpay_payment_id,
            payment_entity=entity,
            actor=None,
            ip_address=request.client.host if request.client else None,
            source="webhook",
        )
        db.commit()
    except razorpay.RazorpayError as exc:
        db.rollback()
        raise HTTPException(status_code=exc.status_code, detail=str(exc))

    return {"status": "ok"}


@router.post("/{payment_id}/verify", response_model=PaymentOut)
def verify_payment(
    payment_id: int,
    payload: PaymentVerifyRequest | None = None,
    request: Request = None,
    staff: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    payment = db.scalar(
        select(Payment)
        .options(
            joinedload(Payment.member).joinedload(Member.user),
            joinedload(Payment.contribution),
            joinedload(Payment.verifier),
        )
        .where(Payment.id == payment_id)
    )
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found.")
    if payment.status != "pending":
        raise HTTPException(status_code=409, detail="Only pending payments can be verified.")
    contribution = payment.contribution
    if contribution.status == "paid":
        raise HTTPException(status_code=409, detail="This contribution is already paid.")
    if payment.amount < contribution.amount_due:
        raise HTTPException(
            status_code=422,
            detail="Payment is less than the amount due and cannot be verified.",
        )

    now = utcnow()
    payment.status = "verified"
    payment.verified_by = staff.id
    payment.verified_at = now
    if payload and payload.notes:
        payment.notes = payload.notes
    contribution.status = "paid"
    contribution.paid_at = now

    # A member may have no more than one successful payment for a month.
    other_pending = db.scalars(
        select(Payment).where(
            Payment.contribution_id == contribution.id,
            Payment.id != payment.id,
            Payment.status == "pending",
        )
    ).all()
    for duplicate in other_pending:
        duplicate.status = "rejected"
        duplicate.rejection_reason = "Another payment for this month was verified."

    if payment.member.user:
        create_notification(
            db,
            payment.member.user,
            title_en="Payment confirmed",
            title_or="ଦେୟ ନିଶ୍ଚିତ ହୋଇଛି",
            message_en=(
                f"Your payment of INR {payment.amount:.2f} for "
                f"{contribution.month:02d}/{contribution.year} has been verified. "
                "Thank you for supporting the committee."
            ),
            message_or=(
                f"{contribution.month:02d}/{contribution.year} ମାସର ₹{payment.amount:.2f} "
                "ଦେୟ ଯାଞ୍ଚ ହୋଇଛି। କମିଟିକୁ ସହଯୋଗ ପାଇଁ ଧନ୍ୟବାଦ।"
            ),
            notification_type="payment_verified",
            action_url="/member",
            member=payment.member,
            deliver=True,
        )
    record_audit(
        db,
        staff,
        "payment.verified",
        "payment",
        payment.id,
        {
            "member_code": payment.member.member_code,
            "amount": str(payment.amount),
            "contribution_id": contribution.id,
        },
        request.client.host if request and request.client else None,
    )
    db.commit()
    db.refresh(payment)
    return PaymentOut(**payment_to_dict(payment))


@router.post("/{payment_id}/reject", response_model=PaymentOut)
def reject_payment(
    payment_id: int,
    payload: PaymentRejectRequest,
    request: Request,
    staff: User = Depends(require_staff),
    db: Session = Depends(get_db),
):
    payment = db.scalar(
        select(Payment)
        .options(
            joinedload(Payment.member).joinedload(Member.user),
            joinedload(Payment.contribution),
            joinedload(Payment.verifier),
        )
        .where(Payment.id == payment_id)
    )
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found.")
    if payment.status != "pending":
        raise HTTPException(status_code=409, detail="Only pending payments can be rejected.")

    payment.status = "rejected"
    payment.rejection_reason = payload.reason.strip()
    payment.verified_by = staff.id
    payment.verified_at = utcnow()
    contribution = payment.contribution
    if contribution.status == "paid":
        contribution.status = "pending"
        contribution.paid_at = None

    if payment.member.user:
        create_notification(
            db,
            payment.member.user,
            title_en="Payment needs attention",
            title_or="ଦେୟ ଉପରେ ଧ୍ୟାନ ଆବଶ୍ୟକ",
            message_en=(
                f"Your payment for {contribution.month:02d}/{contribution.year} could "
                f"not be verified. Reason: {payment.rejection_reason}. Please submit "
                "correct details from your dashboard."
            ),
            message_or=(
                f"{contribution.month:02d}/{contribution.year} ମାସର ଦେୟ ଯାଞ୍ଚ ହୋଇପାରିଲା ନାହିଁ। "
                f"କାରଣ: {payment.rejection_reason}। ଦୟାକରି ସଠିକ୍ ବିବରଣୀ ସହ ପୁନଃ ଦାଖଲ କରନ୍ତୁ।"
            ),
            notification_type="payment_rejected",
            action_url="/member",
            member=payment.member,
            deliver=True,
        )
    record_audit(
        db,
        staff,
        "payment.rejected",
        "payment",
        payment.id,
        {
            "member_code": payment.member.member_code,
            "amount": str(payment.amount),
            "reason": payment.rejection_reason,
        },
        request.client.host if request.client else None,
    )
    db.commit()
    db.refresh(payment)
    return PaymentOut(**payment_to_dict(payment))
