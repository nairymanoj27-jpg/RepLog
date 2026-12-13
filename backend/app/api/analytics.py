from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import CurrentUser
from app.schemas.analytics import AnalyticsOut, WeeklyProgressionPoint, WeightRepsPoint
from app.services.analytics import exercise_analytics

router = APIRouter(prefix="/analytics", tags=["Analytics"])

AnalyticsRange = Literal["7d", "30d", "3m", "all"]


@router.get("/{entry_id}", response_model=AnalyticsOut)
def get_analytics(
    entry_id: UUID,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    range: AnalyticsRange = Query(default="all"),
) -> AnalyticsOut:
    return exercise_analytics(db, current_user.id, entry_id, range)


@router.get("/{entry_id}/weight-reps", response_model=list[WeightRepsPoint])
def get_weight_reps(
    entry_id: UUID,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    range: AnalyticsRange = Query(default="all"),
) -> list[WeightRepsPoint]:
    return exercise_analytics(db, current_user.id, entry_id, range).weight_reps


@router.get("/{entry_id}/weekly-progression", response_model=list[WeeklyProgressionPoint])
def get_weekly_progression(
    entry_id: UUID,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    range: AnalyticsRange = Query(default="all"),
) -> list[WeeklyProgressionPoint]:
    return exercise_analytics(db, current_user.id, entry_id, range).weekly
