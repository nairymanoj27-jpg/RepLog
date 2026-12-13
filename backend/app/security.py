from datetime import UTC, datetime, timedelta
from uuid import UUID

import jwt
from pwdlib import PasswordHash

from app.config import settings

password_hash = PasswordHash.recommended()


def hash_password(password: str) -> str:
    return password_hash.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    try:
        return password_hash.verify(password, hashed)
    except Exception:
        return False


def create_access_token(user_id: UUID) -> str:
    now = datetime.now(tz=UTC)
    payload = {
        "sub": str(user_id),
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.access_token_expire_minutes)).timestamp()),
        "type": "access",
    }
    return jwt.encode(payload, settings.secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> UUID:
    """Decode a token, accepting the previous key during rotation."""
    keys = [settings.secret_key]
    if settings.secret_key_previous:
        keys.extend(k.strip() for k in settings.secret_key_previous.split(",") if k.strip())

    last_error: Exception | None = None
    for key in keys:
        try:
            payload = jwt.decode(token, key, algorithms=[settings.jwt_algorithm])
            if payload.get("type") != "access":
                raise jwt.InvalidTokenError("wrong token type")
            return UUID(payload["sub"])
        except Exception as exc:  # noqa: BLE001 - normalize all token failures
            last_error = exc
    raise jwt.InvalidTokenError(str(last_error) if last_error else "invalid token")
