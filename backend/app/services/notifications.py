import logging
import smtplib
from email.message import EmailMessage

import httpx
from sqlalchemy.orm import Session

from ..config import settings
from ..models import Member, Notification, User

logger = logging.getLogger(__name__)


def _normalise_whatsapp_number(phone: str) -> str:
    digits = "".join(char for char in phone if char.isdigit())
    if len(digits) == 10:
        return f"91{digits}"
    return digits


def send_email(to_email: str, subject: str, body: str) -> bool:
    if not settings.email_enabled:
        return False
    try:
        message = EmailMessage()
        message["From"] = settings.smtp_from
        message["To"] = to_email
        message["Subject"] = subject
        message.set_content(body)
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as server:
            if settings.smtp_use_tls:
                server.starttls()
            server.login(settings.smtp_user, settings.smtp_password)
            server.send_message(message)
        return True
    except Exception:
        logger.exception("Unable to send email notification to %s", to_email)
        return False


def send_whatsapp(phone: str, body: str) -> bool:
    if not settings.whatsapp_enabled:
        return False
    try:
        url = (
            f"https://graph.facebook.com/{settings.whatsapp_api_version}/"
            f"{settings.whatsapp_phone_number_id}/messages"
        )
        response = httpx.post(
            url,
            headers={"Authorization": f"Bearer {settings.whatsapp_token}"},
            json={
                "messaging_product": "whatsapp",
                "to": _normalise_whatsapp_number(phone),
                "type": "text",
                "text": {"preview_url": False, "body": body},
            },
            timeout=10,
        )
        response.raise_for_status()
        return True
    except Exception:
        logger.exception("Unable to send WhatsApp notification to %s", phone)
        return False


def deliver_external(
    db: Session, notification: Notification, user: User, member: Member | None = None
) -> tuple[bool, bool]:
    """Deliver optional email/WhatsApp copies. In-app delivery is always stored."""
    email_sent = False
    whatsapp_sent = False
    if settings.email_enabled:
        email_sent = send_email(
            user.email,
            notification.title_en,
            f"{notification.message_en}\n\n{notification.message_or}",
        )
    if member and settings.whatsapp_enabled:
        whatsapp_sent = send_whatsapp(
            member.phone,
            f"{notification.title_en}\n{notification.message_en}\n\n"
            f"{notification.title_or}\n{notification.message_or}",
        )
    notification.email_sent = email_sent
    notification.whatsapp_sent = whatsapp_sent
    db.add(notification)
    return email_sent, whatsapp_sent


def create_notification(
    db: Session,
    user: User,
    *,
    title_en: str,
    title_or: str,
    message_en: str,
    message_or: str,
    notification_type: str,
    action_url: str | None = None,
    member: Member | None = None,
    deliver: bool = False,
) -> Notification:
    notification = Notification(
        user_id=user.id,
        title_en=title_en,
        title_or=title_or,
        message_en=message_en,
        message_or=message_or,
        type=notification_type,
        action_url=action_url,
    )
    db.add(notification)
    db.flush()
    if deliver:
        deliver_external(db, notification, user, member)
    return notification
