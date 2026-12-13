from typing import Annotated

from fastapi import APIRouter, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from fastapi import Depends

from app.config import settings
from app.database import get_db
from app.deps import CurrentUser
from app.errors import ApiError
from app.models import User
from app.schemas.auth import AuthResponse, LoginRequest, RegisterRequest, UserOut
from app.security import create_access_token, hash_password, verify_password
from app.serializers import user_out

router = APIRouter(prefix="/auth", tags=["Authentication"])


def set_auth_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=settings.cookie_name,
        value=token,
        max_age=settings.access_token_expire_minutes * 60,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        path="/",
    )


def clear_auth_cookie(response: Response) -> None:
    response.delete_cookie(
        key=settings.cookie_name,
        path="/",
        secure=settings.cookie_secure,
        httponly=True,
        samesite=settings.cookie_samesite,
    )


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    response: Response,
    db: Annotated[Session, Depends(get_db)],
) -> AuthResponse:
    email = payload.email.strip().lower()
    existing = db.scalar(select(User.id).where(User.email == email))
    if existing:
        raise ApiError(
            409,
            "email_taken",
            "An account with this email already exists.",
        )

    local_part = email.split("@", 1)[0]
    display_name = payload.display_name or local_part.replace(".", " ").replace("_", " ").title()
    user = User(
        email=email,
        password_hash=hash_password(payload.password),
        display_name=display_name[:80],
    )
    try:
        db.add(user)
        db.commit()
        db.refresh(user)
    except IntegrityError as exc:
        db.rollback()
        raise ApiError(
            409, "email_taken", "An account with this email already exists."
        ) from exc

    token = create_access_token(user.id)
    set_auth_cookie(response, token)
    return AuthResponse(user=user_out(user), message="Account created")


@router.post("/login", response_model=AuthResponse)
def login(
    payload: LoginRequest,
    response: Response,
    db: Annotated[Session, Depends(get_db)],
) -> AuthResponse:
    email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    if not user or not verify_password(payload.password, user.password_hash):
        raise ApiError(401, "invalid_credentials", "Invalid email or password.")

    token = create_access_token(user.id)
    set_auth_cookie(response, token)
    return AuthResponse(user=user_out(user), message="Logged in")


@router.post("/logout")
def logout(response: Response) -> dict[str, str]:
    clear_auth_cookie(response)
    return {"message": "Logged out"}


@router.get("/me", response_model=UserOut)
def me(current_user: CurrentUser) -> UserOut:
    return user_out(current_user)
