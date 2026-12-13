from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import CurrentUser
from app.schemas.common import Paginated
from app.schemas.workouts import (
    EntryOut,
    SessionCreate,
    SessionOut,
    SessionUpdate,
    WorkoutEntryCreate,
    WorkoutEntryUpdate,
)
from app.serializers import session_out
from app.services import workouts as workout_service

router = APIRouter(tags=["Workouts"])


@router.get("/workouts", response_model=Paginated[SessionOut])
def list_workouts(
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
    muscle_group_id: UUID | None = None,
    workout_date: date | None = Query(default=None, alias="date"),
    from_date: date | None = None,
    to_date: date | None = None,
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> Paginated[SessionOut]:
    items, total = workout_service.list_sessions(
        db,
        current_user.id,
        group_id=muscle_group_id,
        workout_date=workout_date,
        from_date=from_date,
        to_date=to_date,
        limit=limit,
        offset=offset,
    )
    return Paginated(items=items, total=total, limit=limit, offset=offset)


@router.post("/workouts", response_model=SessionOut)
def create_session(
    payload: SessionCreate,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> SessionOut:
    return workout_service.create_session(
        db, current_user.id, payload.muscle_group_id, payload.workout_date
    )


@router.get("/workouts/{session_id}", response_model=SessionOut)
def get_workout(
    session_id: UUID,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> SessionOut:
    session = workout_service.load_session(db, current_user.id, session_id)
    return session_out(session)


@router.put("/workouts/{session_id}", response_model=SessionOut)
def update_workout(
    session_id: UUID,
    payload: SessionUpdate,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> SessionOut:
    return workout_service.update_session(
        db, current_user.id, session_id, payload.workout_date
    )


@router.delete("/workouts/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_workout(
    session_id: UUID,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    workout_service.delete_session(db, current_user.id, session_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/workout-entries",
    response_model=EntryOut,
    status_code=status.HTTP_201_CREATED,
)
def create_entry(
    payload: WorkoutEntryCreate,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> EntryOut:
    return workout_service.create_entry(db, current_user.id, payload)


@router.put("/workout-entries/{entry_id}", response_model=EntryOut)
def update_entry(
    entry_id: UUID,
    payload: WorkoutEntryUpdate,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> EntryOut:
    return workout_service.update_entry(db, current_user.id, entry_id, payload)


@router.delete("/workout-entries/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_entry(
    entry_id: UUID,
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    workout_service.delete_entry(db, current_user.id, entry_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
