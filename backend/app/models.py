from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

FEEDBACK_RESPONSES = ("painful", "moderate", "feels_good", "nothing")
PROGRESSION_EVENT_TYPES = ("triggered", "acknowledged", "dismissed")
INVITATION_STATUSES = ("pending", "accepted", "rejected", "expired", "cancelled")


def uuid_pk() -> Mapped[uuid.UUID]:
    return mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class User(TimestampMixin, Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = uuid_pk()
    email: Mapped[str] = mapped_column(String(320), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    display_name: Mapped[str] = mapped_column(String(80), nullable=False)

    workout_sessions: Mapped[list[WorkoutSession]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    exercises: Mapped[list[Exercise]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    recovery_feedback: Mapped[list[RecoveryFeedback]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    progression_states: Mapped[list[ProgressionState]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    invitations_sent: Mapped[list[InvitationCode]] = relationship(
        back_populates="inviter",
        foreign_keys="InvitationCode.inviter_id",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    invitations_received: Mapped[list[InvitationCode]] = relationship(
        back_populates="invitee",
        foreign_keys="InvitationCode.invitee_id",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    sharing_preferences: Mapped[list[SharingPreference]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )


class MuscleGroup(Base):
    __tablename__ = "muscle_groups"

    id: Mapped[uuid.UUID] = uuid_pk()
    slug: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    display_order: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    workout_sessions: Mapped[list[WorkoutSession]] = relationship(
        back_populates="muscle_group"
    )
    exercises: Mapped[list[Exercise]] = relationship(back_populates="muscle_group")


class Exercise(TimestampMixin, Base):
    """A user's canonical exercise (for example "Bench Press").

    ``normalized_name`` powers reuse/search without losing the display name.
    """

    __tablename__ = "exercises"

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    muscle_group_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("muscle_groups.id", ondelete="RESTRICT"),
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    normalized_name: Mapped[str] = mapped_column(String(120), nullable=False)
    target_reps: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, default=10, server_default="10"
    )

    user: Mapped[User] = relationship(back_populates="exercises")
    muscle_group: Mapped[MuscleGroup] = relationship(back_populates="exercises")
    workout_entries: Mapped[list[WorkoutEntry]] = relationship(
        back_populates="exercise", passive_deletes=True
    )

    __table_args__ = (
        UniqueConstraint(
            "user_id", "muscle_group_id", "normalized_name",
            name="uq_exercises_user_group_normalized",
        ),
        Index("ix_exercises_user_group", "user_id", "muscle_group_id"),
        CheckConstraint("target_reps > 0", name="ck_exercises_target_reps_positive"),
    )


class WorkoutSession(TimestampMixin, Base):
    __tablename__ = "workout_sessions"
    __table_args__ = (
        UniqueConstraint(
            "user_id", "muscle_group_id", "workout_date",
            name="uq_sessions_user_group_date",
        ),
        Index("ix_sessions_user_date", "user_id", "workout_date"),
        Index("ix_sessions_user_group", "user_id", "muscle_group_id"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    muscle_group_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("muscle_groups.id", ondelete="RESTRICT"),
        nullable=False,
    )
    workout_date: Mapped[date] = mapped_column(Date, nullable=False)

    user: Mapped[User] = relationship(back_populates="workout_sessions")
    muscle_group: Mapped[MuscleGroup] = relationship(back_populates="workout_sessions")
    entries: Mapped[list[WorkoutEntry]] = relationship(
        back_populates="session",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="WorkoutEntry.created_at",
    )
    recovery_feedback: Mapped[RecoveryFeedback | None] = relationship(
        back_populates="session", cascade="all, delete-orphan", passive_deletes=True,
        uselist=False,
    )


class WorkoutEntry(TimestampMixin, Base):
    __tablename__ = "workout_entries"
    __table_args__ = (
        UniqueConstraint("session_id", "exercise_id", name="uq_entries_session_exercise"),
        Index("ix_entries_session", "session_id"),
        Index("ix_entries_exercise", "exercise_id"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    session_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("workout_sessions.id", ondelete="CASCADE"),
        nullable=False,
    )
    exercise_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("exercises.id", ondelete="RESTRICT"), nullable=False
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    session: Mapped[WorkoutSession] = relationship(back_populates="entries")
    exercise: Mapped[Exercise] = relationship(back_populates="workout_entries")
    sets: Mapped[list[WorkoutSet]] = relationship(
        back_populates="entry",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="WorkoutSet.set_number",
    )


class WorkoutSet(Base):
    __tablename__ = "workout_sets"
    __table_args__ = (
        UniqueConstraint("entry_id", "set_number", name="uq_sets_entry_number"),
        CheckConstraint("set_number IN (1, 2, 3)", name="ck_sets_number_range"),
        CheckConstraint("weight_kg >= 0", name="ck_sets_weight_non_negative"),
        CheckConstraint("weight_kg <= 1000", name="ck_sets_weight_max"),
        CheckConstraint("reps > 0", name="ck_sets_reps_positive"),
        CheckConstraint("reps <= 1000", name="ck_sets_reps_max"),
        Index("ix_sets_entry", "entry_id"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    entry_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("workout_entries.id", ondelete="CASCADE"),
        nullable=False,
    )
    set_number: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    weight_kg: Mapped[float] = mapped_column(Numeric(7, 2), nullable=False)
    reps: Mapped[int] = mapped_column(Integer, nullable=False)

    entry: Mapped[WorkoutEntry] = relationship(back_populates="sets")


class RecoveryFeedback(Base):
    __tablename__ = "recovery_feedback"
    __table_args__ = (
        UniqueConstraint("session_id", name="uq_recovery_session"),
        Index("ix_recovery_user_group", "user_id", "muscle_group_id"),
        Index("ix_recovery_user_date", "user_id", "feedback_date"),
        CheckConstraint(
            "response IN ('painful', 'moderate', 'feels_good', 'nothing')",
            name="ck_recovery_response",
        ),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    muscle_group_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("muscle_groups.id", ondelete="RESTRICT"),
        nullable=False,
    )
    session_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("workout_sessions.id", ondelete="CASCADE"),
        nullable=False,
    )
    feedback_date: Mapped[date] = mapped_column(Date, nullable=False)
    response: Mapped[str] = mapped_column(String(20), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    user: Mapped[User] = relationship(back_populates="recovery_feedback")
    muscle_group: Mapped[MuscleGroup] = relationship()
    session: Mapped[WorkoutSession] = relationship(back_populates="recovery_feedback")


class ProgressionState(TimestampMixin, Base):
    __tablename__ = "progression_state"
    __table_args__ = (
        UniqueConstraint("user_id", "muscle_group_id", name="uq_progression_user_group"),
        CheckConstraint(
            "consecutive_nothing_count >= 0",
            name="ck_progression_streak_non_negative",
        ),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    muscle_group_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("muscle_groups.id", ondelete="RESTRICT"),
        nullable=False,
    )
    consecutive_nothing_count: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, default=0, server_default="0"
    )
    review_pending: Mapped[bool] = mapped_column(
        nullable=False, default=False, server_default="false"
    )
    review_triggered_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    last_reviewed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    user: Mapped[User] = relationship(back_populates="progression_states")
    muscle_group: Mapped[MuscleGroup] = relationship()


class ProgressionEvent(Base):
    __tablename__ = "progression_events"
    __table_args__ = (
        CheckConstraint(
            "event_type IN ('triggered', 'acknowledged', 'dismissed')",
            name="ck_progression_event_type",
        ),
        Index("ix_progression_events_user_group", "user_id", "muscle_group_id"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    muscle_group_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("muscle_groups.id", ondelete="RESTRICT"),
        nullable=False,
    )
    session_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("workout_sessions.id", ondelete="SET NULL"),
        nullable=True,
    )
    event_type: Mapped[str] = mapped_column(String(20), nullable=False)
    payload: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class TrainingPartner(TimestampMixin, Base):
    """An undirected, active training-partner connection.

    The pair is stored in canonical UUID order so one unique constraint keeps
    duplicate and reversed connections out.
    """

    __tablename__ = "training_partners"
    __table_args__ = (
        UniqueConstraint("user_a_id", "user_b_id", name="uq_training_partners_pair"),
        CheckConstraint("user_a_id <> user_b_id", name="ck_training_partners_distinct"),
        CheckConstraint("user_a_id < user_b_id", name="ck_training_partners_order"),
        Index("ix_training_partners_user_a", "user_a_id"),
        Index("ix_training_partners_user_b", "user_b_id"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    user_a_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    user_b_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )

    user_a: Mapped[User] = relationship(foreign_keys=[user_a_id])
    user_b: Mapped[User] = relationship(foreign_keys=[user_b_id])
    sharing_preferences: Mapped[list["SharingPreference"]] = relationship(
        back_populates="training_partner",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class InvitationCode(Base):
    """Single-use invitation between two registered users."""

    __tablename__ = "invitation_codes"
    __table_args__ = (
        CheckConstraint("inviter_id <> invitee_id", name="ck_invitations_distinct_users"),
        CheckConstraint(
            "status IN ('pending', 'accepted', 'rejected', 'expired', 'cancelled')",
            name="ck_invitations_status",
        ),
        Index("ix_invitations_invitee_status", "invitee_id", "status"),
        Index("ix_invitations_inviter_status", "inviter_id", "status"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    inviter_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    invitee_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    status: Mapped[str] = mapped_column(
        String(16), nullable=False, default="pending", server_default="pending"
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    responded_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    inviter: Mapped[User] = relationship(
        back_populates="invitations_sent", foreign_keys=[inviter_id]
    )
    invitee: Mapped[User] = relationship(
        back_populates="invitations_received", foreign_keys=[invitee_id]
    )


class SharingPreference(TimestampMixin, Base):
    """Per-user opt-in flags for a connected training partner."""

    __tablename__ = "sharing_preferences"
    __table_args__ = (
        UniqueConstraint(
            "training_partner_id", "user_id", name="uq_sharing_preferences_partner_user"
        ),
        Index("ix_sharing_preferences_user", "user_id"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    training_partner_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("training_partners.id", ondelete="CASCADE"),
        nullable=False,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    comparison_enabled: Mapped[bool] = mapped_column(
        nullable=False, default=False, server_default="false"
    )

    training_partner: Mapped[TrainingPartner] = relationship(
        back_populates="sharing_preferences"
    )
    user: Mapped[User] = relationship(back_populates="sharing_preferences")
