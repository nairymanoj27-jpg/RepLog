from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator

from app.schemas.common import MuscleGroupBrief
from app.timeutils import today_local
from app.utils import clean_display_name


class SetInput(BaseModel):
    set_number: int = Field(ge=1, le=3)
    weight_kg: float = Field(ge=0, le=1000, allow_inf_nan=False)
    reps: int = Field(ge=1, le=1000)


class WorkoutEntryCreate(BaseModel):
    muscle_group_id: UUID
    workout_date: date
    exercise_name: str = Field(min_length=1, max_length=120)
    notes: str | None = Field(default=None, max_length=1000)
    sets: list[SetInput] = Field(min_length=3, max_length=3)

    @field_validator("workout_date")
    @classmethod
    def no_future_date(cls, value: date) -> date:
        if value > today_local():
            raise ValueError("Workout date cannot be in the future")
        return value

    @field_validator("exercise_name")
    @classmethod
    def clean_exercise_name(cls, value: str) -> str:
        cleaned = clean_display_name(value)
        if not cleaned:
            raise ValueError("Exercise name is required")
        return cleaned

    @field_validator("notes")
    @classmethod
    def clean_notes(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @model_validator(mode="after")
    def validate_sets(self) -> "WorkoutEntryCreate":
        numbers = sorted(item.set_number for item in self.sets)
        if numbers != [1, 2, 3]:
            raise ValueError("Exactly three sets numbered 1, 2 and 3 are required")
        return self


class WorkoutEntryUpdate(BaseModel):
    exercise_name: str | None = Field(default=None, min_length=1, max_length=120)
    notes: str | None = Field(default=None, max_length=1000)
    sets: list[SetInput] = Field(min_length=3, max_length=3)

    @field_validator("exercise_name")
    @classmethod
    def clean_exercise_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = clean_display_name(value)
        if not cleaned:
            raise ValueError("Exercise name cannot be empty")
        return cleaned

    @field_validator("notes")
    @classmethod
    def clean_notes(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @model_validator(mode="after")
    def validate_sets(self) -> "WorkoutEntryUpdate":
        numbers = sorted(item.set_number for item in self.sets)
        if numbers != [1, 2, 3]:
            raise ValueError("Exactly three sets numbered 1, 2 and 3 are required")
        return self


class SessionCreate(BaseModel):
    muscle_group_id: UUID
    workout_date: date

    @field_validator("workout_date")
    @classmethod
    def no_future_date(cls, value: date) -> date:
        if value > today_local():
            raise ValueError("Workout date cannot be in the future")
        return value


class SessionUpdate(BaseModel):
    workout_date: date

    @field_validator("workout_date")
    @classmethod
    def no_future_date(cls, value: date) -> date:
        if value > today_local():
            raise ValueError("Workout date cannot be in the future")
        return value


class ExerciseBrief(BaseModel):
    id: str
    name: str
    target_reps: int


class SetOut(BaseModel):
    id: str
    set_number: int
    weight_kg: float
    reps: int
    volume: float


class RecoveryBrief(BaseModel):
    id: str
    response: str
    feedback_date: date


class EntryOut(BaseModel):
    id: str
    session_id: str
    workout_date: date
    muscle_group: MuscleGroupBrief
    exercise: ExerciseBrief
    notes: str | None
    sets: list[SetOut]
    total_volume: float
    created_at: datetime


class SessionOut(BaseModel):
    id: str
    muscle_group: MuscleGroupBrief
    workout_date: date
    entries: list[EntryOut]
    total_volume: float
    recovery_feedback: RecoveryBrief | None = None
    created_at: datetime


class SessionSummary(BaseModel):
    id: str
    muscle_group: MuscleGroupBrief
    workout_date: date
    entry_count: int
    total_volume: float
    created_at: datetime


class WholeSessionCreate(BaseModel):
    """Optional convenience payload: a full session with one entry."""

    muscle_group_id: UUID
    workout_date: date
    entry: WorkoutEntryCreate
