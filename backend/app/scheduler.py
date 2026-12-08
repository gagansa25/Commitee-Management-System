import logging

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger

from .config import settings
from .database import SessionLocal
from .services.contributions import ensure_month_contributions
from .services.reminders import run_reminders
from .timeutils import local_today

logger = logging.getLogger(__name__)
scheduler: BackgroundScheduler | None = None


def generate_monthly_contributions() -> None:
    db = SessionLocal()
    try:
        today = local_today()
        created = ensure_month_contributions(db, today.year, today.month)
        db.commit()
        logger.info("Generated %s monthly contribution records", created)
    except Exception:
        db.rollback()
        logger.exception("Monthly contribution generation failed")
    finally:
        db.close()


def send_automatic_reminders() -> None:
    db = SessionLocal()
    try:
        result = run_reminders(db)
        logger.info("Automatic reminder run: %s", result["message"])
    except Exception:
        db.rollback()
        logger.exception("Automatic reminder run failed")
    finally:
        db.close()


def start_scheduler() -> BackgroundScheduler | None:
    global scheduler
    if not settings.scheduler_enabled:
        logger.info("Scheduler disabled by configuration")
        return None
    if scheduler and scheduler.running:
        return scheduler

    scheduler = BackgroundScheduler(timezone=settings.timezone)
    scheduler.add_job(
        generate_monthly_contributions,
        CronTrigger(day=1, hour=0, minute=5, timezone=settings.timezone),
        id="generate_monthly_contributions",
        replace_existing=True,
        max_instances=1,
    )
    if settings.auto_reminders_enabled:
        scheduler.add_job(
            send_automatic_reminders,
            CronTrigger(hour=9, minute=0, timezone=settings.timezone),
            id="daily_payment_reminders",
            replace_existing=True,
            max_instances=1,
        )
    else:
        logger.info("Automatic reminder job is disabled by configuration")
    scheduler.start()
    logger.info("Background scheduler started for %s", settings.timezone)
    return scheduler


def stop_scheduler() -> None:
    global scheduler
    if scheduler and scheduler.running:
        scheduler.shutdown(wait=False)
        logger.info("Background scheduler stopped")
    scheduler = None
