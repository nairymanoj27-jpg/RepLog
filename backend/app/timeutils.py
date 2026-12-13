from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from app.config import settings

USER_TZ = ZoneInfo(settings.timezone)


def now_local() -> datetime:
    """Current timezone-aware time in the user's timezone (Asia/Kolkata)."""
    return datetime.now(tz=USER_TZ)


def today_local() -> date:
    """Current calendar date in the user's timezone.

    All workout dates, recovery scheduling and dashboard aggregation use this
    value so a late-night workout in India is never recorded under the wrong day.
    """
    return now_local().date()


def local_date_from_utc(value: datetime) -> date:
    if value.tzinfo is None:
        value = value.replace(tzinfo=ZoneInfo("UTC"))
    return value.astimezone(USER_TZ).date()


def days_ago_local(days: int) -> date:
    return today_local() - timedelta(days=days)


def week_start(value: date) -> date:
    """Monday of the ISO week containing ``value``."""
    return value - timedelta(days=value.weekday())


def month_start(value: date) -> date:
    return value.replace(day=1)


def iso_week_label(value: date) -> str:
    iso = value.isocalendar()
    return f"W{iso.week:02d} '{str(iso.year)[2:]}"
