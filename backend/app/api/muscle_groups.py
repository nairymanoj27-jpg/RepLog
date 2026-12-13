from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import CurrentUser
from app.schemas.common import MuscleGroupBrief
from app.services.muscle_groups import list_groups

router = APIRouter(tags=["Muscle groups"])


@router.get("/muscle-groups", response_model=list[MuscleGroupBrief])
def get_muscle_groups(
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> list[MuscleGroupBrief]:
    return [
        MuscleGroupBrief(id=str(group.id), slug=group.slug, name=group.name)
        for group in list_groups(db)
    ]
