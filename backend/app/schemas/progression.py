from datetime import date, datetime

from pydantic import BaseModel, Field

from app.schemas.common import MuscleGroupBrief


class ProgressionRecommendation(BaseModel):
    exercise_id: str
    exercise_name: str
    status: str  # increase | maintain | insufficient_data | paused
    current_weight: float | None
    suggested_weight: float | None
    target_reps: int
    reason: str
    last_performed_date: date | None
    last_sets: list[str]


class ProgressionEventOut(BaseModel):
    id: str
    event_type: str
    created_at: datetime
    payload: dict | None = None


class ProgressionOut(BaseModel):
    muscle_group: MuscleGroupBrief
    review_pending: bool
    consecutive_nothing_count: int
    review_triggered_at: datetime | None
    last_reviewed_at: datetime | None
    suppressed: bool
    suppression_reason: str | None
    recommendations: list[ProgressionRecommendation]
    history: list[ProgressionEventOut]


class DismissRequest(BaseModel):
    reason: str | None = Field(default=None, max_length=500)
