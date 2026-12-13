from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import CurrentUser
from app.schemas.dashboard import DashboardOut, DashboardStatistics, HeatmapOut
from app.services.dashboard import (
    dashboard_for_user,
    heatmap_for_user,
    statistics_for_user,
)

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("", response_model=DashboardOut)
def get_dashboard(
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> DashboardOut:
    return dashboard_for_user(db, current_user)


@router.get("/heatmap", response_model=HeatmapOut)
def get_heatmap(
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> HeatmapOut:
    return heatmap_for_user(db, current_user)


@router.get("/statistics", response_model=DashboardStatistics)
def get_statistics(
    current_user: CurrentUser,
    db: Annotated[Session, Depends(get_db)],
) -> DashboardStatistics:
    return statistics_for_user(db, current_user)
