from datetime import date, datetime

from pydantic import BaseModel, EmailStr, Field

from app.schemas.common import MuscleGroupBrief


class PartnerProfile(BaseModel):
    """Public profile data safe to show to a connected partner or invitee."""

    id: str
    display_name: str
    member_since: date


class PartnerSummary(BaseModel):
    id: str
    display_name: str
    member_since: date
    connected_since: datetime
    you_share_comparison: bool
    partner_shares_comparison: bool
    comparison_enabled: bool


class InvitationOut(BaseModel):
    id: str
    code: str
    status: str
    inviter: PartnerProfile
    invitee: PartnerProfile
    expires_at: datetime
    created_at: datetime
    responded_at: datetime | None = None


class PartnersOverview(BaseModel):
    partners: list[PartnerSummary]
    incoming_invitations: list[InvitationOut]
    outgoing_invitations: list[InvitationOut]


class InvitationCreate(BaseModel):
    email: EmailStr


class InvitationRedeem(BaseModel):
    code: str = Field(min_length=6, max_length=40)


class InvitationAcceptOut(BaseModel):
    partner: PartnerSummary
    message: str


class ComparisonPreferenceUpdate(BaseModel):
    enabled: bool


class ComparisonSharingState(BaseModel):
    you_share: bool
    partner_shares: bool
    enabled: bool


class SharedActivityItem(BaseModel):
    date: date
    user_id: str
    display_name: str
    is_you: bool
    muscle_group: MuscleGroupBrief
    exercise_count: int


class SharedCalendarDay(BaseModel):
    date: date
    you: list[MuscleGroupBrief]
    partner: list[MuscleGroupBrief]
    shared: list[MuscleGroupBrief]


class PartnerDetailOut(BaseModel):
    partner: PartnerProfile
    connected_since: datetime
    sharing: ComparisonSharingState
    window_days: int
    start_date: date
    end_date: date
    shared_muscle_groups: list[MuscleGroupBrief]
    co_training_days: list[SharedCalendarDay]
    calendar: list[SharedCalendarDay]
    recent_activity: list[SharedActivityItem]


class ComparisonPoint(BaseModel):
    date: date
    top_weight: float
    top_reps: int
    volume: float


class ExerciseComparisonSide(BaseModel):
    sessions: int
    latest_top_weight: float
    first_top_weight: float
    weight_change: float
    total_volume: float
    target_reps: int
    series: list[ComparisonPoint]


class ExerciseComparison(BaseModel):
    exercise_name: str
    muscle_group: MuscleGroupBrief
    you: ExerciseComparisonSide
    partner: ExerciseComparisonSide


class ComparisonTotals(BaseModel):
    sessions: int
    active_days: int
    total_volume: float
    consistency_pct: float
    current_streak: int


class ComparisonWeek(BaseModel):
    week_start: date
    week_label: str
    you_sessions: int
    partner_sessions: int
    you_active_days: int
    partner_active_days: int
    you_volume: float
    partner_volume: float


class PartnerComparisonOut(BaseModel):
    enabled: bool
    sharing: ComparisonSharingState
    partner: PartnerProfile
    window_days: int
    start_date: date
    end_date: date
    you_totals: ComparisonTotals | None = None
    partner_totals: ComparisonTotals | None = None
    weekly: list[ComparisonWeek] = []
    common_exercises: list[ExerciseComparison] = []
