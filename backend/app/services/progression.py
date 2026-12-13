from __future__ import annotations

from decimal import Decimal
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.errors import ApiError, not_found
from app.models import (
    Exercise,
    MuscleGroup,
    ProgressionEvent,
    ProgressionState,
    RecoveryFeedback,
    WorkoutEntry,
    WorkoutSession,
)
from app.schemas.progression import ProgressionOut, ProgressionRecommendation
from app.serializers import group_brief, progression_event_out, round2
from app.timeutils import now_local

PAIN_SAFETY_MESSAGE = (
    "You reported pain. Progression is paused for this muscle group. "
    "Sharp or joint pain is different from normal muscle soreness: rest the area, "
    "avoid loading it, and seek medical advice if the pain is sharp, sudden or persists."
)


def get_or_create_state(db: Session, user_id: UUID, group_id: UUID) -> ProgressionState:
    state = db.scalar(
        select(ProgressionState).where(
            ProgressionState.user_id == user_id,
            ProgressionState.muscle_group_id == group_id,
        )
    )
    if state:
        return state
    state = ProgressionState(
        user_id=user_id,
        muscle_group_id=group_id,
        consecutive_nothing_count=0,
        review_pending=False,
    )
    db.add(state)
    db.flush()
    return state


def compute_streak(db: Session, state: ProgressionState) -> int:
    """Count consecutive 'nothing' feedback records, newest session first.

    Records created before the last acknowledged/dismissed review are excluded
    so a new review requires a fresh three-session streak.
    """
    stmt = (
        select(RecoveryFeedback.response)
        .join(WorkoutSession, WorkoutSession.id == RecoveryFeedback.session_id)
        .where(
            RecoveryFeedback.user_id == state.user_id,
            RecoveryFeedback.muscle_group_id == state.muscle_group_id,
        )
        .order_by(
            WorkoutSession.workout_date.desc(),
            RecoveryFeedback.created_at.desc(),
        )
    )
    if state.last_reviewed_at is not None:
        stmt = stmt.where(RecoveryFeedback.created_at > state.last_reviewed_at)

    streak = 0
    for response in db.scalars(stmt).all():
        if response == "nothing":
            streak += 1
        else:
            break
    return streak


def recompute_after_feedback(
    db: Session,
    user_id: UUID,
    group_id: UUID,
    session_id: UUID | None = None,
) -> ProgressionState:
    """Update the streak after a feedback submission and open a review at 3."""
    state = get_or_create_state(db, user_id, group_id)
    streak = compute_streak(db, state)
    state.consecutive_nothing_count = streak

    if streak >= 3 and not state.review_pending:
        state.review_pending = True
        state.review_triggered_at = now_local()
        db.add(
            ProgressionEvent(
                user_id=user_id,
                muscle_group_id=group_id,
                session_id=session_id,
                event_type="triggered",
                payload={"consecutive_nothing_count": streak},
            )
        )
    return state


def recompute_after_deletion(db: Session, user_id: UUID, group_id: UUID) -> ProgressionState:
    """Deletions can shorten a streak; never auto-open or auto-close a review."""
    state = get_or_create_state(db, user_id, group_id)
    state.consecutive_nothing_count = compute_streak(db, state)
    return state


def _entry_sets_label(entry: WorkoutEntry) -> list[str]:
    labels = []
    for item in sorted(entry.sets, key=lambda s: s.set_number):
        weight = round2(item.weight_kg)
        weight_text = f"{weight:g}"
        labels.append(f"{weight_text} kg × {item.reps}")
    return labels


def _load_entries_by_exercise(
    db: Session, user_id: UUID, group_id: UUID
) -> dict[UUID, list[WorkoutEntry]]:
    stmt = (
        select(WorkoutEntry)
        .join(WorkoutSession, WorkoutSession.id == WorkoutEntry.session_id)
        .join(Exercise, Exercise.id == WorkoutEntry.exercise_id)
        .options(
            joinedload(WorkoutEntry.sets),
            joinedload(WorkoutEntry.exercise),
            joinedload(WorkoutEntry.session),
        )
        .where(
            WorkoutSession.user_id == user_id,
            WorkoutSession.muscle_group_id == group_id,
        )
        .order_by(WorkoutSession.workout_date.desc(), WorkoutEntry.created_at.desc())
    )
    entries = db.scalars(stmt).unique().all()
    grouped: dict[UUID, list[WorkoutEntry]] = {}
    for entry in entries:
        grouped.setdefault(entry.exercise_id, []).append(entry)
    return grouped


def _latest_feedback_response(db: Session, user_id: UUID, group_id: UUID) -> str | None:
    response = db.scalar(
        select(RecoveryFeedback.response)
        .join(WorkoutSession, WorkoutSession.id == RecoveryFeedback.session_id)
        .where(
            RecoveryFeedback.user_id == user_id,
            RecoveryFeedback.muscle_group_id == group_id,
        )
        .order_by(WorkoutSession.workout_date.desc(), RecoveryFeedback.created_at.desc())
        .limit(1)
    )
    return response


def build_recommendations(
    db: Session, user_id: UUID, group_id: UUID, suppressed: bool
) -> list[ProgressionRecommendation]:
    grouped = _load_entries_by_exercise(db, user_id, group_id)
    recommendations: list[ProgressionRecommendation] = []

    for exercise_entries in grouped.values():
        entries = exercise_entries[:2]
        latest = entries[0]
        exercise = latest.exercise
        target = exercise.target_reps
        latest_sets = sorted(latest.sets, key=lambda s: s.set_number)
        latest_max = max((Decimal(str(item.weight_kg)) for item in latest_sets), default=Decimal(0))

        base = {
            "exercise_id": str(exercise.id),
            "exercise_name": exercise.name,
            "target_reps": target,
            "current_weight": round2(latest_max),
            "last_performed_date": latest.session.workout_date,
            "last_sets": _entry_sets_label(latest),
        }

        if suppressed:
            recommendations.append(
                ProgressionRecommendation(
                    **base,
                    status="paused",
                    suggested_weight=None,
                    reason="Recent feedback reported pain, so no weight increase is suggested.",
                )
            )
            continue

        if len(entries) < 2:
            recommendations.append(
                ProgressionRecommendation(
                    **base,
                    status="insufficient_data",
                    suggested_weight=None,
                    reason="Log this exercise again to establish a reliable trend.",
                )
            )
            continue

        previous = entries[1]
        previous_sets = sorted(previous.sets, key=lambda s: s.set_number)
        previous_max = max(
            (Decimal(str(item.weight_kg)) for item in previous_sets), default=Decimal(0)
        )

        if latest_max <= 0:
            recommendations.append(
                ProgressionRecommendation(
                    **base,
                    status="maintain",
                    suggested_weight=None,
                    reason=(
                        "Bodyweight exercise — increase repetitions or add external load "
                        "when all three sets are comfortable."
                    ),
                )
            )
            continue

        latest_hit_target = all(item.reps >= target for item in latest_sets)
        previous_hit_target = all(item.reps >= target for item in previous_sets)
        weight_maintained = latest_max >= previous_max

        if latest_hit_target and previous_hit_target and weight_maintained:
            suggested = min(Decimal("1000"), latest_max + Decimal("2.5"))
            recommendations.append(
                ProgressionRecommendation(
                    **base,
                    status="increase",
                    suggested_weight=round2(suggested),
                    reason=(
                        f"All three sets reached {target}+ reps in each of your last two "
                        f"sessions at {round2(latest_max):g} kg. A small increase is supported."
                    ),
                )
            )
            continue

        if not weight_maintained:
            reason = (
                "Your latest working weight was lower than the previous session. "
                "Rebuild consistency before increasing."
            )
        elif not latest_hit_target:
            reason = (
                f"Not all three sets reached {target} reps in your latest session. "
                "Keep the current weight and build reps first."
            )
        else:
            reason = (
                f"Your previous session did not complete all three sets at {target}+ reps. "
                "Repeat the current weight until it does."
            )
        recommendations.append(
            ProgressionRecommendation(
                **base,
                status="maintain",
                suggested_weight=None,
                reason=reason,
            )
        )

    order = {"increase": 0, "maintain": 1, "insufficient_data": 2, "paused": 3}
    recommendations.sort(key=lambda item: (order.get(item.status, 9), item.exercise_name.lower()))
    return recommendations


def get_group_or_404(db: Session, group_id: UUID) -> MuscleGroup:
    group = db.get(MuscleGroup, group_id)
    if not group:
        raise not_found("Muscle group not found")
    return group


def progression_out(db: Session, user_id: UUID, group_id: UUID) -> ProgressionOut:
    group = get_group_or_404(db, group_id)
    state = get_or_create_state(db, user_id, group_id)
    latest_response = _latest_feedback_response(db, user_id, group_id)
    suppressed = latest_response == "painful"

    recommendations = (
        build_recommendations(db, user_id, group_id, suppressed=suppressed)
        if state.review_pending
        else []
    )

    history = list(
        db.scalars(
            select(ProgressionEvent)
            .where(
                ProgressionEvent.user_id == user_id,
                ProgressionEvent.muscle_group_id == group_id,
            )
            .order_by(ProgressionEvent.created_at.desc())
            .limit(10)
        ).all()
    )

    return ProgressionOut(
        muscle_group=group_brief(group),
        review_pending=state.review_pending,
        consecutive_nothing_count=state.consecutive_nothing_count,
        review_triggered_at=state.review_triggered_at,
        last_reviewed_at=state.last_reviewed_at,
        suppressed=suppressed,
        suppression_reason=PAIN_SAFETY_MESSAGE if suppressed else None,
        recommendations=recommendations,
        history=[progression_event_out(event) for event in history],
    )


def _close_review(
    db: Session,
    user_id: UUID,
    group_id: UUID,
    event_type: str,
    extra_payload: dict[str, Any] | None = None,
) -> ProgressionOut:
    group = get_group_or_404(db, group_id)
    state = get_or_create_state(db, user_id, group_id)
    if not state.review_pending:
        raise ApiError(409, "no_pending_review", "There is no pending progression review")

    latest_response = _latest_feedback_response(db, user_id, group_id)
    suppressed = latest_response == "painful"
    recommendations = build_recommendations(
        db, user_id, group_id, suppressed=suppressed
    )
    payload: dict[str, Any] = {
        "suppressed": suppressed,
        "recommendations": [
            item.model_dump(mode="json") for item in recommendations
        ],
    }
    if extra_payload:
        payload.update(extra_payload)

    db.add(
        ProgressionEvent(
            user_id=user_id,
            muscle_group_id=group_id,
            session_id=None,
            event_type=event_type,
            payload=payload,
        )
    )
    state.review_pending = False
    state.review_triggered_at = None
    state.last_reviewed_at = now_local()
    state.consecutive_nothing_count = 0
    db.flush()
    return progression_out(db, user_id, group_id)


def acknowledge_review(db: Session, user_id: UUID, group_id: UUID) -> ProgressionOut:
    return _close_review(db, user_id, group_id, "acknowledged")


def dismiss_review(
    db: Session, user_id: UUID, group_id: UUID, reason: str | None
) -> ProgressionOut:
    return _close_review(
        db, user_id, group_id, "dismissed", {"reason": reason} if reason else None
    )
