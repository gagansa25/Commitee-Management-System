import hashlib
import hmac
import logging
from decimal import Decimal
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import Payment, User, utcnow
from .audit import record_audit
from .notifications import create_notification

logger = logging.getLogger(__name__)


class RazorpayError(Exception):
    """Raised when Razorpay rejects a request or cannot be reached."""

    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.status_code = status_code


def _auth() -> tuple[str, str]:
    return settings.razorpay_key_id, settings.razorpay_key_secret


def _request(method: str, path: str, **kwargs: Any) -> dict:
    url = f"{settings.razorpay_api_base.rstrip('/')}/{path.lstrip('/')}"
    try:
        with httpx.Client(timeout=20) as client:
            response = client.request(method, url, auth=_auth(), **kwargs)
    except httpx.HTTPError as exc:
        logger.exception("Unable to reach Razorpay")
        raise RazorpayError("Unable to reach Razorpay. Please try again.") from exc

    if response.status_code >= 400:
        detail = None
        try:
            detail = response.json().get("error", {}).get("description")
        except Exception:
            detail = response.text[:300]
        logger.warning(
            "Razorpay %s %s failed (%s): %s", method, path, response.status_code, detail
        )
        raise RazorpayError(detail or "Razorpay request failed.")

    return response.json()


def create_order(amount_paise: int, receipt: str, notes: dict) -> dict:
    return _request(
        "POST",
        "orders",
        json={
            "amount": amount_paise,
            "currency": "INR",
            "receipt": receipt,
            "notes": notes,
        },
    )


def fetch_order(order_id: str) -> dict:
    return _request("GET", f"orders/{order_id}")


def fetch_payment(razorpay_payment_id: str) -> dict:
    return _request("GET", f"payments/{razorpay_payment_id}")


def capture_payment(razorpay_payment_id: str, amount_paise: int) -> dict:
    return _request(
        "POST",
        f"payments/{razorpay_payment_id}/capture",
        json={"amount": amount_paise, "currency": "INR"},
    )


def verify_checkout_signature(
    order_id: str, razorpay_payment_id: str, signature: str | None
) -> bool:
    if not settings.razorpay_key_secret or not signature:
        return False
    message = f"{order_id}|{razorpay_payment_id}".encode()
    expected = hmac.new(
        settings.razorpay_key_secret.encode(), message, hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected, signature)


def verify_webhook_signature(raw_body: bytes, signature: str | None) -> bool:
    if not settings.razorpay_webhook_secret or not signature:
        return False
    expected = hmac.new(
        settings.razorpay_webhook_secret.encode(), raw_body, hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected, signature)


def amount_in_paise(amount: Decimal) -> int:
    return int((Decimal(amount) * 100).to_integral_value())


def validate_payment_entity(payment: Payment, entity: dict) -> None:
    """Ensure the Razorpay payment matches the order we created."""
    if str(entity.get("order_id") or "") != payment.razorpay_order_id:
        raise RazorpayError("The Razorpay payment does not match this order.", 400)
    if str(entity.get("currency") or "INR").upper() != "INR":
        raise RazorpayError("The payment currency is not INR.", 400)
    if int(entity.get("amount") or 0) != amount_in_paise(payment.amount):
        raise RazorpayError("The paid amount does not match the contribution amount.", 400)
    if str(entity.get("status") or "") in {"failed", "refunded"}:
        raise RazorpayError("The Razorpay payment was not successful.", 400)


def _method_from_entity(entity: dict | None) -> str:
    mapping = {
        "upi": "upi",
        "card": "card",
        "netbanking": "netbanking",
        "wallet": "wallet",
    }
    return mapping.get((entity or {}).get("method"), "razorpay")


def _method_detail(entity: dict | None) -> str | None:
    entity = entity or {}
    method = entity.get("method")
    if method == "card":
        card = entity.get("card") or {}
        network = card.get("network")
        last4 = card.get("last4")
        if network and last4:
            return f"{network} ****{last4}"
        return "Card"
    if method == "netbanking":
        return entity.get("bank") or "Net banking"
    if method == "wallet":
        return entity.get("wallet") or "Wallet"
    if method == "upi":
        return entity.get("vpa") or "UPI"
    return str(method) if method else None


def mark_payment_verified(
    db: Session,
    payment: Payment,
    razorpay_payment_id: str,
    *,
    signature: str | None = None,
    payment_entity: dict | None = None,
    actor: User | None = None,
    ip_address: str | None = None,
    source: str = "checkout",
) -> Payment:
    """Mark a Razorpay payment and its contribution verified exactly once."""
    if payment.status == "verified":
        if payment.razorpay_payment_id == razorpay_payment_id:
            return payment
        raise RazorpayError("This payment was already confirmed by Razorpay.", 409)

    already_recorded = db.scalar(
        select(Payment).where(
            Payment.razorpay_payment_id == razorpay_payment_id,
            Payment.id != payment.id,
        )
    )
    if already_recorded:
        logger.warning(
            "Razorpay payment %s is already linked to payment %s",
            razorpay_payment_id,
            already_recorded.id,
        )
        return already_recorded

    contribution = payment.contribution
    if contribution is None:
        raise RazorpayError("The linked contribution could not be found.", 409)

    now = utcnow()
    payment.provider = "razorpay"
    payment.razorpay_payment_id = razorpay_payment_id
    if signature:
        payment.razorpay_signature = signature
    payment.transaction_id = razorpay_payment_id
    payment.method = _method_from_entity(payment_entity)
    payment.method_detail = _method_detail(payment_entity)
    payment.status = "verified"
    payment.verified_at = now
    payment.verified_by = actor.id if actor else None
    payment.rejection_reason = None

    contribution.status = "paid"
    contribution.paid_at = now

    if payment.member and payment.member.user:
        create_notification(
            db,
            payment.member.user,
            title_en="Payment confirmed",
            title_or="ଦେୟ ନିଶ୍ଚିତ ହୋଇଛି",
            message_en=(
                f"Your payment of INR {payment.amount:.2f} for "
                f"{contribution.month:02d}/{contribution.year} was received via Razorpay. "
                "Your contribution is now marked paid."
            ),
            message_or=(
                f"{contribution.month:02d}/{contribution.year} ମାସର ₹{payment.amount:.2f} "
                "ଦେୟ Razorpay ମାଧ୍ୟମରେ ଗ୍ରହଣ କରାଯାଇଛି। ଆପଣଙ୍କ ଚାନ୍ଦା ପରିଶୋଧିତ ଭାବେ ଚିହ୍ନିତ ହୋଇଛି।"
            ),
            notification_type="payment_verified",
            action_url="/member",
            member=payment.member,
            deliver=True,
        )

    record_audit(
        db,
        actor,
        f"payment.razorpay_{source}",
        "payment",
        payment.id,
        {
            "member_code": payment.member.member_code if payment.member else None,
            "amount": str(payment.amount),
            "razorpay_order_id": payment.razorpay_order_id,
            "razorpay_payment_id": razorpay_payment_id,
            "method": payment.method,
        },
        ip_address,
    )
    return payment
