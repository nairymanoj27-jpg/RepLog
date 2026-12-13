from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import CurrentUser
from app.schemas.common import Paginated
from app.schemas.recovery import (
    FeedbackCreate,
    FeedbackOut,
    PendingRecoveryList,
)
from app.services.recovery import (
    feedback_history,
    pending_recovery,
    submit_feedback,
)

router = APIRouter(prefix="/recovery", tags=["Recovery feedback"])


@router.get("/pending", response_model=PendingRecoveryList)
def get_pending(
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> PendingRecoveryList:
    items = pending_recovery(db, current_user.id)
    return PendingRecoveryList(items=items, total=len(items))


@router.post(
    "/feedback", response_model=FeedbackOut, status_code=status.HTTP_201_CREATED
)
def create_feedback(
    payload: FeedbackCreate,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> FeedbackOut:
    return submit_feedback(db, current_user.id, payload)


@router.get("/history", response_model=Paginated[FeedbackOut])
def get_history(
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> Paginated[FeedbackOut]:
    items, total = feedback_history(
        db, current_user.id, limit=limit, offset=offset
    )
    return Paginated(items=items, total=total, limit=limit, offset=offset)
