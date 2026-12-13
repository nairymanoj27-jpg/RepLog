import re
import unicodedata
from decimal import Decimal, ROUND_HALF_UP

WHITESPACE_RE = re.compile(r"\s+")


def clean_display_name(value: str) -> str:
    return WHITESPACE_RE.sub(" ", unicodedata.normalize("NFKC", value)).strip()


def normalize_exercise_name(value: str) -> str:
    """Case/diacritic/whitespace-insensitive key used to reuse exercises."""
    normalized = unicodedata.normalize("NFKC", value)
    normalized = WHITESPACE_RE.sub(" ", normalized).strip().casefold()
    return normalized


def quantize_weight(value: float | Decimal) -> Decimal:
    return Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
