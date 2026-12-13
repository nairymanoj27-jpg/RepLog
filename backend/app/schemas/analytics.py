from datetime import date
from typing import Literal

from pydantic import BaseModel

from app.schemas.common import MuscleGroupBrief


class WeightRepsPoint(BaseModel):
    date: date
    entry_id: str
    set_number: int
    weight_kg: float
    reps: int


class WeeklyProgressionPoint(BaseModel):
    date: date
    week_start: date
    week_label: str
    max_weight: float
    total_volume: float
    top_set_weight: float
    top_set_reps: int


class BestSet(BaseModel):
    weight_kg: float
    reps: int
    date: date
    set_number: int


class AnalyticsSummary(BaseModel):
    total_volume: float
    highest_weight: float
    highest_reps: int
    best_set: BestSet | None
    sessions_count: int
    personal_record_weight: float
    personal_record_date: date | None
    latest_performed_date: date | None
    volume_change_pct: float | None
    total_sets: int


class AnalyticsOut(BaseModel):
    entry_id: str
    exercise_id: str
    exercise_name: str
    muscle_group: MuscleGroupBrief
    range: str
    summary: AnalyticsSummary
    weight_reps: list[WeightRepsPoint]
    weekly: list[WeeklyProgressionPoint]


class AnalyticsRangeQuery(BaseModel):
    range: Literal["7d", "30d", "3m", "all"] = "all"
