from datetime import date, datetime
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from ..config import settings
from ..models import Contribution, Member, Notification
from .contributions import due_date_for, ensure_month_contributions
from .notifications import create_notification


def _notification_exists(
    db: Session, user_id: int, notification_type: str, action_url: str
) -> bool:
    return (
        db.scalar(
            select(Notification.id).where(
                Notification.user_id == user_id,
                Notification.type == notification_type,
                Notification.action_url == action_url,
            )
        )
        is not None
    )


def run_reminders(db: Session, force: bool = False) -> dict:
    """Create in-app reminders for unpaid monthly dues, with optional email/WhatsApp.

    Each due month has a unique action URL, and an existence check prevents
    duplicate notifications when the scheduler runs repeatedly.
    """
    today = datetime.now(ZoneInfo(settings.timezone)).date()
    ensure_month_contributions(db, today.year, today.month)

    result = {
        "due_reminders_sent": 0,
        "overdue_reminders_sent": 0,
        "email_sent": 0,
        "whatsapp_sent": 0,
    }

    if not force and today.day < settings.reminder_day:
        db.commit()
        return {
            **result,
            "message": (
                f"Reminder day is {settings.reminder_day}; no reminders were created today."
            ),
        }

    pending = db.scalars(
        select(Contribution)
        .options(joinedload(Contribution.member).joinedload(Member.user))
        .where(
            Contribution.year == today.year,
            Contribution.month == today.month,
            Contribution.status == "pending",
        )
    ).unique().all()

    due = due_date_for(today.year, today.month)
    is_overdue = today > due
    action_url = f"/member?due={today.year}-{today.month:02d}"

    for contribution in pending:
        member = contribution.member
        if not member or not member.user or not member.user.is_active:
            continue

        if is_overdue:
            kind = "payment_overdue"
            if _notification_exists(db, member.user_id, kind, action_url):
                continue
            title_en = "Your contribution is overdue"
            title_or = "ଆପଣଙ୍କ ମାସିକ ଚାନ୍ଦା ବକେୟା ଅଛି"
            message_en = (
                f"Hello {member.full_name}, the contribution for "
                f"{today.strftime('%B %Y')} of INR {contribution.amount_due:.2f} "
                f"was due on {due.strftime('%d %b %Y')}. Please submit your payment "
                "from the member dashboard."
            )
            message_or = (
                f"ନମସ୍କାର {member.full_name}, {today.strftime('%B %Y')} ମାସର "
                f"₹{contribution.amount_due:.2f} ଚାନ୍ଦା {due.strftime('%d-%m-%Y')} "
                "ତାରିଖରେ ଦେୟ ଥିଲା। ଦୟାକରି ସଦସ୍ୟ ଡ୍ୟାସବୋର୍ଡରୁ ଦେୟ ଜମା କରନ୍ତୁ।"
            )
            result["overdue_reminders_sent"] += 1
        else:
            kind = "payment_due"
            if _notification_exists(db, member.user_id, kind, action_url):
                continue
            title_en = "Monthly contribution reminder"
            title_or = "ମାସିକ ଚାନ୍ଦା ସ୍ମରଣୀକରଣ"
            message_en = (
                f"Hello {member.full_name}, your contribution of "
                f"INR {contribution.amount_due:.2f} for "
                f"{today.strftime('%B %Y')} is due by {due.strftime('%d %b %Y')}. "
                "Please pay via UPI and submit the transaction ID."
            )
            message_or = (
                f"ନମସ୍କାର {member.full_name}, {today.strftime('%B %Y')} ମାସର "
                f"₹{contribution.amount_due:.2f} ଚାନ୍ଦା {due.strftime('%d-%m-%Y')} "
                "ତାରିଖ ସୁଦ୍ଧା ଦେୟ। UPI ମାଧ୍ୟମରେ ଦେୟ ଦେଇ ଟ୍ରାଞ୍ଜାକ୍ସନ୍ ଆଇଡି ଜମା କରନ୍ତୁ।"
            )
            result["due_reminders_sent"] += 1

        notification = create_notification(
            db,
            member.user,
            title_en=title_en,
            title_or=title_or,
            message_en=message_en,
            message_or=message_or,
            notification_type=kind,
            action_url=action_url,
            member=member,
            deliver=True,
        )
        if notification.email_sent:
            result["email_sent"] += 1
        if notification.whatsapp_sent:
            result["whatsapp_sent"] += 1

    db.commit()
    result["message"] = (
        f"Created {result['due_reminders_sent']} due and "
        f"{result['overdue_reminders_sent']} overdue notifications."
    )
    return result
