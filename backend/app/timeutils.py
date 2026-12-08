"""Time helpers that respect the committee's configured timezone.

Vercel Functions run in UTC. A payment submitted at 1 AM IST is still the
previous calendar day in UTC, which would make the app treat the current
month as "the future". All business-date logic goes through these helpers.
"""

from datetime import date, datetime
from zoneinfo import ZoneInfo

from .config import settings


def local_now() -> datetime:
    return datetime.now(ZoneInfo(settings.timezone))


def local_today() -> date:
    return local_now().date()
