from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import CurrentUser
from app.schemas.progression import DismissRequest, ProgressionOut
from app.services.progression import (
    acknowledge_review,
    dismiss_review,
    progression_out,
)

router = APIRouter(prefix="/progression", tags=["Progressive overload"])


@router.get("/{group_id}", response_model=ProgressionOut)
def get_progression(
    group_id: UUID,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> ProgressionOut:
    result = progression_out(db, current_user.id, group_id)
    # Persist a lazily-created progression state row.
    db.commit()
    return result


@router.post("/{group_id}/acknowledge", response_model=ProgressionOut)
def acknowledge(
    group_id: UUID,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> ProgressionOut:
    result = acknowledge_review(db, current_user.id, group_id)
    db.commit()
    return result


@router.post("/{group_id}/dismiss", response_model=ProgressionOut)
def dismiss(
    group_id: UUID,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    payload: DismissRequest | None = None,
) -> ProgressionOut:
    result = dismiss_review(
        db, current_user.id, group_id, payload.reason if payload else None
    )
    db.commit()
    return result
