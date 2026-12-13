from datetime import date, datetime

from pydantic import BaseModel

from app.schemas.auth import UserOut
from app.schemas.common import MuscleGroupBrief
from app.schemas.recovery import PendingRecoveryOut


class HeaderStats(BaseModel):
    display_name: str
    today: date
    current_streak: int
    total_workout_days: int
    total_exercises: int


class MuscleGroupCard(BaseModel):
    muscle_group: MuscleGroupBrief
    last_workout_date: date | None
    exercise_count: int
    sessions_last_7_days: int
    recent_activity: bool
    pending_review: bool


class HeatmapDay(BaseModel):
    date: date
    count: int
    volume: float
    exercise_count: int
    muscle_groups: list[str]


class HeatmapOut(BaseModel):
    start_date: date
    end_date: date
    days: list[HeatmapDay]
    max_count: int
    total_active_days: int


class PersonalRecord(BaseModel):
    exercise_id: str
    exercise_name: str
    muscle_group: MuscleGroupBrief
    weight_kg: float
    reps: int
    date: date
    is_all_time_record: bool


class DashboardStatistics(BaseModel):
    sessions_this_week: int
    workout_days_this_month: int
    total_exercises: int
    total_sessions: int
    total_workout_days: int
    most_trained_group: MuscleGroupBrief | None
    most_trained_group_sessions: int
    recent_personal_records: list[PersonalRecord]
    week_start: date
    month_start: date


class RecentSession(BaseModel):
    id: str
    muscle_group: MuscleGroupBrief
    workout_date: date
    entry_count: int
    total_volume: float
    created_at: datetime


class DashboardOut(BaseModel):
    user: UserOut
    header: HeaderStats
    muscle_groups: list[MuscleGroupCard]
    pending_recovery: list[PendingRecoveryOut]
    statistics: DashboardStatistics
    heatmap: HeatmapOut
    recent_sessions: list[RecentSession]


class DayWorkoutOut(BaseModel):
    date: date
    sessions: list[dict]
    total_sessions: int
    total_exercises: int
