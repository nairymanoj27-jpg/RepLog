from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app.schemas.common import MuscleGroupBrief
from app.timeutils import today_local

FeedbackResponse = Literal["painful", "moderate", "feels_good", "nothing"]


class FeedbackCreate(BaseModel):
    session_id: UUID
    response: FeedbackResponse
    feedback_date: date | None = None

    @field_validator("feedback_date")
    @classmethod
    def no_future_date(cls, value: date | None) -> date | None:
        if value is not None and value > today_local():
            raise ValueError("Feedback date cannot be in the future")
        return value


class PendingRecoveryOut(BaseModel):
    session_id: str
    muscle_group: MuscleGroupBrief
    workout_date: date
    feedback_date_due: date
    days_since_workout: int
    exercise_count: int
    question: str


class FeedbackOut(BaseModel):
    id: str
    session_id: str
    muscle_group: MuscleGroupBrief
    workout_date: date
    feedback_date: date
    response: str
    created_at: datetime
    safety_warning: str | None = None


class PendingRecoveryList(BaseModel):
    items: list[PendingRecoveryOut]
    total: int
