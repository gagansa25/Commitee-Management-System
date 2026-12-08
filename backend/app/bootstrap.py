import logging

from sqlalchemy import select

from .config import settings
from .database import SessionLocal
from .models import User
from .security import hash_password
from .services.contributions import ensure_month_contributions
from .timeutils import local_today

logger = logging.getLogger(__name__)


def ensure_initial_admin() -> None:
    """Create the first administrator from environment variables when needed."""
    if not settings.seed_admin_email or not settings.seed_admin_password:
        return
    db = SessionLocal()
    try:
        admin_count = len(
            db.scalars(select(User).where(User.role == "admin")).all()
        )
        if admin_count:
            return
        email = settings.seed_admin_email.lower().strip()
        existing = db.scalar(select(User).where(User.email == email))
        if existing:
            existing.role = "admin"
            existing.is_active = True
        else:
            db.add(
                User(
                    email=email,
                    password_hash=hash_password(settings.seed_admin_password),
                    full_name=settings.seed_admin_name,
                    role="admin",
                    is_active=True,
                )
            )
        db.commit()
        logger.info("Initial administrator created for %s", email)
    except Exception:
        db.rollback()
        logger.exception("Unable to create the initial administrator")
    finally:
        db.close()


def ensure_current_month() -> None:
    db = SessionLocal()
    try:
        today = local_today()
        ensure_month_contributions(db, today.year, today.month)
        db.commit()
    except Exception:
        db.rollback()
        logger.exception("Unable to create current month contributions")
    finally:
        db.close()
