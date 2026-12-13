from __future__ import annotations

from datetime import timedelta
from uuid import UUID

from sqlalchemy import exists, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, selectinload

from app.errors import ApiError, not_found
from app.models import (
    RecoveryFeedback,
    WorkoutEntry,
    WorkoutSession,
)
from app.schemas.recovery import FeedbackCreate, FeedbackOut, PendingRecoveryOut
from app.serializers import feedback_out, group_brief
from app.services.progression import recompute_after_feedback
from app.timeutils import today_local

PAIN_WARNING = (
    "You reported pain. Do not increase weight for this muscle group. "
    "Normal muscle soreness usually eases within 1–3 days; sharp, sudden or joint pain "
    "can be a warning sign. Rest the area and seek professional advice if it persists."
)

RECOVERY_QUESTION = "How did your previous workout feel?"


def pending_recovery(db: Session, user_id: UUID) -> list[PendingRecoveryOut]:
    today = today_local()
    no_feedback = ~exists().where(RecoveryFeedback.session_id == WorkoutSession.id)
    has_entries = exists().where(WorkoutEntry.session_id == WorkoutSession.id)
    sessions = list(
        db.scalars(
            select(WorkoutSession)
            .options(joinedload(WorkoutSession.muscle_group))
            .where(
                WorkoutSession.user_id == user_id,
                WorkoutSession.workout_date < today,
                has_entries,
                no_feedback,
            )
            .order_by(WorkoutSession.workout_date.asc())
        ).all()
    )
    if not sessions:
        return []

    counts = dict(
        db.execute(
            select(WorkoutEntry.session_id, func.count(WorkoutEntry.id))
            .where(WorkoutEntry.session_id.in_([item.id for item in sessions]))
            .group_by(WorkoutEntry.session_id)
        ).all()
    )

    return [
        PendingRecoveryOut(
            session_id=str(session.id),
            muscle_group=group_brief(session.muscle_group),
            workout_date=session.workout_date,
            feedback_date_due=session.workout_date + timedelta(days=1),
            days_since_workout=(today - session.workout_date).days,
            exercise_count=counts.get(session.id, 0),
            question=RECOVERY_QUESTION,
        )
        for session in sessions
    ]


def submit_feedback(db: Session, user_id: UUID, payload: FeedbackCreate) -> FeedbackOut:
    session = db.scalar(
        select(WorkoutSession)
        .options(
            joinedload(WorkoutSession.muscle_group),
            selectinload(WorkoutSession.entries).selectinload(WorkoutEntry.sets),
        )
        .where(
            WorkoutSession.id == payload.session_id,
            WorkoutSession.user_id == user_id,
        )
    )
    if not session:
        raise not_found("Workout session not found")
    if not session.entries:
        raise ApiError(
            409, "empty_session", "Recovery feedback requires a saved workout."
        )

    today = today_local()
    feedback_date = payload.feedback_date or today
    if feedback_date > today:
        raise ApiError(400, "future_feedback", "Feedback cannot be dated in the future.")
    if feedback_date < session.workout_date + timedelta(days=1):
        raise ApiError(
            400,
            "feedback_too_early",
            "Recovery feedback can only be submitted the day after the workout.",
        )

    existing = db.scalar(
        select(RecoveryFeedback).where(RecoveryFeedback.session_id == session.id)
    )
    if existing:
        raise ApiError(
            409,
            "feedback_exists",
            "Recovery feedback has already been submitted for this workout.",
        )

    feedback = RecoveryFeedback(
        user_id=user_id,
        muscle_group_id=session.muscle_group_id,
        session_id=session.id,
        feedback_date=feedback_date,
        response=payload.response,
    )
    try:
        db.add(feedback)
        db.flush()
        recompute_after_feedback(
            db, user_id, session.muscle_group_id, session_id=session.id
        )
        db.commit()
        feedback = db.scalar(
            select(RecoveryFeedback)
            .options(
                joinedload(RecoveryFeedback.muscle_group),
                joinedload(RecoveryFeedback.session),
            )
            .where(RecoveryFeedback.id == feedback.id)
        )
        assert feedback is not None
        return feedback_out(
            feedback, PAIN_WARNING if payload.response == "painful" else None
        )
    except IntegrityError as exc:
        db.rollback()
        if "uq_recovery_session" in str(exc.orig):
            raise ApiError(
                409,
                "feedback_exists",
                "Recovery feedback has already been submitted for this workout.",
            ) from exc
        raise ApiError(
            409, "integrity_error", "Could not save recovery feedback."
        ) from exc


def feedback_history(
    db: Session, user_id: UUID, *, limit: int = 20, offset: int = 0
) -> tuple[list[FeedbackOut], int]:
    total = db.scalar(
        select(func.count(RecoveryFeedback.id)).where(
            RecoveryFeedback.user_id == user_id
        )
    ) or 0
    feedbacks = list(
        db.scalars(
            select(RecoveryFeedback)
            .options(
                joinedload(RecoveryFeedback.muscle_group),
                joinedload(RecoveryFeedback.session),
            )
            .where(RecoveryFeedback.user_id == user_id)
            .order_by(RecoveryFeedback.feedback_date.desc(), RecoveryFeedback.created_at.desc())
            .limit(limit)
            .offset(offset)
        ).all()
    )
    items = [
        feedback_out(item, PAIN_WARNING if item.response == "painful" else None)
        for item in feedbacks
    ]
    return items, total


def get_pending_count(db: Session, user_id: UUID) -> int:
    today = today_local()
    no_feedback = ~exists().where(RecoveryFeedback.session_id == WorkoutSession.id)
    has_entries = exists().where(WorkoutEntry.session_id == WorkoutSession.id)
    return int(
        db.scalar(
            select(func.count(WorkoutSession.id)).where(
                WorkoutSession.user_id == user_id,
                WorkoutSession.workout_date < today,
                has_entries,
                no_feedback,
            )
        )
        or 0
    )
